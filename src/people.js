import * as T from 'three'
import { loadModel } from './geometry.js'

const hit = new T.Color(0xff5331)
const faded = [0xffffff,0xb3b8b7,0xe7bf91,0xb0a096,0xb5c2cc].map(c => new T.Color(c))
const runner = new T.Color(0xf4744c)

// Each GLB stores a full stride as relative poses. Interpolate the two nearest poses.
function stride(mesh, phase, amount = 1) {
  const weights = mesh.morphTargetInfluences
  const frame = phase * weights.length / (2*Math.PI)
  const index = Math.floor(frame), t = frame - index
  weights.fill(0)
  weights[index % weights.length] = amount*(1-t)
  weights[(index+1) % weights.length] = amount*t
}

export async function people(scene) {
  const [scout, ...models] = await Promise.all(['Scout','Drifter','Clerk','Brute'].map(loadModel))
  scene.add(scout)
  const batches = models.map(model => {
    const source = model.children[0]
    const mesh = new T.InstancedMesh(source.geometry,source.material,160)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    // Allocate pose storage at full capacity before reducing the visible count.
    mesh.setMorphAt(0,source)
    scene.add(mesh)
    return { source, mesh }
  })
  const pose = new T.Object3D()
  function infected(unit, age = 0) {
    const { id, kind, walk, facing, hurt } = unit
    const heavy = kind === 'heavy', fast = kind === 'runner'
    const { source, mesh } = batches[heavy ? 2 : fast || id % 3 === 0 ? 1 : 0]
    const size = (heavy ? 1.22 : 0.9 + (id%7)*0.016) * Math.min(1,(1.32-age)*3.5)
    const fall = Math.min(1,age*2.8)
    const travel = Math.sin(fall*Math.PI/2)
    const attack = Math.max(0,(unit.attack-0.76)*1.3)
    const lean = (fast ? 0.23 : 0.035*(id%4)) + attack - hurt
    pose.position.set(unit.x+Math.sin(facing)*travel, (0.92-0.72*fall*fall)*size,
      unit.z+Math.cos(facing)*travel)
    pose.rotation.set(lean*(1-fall)-fall*1.73,facing+Math.PI,0,'YXZ')
    pose.scale.set(heavy ? size*1.25 : size, size, size)
    pose.updateMatrix()
    stride(source, walk*(fast ? 1.03 : 1.68))
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setMorphAt(mesh.count,source)
    mesh.setColorAt(mesh.count++, hurt && age < 0.07 ? hit : fast ? runner : faded[id%faded.length])
  }

  let lastWalk = 0, lastMove = -1
  return (hero, enemies, time, fallen) => {
    if (hero.walk !== lastWalk) lastMove = time
    lastWalk = hero.walk
    const amount = T.MathUtils.clamp((lastMove-time+0.15)*10,0,1)
    scout.position.set(hero.x,0.92,hero.z)
    scout.rotation.set((hero.dash ? 0.61 : 0.06) - hero.hurt + Math.sin(time*3)*0.013,
      hero.facing+Math.PI,0,'YXZ')
    for (const part of scout.children) {
      stride(part,hero.walk,amount)
      part.material.color.set(hero.hurt ? hit : 0xffffff)
    }

    for (const {mesh} of batches) mesh.count = 0
    for (const e of enemies) infected(e)
    for (const e of fallen) infected(e.unit,e.age)
    for (const {mesh} of batches) {
      if (!mesh.count) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = mesh.morphTexture.needsUpdate = true
    }
  }
}
