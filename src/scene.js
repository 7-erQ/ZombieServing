import * as T from 'three'
import { RADIUS, sites } from './game.js'
import { loadModel, model, solid, paintedMetal, radialMap } from './geometry.js'
import { makeTruck } from './truck.js'
import { garage } from './garage.js'
import { escortCamera } from './camera.js'
import { road } from './road.js'
import { people } from './people.js'
import { effects } from './effects.js'

function lens(renderer,view) {
  const target = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, samples:2, depthTexture:new T.DepthTexture(1,1)
  })
  const camera = new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms = {
    frame:{value:target.texture}, depthMap:{value:target.depthTexture},
    pixel:{value:new T.Vector2()}, menu:{value:1}, focus:{value:0},
    divider:{value:new T.Vector4(0,0,0,0)}, warning:{value:0}
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D frame, depthMap;
      uniform vec2 pixel;
      uniform float menu, focus, warning;
      uniform vec4 divider;
      varying vec2 coord;
      float depth(vec2 uv) {
        return ${(view.near*view.far).toFixed(2)} / (${view.far.toFixed(2)} - ${(view.far-view.near).toFixed(2)} * texture2D(depthMap,uv).x);
      }
      // Opposite samples cancel the road's slope, leaving creases and contact shadows.
      float contact(float grain) {
        float z = depth(coord);
        float occlusion = 0.;
        vec2 v = vec2(cos(grain*3.14),sin(grain*3.14));
        for (int i = 0; i < 6; ++i) {
          v = mat2(-0.7374,0.6755,-0.6755,-0.7374)*v;
          float r = 0.05 + 0.079*float(i);
          vec2 off = v*r*${(0.5/Math.tan(T.MathUtils.degToRad(view.fov/2))).toFixed(4)}/z*vec2(pixel.x/pixel.y,1.);
          vec2 d = z-vec2(depth(coord-off),depth(coord+off));
          vec2 horizon = d / sqrt(d*d+r*r) * (1.-smoothstep(0.62,2.3,abs(d)));
          occlusion += max(0.,horizon.x+horizon.y-0.085);
        }
        return 1.-min(0.60,occlusion*0.158);
      }
      void main() {
        vec2 p = coord-0.5;
        float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711,0.005837))));
        float seam = dot(p,divider.xy)+divider.z;
        float blur = smoothstep(mix(0.23,0.108,menu),0.52,abs(p.y-p.x*0.042)*(1.-0.32*divider.w));
        if (focus > 0.) blur = smoothstep(2.8,6.4,depth(coord)-focus);
        float radius = blur * mix(0.0078,0.011,menu);
        vec3 col = texture2D(frame,coord).rgb;
        if (blur > 0.017) {
          vec2 angle = vec2(0.,1.);
          for (int i=1;i<=16;i++) {
            angle = mat2(-0.7374,0.6755,-0.6755,-0.7374)*angle;
            vec2 off = angle*sqrt(float(i)*0.0625)*radius*vec2(pixel.x/pixel.y,1.);
            col += texture2D(frame,coord+off).rgb;
          }
          col /= 17.;
        }
        if (blur < 0.82) col *= mix(contact(grain),1.,smoothstep(0.,0.82,blur));
        col = max(vec3(0.),col*1.065-0.009);
        col = (col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
        float luma = dot(col,vec3(0.21,0.72,0.07));
        col = mix(vec3(luma),col,0.79);
        col += vec3(0.003,0.012,0.017) * pow(1.-luma,3.);
        col *= 1. - dot(p,p) * 0.82;
        col += vec3(0.127,0.077,0.033)*smoothstep(0.06,0.61,p.y-p.x*0.33);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grain-0.5)*0.019;
        if (divider.w > 0.) {
          float d = seam / length(divider.xy*pixel);
          vec3 ink = mix(vec3(1.,0.83,0.49),vec3(1.,0.25,0.09),warning);
          vec3 stripe = mix(ink,vec3(0.064,0.057,0.042),smoothstep(0.55,1.7,abs(d)));
          gl_FragColor.rgb = mix(gl_FragColor.rgb,stripe,divider.w*(1.-smoothstep(2.,3.,abs(d))));
          if (d < 0.) gl_FragColor.r += warning*0.42*exp(d*0.021)*divider.w;
        }
      }`
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2,2),shader)
  const clip = new T.Plane()
  const { value:line } = uniforms.divider
  return {
    resize(w,h) {
      target.setSize(w,h)
      uniforms.pixel.value.set(1/w,1/h)
    },
    draw(scene,view,menu,focus = 0,escort,hurt = 0) {
      uniforms.menu.value = menu ? 1 : 0
      uniforms.focus.value = focus
      uniforms.warning.value = Math.min(1,hurt*4)
      if (escort) line.copy(escort.line)
      else line.set(0,0,0,0)
      renderer.setRenderTarget(target)
      // Keep one clip plane on the road, including the menu. Changing the
      // plane count recompiles all scene materials on the first split.
      clip.setComponents(0,1,0,100)
      renderer.clippingPlanes.push(clip)
      if (line.w > 0) {
        // Project the same screen cut through each eye. Share the color/depth
        // buffers, shadow map and post-process pass, even for a diagonal cut.
        const p = view.projectionMatrix.elements
        clip.normal.set(line.x*p[0],line.y*p[5],-2*line.z).normalize().applyQuaternion(view.quaternion)
        clip.constant = -clip.normal.dot(view.position)
        renderer.render(scene,view)
        clip.normal.negate()
        clip.constant = -clip.normal.dot(escort.second.position)
        renderer.autoClear = renderer.shadowMap.autoUpdate = false
        renderer.render(scene,escort.second)
        renderer.autoClear = renderer.shadowMap.autoUpdate = true
      } else renderer.render(scene,view)
      renderer.clippingPlanes.pop()
      renderer.setRenderTarget(null)
      renderer.render(quad,camera)
    }
  }
}

function markers(scene,paint) {
  function ring(radius, width, color, opacity) {
    const mesh = new T.Mesh(new T.RingGeometry(radius-width,radius,128),new T.MeshBasicMaterial({
      transparent:true,color,opacity,depthWrite:false
    }))
    mesh.rotation.x = -Math.PI/2
    scene.add(mesh)
    return mesh
  }
  const orbit = ring(RADIUS,0.034,0xffdb83,0.63)
  const glow = ring(RADIUS,0.16,0xffd675,0.12)
  const player = ring(0.55,0.063,0x88f8ff,0.95)
  const crate = model()
  crate.box(0xe89922,0,0.25,0,0.86,0.48,0.57)
  crate.box(0x343832,0,0.37,0,0.905,0.055,0.61)
  for (const s of [-1,1]) crate.box(0x41443c,s*0.31,0.25,0,0.065,0.51,0.6)
  crate.box(0x262720,0,0.54,0,0.29,0.085,0.1)
  const caseMesh = crate.build()
  const stops = sites.map(({x,rescue}) => {
    const color = rescue ? 0x62ffca : 0xffc147
    const zone = ring(1,0.036,color,0.85)
    const fill = ring(1,1,color,0.12)
    const progress = ring(1,0.095,0xfff7d0,1)
    zone.position.set(x,0.052,0)
    fill.position.set(x,0.04,0)
    progress.position.set(x,0.068,0)
    const item = rescue ? ring(0.5,0.076,color,0.96) : solid(caseMesh,paint)
    item.position.set(x,0.04,0)
    if (!rescue) scene.add(item)
    return { zone,fill,progress,item }
  })
  return (game,menu,time) => {
    for (const mesh of [orbit,glow,player]) mesh.visible = !menu
    const { hero,truck,moving } = game
    player.position.set(hero.x,0.048,hero.z)
    orbit.position.set(0,0.039,truck.z)
    glow.position.copy(orbit.position)
    orbit.material.color.set(moving ? 0xffda79 : 0xff8736)
    orbit.material.opacity = moving ? 0.52 : 0.74+Math.sin(time*8)*0.24
    stops.forEach(({zone,fill,progress,item},i) => {
      const site = game.sites?.[i]
      const open = !!site && site.progress < 1
      if (open) {
        for (const ring of [zone,fill,progress]) {
          ring.position.z = site.z
          ring.scale.setScalar(game.searchRadius)
        }
        item.position.z = site.z-0.75
      }
      zone.visible = fill.visible = open
      fill.material.opacity = 0.13 + 0.05*Math.sin(time*4)
      progress.visible = open && site.progress > 0
      if (progress.visible) progress.geometry.setDrawRange(0,Math.floor(site.progress*128)*6)
      item.visible = open || (!!site?.person && !site.delivered)
      if (site?.person) item.position.set(site.person.x,0.048,site.person.z)
    })
  }
}

function titleCast() {
  const hero = { x:-2.35, z:-1.18, lastShot:-1, facing:-0.35, hurt:0 }
  const enemies = [
    [-4.7,2.6],[-4.9,4.09],[-1.2,5.1],[0.1,6.7],[0.8,5.71],[3.4,3.5],
    [-3.1,7.1],[1.76,8.53],[2.87,7.83],[3.61,8.55],[-1.3,9],[-2,11.8],
    [4.3,-2.7],[5.5,-2.1],[3.2,-4.1],[2.7,-5.2],[-3.7,-5.4],[-1.3,-6.8],
    [-0.3,-7.6],[1.2,-6.1],[-3.23,4.28],[-2.2,6.5],[-5.4,7.4]
  ].map(([x,z],i) => ({ x,z, id:i+1, facing:Math.atan2(x,z), stepOffset:i*0.413%1, hurt:0,
    attack:0, kind:i%7===4 ? 'runner' : 'walker' }))
  return { hero, truck:{ z:0 }, enemies }
}

export async function createScene(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference:'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(25,1,0.5,120)
  renderer.setClearColor(0xeec797)
  scene.fog = new T.FogExp2(0xe2b986,0.009)
  const sun = new T.DirectionalLight(0xffdfbf,3.89)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{ left:-20,right:20,bottom:-20,top:20,near:1,far:82 })
  sun.shadow.normalBias = 0.029
  sun.shadow.bias = -0.00028
  sun.shadow.radius = 2.1
  scene.add(sun, sun.target, new T.HemisphereLight(0xc9deff,0xc7a079,0.53))
  const paint = paintedMetal(), soft = radialMap()
  const [terrain, vehicle, fittings, cast, sky] = await Promise.all([
    road(scene,paint,soft), loadModel('Convoy'), loadModel('Workshop'), people(scene),
    new T.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'textures/daylight.jpg')
  ])
  sky.colorSpace = T.SRGBColorSpace
  sky.mapping = T.EquirectangularReflectionMapping
  scene.environment = sky
  scene.environmentIntensity = 1.22
  const truck = makeTruck(vehicle,soft,fittings)
  scene.add(vehicle)
  const fx = effects(scene,soft,terrain.fireSites,truck.muzzle)
  const mark = markers(scene,paint), post = lens(renderer,camera), intro = titleCast()
  const escort = escortCamera(camera)
  const center = new T.Vector3()
  let resized = true
  function resize() {
    resized = true
    const w = canvas.clientWidth, h = canvas.clientHeight
    const ratio = Math.min(window.devicePixelRatio,1.6,Math.sqrt(2600000/(w*h)))
    const width = Math.round(w*ratio), height = Math.round(h*ratio)
    renderer.setSize(width,height,false)
    post.resize(width,height)
    camera.aspect = w/h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)

  let shop
  function preview(stage,yaw,time) {
    shop ??= garage(fittings.getObjectByName('Bay'), camera.clone(), sky, terrain.asphalt, soft)
    if (resized || vehicle.parent !== shop.room) {
      shop.fit(stage)
      shop.room.add(vehicle)
      resized = false
    }
    truck.update(intro.truck,time,true,yaw)
    shop.shadow.rotation.y = yaw
    post.draw(shop.room,shop.camera,false,shop.camera.focus)
  }

  function render(run, time, dt, deathAge = 0) {
    if (run && run.phase !== 'playing' && !dt && !resized) return
    if (vehicle.parent !== scene) scene.add(vehicle)
    resized = false
    const menu = !run, game = run ?? intro
    const z = game.truck.z
    if (menu) {
      const portrait = camera.aspect < 1
      const yaw = 0.747 + 0.035*Math.sin(time*0.19)
      const r = 19.7 * Math.max(1,Math.min(1.51,1.4/camera.aspect))
      const side = portrait ? 0 : r*camera.aspect*0.084
      center.set(Math.cos(yaw)*side,portrait ? -1.13 : 0.81,-Math.sin(yaw)*side)
      camera.position.set(-Math.sin(yaw)*r, r*0.734,-Math.cos(yaw)*r).add(center)
      camera.lookAt(center)
    } else escort.frame(game.hero,game.truck)
    const shift = menu ? 0 : escort.line.w*0.5
    sun.target.position.set(game.hero.x*shift,0,z+(game.hero.z-z)*shift)
    sun.position.set(menu ? -17 : 21,20,menu?11:-14).add(sun.target.position)
    sun.shadow.camera.zoom = 1-shift*0.5
    sun.shadow.camera.updateProjectionMatrix()
    scene.fog.density = menu ? 0.0066 : 0.0031
    terrain.update(z,game.hero.z)
    truck.update(game.truck,time,menu)
    mark(game,menu,time)
    cast.update(game,game.time ?? time,fx.fallen,deathAge)
    fx.update(game,time,dt,camera,menu,cast)
    post.draw(scene,camera,menu,0,run && escort,game.truck.hurt)
  }
  const point = new T.Vector3()
  function project(site) {
    return point.set(site.x,site.rescue ? 4.05 : 2.8,site.z).project(camera)
  }
  return { render, project, preview, equip:truck.equip, event:fx.event, reset:fx.reset, fallDuration:cast.fallDuration }
}
