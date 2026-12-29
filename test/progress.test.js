import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, STEP } from '../src/game.js'
import { createAccount, earnings, prices } from '../src/progress.js'

function storage() {
  const data = new Map()
  return () => ({
    getItem:key=>data.get(key) ?? null,
    setItem:(key,value)=>data.set(key,value)
  })
}

const idle = { x:0,z:0 }

test('ten metres of escort pay two coins on the exact movement step', () => {
  const game = createGame(()=>0.5)
  for (let i=0;i<250;i++) {
    game.hero.z = game.truck.z
    game.enemies.length = 0
    game.step(STEP,idle)
  }
  assert.equal(game.distance,10)
  assert.equal(earnings(game).total,2)
})

test('only full distance and kill increments count, with delivered supplies and boarded passengers', () => {
  const score = earnings({distance:29.9,kills:19,repairs:2,rescued:3})
  assert.deepEqual(score.rows.map(row=>row[2]),[5,1,16,45])
  assert.equal(score.total,67)
  assert.equal(earnings(createGame()).total,0)
})

test('both losses and voluntary settlement pay once, abandoning a run does not', () => {
  const store = storage()
  const bank = createAccount(store)
  let expected = 0
  for (const reason of ['hero','truck','abandon','pause']) {
    const run = createGame(()=>0.5,(type,state)=>{
      if (type==='end') bank.credit(earnings(state).total)
    })
    run.kills = 120
    run.repairs = 1
    run.end()
    assert.equal(bank.coins,expected)
    if (reason==='pause' || reason==='abandon') {
      run.phase = 'paused'
      if (reason==='abandon') continue
      run.end()
    } else {
      run[reason].hp = 0
      run.step(STEP,idle)
    }
    run.end()
    run.step(STEP,idle)
    expected += 20
    assert.equal(createAccount(store).coins,expected)
  }
})

test('purchase requires funds and current tier, persists, and stops at max level', () => {
  const store = storage()
  const bank = createAccount(store)
  const second = createAccount(store)
  assert.equal(bank.buy('pulse',0),false)
  bank.credit(prices.reduce((sum,n)=>sum+n,0)+1)
  for (let tier=0;tier<prices.length;tier++) {
    const before = bank.coins
    assert.ok(bank.buy('pulse',tier))
    assert.equal(second.buy('pulse',tier),false)
    assert.equal(createAccount(store).level('pulse'),tier+1)
    assert.equal(bank.coins,before-prices[tier])
  }
  assert.equal(bank.buy('pulse',3),false)
  assert.equal(bank.buy('stock',0),false)
  assert.equal(bank.level('armor'),0)
  assert.equal(bank.coins,1)
})

test('permanent levels affect the selected starting gear only', () => {
  for (const key of ['turret','pulse','armor']) {
    const locked = createGame(()=>0.5,undefined,key,0)
    assert.equal(locked.truck.turret,undefined)
    assert.ok(Object.values(locked.ranks).every(n=>n===0))
  }
  const gun = createGame(()=>0.5,undefined,'turret',3)
  gun.hero.x = 16
  gun.enemies.length = 1
  Object.assign(gun.enemies[0],{ x:3,z:0,hp:60 })
  gun.step(STEP,idle)
  assert.equal(gun.enemies[0].hp,44)
  const pulse = createGame(()=>0.5,undefined,'pulse',2)
  assert.equal(pulse.ranks.pulse,2)
  assert.equal(pulse.ranks.armor,0)
  assert.equal(pulse.truck.turret,undefined)
  assert.equal(createGame(()=>0.5,undefined,'armor',3).ranks.armor,3)
})

test('unavailable storage and malformed saves remain playable without overwriting old data', () => {
  for (const read of [()=>{throw Error('blocked')},()=>'{',()=>'{"coins":-1}',()=>'{"coins":5,"levels":{}}']) {
    let writes = 0
    const bank = createAccount(()=>({getItem:read,setItem:()=>writes++}))
    assert.equal(bank.persistent,false)
    bank.credit(60)
    assert.ok(bank.buy('armor',0))
    assert.equal(bank.coins,0)
    assert.equal(writes,0)
  }
})

test('failed writes retain the current balance and upgrades for this page only', () => {
  const store = storage()
  createAccount(store).credit(80)
  const bank = createAccount(()=>({...store(),setItem:()=>{throw Error('full')}}))
  assert.ok(bank.buy('armor',0))
  assert.equal(bank.persistent,false)
  bank.refresh()
  assert.equal(bank.coins,20)
  assert.equal(bank.level('armor'),1)
  assert.equal(createAccount(store).coins,80)
})
