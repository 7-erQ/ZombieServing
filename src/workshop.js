import { turret, upgrades, turretDamage, pulseDamage, pulsePeriod, armorFactor } from './game.js'
import { prices } from './progress.js'
import { factoryPaint } from './truck.js'
import { icon } from './icons.js'

const paints = {
  [factoryPaint]:'荒漠黄', '#b7311c':'铁锈红', '#607342':'橄榄绿',
  '#226884':'深海蓝', '#d8d6bc':'象牙白', '#31353b':'石墨黑'
}
const gear = {
  stock: { name:'原厂配置', icon:'truck', effect:()=>'开局不携带额外装备' },
  turret: { ...turret, effect:n=>`射程 ${turret.range} 米，每秒 ${turret.rate} 发，每发 ${turretDamage(n)} 点伤害` },
  pulse: { ...upgrades.pulse, effect:n=>`每 ${pulsePeriod(n)} 秒震退周围丧尸，造成 ${pulseDamage(n)} 点伤害` },
  armor: { ...upgrades.armor, effect:n=>`人和车辆受到的伤害降低 ${Math.round(100*(1-armorFactor(n)))}%` }
}

export function setupWorkshop(scene, sound, start, menu, account) {
  const $ = id => document.getElementById(id)
  const form = $('loadout'), stage = $('turntable')
  $('paints').innerHTML = Object.entries(paints).map(([value,name]) =>
    `<label title="${name}" style="--paint:${value}">
      <input type="radio" name="paint" value="${value}" aria-label="${name}" ${value===factoryPaint ? 'checked' : ''}>
    </label>`).join('')
  $('gear').innerHTML = Object.entries(gear).map(([key,item]) =>
    `<label><input type="radio" name="equipment" value="${key}" ${key==='stock' ? 'checked' : ''}>
      ${icon(item.icon)}<strong>${item.name}<small></small></strong><span></span>
    </label>`).join('')

  function apply() {
    const { paint, equipment } = form.elements
    const key = equipment.value, level = account.level(key)
    const stock = key === 'stock', locked = !stock && !level
    const price = stock ? null : prices[level]
    scene.equip(paint.value,key)
    $('paintName').value = paints[paint.value]
    $('gearEffect').value = gear[key].effect(level || 1)
    for (const radio of equipment) {
      const label = radio.parentElement, item = radio.value
      const rank = account.level(item)
      label.querySelector('small').textContent = item==='stock' ? '免费' : rank ? 'LV. '+rank : '未解锁'
      label.querySelector('span').textContent = gear[item].effect(rank || 1)
    }
    const buy = $('buy')
    buy.hidden = !price
    if (price) {
      buy.disabled = account.coins < price
      $('buyAction').textContent = locked ? '解锁' : '升级'
      $('price').textContent = price
      $('nextEffect').textContent = buy.disabled ? `还差 ${price-account.coins} 金币` :
        locked ? '永久解锁，换装免费' : `升至 LV. ${level+1} · ${gear[key].effect(level+1)}`
      buy.onclick = e => {
        if (e.detail>1) return
        if (account.buy(key,level)) sound.play('upgrade')
        apply()
      }
    } else $('nextEffect').textContent = stock ? '选中装备可预览、解锁和升级' : '已升到最高等级'
    $('deploy').disabled = locked
    $('deploy').querySelector('span').textContent = locked ? '请先解锁' : '开始护送'
    $('restore').disabled = paint.value === factoryPaint && stock
    $('balance').textContent = account.coins
    $('temporary').hidden = account.persistent
  }
  apply()
  form.onchange = () => { apply(); sound.play('select') }
  form.onsubmit = e => { e.preventDefault(); if (!$('deploy').disabled) start() }
  $('restore').onclick = () => { form.reset(); apply(); sound.play('select') }

  let yaw, drag
  function open() {
    sound.unlock()
    sound.play('select')
    account.refresh()
    apply()
    yaw = -0.95
    $('menu').hidden = true
    $('workshop').hidden = false
    document.activeElement.blur()
  }
  $('modify').onclick = open
  $('back').onclick = () => {
    if ($('deploy').disabled) form.elements.equipment.value = 'stock'
    apply()
    menu()
    $('modify').focus()
  }
  $('turnLeft').onclick = () => { yaw -= Math.PI/6 }
  $('turnRight').onclick = () => { yaw += Math.PI/6 }
  stage.onpointerdown = e => {
    if (drag || e.button !== 0) return
    stage.setPointerCapture(e.pointerId)
    drag = { id:e.pointerId, x:e.clientX, yaw }
  }
  stage.onpointermove = e => {
    if (drag?.id === e.pointerId) yaw = drag.yaw + (e.clientX-drag.x)*Math.PI*2/stage.clientWidth
  }
  stage.onlostpointercapture = () => { drag = null }
  return { open, apply, preview:time => scene.preview(stage,yaw,time) }
}
