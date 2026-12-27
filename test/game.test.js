import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, STEP, DISTANCE, GATE_Z, RADIUS, WAVES, wrecks, ATTACK_COOLDOWN } from '../src/game.js'

function seededGame(seed = 1) {
  return createGame(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
}
const idle = { x: 0, z: 0 }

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
    assert.equal(game.phase, 'lost')
    const fresh = seededGame()
    assert.equal(fresh[target].hp, fresh[target].maxHp)
    assert.equal(fresh.truck.z, 0)
    assert.equal(fresh.kills, 0)
  })
}

test('one continuous run can survive all waves and reach the shelter', () => {
  const game = seededGame()
  const priorities = ['multi', 'rapid', 'power', 'pulse', 'arc', 'supply', 'armor']
  while (game.phase === 'playing' && game.time < 150) {
    game.step(STEP, { x: 0, z: game.hero.z > game.truck.z - 1 ? -1 : 0 })
    if (game.phase === 'upgrade') {
      game.choose(game.choices.indexOf(priorities.find(key => game.choices.includes(key))))
    }
  }
  assert.equal(game.phase, 'won')
  assert.equal(game.distance, DISTANCE)
  assert.equal(game.wave, WAVES.length)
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

test('the shelter wall blocks the shoulder and new enemies cannot spawn beyond the gate', () => {
  const game = createGame(() => 0.6)
  game.enemies.length = 0
  game.wave = WAVES.length
  game.truck.z = GATE_Z+3
  game.hero.x = 6
  game.hero.z = GATE_Z+1
  for (let i=0; i<30; i++) game.step(STEP,{x:0,z:-1})
  assert.ok(game.hero.z > GATE_Z)
  assert.equal(game.enemies.length,0)
})
