import * as T from 'three'
import { canvasMap, seeded } from './geometry.js'

function floorMarkings() {
  const rand = seeded(27)
  return canvasMap(1024,1024,ctx => {
    ctx.translate(512,512)
    function circle(r,w,color,dashes = []) {
      ctx.strokeStyle = color
      ctx.lineWidth = w
      ctx.setLineDash(dashes)
      ctx.beginPath()
      ctx.arc(0,0,r,0,Math.PI*2)
      ctx.stroke()
    }
    circle(387,26,'#141a1b')
    circle(386,19,'#f7b12c',[41,22])
    circle(351,4,'#ffe7a3')
    for (const x of [-464,464]) {
      ctx.fillStyle = '#deb764'
      ctx.fillRect(x,-512,7,1024)
    }
    for (let i=0; i<22000; i++) ctx.clearRect(rand()*1024-512,rand()*1024-512,rand()*8,rand()*4)
  })
}

export function garage(bay, camera, sky, asphalt, soft) {
  const room = new T.Scene()
  room.background = new T.Color(0x1b2224)
  room.environment = sky
  room.environmentIntensity = 0.68
  room.add(bay, new T.HemisphereLight(0xddebff,0x9d8375,0.59))
  const key = new T.DirectionalLight(0xffe1bb,3.1)
  key.position.set(4,8,-4)
  key.castShadow = true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{ left:-5,right:5,bottom:-5,top:5,near:0.5,far:22 })
  key.shadow.normalBias = 0.015
  key.shadow.bias = -0.0004
  const rim = new T.DirectionalLight(0x8bcbff,2.65)
  rim.position.set(-5,3,3)
  const lamp = new T.PointLight(0xff9927,24,7)
  lamp.position.set(3.8,2.6,3.21)
  room.add(key,rim,lamp)

  const ground = new T.PlaneGeometry(56,56).rotateX(-Math.PI/2)
  const uv = ground.attributes.uv
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*4,uv.getY(i)*4)
  const floor = new T.Mesh(ground, new T.MeshStandardMaterial({ map:asphalt, color:0x8b8b89, roughness:0.7 }))
  floor.receiveShadow = true
  room.add(floor)
  const paint = new T.Mesh(new T.PlaneGeometry(8.12,8.12).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({ map:floorMarkings(), transparent:true, opacity:0.64, depthWrite:false }))
  paint.position.y = 0.004
  paint.receiveShadow = true
  room.add(paint)
  const shadow = new T.Mesh(new T.PlaneGeometry(4.59,7.62).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({ map:soft, color:0x0a0807, transparent:true, depthWrite:false }))
  shadow.position.y = 0.012
  room.add(shadow)

  // Frame the truck inside the available preview area, including stacked phone layouts.
  const center = new T.Vector3(0,1.39,0)
  function fit(stage) {
    const { x,y,width,height } = stage.getBoundingClientRect()
    const scale = Math.min(width/6.84,height/5.28)
    camera.focus = innerHeight / (2 * scale * Math.tan(T.MathUtils.degToRad(camera.fov/2)))
    camera.setViewOffset(innerWidth,innerHeight,(innerWidth-width)/2-x,(innerHeight-height)/2-y,innerWidth,innerHeight)
    camera.position.set(0,0.4,-1).setLength(camera.focus).add(center)
    camera.lookAt(center)
  }
  return { room, camera, fit, shadow }
}
