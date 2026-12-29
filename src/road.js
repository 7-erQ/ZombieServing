import * as T from 'three'
import { DISTANCE, GATE_Z, REACH, WAVES, wrecks, sites } from './game.js'
import { canvasMap, loadModel, model, seeded, solid } from './geometry.js'

async function terrain(scene) {
  const loader = new T.TextureLoader().setPath(import.meta.env.BASE_URL + 'textures/')
  const [asphalt, dirt, sand] = await Promise.all([
    'aerial_asphalt_01_diff_2k', 'dry_ground_rocks_diff_1k', 'gravelly_sand_diff_1k'
  ].map(async name => {
    const texture = await loader.loadAsync(name + '.jpg')
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }))
  const material = new T.MeshStandardMaterial({ map: asphalt, roughness: 0.96 })
  material.onBeforeCompile = shader => {
    shader.uniforms.soil = { value: dirt }
    shader.uniforms.sand = { value: sand }
    shader.fragmentShader = 'uniform sampler2D soil, sand;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `
      vec2 p = vMapUv;
      vec3 tar = texture2D(map,p/18.).rgb;
      vec3 rock = texture2D(soil,p/6.).rgb;
      vec3 grit = texture2D(sand,p/4.2).rgb;
      float blot = texture2D(soil,p/21.).r;
      float grain = texture2D(sand,p/2.1).r;
      float edge = abs(p.x + 0.92);
      float wear = blot * 2.9 + grain * 0.72 + rock.r;
      vec3 soilColor = mix(rock,grit,smoothstep(0.08,0.36,blot)) * vec3(1.22,1.14,1.02);
      vec3 road = tar * vec3(0.99,1.0,0.97) * (0.7 + 1.35 * blot);
      float tracks = abs(abs(edge - 2.25) - 0.9);
      road *= 0.76 + 0.24 * smoothstep(0.07,0.52,tracks);
      float efface = smoothstep(0.025,0.25,tar.r) * smoothstep(0.06,0.34,grain+rock.r*0.38);
      float yellow = 1. - smoothstep(0.065,0.093,abs(edge-0.164)+grain*0.031);
      float white = 1. - smoothstep(0.056,0.091,abs(edge-4.35)+grain*0.038);
      road = mix(road,vec3(0.96,0.55,0.125),yellow*efface*0.94);
      road = mix(road,vec3(0.84,0.77,0.59),white*efface);
      float skid = abs(abs(p.x+1.24+sin(p.y*0.19)*1.65)-0.87);
      float rubber = (1.-smoothstep(0.055,0.152,skid))*smoothstep(0.06,0.61,sin(p.y*0.27+2.3));
      road *= 1. - rubber * (0.64 - grain);
      float shoulder = smoothstep(4.52,5.86,edge + wear * 0.88);
      float drift = smoothstep(0.96,1.8,wear) * smoothstep(0.4,5.1,edge);
      vec3 ground = mix(road,soilColor, max(shoulder,drift*0.79));
      float cracks = texture2D(map,(p.yx + 13.)/8.).r;
      diffuseColor.rgb *= ground * (0.74 + 1.61 * cracks);
      `)
  }
  const g = new T.PlaneGeometry(168, DISTANCE+150).rotateX(-Math.PI/2)
  g.translate(0,0,-DISTANCE/2)
  const { uv, position } = g.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getZ(i))
  const ground = new T.Mesh(g, material)
  ground.receiveShadow = true
  scene.add(ground)
  return { dirt, asphalt }
}

function grass(seed, bush) {
  const rng = seeded(seed)
  const p = [], c = []
  const color = new T.Color()
  for (let i = 0; i < (bush ? 72 : 39); i++) {
    const a = rng()*Math.PI*2
    const x = Math.cos(a), z = Math.sin(a)
    const r = rng()*0.32, height = (0.14+rng()*0.34)*(1.36-2*r)
    const w = 0.006 + rng() * (bush ? 0.052 : 0.016)
    p.push(x*r-z*w,0,z*r+x*w,x*r+z*w,0,z*r-x*w,x*(r*1.5+0.07),height,z*(r*1.5+0.05))
    color.set(bush ? 0x92904c : 0xe7bf71).multiplyScalar(0.56 + rng()*0.67)
    for (const k of [0.26,0.36,1.1]) c.push(color.r*k,color.g*k,color.b*k)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.computeVertexNormals()
  return g
}

function roadside() {
  const m = model()
  const rust = 0x78442a, wood = 0x503221
  for (let i = 0; i < 7; i++) {
    const z = i*2.53
    m.box(0x665344,0,0.416,z,0.136,0.891,0.164)
    m.box(0xd19852,0.095,0.671,z,0.067,0.19,0.121)
  }
  for (const h of [0.509,0.652]) m.box(0xa39477,0.092,h,7.6,0.096,0.146,15.567,0,0,0.21)
  m.cyl(wood, -0.9,3.6,3,0.131,7.28,0.131)
  for (const h of [6.2,6.97]) {
    m.box(wood,-0.9,h,3,2.39,0.128,0.142)
    for (const x of [-1.84,0.04]) {
      m.cyl(rust,x,h+0.116,3,0.071,0.241,0.071)
      m.cyl(0x53635e,x,h+0.212,3,0.104,0.126,0.104)
      if (h < 6.9) continue
      const y = j => h + 0.26 - Math.sin(Math.PI*j/16)*1.139
      for (let i = 0; i < 16; i++) {
        m.rod(0x252321,x,y(i),3+1.75*i,x,y(i+1),3+1.75*(i+1),0.019)
      }
    }
  }
  m.rod(wood,-1.94,6.17,3,-0.9,5.433,3,0.049)
  m.rod(wood,0.14,6.17,3,-0.9,5.433,3,0.049)
  return m.build()
}

function deadTree(rng) {
  const m = model()
  function branch(x,y,z,a,length,radius,depth) {
    const bend = rng() * 5.3
    const dx = x+Math.sin(a)*length*Math.cos(bend)
    const dy = y+Math.cos(a)*length
    const dz = z+Math.sin(a)*length*Math.sin(bend)
    m.rod(0x50402e,x,y,z,dx,dy,dz,radius)
    if (depth > 0) {
      for (let i=0;i<3;i++) branch(dx,dy,dz,(rng()-0.41)*2.36,length*(0.48+rng()*0.3),radius*0.58,depth-1)
    }
  }
  branch(0,-0.1,0,0.21,1.58,0.167,4)
  return m.build()
}

function sign(text, width) {
  const map = canvasMap(1024,320,ctx => {
    const rng = seeded(35)
    ctx.fillStyle = '#245449'
    ctx.fillRect(0,0,1024,320)
    ctx.strokeStyle = ctx.fillStyle = '#f6e7c8'
    ctx.lineWidth = 10
    ctx.strokeRect(17,17,990,286)
    ctx.font = 'bold 163px Bahnschrift, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text,512,219,896)
    for (let i = 0; i < 910; i++) {
      ctx.fillStyle = i%2 ? '#5f351486' : '#2421159f'
      ctx.fillRect(rng()*1024,rng()*320,rng()*13,rng()*7)
    }
  })
  return new T.Mesh(new T.PlaneGeometry(width,width*0.3125),
    new T.MeshStandardMaterial({ map, roughness: 0.89, side: T.DoubleSide }))
}

function shelter(scene, material) {
  const m = model()
  for (const s of [-1,1]) {
    m.box(0x484944,4.46*s,2.1,0,0.26,4.2,0.27)
    m.box(0xffffff,4.46*s,1.4,0,0.27,1.54,0.28)
    for (let i = 0; i < 3; i++) m.box(0xeb6722,4.46*s,1+i*0.46,0,0.28,0.25,0.29)
    for (let i = 0; i < 5; i++) m.box(0x827d71,(5.69+i*2.3)*s,0.7,0,2.254,1.4,0.83)
    m.box(0x65705a,8*s,1.38,-5,4.01,2.77,4.11)
    m.box(0x303f37,8*s,2.84,-5,4.31,0.22,4.46)
    m.box(0x273633,8*s,1.96,-2.92,3.42,0.85,0.12)
    for (const x of [-0.91,0,0.91]) m.box(0x77745b,8*s+x,1.96,-2.83,0.08,0.86,0.092)
    for (let j = 0;j<13;j++) m.box(0x475547,8*s+0.31*j-1.86,2.972,-5,0.039,0.061,4.26)
    m.box(0x162521,4.46*s,3.67,0.24,0.51,0.53,0.22)
    m.cyl(0x6effa6,4.46*s,3.67,0.38,0.164,0.067,0.164,Math.PI/2)
    for (let j=0;j<7;j++) {
      m.box(0x373732,s*(4.56+j*1.52),1.92,0,0.045,1.13,0.047)
      if (j<6) for (let h=0;h<3;h++) m.box(0x383732,s*(5.32+j*1.52),1.68+h*0.33,0,1.52,0.025,0.025)
    }
  }
  const gate = solid(m.build(), material)
  const board = sign('SHELTER   07',6.5)
  const beam = model()
  beam.box(0x34352f,0,4.27,0,9.36,0.34,0.36)
  const bar = solid(beam.build(), material.clone())
  bar.material.transparent = board.material.transparent = true
  bar.material.depthWrite = board.material.depthWrite = false
  board.renderOrder = 1
  board.position.set(0,4.33,0.21)
  gate.add(bar,board)
  gate.position.z = GATE_Z
  scene.add(gate)
  return z => {
    const opacity = T.MathUtils.smoothstep(z-GATE_Z,0.1,3.3)
    bar.material.opacity = board.material.opacity = opacity
    bar.visible = board.visible = opacity > 0
  }
}

function checkpoint() {
  const m = model()
  for (let i=0;i<3;i++) {
    const z = i*2.68
    m.box(0x857965,0,0.169,z,0.79,0.338,2.61)
    m.box(0xb6a78b,0,0.55,z,0.498,0.63,2.61)
    m.box(0xd59832,0,0.75,z,0.513,0.386,2.61)
    for (let j = 0;j<6;j++) m.box(0x24201e,0,0.75,z+j*0.422-1.05,0.523,0.394,0.167,0.43)
  }
  for (const z of [-1.99,6.9,7.67]) {
    m.cyl(0x912e19,0,0.45,z,0.31,0.91,0.31)
    m.cyl(0xcdaf86,0,0.45,z,0.313,0.26,0.313)
    for (let j=0;j<4;j++) m.cyl(0x43352b,0,0.02+j*0.292,z,0.327,0.029,0.327)
    m.cyl(0x6a412a,-0.16,0.929,z,0.064,0.043,0.064)
  }
  return m.build()
}

function outpost(rescue) {
  const m = model()
  const iron = 0x373b36, linen = 0xe8d9b2, paint = rescue ? 0x257c78 : 0xc27324
  for (const x of [-1.97,1.97]) {
    for (const z of [-0.92,0.92]) m.rod(iron,x,0,z,x,2.16,z,0.055)
    m.rod(iron,x,1.53,0.92,x,2.16,0.25,0.037)
  }
  if (rescue) {
    // An open-front field tent with a two-piece flysheet.
    m.box(0x343b32,0,0.98,-0.91,3.94,1.96,0.08)
    for (const s of [-1,1]) {
      m.box(0x44635c,s*1.95,0.92,0,0.07,1.84,1.93)
      m.box(paint,s*0.99,2.26,0,2.25,0.085,2.38,0,0,-s*0.36)
      m.box(0x4a7267,s*1.49,0.94,0.89,0.92,1.9,0.08)
      m.rod(linen,0,2.67,1.15,s*2.03,1.92,1.15,0.052)
      for (const z of [-0.92,0.92]) m.rod(iron,0,2.68,z,s*2.07,1.9,z,0.035)
    }
    m.box(linen,1,2.32,0,1.24,0.04,1.15,0,0,-0.36)
    for (const v of [true,false]) m.box(0xbc3824,1,2.36,0,v?0.29:0.88,0.03,v?0.88:0.29,0,0,-0.36)
    m.box(0x70674e,0,0.27,0.19,1.83,0.24,0.81)
    m.box(linen,-0.62,0.44,0.2,0.4,0.13,0.71)
  } else {
    m.box(0x5f4732,0,0.24,0,4.28,0.46,2.08)
    for (let i=0;i<14;i++) {
      m.box(i%2 ? 0x7c3d21 : 0x974e25,i*0.288-1.87,1.16,-0.79,0.29,1.65,0.11)
      m.box(i%2 ? 0x555950 : 0x6c6e5c,i*0.31-2.01,2.21,-0.28,0.313,0.08,1.72,0.12)
    }
    m.box(paint,0,2.16,0.58,4.38,0.21,0.1)
    for (const x of [-1.59,-0.84]) {
      m.cyl(0xa94528,x,1,0.57,0.34,1.06,0.34)
      for (const h of [0.53,0.79,1.19,1.49]) m.cyl(h===1.19?linen:iron,x,h,0.57,0.36,h===1.19?0.18:0.047,0.36)
    }
    for (let i=0;i<3;i++) {
      const x = i===0 ? 1.35 : 0.23, y = i===2 ? 1.47 : 0.81
      m.box(i===1 ? 0x656449 : paint,x,y,0.36,1.04,0.63,1.01)
      for (const s of [-1,1]) m.box(iron,x+s*0.34,y,0.36,0.069,0.668,1.05)
      m.box(linen,x,y+0.07,0.88,0.24,0.14,0.02)
    }
  }
  m.rod(iron,-1.96,2,0.9,-1.96,3.53,0.9,0.035)
  m.box(paint,-1.45,3.15,0.9,1.01,0.64,0.04)
  m.box(linen,-1.47,3.15,0.9,0.46,0.12,0.06)
  if (rescue) m.box(linen,-1.47,3.15,0.9,0.12,0.46,0.06)
  return m.build()
}

export async function road(scene, paint, soft) {
  const [pickup, van, wagon, { dirt, asphalt }] = await Promise.all([
    loadModel('Pickup'), loadModel('Van'), loadModel('Wagon'), terrain(scene)
  ])
  const junk = [pickup, van, wagon, pickup].map(model => model.children[0])
  const rng = seeded(407), dummy = new T.Object3D()
  const fence = roadside(), tree = deadTree(rng), barrier = checkpoint()
  const tent = outpost(true), depot = outpost(false)
  const weeds = grass(75,false), shrub = grass(46,true)
  const dry = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide })
  const rock = new T.IcosahedronGeometry(1,1)
  const surface = new T.MeshStandardMaterial({ map:dirt, roughness:0.98, color:0xc5b4a2 })
  const vertex = new T.Vector3()
  const { position } = rock.attributes
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position,i)
    const k = 0.94 + 0.14*Math.sin(vertex.x*13 + vertex.y*7 + vertex.z*11)
    position.setXYZ(i,vertex.x*k,vertex.y*k*0.65,vertex.z*k)
  }
  rock.computeVertexNormals()
  const fireSites = []
  const contact = new T.MeshBasicMaterial({ color:0x24150e,map:soft,transparent:true,
    depthWrite:false,opacity:0.86 })
  const patch = new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const chunks = []
  for (let start = -42; start <= DISTANCE + 40; start += 28) {
    const chunk = new T.Group()
    const batches = new Map()
    function add(g,x,y,z,sx,sy,sz,yaw,material=paint) {
      if (!batches.has(g)) batches.set(g,{ material, matrices:[] })
      dummy.position.set(x,y,z)
      dummy.rotation.set(0,yaw,0)
      dummy.scale.set(sx,sy,sz)
      dummy.updateMatrix()
      batches.get(g).matrices.push(dummy.matrix.clone())
    }
    for (const d of WAVES) {
      if (d<start || d>=start+28) continue
      for (const side of [-1,1]) add(barrier,side*8.13,0,-d-5,1,1,1,0)
    }
    for (const {shelter:{x,z},rescue} of sites) {
      if (-z<start || -z>=start+28) continue
      add(rescue?tent:depot,x,0,z,1,1,1,0)
      add(patch,x,0.023,z,7.8,4.6,1,0,contact)
    }
    for (const side of [-1,1]) {
      const access = z => sites.some(s=>s.x*side>0 && Math.abs(s.z-z)<3)
      const rail = -start-(side<0?10:1)
      if ((side < 0 || start%3 === 0) && !sites.some(s=>s.x*side>0 && Math.abs(s.z-(rail-side*7.6))<10)) {
        add(fence,side*8.9,0,rail,1,1,1,side<0?0:Math.PI)
      }
      for (let i = 0; i < 10; i++) {
        const x = side*(10.5 + rng()*28), z = -start-rng()*28
        if (Math.abs(x)<24 && (access(z) || access(z+3))) continue
        const k = 0.48+rng()*0.91
        add(tree,x,0,z,k,k,k,rng()*6.28)
        add(rock,x+side*1.2,-0.23,z,0.6+rng()*1.1,0.56+rng()*1.2,0.61+rng()*1.37,rng()*6.28,surface)
      }
      for (let i = 0; i < 425; i++) {
        const x = side*(4.9+rng()**1.65*32)-0.92
        const z = -start-rng()*28, size = 0.32+rng()**2*1.38
        if (Math.abs(x)>10 && Math.abs(x)<22 && access(z)) continue
        const isBush = i%7 === 0
        add(isBush ? shrub : weeds,x,0,z,size,size,size,rng()*6.28,dry)
        if (isBush) add(patch,x,0.008,z,1.39*size,1,1.39*size,0,contact)
      }
      for (let i=0; i<175; i++) {
        const isSmall = i>14
        const x = side*((isSmall ? 2.68 : 6.73)+rng()*28)-0.92
        const z = -start-rng()*28
        const k = (0.17+rng()**2)*(isSmall ? 0.119 : 0.52)
        const yaw = rng()*6.28
        if (isSmall || Math.abs(x)>22 || !access(z)) add(rock,x,0,z,k,k,k*1.5,yaw,surface)
      }
      for (let i=0;i<13;i++) {
        const size = 0.7+rng()*2.1
        add(rock,side*(REACH+3+rng()*4),-0.35,-start-rng()*28,size,size*1.7,size*1.6,rng()*6,surface)
      }
    }
    for (const {x,z,yaw,variant} of wrecks) {
      if (-z < start || -z >= start+28) continue
      const { geometry, material } = junk[variant]
      add(geometry,x,0,z,1,1,1,variant === 3 ? yaw + Math.PI : yaw,material)
      add(patch,x,0.018,z,4.5,1,7,yaw,contact)
      if (variant === 1) {
        fireSites.push(new T.Vector3(x-Math.sin(yaw)*1.51,0.97,z-Math.cos(yaw)*1.51))
      }
    }
    for (const [g,{material,matrices}] of batches) {
      const mesh = new T.InstancedMesh(g,material,matrices.length)
      mesh.receiveShadow = material !== contact
      mesh.castShadow = material !== contact && material !== dry
      matrices.forEach((mat,i) => mesh.setMatrixAt(i,mat))
      chunk.add(mesh)
    }
    scene.add(chunk)
    chunks.push({chunk, center: -start-14})
  }

  const board = sign('07   ➜',3.48)
  board.position.set(6.21,2.62,-3.2)
  board.rotation.y = -2.27
  const posts = model()
  for (const s of [-1,1]) posts.box(0x524b3c,s, -1.31,-0.063,0.086,2.64,0.08)
  board.add(solid(posts.build(),paint))
  scene.add(board)
  const updateGate = shelter(scene,paint)
  return {
    fireSites, asphalt,
    update(z,playerZ) {
      updateGate(z)
      for (const {chunk,center} of chunks) chunk.visible = Math.min(Math.abs(center-z),Math.abs(center-playerZ)) < 41
    }
  }
}
