import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader().setPath(import.meta.env.BASE_URL + 'models/')

export async function loadModel(name) {
  // Pages can cache the previous workshop without the support meshes for ten minutes.
  const file = name === 'Workshop' ? 'Workshop.glb?v=2' : name + '.glb'
  const { scene, animations } = await loader.loadAsync(file)
  scene.animations = animations
  scene.traverse(part => {
    if (!part.isMesh) return
    part.castShadow = part.receiveShadow = true
    if (part.material.map) part.material.map.anisotropy = 4
  })
  return scene
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const cube = new T.BoxGeometry()
const drum = new T.CylinderGeometry(1, 1, 1, 14)
const pole = new T.CylinderGeometry(1, 1, 1, 6)
const up = new T.Vector3(0, 1, 0)
const position = new T.Vector3(), normal = new T.Vector3(), tint = new T.Color()
const matrix = new T.Matrix4(), normals = new T.Matrix3(), rotation = new T.Quaternion()
const scale = new T.Vector3(), euler = new T.Euler()

// Bake each rigid assembly once so its individual panels and bolts share a draw call.
export function model() {
  const positions = [], colors = [], ns = [], uv = [], indices = []
  function part(shape, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    if (rx instanceof T.Quaternion) rotation.copy(rx)
    else rotation.setFromEuler(euler.set(rx, ry, rz, 'YXZ'))
    matrix.compose(position.set(x, y, z), rotation, scale.set(sx, sy, sz))
    normals.getNormalMatrix(matrix)
    tint.set(color)
    const start = positions.length / 3
    const source = shape.attributes
    for (let i = 0; i < source.position.count; i++) {
      position.fromBufferAttribute(source.position, i).applyMatrix4(matrix)
      normal.fromBufferAttribute(source.normal, i).applyNormalMatrix(normals)
      positions.push(position.x, position.y, position.z)
      ns.push(normal.x, normal.y, normal.z)
      const shade = 0.91 + 0.09 * source.position.getY(i)
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
      uv.push(position.x + position.z * 0.49, position.y + position.z * 0.83)
    }
    const count = shape.index?.count ?? source.position.count
    for (let i = 0; i < count; i++) indices.push(start + (shape.index ? shape.index.getX(i) : i))
  }
  function rod(color, ax, ay, az, bx, by, bz, radius) {
    const dir = position.set(bx - ax, by - ay, bz - az)
    const len = dir.length()
    rotation.setFromUnitVectors(up, dir.normalize())
    part(pole, color, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, radius, len, radius, rotation)
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(ns, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    return g
  }
  return {
    box: part.bind(null, cube), cyl: part.bind(null, drum), rod, build
  }
}

export function paintedMetal() {
  const rng = seeded(490), size = 256
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < data.length; i += 4) {
    const n = rng() ** 4
    const v = 253 - n * 118
    data.set([v + 2, v - n * 22, v - n * 31, 255], i)
  }
  const patina = new T.DataTexture(data, size, size)
  patina.wrapS = patina.wrapT = T.RepeatWrapping
  patina.generateMipmaps = true
  patina.minFilter = T.LinearMipmapLinearFilter
  patina.magFilter = T.LinearFilter
  patina.needsUpdate = true
  return new T.MeshStandardMaterial({ vertexColors: true, map: patina, roughness: 0.79, metalness: 0.14 })
}

export function solid(geometry, material) {
  const mesh = new T.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export function canvasMap(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function radialMap() {
  return canvasMap(128, 128, ctx => {
    const gradient = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
    gradient.addColorStop(0, '#fff')
    gradient.addColorStop(0.28, '#ffffff92')
    gradient.addColorStop(0.65, '#ffffff35')
    gradient.addColorStop(1, '#ffffff00')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
}
