import * as T from 'three'
import { canvasMap, seeded } from './geometry.js'

export const factoryPaint = '#ba8952'

export function makeTruck(vehicle, soft, fittings) {
  const tires = vehicle.children.filter(mesh => mesh.name.startsWith('Wheel'))
  const body = new T.Group()
  for (const mesh of [...vehicle.children]) {
    if (!tires.includes(mesh)) body.add(mesh)
  }
  vehicle.add(body)

  // The wheels share the finish atlas. Restrict the tint to the body and its sand paint.
  const shell = body.getObjectByName('Convoy')
  const tint = new T.Color(0xffffff)
  const sand = new T.Color(factoryPaint)
  shell.material = shell.material.clone()
  shell.material.onBeforeCompile = shader => {
    shader.uniforms.finish = { value:tint }
    shader.fragmentShader = 'uniform vec3 finish;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `
      #include <map_fragment>
      vec3 coat = diffuseColor.rgb;
      float mask = smoothstep(0.035,0.19,coat.r-coat.b)
                 * smoothstep(0.008,0.06,coat.g-coat.b);
      diffuseColor.rgb *= mix(vec3(1.),finish,mask);
      `)
  }
  const turret = fittings.getObjectByName('Turret')
  const tip = turret.getObjectByName('BarrelTip')
  const muzzle = new T.Vector3()
  const modules = {
    turret, pulse:fittings.getObjectByName('Pulse'), armor:fittings.getObjectByName('Armor'),
    frame:fittings.getObjectByName('Frame'), kit:fittings.getObjectByName('Kit'), scanner:fittings.getObjectByName('Scanner')
  }
  for (const mesh of Object.values(modules)) body.add(mesh)

  function equip(color, equipment, support) {
    tint.set(color)
    tint.setRGB(tint.r/sand.r, tint.g/sand.g, tint.b/sand.b)
    for (const [key,mesh] of Object.entries(modules)) mesh.visible = key === equipment || key === support
  }

  const rng = seeded(7)
  const marking = canvasMap(384,256,ctx => {
    ctx.fillStyle = '#e7d6af'
    ctx.font = 'bold 211px Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('07',192,213)
    for (let i = 0; i < 1800; i++) ctx.clearRect(rng()*384,rng()*256,rng()*8,rng()*5)
  })
  const decal = new T.Mesh(new T.PlaneGeometry(0.94,0.62),
    new T.MeshStandardMaterial({ map:marking, transparent:true, depthWrite:false }))
  decal.rotation.x = -Math.PI/2
  decal.position.set(0,2.709,-0.92)
  body.add(decal)
  const lamps = []
  for (const front of [true, false]) {
    const lens = new T.SpriteMaterial({
      map:soft, color:front ? 0xffd489 : 0xff2606,
      blending:T.AdditiveBlending, depthWrite:false
    })
    lamps.push(lens)
    for (const side of [-1,1]) {
      const light = new T.Sprite(lens)
      light.position.set(side*(front ? 0.662 : 0.864),front ? 1.19 : 1.07,front ? 2.45 : -2.18)
      light.scale.setScalar(front ? 0.73 : 0.54)
      body.add(light)
    }
  }

  function update({z, hurt = 0, turret:gun}, time, menu, yaw = 0) {
    vehicle.rotation.y = Math.PI + yaw
    vehicle.position.z = z
    decal.rotation.z = menu ? 0 : Math.PI
    body.position.y = Math.sin(z*5.6)*0.019
    body.rotation.z = Math.sin(time*4)*0.002 + hurt*0.05
    for (const tire of tires) tire.rotation.x = -z/0.504
    for (const lamp of lamps) lamp.opacity = 0.91+Math.sin(time*24)*0.048
    if (turret.visible) {
      turret.rotation.y = gun?.facing ?? 0
      tip.getWorldPosition(muzzle)
    }
  }
  return { equip, update, muzzle }
}
