export const SEGMENT = 270
export const RADIUS = 5
export const REACH = 30
export const frameHealth = (level=0) => 160 + 20*level
export const repairAmount = (level=0) => 65 + 20*level
export const searchRadius = (level=0) => (21 + 3*level)/10
export const searchTime = (level=0) => (80 - 15*level)/100
export const sites = [
  [17,0.85], [-16,-15,true], [18,-42], [-19,-55,true],
  [-17,-97], [17,-115,true], [19,-167], [-17,-185,true],
  [-17,-236], [18,-246,true]
].map(([x,z,rescue = false]) => ({ x,z,rescue, shelter:{ x, z:z-3.75, cos:0, sin:1 } }))
export const DASH_COOLDOWN = 3
export const ATTACK_COOLDOWN = 1
export const WAVES = [65, 140, 220]
export const STEP = 1 / 60
export const turret = { name:'自动机枪', icon:'turret', range:6, rate:4, damage:8 }
export const turretDamage = level => turret.damage + 4*(level-1)
export const pulseDamage = level => 20 + 20*level
export const pulsePeriod = level => 6 - level
export const armorFactor = level => 0.75**level

// Project a landmark onto the nearest copy of the road without teleporting actors.
export const roadZ = (z,anchor) => z + Math.round((anchor-z)/SEGMENT)*SEGMENT
export const waveDistance = index => Math.floor(index/WAVES.length)*SEGMENT + WAVES[index%WAVES.length]

// Hand-placed wrecks share the same position and heading for rendering and collision.
export const wrecks = [
  [-7.25,10.9,-0.83,0], [5.26,5.7,0.81,1], [-6.59,-6.8,0.52,2],
  [5.7,-24,-0.64,3], [-6.95,-38,0.91,0], [-7.3,-44,0.22,1],
  [6.1,-58,0.46,2], [-6.91,-75,-1.03,3], [5.68,-77,-0.56,3],
  [6.1,-99,1.2,1], [-6.97,-113,-0.17,0], [5.61,-128,0.31,2],
  [-6.99,-149,0.61,1], [5.97,-152,-0.48,0], [6.62,-158,0.13,3],
  [-7.01,-174,-1.38,2], [5.28,-190,-0.67,3], [-6.56,-200,0.34,0],
  [5.87,-211,-1.17,1], [-6.71,-228,-0.57,3], [5.65,-232,0.78,2],
  [-6.87,-246,0.13,2], [5.34,-255,0.65,1]
].map(([x,z,yaw,variant]) => ({ x,z,yaw,variant,cos:Math.cos(yaw),sin:Math.sin(yaw) }))
const obstacles = [...wrecks, ...sites.map(site => site.shelter)]

export const upgrades = {
  rapid:  { name: '快拆弹匣', icon: 'ammo', text: '自动步枪射速提高 35%' },
  power:  { name: '重型弹头', icon: 'bullet', text: '每发子弹的伤害增加 18 点' },
  multi:  { name: '分裂弹', icon: 'split', text: '每轮额外攻击 1 个目标', max: 3 },
  arc:    { name: '电弧弹', icon: 'bolt', text: '每 4 轮射击引发一次连锁闪电', next: '闪电额外跳跃 2 次，伤害增加 15 点', max: 4 },
  pulse:  { name: '车载震荡波', icon: 'pulse', text: '每 5 秒震退并伤害车旁的丧尸', next: '震荡波冷却缩短 1 秒，伤害增加 20 点', max: 4 },
  supply: { name: '应急补给', icon: 'cross', text: '人车生命上限各加 25，立即各恢复 65 点' },
  armor:  { name: '复合装甲', icon: 'shield', text: '幸存者和车辆受到的伤害降低 25%', max: 3 }
}

const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function follow(person,game,dt) {
  const { hero,truck,moving } = game
  // Keep the route around wrecks even when the player dashes. Once they
  // return to the escort circle the passenger walks the last steps to the truck.
  const path = person.path
  if (moving) person.boarding = true
  if (!person.boarding) {
    if (dist(path.at(-1) ?? person,hero)>0.32) path.push({ x:hero.x, z:hero.z })
    if (dist(person,hero)<=1.2 && path.length<=5) return false
  }
  const next = path[0] ?? truck
  const d = dist(person,next)
  const amount = d > 0 ? Math.min(1,dt*7/d) : 1
  person.facing = Math.atan2(person.x-next.x,person.z-next.z)
  person.x += (next.x-person.x)*amount
  person.z += (next.z-person.z)*amount
  if (amount === 1) path.shift()
  return person.boarding && outsideBox(person,truck,0.36)<0.45
}

function newSite({x,z,rescue},anchor) {
  z = roadZ(z,anchor)
  return {
    x,z,rescue,progress:0,delivered:false,
    person:rescue ? { x,z:z-1.1, facing:Math.sign(x)*Math.PI/2, path:[], boarding:false } : null
  }
}

function explore(game, dt, emit) {
  const { hero, truck, moving } = game
  for (let i=0; i<game.sites.length; i++) {
    let site = game.sites[i]
    if (site.z-truck.z > SEGMENT/2) {
      site = newSite(sites[i],truck.z)
      game.sites[i] = site
    }
    if (site.delivered) continue
    if (site.progress < 1) {
      site.progress = dist(hero,site) <= game.searchRadius ? site.progress+dt/game.searchTime : 0
      if (site.progress < 1-1e-9) continue
      site.progress = 1
      emit('pickup',site)
    }
    const atTruck = site.person ? follow(site.person,game,dt) : moving
    if (!atTruck) continue
    const repair = site.rescue ? 0 : Math.min(truck.maxHp-truck.hp,truck.repair)
    truck.hp += repair
    if (site.rescue) game.rescued++
    else game.repairs++
    site.delivered = true
    emit('deliver',site,repair)
  }
}

// Camps and wrecks share a 2 × 4.26 m footprint. Separation also determines melee reach.
function outsideBox(actor, box, radius, centerZ = box.z) {
  const { cos = 1, sin = 0 } = box
  const x = (actor.x-box.x)*cos - (actor.z-centerZ)*sin
  const z = (actor.z-centerZ)*cos + (actor.x-box.x)*sin
  const dx = x - clamp(x, -1, 1)
  const dz = z - clamp(z, -2.13, 2.13)
  const length = Math.hypot(dx, dz)
  if (length < radius) {
    const sx = length ? dx * (radius / length - 1) : (x < 0 ? -1 : 1) * (1 + radius) - x
    const sz = length ? dz * (radius / length - 1) : 0
    actor.x += sx*cos + sz*sin
    actor.z += sz*cos - sx*sin
  }
  return length
}

function avoidScenery(actor,radius) {
  for (const box of obstacles) {
    if (Math.abs(box.x-actor.x)>=3) continue
    const z = roadZ(box.z,actor.z)
    if (Math.abs(z-actor.z)<3) outsideBox(actor,box,radius,z)
  }
}

export function createGame(random = Math.random, emit = () => {}, loadout = {}) {
  const hero = {
    x: 2.4, z: 0.85, hp: 100, maxHp: 100, facing: 0, lastShot: -1,
    dash: 0, cooldown: 0, dx: 0, dz: -1, hurt: 0
  }
  const hp = frameHealth(loadout.frame)
  const truck = { x:0, z:0, hp, maxHp:hp, hurt:0, repair:repairAmount(loadout.kit) }
  if (loadout.turret) truck.turret = { facing:0, lastShot:-1 }
  const ranks = Object.fromEntries(Object.keys(upgrades).map(key => [key, 0]))
  Object.assign(ranks,loadout)
  const enemies = []
  const game = {
    hero, truck, enemies, ranks, phase: 'playing', time: 0, moving: true,
    searchRadius:searchRadius(loadout.scanner), searchTime:searchTime(loadout.scanner),
    sites: sites.map(s => newSite(s,0)), repairs:0, rescued:0,
    kills: 0, level: 1, xp: 0, required: 7, choices: [], wave: 0, warning: 0,
    // Each step covers 4 cm. Remove accumulated floating point error at whole metres.
    get distance() { return Math.round(-truck.z*100)/100 },
    step, choose, end
  }
  let spawnIn = 0, fireIn = 0, pulseIn = 0, volleys = 0, serial = 0

  function spawn(x, z, kind) {
    const heavy = kind === 'heavy', runner = kind === 'runner'
    const progress = game.distance / SEGMENT
    const baseHp = heavy ? 95 + progress*80 : runner ? 19 + progress*12 : 21 + progress*13
    enemies.push({
      id: ++serial, kind, x, z, stepOffset: random(), facing: Math.PI,
      speed: (runner ? 3.7 : heavy ? 1.6 : 1.36) + random() * 0.48 + Math.min(2,progress*0.5),
      hp: baseHp * (1 + Math.max(0,progress-1)**2),
      attack: 0, hurt: 0, radius: heavy ? 0.5 : 0.3
    })
  }

  for (const [x,z] of [[-4,-4], [5,-6], [-5,2], [1,-9], [6,5], [-3,-10], [4,-11]]) {
    spawn(x, z, 'walker')
  }

  function spawnGroup(dt) {
    const progress = game.distance / SEGMENT
    if (game.distance >= waveDistance(game.wave)) {
      game.wave++
      game.warning = 3
      const count = Math.min(12 + game.wave * 6, 36, 140-enemies.length)
      for (let i = 0; i < count; i++) {
        spawn(random() * 15 - 7.5, truck.z - 12 - random() * 5, i % 6 === 0 ? 'heavy' : 'walker')
      }
    }
    game.warning = Math.max(0, game.warning - dt)
    spawnIn -= dt
    if (spawnIn > 0 || enemies.length > 110) return
    spawnIn = (0.6 + random() * 0.8) / (2.4 + 6.5 * progress)
    const flank = random() < 0.45
    let x = flank ? (random() < 0.5 ? -1 : 1) * (12 + random() * 3) : random() * 16 - 8
    let z = truck.z + (flank ? random() * 14 - 12 : -14 - random() * 5)
    // The old spawn strips are now walkable. Keep arrivals clear of the scout.
    if (Math.hypot(x-hero.x,z-hero.z) < 6) {
      if (flank) x = hero.x + Math.sign(x)*10
      else z = hero.z - 10
    }
    const roll = random()
    const kind = progress > 0.15 && roll < 0.09 ? 'heavy' : roll > 0.84 ? 'runner' : 'walker'
    spawn(x, z, kind)
  }

  function move(dt, input) {
    hero.cooldown = Math.max(0, hero.cooldown - dt)
    hero.dash = Math.max(0, hero.dash - dt)
    const length = Math.hypot(input.x, input.z)
    if (!hero.dash && length > 0) {
      hero.dx = input.x / length
      hero.dz = input.z / length
    }
    if (input.dash && !hero.cooldown) {
      hero.dash = 0.16
      hero.cooldown = DASH_COOLDOWN
      emit('dash', hero)
    }
    const stride = (hero.dash ? 17 : length > 0 ? 5.7 : 0) * dt
    hero.x = clamp(hero.x + hero.dx * stride, -REACH, REACH)
    hero.z = clamp(hero.z + hero.dz * stride, truck.z-REACH, truck.z+REACH)
    avoidScenery(hero,0.34)
    game.moving = dist(hero, truck) <= RADIUS
    if (game.moving) truck.z -= 2.4 * dt
    outsideBox(hero, truck, 0.34)
  }

  function wound(enemy, damage) {
    enemy.hp -= damage
    enemy.hurt = 0.1
    if (enemy.hp > 0) return
    game.kills++
    game.xp += enemy.kind === 'heavy' ? 3 : 1
    emit('kill', enemy)
  }

  function shoot(dt) {
    if (ranks.pulse && (pulseIn -= dt) <= 0) {
      pulseIn = pulsePeriod(ranks.pulse)
      emit('pulse', truck)
      for (const enemy of enemies) {
        const d = dist(truck, enemy)
        if (d > RADIUS + 0.5) continue
        wound(enemy, pulseDamage(ranks.pulse))
        enemy.x += (enemy.x - truck.x) * 2 / d
        enemy.z += (enemy.z - truck.z) * 2 / d
      }
    }
    fireIn -= dt
    if (fireIn > 0) return
    const near = enemies.filter(e => e.hp > 0 && dist(e, hero) < 7.7)
    if (!near.length) {
      hero.facing = Math.atan2(-hero.dx, -hero.dz)
      return
    }
    near.sort((a, b) => dist(a, hero) - dist(b, hero))
    hero.facing = Math.atan2(hero.x - near[0].x, hero.z - near[0].z)
    hero.lastShot = game.time
    fireIn = 1 / (3.3 * (1 + ranks.rapid * 0.35))
    volleys++
    for (const target of near.slice(0, 1 + ranks.multi)) {
      emit('shot', hero, target)
      wound(target, 26 + ranks.power * 18)
    }
    if (ranks.arc && volleys % 4 === 0) {
      let source = near[0]
      const hit = new Set([source])
      for (let i = 0; i < ranks.arc * 2 + 1; i++) {
        let next, shortest = 5
        for (const e of enemies) {
          if (e.hp <= 0 || hit.has(e)) continue
          const d = dist(source, e)
          if (d < shortest) { next = e; shortest = d }
        }
        if (!next) break
        hit.add(next)
        emit('arc', source, next)
        wound(next, 22 + ranks.arc * 15)
        source = next
      }
    }
  }

  function fireTurret() {
    const gun = truck.turret
    if (game.time - gun.lastShot + 1e-9 < 1 / turret.rate) return
    let target, nearest = turret.range
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue
      const d = dist(truck, enemy)
      if (d <= nearest) { target = enemy; nearest = d }
    }
    if (!target) return
    gun.facing = Math.atan2(truck.x - target.x, truck.z - target.z)
    gun.lastShot = game.time
    emit('shot', truck, target)
    wound(target, turretDamage(ranks.turret))
  }

  function advanceEnemies(dt) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i]
      if (e.hp <= 0 || e.z > Math.max(truck.z+15,hero.z+6)) {
        enemies.splice(i, 1)
        continue
      }
      e.hurt = Math.max(0, e.hurt - dt)
      e.attack -= dt
      const target = dist(e, hero) < dist(e, truck) + 0.65 ? hero : truck
      e.facing = Math.atan2(e.x - target.x, e.z - target.z)
      const stride = e.speed * dt
      e.x -= Math.sin(e.facing) * stride
      e.z -= Math.cos(e.facing) * stride
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j], dx = e.x - b.x, dz = e.z - b.z
        const d2 = dx * dx + dz * dz
        const gap = e.radius + b.radius
        if (d2 >= gap * gap || !d2) continue
        const push = (gap / Math.sqrt(d2) - 1) * 0.5
        e.x += dx * push
        e.z += dz * push
        b.x -= dx * push
        b.z -= dz * push
      }
      avoidScenery(e,e.radius)
      const truckGap = outsideBox(e, truck, e.radius) - (e.radius + 0.18)
      const heroGap = hero.dash ? Infinity : dist(e, hero) - (e.radius + 0.54)
      e.contactIn = Math.min(heroGap,truckGap) / e.speed
      if (e.attack > 0) continue
      const victim = heroGap < 0 ? hero : truckGap < 0 ? truck : null
      if (!victim || victim.hurt > 0) continue
      victim.hp = Math.max(0, victim.hp - (e.kind === 'heavy' ? 18 : 8) * armorFactor(ranks.armor))
      victim.hurt = 0.36
      e.attack = ATTACK_COOLDOWN
      emit('hurt', victim)
    }
  }

  function offer() {
    const pool = Object.keys(upgrades).filter(key => ranks[key] < (upgrades[key].max ?? Infinity))
    game.choices = []
    while (game.choices.length < 3) {
      const [key] = pool.splice(Math.floor(random() * pool.length), 1)
      game.choices.push(key)
    }
    game.phase = 'upgrade'
  }

  function choose(index) {
    if (game.phase !== 'upgrade' || !game.choices[index]) return
    const key = game.choices[index]
    ranks[key]++
    if (key === 'pulse') pulseIn = 0
    if (key === 'supply') {
      for (const unit of [hero, truck]) {
        unit.maxHp += 25
        unit.hp = Math.min(unit.maxHp, unit.hp + 65)
      }
    }
    game.level++
    game.xp -= game.required
    game.required += 6
    game.choices = []
    game.phase = 'playing'
  }

  function end() {
    if (game.phase !== 'paused' && (game.phase !== 'playing' || (hero.hp && truck.hp))) return
    game.phase = 'ended'
    emit('end',game)
  }

  function step(dt, input) {
    if (game.phase !== 'playing') return
    game.time += dt
    for (const unit of [hero, truck]) unit.hurt = Math.max(0, unit.hurt - dt)
    move(dt, input)
    explore(game,dt,emit)
    spawnGroup(dt)
    shoot(dt)
    if (truck.turret) fireTurret()
    advanceEnemies(dt)
    if (!hero.hp || !truck.hp) end()
    else if (game.xp >= game.required) offer()
  }
  return game
}
