import * as T from 'three'
import { RADIUS, roadZ } from './game.js'
import { canvasMap, seeded } from './geometry.js'

const flat = new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2)
const forward = new T.Vector3(0,0,1)
const temp = new T.Object3D(), tint = new T.Color(), direction = new T.Vector3()

function batch(scene, geometry, material, count) {
  const mesh = new T.InstancedMesh(geometry,material,count)
  mesh.count = 0
  mesh.frustumCulled = false
  scene.add(mesh)
  function draw(x,y,z,w,h,d,rotation,color,opacity = 1) {
    if (mesh.count >= count) return
    temp.position.set(x,y,z)
    temp.quaternion.copy(rotation)
    temp.scale.set(w,h,d)
    temp.updateMatrix()
    mesh.setMatrixAt(mesh.count,temp.matrix)
    mesh.setColorAt(mesh.count,tint.set(color).multiplyScalar(opacity))
    mesh.count++
  }
  function flush() {
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  return { mesh, draw, flush }
}

export function effects(scene, soft, fireSites, turretMuzzle) {
  const rng = seeded(781)
  const plane = new T.PlaneGeometry()
  const smudge = canvasMap(256,256,ctx => {
    for (let i = 0; i < 88; i++) {
      const a = rng()*Math.PI*2, r = rng()*81
      const x = 128+r*Math.sin(a), y = 128+r*Math.cos(a)
      const grad = ctx.createRadialGradient(x,y,0,x,y,20+rng()*35)
      grad.addColorStop(0,'#ffffff6f')
      grad.addColorStop(1,'#ffffff00')
      ctx.fillStyle = grad
      ctx.fillRect(0,0,256,256)
    }
  })
  function sprites(map, n, opacity, additive = false) {
    return batch(scene,plane,new T.MeshBasicMaterial({
      map, transparent:true, opacity, depthWrite:false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending
    }),n)
  }
  const shadows = sprites(soft,165,0.93)
  const embers = sprites(soft,290,0.9,true)
  const smoke = sprites(smudge,144,0.24)
  const dust = sprites(smudge,128,0.125)
  const fragments = batch(scene,new T.IcosahedronGeometry(0.55),new T.MeshBasicMaterial(),360)
  const beams = batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial({transparent:true,
    blending:T.AdditiveBlending,depthWrite:false}),190)
  const sets = [shadows,embers,smoke,dust,fragments,beams]
  const particles = [], fallen = []
  const motes = Array.from({length:124},() => [rng()*34-17,rng()*4,rng()*36-18,rng()*0.052+0.016])
  const pulse = new T.Mesh(new T.RingGeometry(0.948,1,96),new T.MeshBasicMaterial({
    transparent:true,color:0x79ebff,depthWrite:false,blending:T.AdditiveBlending
  }))
  pulse.rotation.x = -Math.PI/2
  scene.add(pulse)
  let shock = 0

  function event(type, a, b) {
    if (type === 'pulse') shock = 0.42
    if (type === 'shot') {
      const end = new T.Vector3(b.x,b.kind === 'heavy' ? 1.62 : 1.18,b.z)
      particles.push({type,age:0,end,life:0.073, turret:!!a.turret})
    }
    if (type === 'arc') {
      const from = new T.Vector3(a.x,1.28,a.z)
      const to = new T.Vector3(b.x,b.kind === 'heavy' ? 1.62 : 1.18,b.z)
      const count = 6
      let current = from
      for (let i = 1; i <= count; i++) {
        const end = from.clone().lerp(to,i/count)
        if (i < count) end.y += (rng()-0.5)*0.47
        particles.push({ type, age:0, start:current, end, life:0.125 })
        current = end
      }
    }
    if (type === 'kill' || type === 'hurt' || type === 'dash') {
      const count = type === 'dash' ? 5 : 11
      for (let i = 0; i < count; i++) {
        particles.push({ type, age:0, x:a.x, y:type === 'dash' ? 0.26 : 1.13, z:a.z,
          dx:(rng()-0.5)*5,dy:rng()*3,dz:(rng()-0.5)*5,life:0.38+rng()*0.4, size:0.035+rng()*0.072 })
      }
      if (type === 'kill') {
        particles.push({ type:'xp',age:0,x:a.x,z:a.z,life:0.45 })
        fallen.push({ unit:a, age:0, center:new T.Vector3() })
      }
    }
  }

  function update(game, time, dt, camera, menu, {muzzle,center}) {
    const { truck, hero, enemies } = game
    const face = camera.quaternion
    for (const set of sets) set.mesh.count = 0
    shadows.draw(0,0.024,truck.z,4.35,7.21,1,flat,0x110d0d)
    shadows.draw(0,0.026,truck.z,3.85,5.98,1,flat,0x110d0d)
    shadows.draw(center.x,0.029,center.z,1.28,1.04,1,flat,0x1b1310)
    for (const e of enemies) shadows.draw(e.x,0.024,e.z,1.34,1.19,1,flat,0x191615)
    for (let i=fallen.length-1;i>=0;i--) {
      const body = fallen[i]
      body.age += dt
      if (body.age >= 1.32) { fallen.splice(i,1); continue }
      const {x,z} = body.center
      const k = Math.min(2.3, (1.32-body.age)*7)
      shadows.draw(x,0.025,z,k,k,1,flat,0x421711)
    }
    for (const [x,y,z,k] of motes) {
      embers.draw((x+time*0.75+17)%34-17,y+0.26*Math.sin(time+x),truck.z+z,k,k,1,face,0xffde94,0.59)
    }
    for (const fire of fireSites) {
      const {x,y} = fire, z = roadZ(fire.z,truck.z)
      if (Math.min(Math.abs(z-truck.z),Math.abs(z-hero.z))>24) continue
      const local = time + x
      shadows.draw(x,0.028,z,6,5,1,flat,0x261810)
      embers.draw(x,y+0.4,z,3.3,3.78,1,face,0xff5105,0.75)
      for (let i=0;i<22;i++) {
        const f = (local*0.203+i/22+10)%1
        const k = 0.78+f*3.56
        smoke.draw(x+f*(menu ? 2.6 : Math.sign(x)*5.6)+Math.sin(i*8)*0.36,y+0.62+f*7.7,z+Math.sin(i*4)*0.42,k,k,1,face,0x322922)
      }
      for (let i=0;i<26;i++) {
        const f = (local*1.36+i/26+21)%1, k = (1-f)*0.81+0.19
        embers.draw(x+0.46*Math.sin(i*11+f)+f*0.35,y+f*(1.31+0.59*Math.sin(i*2.7)),
          z+0.38*Math.sin(i*5),k,k*1.69,1,face,f>0.4 ? 0xff4900 : 0xffb300,1-f)
      }
    }
    if (game.moving && !menu) {
      for (let i = 0; i < 16; i++) {
        const f = (time*0.69 + i/16)%1
        const k = 0.91+f*1.22
        dust.draw((i%2?1:-1)*(1+f*0.54),0.26+f*0.51,truck.z+1.71+f*4.1,k,k,1,face,0xcda375)
      }
    }
    shock = Math.max(0,shock-dt)
    pulse.visible = shock > 0
    pulse.position.set(0,0.16,truck.z)
    pulse.scale.setScalar((1-shock/0.42)*(RADIUS+0.5))
    pulse.material.opacity = Math.min(0.94,shock*4)

    for (let i = particles.length-1; i >= 0; i--) {
      const p = particles[i], age = p.age, f = age/p.life
      p.age += dt
      if (f > 1) { particles.splice(i,1); continue }
      if (p.type === 'shot' && !p.start) p.start = (p.turret ? turretMuzzle : muzzle).clone()
      if (p.start) {
        const { start:a, end:b } = p
        const k = 0.013+0.033*(1-f)
        const color = p.type === 'shot' ? 0xffdc8c : 0x8feaff
        direction.subVectors(b,a)
        const len = direction.length()
        temp.quaternion.setFromUnitVectors(forward,direction.normalize())
        beams.draw((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,k,k,len,temp.quaternion,color,1.5-f)
        const flash = (p.type==='shot' ? 0.94 : 0.3)*(1-f)
        embers.draw(a.x,a.y,a.z,flash,flash,1,face,color,2.3)
      } else if (p.type === 'xp') {
        const x = p.x+(hero.x-p.x)*f*f, z = p.z+(hero.z-p.z)*f*f
        const y = 1.1+Math.sin(f*3.14)*0.56
        embers.draw(x,y,z,0.44,0.44,1,face,0xffbb24,1.6)
        fragments.draw(x,y,z,0.066,0.088,0.066,face,0xffec93)
      } else {
        const x = p.x+age*p.dx, z = p.z+age*p.dz
        const y = Math.max(0.034,p.y+age*p.dy-age*age*8)
        const w = p.size*(1-f)
        if (p.type==='dash') dust.draw(x,y,z,1.9,1.9,1,face,0xf5ddae)
        else fragments.draw(x,y,z,w,w*1.71,w,face,i%2 ? 0x6a180c : 0x372421)
      }
    }
    for (const set of sets) set.flush()
  }
  return { update, event, fallen, reset() { particles.length = fallen.length = 0; shock = 0 } }
}
