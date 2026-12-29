export const slots = {
  equipment:['turret','pulse','armor'],
  support:['frame','kit','scanner']
}
const primaryPrices = [80,180,340]
const supportPrices = [30,90,180]
export const pricesFor = key => slots.support.includes(key) ? supportPrices : primaryPrices
export const rewards = { metresPerCoin:10, killsPerCoin:40, repair:8, rescue:15 }
const saveKey = 'ashen-road.workshop'

export function earnings({ distance,kills,repairs,rescued }) {
  const rows = [
    ['护送里程',Math.floor(distance)+' m',Math.floor(distance/rewards.metresPerCoin)],
    ['击杀丧尸',kills,Math.floor(kills/rewards.killsPerCoin)],
    ['送回维修箱',repairs,repairs*rewards.repair],
    ['救援上车',rescued,rescued*rewards.rescue]
  ]
  return { rows,total:rows.reduce((sum,row)=>sum+row[2],0) }
}

const items = Object.values(slots).flat()
const fresh = () => ({ coins:0, levels:Object.fromEntries(items.map(key=>[key,0])) })

export function createAccount(storage = () => localStorage) {
  let data = fresh(), persistent = true

  function refresh() {
    if (!persistent) return
    try {
      const raw = storage().getItem(saveKey)
      const next = fresh()
      if (raw !== null) {
        const { coins,levels } = JSON.parse(raw)
        if (!Number.isSafeInteger(coins) || coins<0) throw new Error('Invalid balance')
        next.coins = coins
        for (const key of items) {
          const n = levels[key]
          // Saves from the single-slot workshop only contain the three primary levels.
          if (n===undefined && slots.support.includes(key)) continue
          if (!Number.isInteger(n) || n<0 || n>pricesFor(key).length) throw new Error('Invalid equipment level')
          next.levels[key] = n
        }
      }
      data = next
    } catch {
      // Leave an unreadable save untouched. Surface session-only play in the UI.
      persistent = false
    }
  }
  function save() {
    if (!persistent) return
    try { storage().setItem(saveKey,JSON.stringify(data)) }
    catch { persistent = false }
  }
  refresh()
  return {
    get coins() { return data.coins },
    get persistent() { return persistent },
    level(key) { return data.levels[key] ?? 0 },
    refresh,
    credit(amount) {
      refresh()
      data.coins += amount
      save()
    },
    buy(key,level) {
      refresh()
      const cost = pricesFor(key)[level]
      if (data.levels[key]!==level || !cost || data.coins<cost) return false
      data.coins -= cost
      data.levels[key]++
      save()
      return true
    }
  }
}
