export const prices = [60,120,240]
export const rewards = { metresPerCoin:5, killsPerCoin:10, repair:8, rescue:15 }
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

const fresh = () => ({ coins:0, levels:{ turret:0, pulse:0, armor:0 } })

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
        for (const key of Object.keys(next.levels)) {
          const n = levels[key]
          if (!Number.isInteger(n) || n<0 || n>prices.length) throw new Error('Invalid equipment level')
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
      const cost = prices[level]
      if (data.levels[key]!==level || !cost || data.coins<cost) return false
      data.coins -= cost
      data.levels[key]++
      save()
      return true
    }
  }
}
