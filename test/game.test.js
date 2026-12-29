import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, STEP, SEGMENT, waveDistance, RADIUS, REACH, repairAmount, WAVES, wrecks, ATTACK_COOLDOWN, turret } from '../src/game.js'

function seededGame(seed = 1) {
  return createGame(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
}
const idle = { x: 0, z: 0 }

test('the stock truck preserves the original opening and has no free upgrades', () => {
  const original = createGame(() => 0.5)
  const stock = createGame(() => 0.5, undefined, {})
  for (const game of [original,stock]) {
    assert.equal(game.truck.turret, undefined)
    assert.ok(Object.values(game.ranks).every(rank => !rank))
    game.step(STEP, idle)
    assert.equal(game.kills, 1)
  }
  assert.equal(JSON.stringify(stock), JSON.stringify(original))
})

test('turret skips rifle kills, credits its own kill once and keeps an independent cooldown', () => {
  const shots = []
  const game = createGame(() => 0.5, (type, source, target) => {
    if (type === 'shot') shots.push([source, target.id])
  }, {turret:1})
  const { hero, truck, enemies } = game
  enemies.length = 3
  Object.assign(enemies[0], { x:1.8, z:0, speed:0 })
  Object.assign(enemies[1], { x:-2, z:0, hp:turret.damage, speed:0 })
  Object.assign(enemies[2], { x:-3, z:0, speed:0 })
  game.step(STEP, idle)
  assert.deepEqual(shots, [[hero,1],[truck,2]])
  assert.deepEqual([game.kills,game.xp], [2,2])
  assert.ok(truck.turret.facing > 0)
  game.phase = 'paused'
  for (let i=0; i<60; i++) game.step(STEP, idle)
  game.phase = 'playing'
  for (let i=1; i<1/(STEP*turret.rate); i++) game.step(STEP, idle)
  assert.equal(shots.length, 2)
  game.step(STEP, idle)
  assert.deepEqual(shots[2], [truck,3])
  assert.equal(enemies[0].hp, 21-turret.damage)
  assert.equal(hero.lastShot, STEP)
})

test('turret range is measured from the stopped truck even when the hero is out of reach', () => {
  const game = createGame(() => 0.5, undefined, {turret:1})
  game.hero.x = 7
  game.enemies.length = 1
  const enemy = game.enemies[0]
  Object.assign(enemy, { x:0, z:turret.range + 0.1, speed:0 })
  game.step(STEP, idle)
  assert.equal(enemy.hp, 21)
  enemy.z = turret.range
  game.step(STEP, idle)
  assert.equal(enemy.hp, 21-turret.damage)
  assert.equal(game.hero.lastShot, -1)
})

test('installed pulse and armor use the normal rank, effect, cap and restart path', () => {
  for (const equipment of ['pulse','armor']) {
    const fresh = () => createGame(() => 0.99, undefined, {[equipment]:1})
    const game = fresh()
    assert.equal(game.ranks[equipment], 1)
    assert.equal(game.truck.turret, undefined)
    assert.equal(Object.values(game.ranks).reduce((sum,n) => sum+n), 1)
    game.enemies.length = 1
    Object.assign(game.enemies[0], { x:-1.35, z:0, hp:100, speed:0 })
    game.step(STEP, idle)
    if (equipment === 'pulse') {
      assert.equal(game.enemies[0].hp, 100-40-26)
      assert.equal(game.truck.hp, 160)
    } else assert.equal(game.truck.hp, 160-8*0.75)
    const max = equipment === 'pulse' ? 4 : 3
    for (let rank=2; rank<=max; rank++) {
      game.xp = game.required
      game.step(STEP, idle)
      game.choose(game.choices.indexOf(equipment))
      assert.equal(game.ranks[equipment], rank)
    }
    game.xp = game.required
    game.step(STEP, idle)
    assert.equal(game.phase, 'upgrade')
    assert.ok(!game.choices.includes(equipment))
    assert.equal(fresh().ranks[equipment], 1)
  }
})

test('escort range, stopping, resuming and pause', () => {
  const game = seededGame()
  game.hero.x = RADIUS
  game.hero.z = 0
  game.step(STEP, idle)
  const progress = game.distance
  assert.ok(progress > 0)
  game.step(STEP, { x: 1, z: 0 })
  assert.equal(game.distance, progress)
  game.step(STEP, { x: -1, z: -1 })
  game.step(STEP, { x: -1, z: -1 })
  assert.ok(game.distance > progress)
  game.phase = 'paused'
  const before = JSON.stringify(game)
  game.step(STEP, idle)
  assert.equal(JSON.stringify(game), before)
})

test('a reinforced frame stacks with the selected primary and temporary supply only for that run', () => {
  const loadout = {turret:2,frame:3}
  const game = createGame(()=>0.5,undefined,loadout)
  assert.equal(game.truck.hp,220)
  assert.equal(game.truck.maxHp,220)
  assert.ok(game.truck.turret)
  assert.equal(game.truck.repair,65)
  game.phase = 'upgrade'
  game.choices = ['supply','power','multi']
  game.choose(0)
  assert.equal(game.truck.hp,245)
  assert.equal(createGame(()=>0.5,undefined,loadout).truck.hp,220)
  assert.equal(createGame().truck.hp,160)
})

test('repair kits boost deliveries only, respecting the current vehicle health limit', () => {
  for (const [level,amount] of [65,85,105,125].entries()) {
    for (const hp of [10,125]) {
      const game = createGame(()=>0.5,undefined,{armor:1,kit:level})
      game.sites[0].progress = 1
      game.truck.hp = hp
      game.step(STEP,idle)
      assert.equal(game.truck.hp,Math.min(160,hp+amount))
      assert.equal(game.repairs,1)
      assert.equal(game.ranks.armor,1)
    }
  }
})

test('scanners enlarge both search zones and shorten the stay without granting a delivery', () => {
  for (const [level,radius] of [2.1,2.4,2.7,3].entries()) {
    for (const index of [0,1]) {
      const game = createGame(()=>0.5,undefined,{pulse:1,scanner:level})
      const site = game.sites[index]
      assert.equal(game.searchRadius,radius)
      game.hero.z = site.z
      game.hero.x = site.x+radius+0.01
      game.step(STEP,idle)
      assert.equal(site.progress,0)
      game.hero.x = site.x+radius-0.01
      for (let i=0;i<47-9*level;i++) game.step(STEP,idle)
      assert.ok(site.progress>0 && site.progress<1)
      game.step(STEP,idle)
      assert.equal(site.progress,1)
      assert.equal(site.delivered,false)
      assert.equal(game.repairs+game.rescued,0)
    }
  }
})

test('the truck stays under attack during a real round trip, parts repair it only on return', () => {
  const delivered = []
  const game = createGame(() => 0.5,(type,site) => {
    if (type === 'deliver') delivered.push(site)
  })
  const { hero, truck, sites:[parts] } = game
  for (let i=0; i<180 && hero.x<parts.x; i++) game.step(STEP,{x:1,z:0})
  const parked = truck.z
  assert.ok(!game.moving && hero.x >= parts.x)
  for (let i=0; i<50; i++) game.step(STEP,idle)
  assert.equal(parts.progress,1)
  assert.equal(truck.z,parked)
  assert.ok(truck.hp < truck.maxHp)
  assert.deepEqual(delivered,[])
  const hp = truck.hp
  game.enemies.length = 0
  for (let i=0; i<155; i++) game.step(STEP,{x:-1,z:0})
  assert.ok(game.moving && truck.z < parked)
  assert.equal(truck.hp,Math.min(truck.maxHp,hp+repairAmount()))
  assert.deepEqual(delivered,[parts])
  assert.equal(seededGame().sites[0].progress,0)
})

test('a rescue waits for contact, follows the route and boards just once', () => {
  const game = seededGame()
  const { hero,truck } = game
  const site = game.sites.find(s => s.rescue)
  truck.z = hero.z = site.z
  hero.x = site.x
  for (let i=0; i<20; i++) game.step(STEP,idle)
  assert.ok(site.progress>0 && site.progress<1)
  for (const phase of ['paused','upgrade']) {
    game.phase = phase
    const before = JSON.stringify(game)
    game.step(STEP,idle)
    assert.equal(JSON.stringify(game),before)
  }
  game.phase = 'playing'
  hero.x += 3
  game.step(STEP,idle)
  assert.equal(site.progress,0)
  hero.x = site.x
  for (let i=0; i<55; i++) game.step(STEP,idle)
  assert.equal(site.progress,1)
  for (let i=0; i<45; i++) game.step(STEP,{x:1,z:0,dash:i===0})
  assert.ok(site.person.x > site.x && site.person.x < hero.x)
  assert.equal(site.delivered,false)
  for (let i=0; i<85; i++) game.step(STEP,{x:1,z:0})
  assert.ok(game.moving && site.person.boarding)
  assert.equal(site.delivered,false)
  for (let i=0; i<45; i++) game.step(STEP,idle)
  assert.equal(site.delivered,true)
  assert.ok(Math.abs(site.person.x-truck.x)<1.5)
  assert.equal(game.sites.filter(s=>s.delivered).length,1)
  assert.ok(game.moving)
})

test('exploration limits cover the expanded map and enemies behind the truck stay active near the scout', () => {
  const game = seededGame()
  const { hero,truck,enemies } = game
  hero.x = REACH
  hero.z = REACH
  Object.assign(enemies[0], {x:REACH-1, z:REACH, hp:200})
  game.step(STEP,{x:1,z:1,dash:true})
  assert.equal(hero.x,REACH)
  assert.equal(hero.z,REACH)
  assert.equal(truck.z,0)
  assert.equal(enemies[0].id,1)
  assert.ok(enemies[0].hp<200)
})

test('auto-fire targets nearest, upgrade freezes the run and applies exactly once', () => {
  const game = seededGame()
  game.step(STEP, idle)
  assert.equal(game.kills, 1)
  assert.ok(!game.enemies.some(e => e.id === 5))
  while (game.phase === 'playing' && game.time < 20) game.step(STEP, idle)
  assert.equal(game.phase, 'upgrade')
  assert.equal(new Set(game.choices).size, 3)
  const before = JSON.stringify(game)
  game.step(STEP, idle)
  game.choose(-1)
  assert.equal(JSON.stringify(game), before)
  const key = game.choices[0]
  game.choose(0)
  game.choose(0)
  assert.equal(game.level, 2)
  assert.equal(game.ranks[key], 1)
  assert.equal(game.phase, 'playing')
})

test('a volley shares one recoil time and melee windup precedes damage', () => {
  const shots = []
  const game = createGame(() => 0.5,(type,unit) => {
    if (type === 'shot') shots.push(unit.lastShot)
  })
  game.ranks.multi = 1
  const { hero, enemies } = game
  const attacker = enemies[0]
  Object.assign(attacker,{ x:hero.x+1.1, z:hero.z, speed:1.6, hp:200 })
  game.step(STEP,idle)
  assert.deepEqual(shots,[STEP,STEP])
  assert.ok(attacker.contactIn > 0 && attacker.contactIn < 0.26)
  assert.equal(hero.hp,hero.maxHp)
  for (let i=0; i<15 && hero.hp===hero.maxHp; i++) game.step(STEP,idle)
  assert.equal(attacker.attack,ATTACK_COOLDOWN)
  assert.ok(attacker.contactIn <= 0)
  assert.equal(hero.hp,hero.maxHp-8)
  assert.equal(hero.lastShot,STEP)
})

for (const target of ['hero', 'truck']) {
  test('a lethal attack on ' + target + ' ends the run', () => {
    const game = seededGame()
    game[target].hp = 1
    Object.assign(game.enemies[0], { x: target === 'hero' ? 2.8 : -1.35, z: 0.85, hp: 100 })
    game.step(STEP, idle)
    assert.equal(game[target].hp, 0)
    assert.equal(game.phase, 'ended')
    const fresh = seededGame()
    assert.equal(fresh[target].hp, fresh[target].maxHp)
    assert.equal(fresh.truck.z, 0)
    assert.equal(fresh.kills, 0)
  })
}

test('a continuous escort crosses the old finish and encounters the next wave', () => {
  const game = seededGame()
  const priorities = ['multi', 'rapid', 'power', 'pulse', 'arc', 'supply', 'armor']
  while (game.phase === 'playing' && game.time < 150) {
    game.step(STEP, { x: 0, z: game.hero.z > game.truck.z - 1 ? -1 : 0 })
    if (game.phase === 'upgrade') {
      game.choose(game.choices.indexOf(priorities.find(key => game.choices.includes(key))))
    }
  }
  assert.equal(game.phase, 'playing')
  assert.ok(game.distance > SEGMENT+WAVES[0])
  assert.equal(game.wave, WAVES.length+1)
  assert.equal(waveDistance(game.wave),SEGMENT+WAVES[1])
  assert.ok(game.kills > 100 && game.level > 5)
})

test('dash cannot be retriggered before cooldown or go through a tilted wreck', () => {
  const game = seededGame()
  const car = wrecks.find(c => c.x > 0 && c.z > 0)
  const { hero } = game
  const input = { x:car.x-hero.x, z:car.z-hero.z, dash:true }
  game.step(STEP,input)
  const initial = hero.cooldown
  assert.ok(hero.dash > 0)
  for (let i=0; i<32; i++) {
    game.step(STEP,input)
    const x = hero.x-car.x, z = hero.z-car.z
    const side = Math.abs(x*car.cos-z*car.sin)
    const along = Math.abs(z*car.cos+x*car.sin)
    assert.ok(side >= 1 || along >= 2.13)
  }
  assert.ok(hero.cooldown < initial && hero.cooldown > 0)
  assert.equal(hero.dash,0)
})

test('supply increases both maxima and heals each unit up to its new limit', () => {
  const game = seededGame()
  game.hero.hp = 20
  game.phase = 'upgrade'
  game.choices = ['supply','power','multi']
  game.choose(0)
  assert.deepEqual([game.hero.hp,game.hero.maxHp],[85,125])
  assert.deepEqual([game.truck.hp,game.truck.maxHp],[185,185])
})

test('a recycled depot can be used again without losing or duplicating deliveries', () => {
  const game = seededGame()
  const count = game.sites.length
  const {x,z} = game.sites[0]
  for (let i=0;i<3;i++) {
    game.truck.z = -i*SEGMENT
    game.wave = i*WAVES.length
    game.enemies.length = 0
    game.hero.x = x
    game.hero.z = z+game.truck.z
    for (let j=0;j<52;j++) game.step(STEP,idle)
    assert.equal(game.sites[0].progress,1)
    assert.equal(game.sites[0].z,z-i*SEGMENT)
    assert.equal(game.repairs,i)
    game.hero.x = 3
    for (let j=0;j<3;j++) game.step(STEP,idle)
    assert.equal(game.repairs,i+1)
    assert.equal(game.sites.length,count)
  }
})

test('distant road segments repeat collisions, arrivals and bounded wave populations', () => {
  const game = seededGame()
  const { hero,truck } = game
  truck.z = -100*SEGMENT-WAVES[0]
  game.wave = 100*WAVES.length
  hero.z = truck.z
  game.step(STEP,idle)
  assert.equal(game.wave,301)
  assert.ok(game.enemies.some(e=>e.z<truck.z-10))
  assert.ok(game.enemies.length<=140)
  const wreck = wrecks[1]
  hero.x = wreck.x
  hero.z = wreck.z-100*SEGMENT
  truck.z = -100*SEGMENT
  game.step(STEP,idle)
  assert.ok(Math.hypot(hero.x-wreck.x,hero.z-(wreck.z-100*SEGMENT))>1)
})
