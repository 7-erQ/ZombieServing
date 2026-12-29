import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { ATTACK_COOLDOWN, sites } from './game.js'
import { loadModel } from './geometry.js'

const { clamp, smoothstep, damp, euclideanModulo } = T.MathUtils
const hit = new T.Color(0xff5331)
const faded = [0xffffff,0xb3b8b7,0xe7bf91,0xb0a096,0xb5c2cc].map(c => new T.Color(c))
const runner = new T.Color(0xf4744c)
const angle = x => Math.atan2(Math.sin(x),Math.cos(x))
const runWeight = speed => smoothstep(speed,1.85,3.45)

function rifleBlocked(hero, enemies) {
  const sin = Math.sin(hero.facing), cos = Math.cos(hero.facing)
  return enemies.some(e => {
    const x = hero.x-e.x, z = hero.z-e.z
    const ahead = x*sin+z*cos
    return ahead > 0 && ahead < 1.45 && Math.abs(x*cos-z*sin+0.13) < 0.49
  })
}

// Measure motion after collisions. A blocked character plants both feet.
function advance(state, unit, time, size) {
  const dt = time - state.time
  if (dt <= 0) return
  const dx = unit.x-state.x, dz = unit.z-state.z
  const travel = Math.min(Math.hypot(dx,dz), (unit.speed ?? 7.4)*dt)/size
  const moving = travel > 0.04*dt
  state.speed = damp(state.speed,travel/dt,19,dt)
  const run = runWeight(state.speed)
  let heading = unit.facing, sign = 1
  if (!unit.kind && moving) {
    let turn = angle(Math.atan2(-dx,-dz) - unit.facing)
    if (Math.abs(turn) > Math.PI/2) {
      sign = -1
      turn = angle(turn+Math.PI)
    }
    heading += clamp(turn,-1.12,1.12)
  }
  state.yaw += angle(heading-state.yaw)*(1-Math.exp(-dt*18))
  if (!unit.kind) state.yaw = unit.facing + clamp(angle(state.yaw-unit.facing),-1.12,1.12)
  const length = T.MathUtils.lerp(unit.kind === 'heavy' ? 1.42 : 1.47,unit.kind ? 2.45 : 2.98,run)
  state.step = euclideanModulo(state.step + sign*travel/length,1)
  state.x = unit.x
  state.z = unit.z
  state.time = time
}

function sample(action, seconds, weight) {
  action.enabled = weight > 0
  action.weight = weight
  action.time = Math.min(seconds,action.getClip().duration)
}

// One mixer per model. Sample at explicit times so adjacent instances never share a clock.
function rig(model) {
  const mixer = new T.AnimationMixer(model)
  const actions = {}
  for (const clip of model.animations) {
    if (clip.name === 'Fire' || clip.name === 'Guard') T.AnimationUtils.makeClipAdditive(clip)
    actions[clip.name] = mixer.clipAction(clip).play()
  }
  const { Idle, Walk, Run, Attack, Fire, Guard, Fall } = actions
  const waist = model.getObjectByName('Waist')
  const states = new WeakMap()

  function pose(unit, time, size, age = 0, blocked = false) {
    let state = states.get(unit)
    if (!state) {
      state = {x:unit.x,z:unit.z,time,yaw:unit.facing,step:unit.stepOffset ?? 0,speed:0}
      states.set(unit,state)
    }
    if (Guard && !age) state.guard = damp(state.guard ?? 0,blocked ? 1 : 0,18,time-state.time)
    if (!age) advance(state,unit,time,size)
    const fall = smoothstep(age,0,0.13)
    let base = 1-fall
    if (Attack) {
      // The claw reaches its target at 0.26 s. Anticipate contact without advancing damage.
      const elapsed = ATTACK_COOLDOWN-unit.attack
      const windup = Math.max(0,0.26-Math.max(unit.contactIn ?? Infinity,unit.attack,0.065))
      const t = elapsed < Attack.getClip().duration-0.26 ? 0.26+elapsed : windup
      const weight = base*smoothstep(t,0,0.16)*(1-smoothstep(t,0.49,Attack.getClip().duration))
      sample(Attack,t,weight)
      base -= weight
    } else if (Fire) {
      const elapsed = time-unit.lastShot
      sample(Guard,Guard.getClip().duration,(state.guard ?? 0)*smoothstep(elapsed,0.025,0.16)*base)
      sample(Fire,elapsed+0.012,elapsed < Fire.getClip().duration ? base : 0)
    }
    const move = base*smoothstep(state.speed,0.06,1.3)
    const run = move*runWeight(state.speed)
    const idleTime = time/Idle.getClip().duration + (unit.stepOffset ?? 0)
    sample(Idle,(idleTime%1)*Idle.getClip().duration,base-move)
    sample(Walk,state.step*Walk.getClip().duration,move-run)
    sample(Run,state.step*Run.getClip().duration,run)
    sample(Fall,age,fall)
    mixer.update(0)
    const twist = unit.kind ? 0 : angle(unit.facing-state.yaw)
    const recoil = (unit.hurt ?? 0)*(unit.kind ? 1.46 : 0.46)
    waist.rotation.set(((unit.dash ? 0.26 : 0)-recoil)*(1-fall),twist*(1-fall),0,'YXZ')
    return state.yaw + Math.PI
  }
  return { pose, duration:Fall.getClip().duration }
}

function crowd(scene, model) {
  const source = model.getObjectByProperty('isSkinnedMesh',true)
  const { skeleton, geometry, material } = source
  const mesh = new T.InstancedMesh(geometry,material,160)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.customDepthMaterial = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})

  // One row per actor, four RGBA texels per bone. Shadows sample the same pose.
  const stride = skeleton.boneMatrices.length
  const bones = new T.DataTexture(new Float32Array(stride*mesh.count),stride/4,mesh.count,T.RGBAFormat,T.FloatType)
  for (const pass of [material,mesh.customDepthMaterial]) {
    pass.defines = { ...pass.defines, USE_SKINNING:1 }
    pass.onBeforeCompile = shader => {
      shader.uniforms.boneTexture = { value:bones }
      shader.uniforms.bindMatrix = { value:source.bindMatrix }
      shader.uniforms.bindMatrixInverse = { value:source.bindMatrixInverse }
      shader.vertexShader = shader.vertexShader.replace('#include <skinbase_vertex>',
        'vec4 joints = skinIndex + float(gl_InstanceID * textureSize(boneTexture, 0).x / 4);\n' +
        T.ShaderChunk.skinbase_vertex.replaceAll('skinIndex','joints'))
    }
  }
  scene.add(mesh)
  const { pose } = rig(model)
  const transform = new T.Object3D()
  const pelvis = skeleton.getBoneByName('Hips')
  function draw(unit, time, body) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    const {id,kind,hurt} = unit
    const age = body?.age ?? 0
    const heavy = kind === 'heavy'
    const size = heavy ? 1.22 : 0.9+(id%7)*0.016
    const yaw = pose(unit,time,size,age)
    model.updateMatrixWorld(true)
    skeleton.update()
    bones.image.data.set(skeleton.boneMatrices,mesh.count*stride)
    transform.position.set(unit.x,-smoothstep(age,1.02,1.32)*0.59,unit.z)
    transform.rotation.y = yaw
    transform.scale.set(heavy ? size*1.25 : size,size,size)
    transform.updateMatrix()
    if (body) body.center.setFromMatrixPosition(pelvis.matrixWorld).applyMatrix4(transform.matrix)
    mesh.setMatrixAt(mesh.count,transform.matrix)
    const tint = kind === 'runner' ? runner : faded[id%faded.length]
    mesh.setColorAt(mesh.count++,hurt && age<0.07 ? hit : tint)
  }
  return {mesh,bones,draw}
}

export async function people(scene) {
  const [scout, ...models] = await Promise.all(['Scout','Drifter','Clerk','Brute'].map(loadModel))
  scene.add(scout)
  const heroRig = rig(scout)
  const survivors = sites.flatMap((site,index) => {
    if (!site.rescue) return []
    const actor = clone(scout)
    actor.getObjectByName('Kit').visible = false
    const body = actor.getObjectByProperty('isSkinnedMesh',true)
    body.material = body.material.clone()
    body.material.color.set(0x89ffde)
    actor.animations = scout.animations.filter(clip => !['Fire','Guard'].includes(clip.name))
    actor.scale.setScalar(0.95)
    scene.add(actor)
    return [{ actor, index, pose:rig(actor).pose }]
  })
  const weapon = scout.getObjectByName('Muzzle'), muzzle = new T.Vector3()
  const pelvis = scout.getObjectByName('Hips'), center = new T.Vector3()
  const batches = models.map(model=>crowd(scene,model))
  function infected(unit,time,body) {
    const group = unit.kind === 'heavy' ? 2 : unit.kind === 'runner' || unit.id%3 === 0 ? 1 : 0
    batches[group].draw(unit,time,body)
  }

  function update({hero,enemies,sites},time,fallen,deathAge) {
    for (const { actor,index,pose } of survivors) {
      const site = sites?.[index]
      actor.visible = !!site && !site.delivered && Math.abs(site.person.z-hero.z)<28
      if (!actor.visible) continue
      const {person} = site
      actor.position.set(person.x,0,person.z)
      actor.rotation.y = pose(person,time,0.95)
    }
    scout.position.set(hero.x,0,hero.z)
    scout.rotation.y = heroRig.pose(hero,time,1,deathAge,rifleBlocked(hero,enemies))
    const flash = smoothstep(hero.hurt-deathAge,0.21,0.36)
    for (const part of scout.children) {
      if (part.isMesh) part.material.color.set(0xffffff).lerp(hit,flash)
    }
    weapon.getWorldPosition(muzzle)
    pelvis.getWorldPosition(center)
    for (const {mesh} of batches) mesh.count = 0
    for (const e of enemies) infected(e,time)
    for (const body of fallen) infected(body.unit,time,body)
    for (const {mesh,bones} of batches) {
      if (!mesh.count) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = bones.needsUpdate = true
    }
  }
  return {update,muzzle,center,fallDuration:heroRig.duration}
}
