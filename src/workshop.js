import {
  turret, upgrades, turretDamage, pulseDamage, pulsePeriod, armorFactor,
  frameHealth, repairAmount, searchRadius, searchTime
} from './game.js'
import { slots, pricesFor } from './progress.js'
import { factoryPaint } from './truck.js'
import { icon } from './icons.js'

const paints = {
  [factoryPaint]:'荒漠黄', '#b7311c':'铁锈红', '#607342':'橄榄绿',
  '#226884':'深海蓝', '#d8d6bc':'象牙白', '#31353b':'石墨黑'
}
const reduction = n => Math.round(100*(1-armorFactor(n)))
export const gear = {
  stock: { name:'原厂配置', icon:'truck', effect:()=>'选择主装备，预览战斗效果' },
  none: { name:'不安装', icon:'empty', effect:()=>'可独立选装一件辅助装备' },
  turret: { ...turret, effect:value=>`单发 ${value(turretDamage)} 点 · ${turret.range} 米 · 每秒 ${turret.rate} 发` },
  pulse: { ...upgrades.pulse, effect:value=>`震退伤害 ${value(pulseDamage)} · 冷却 ${value(pulsePeriod)} 秒` },
  armor: { ...upgrades.armor, effect:value=>`幸存者和车辆减伤 ${value(reduction)}%` },
  frame: { name:'强化车架', icon:'frame', effect:value=>`初始车况与上限 ${value(frameHealth)} 点` },
  kit: { name:'维修套件', icon:'kit', effect:value=>`每箱最多修复 ${value(repairAmount)} 点车况` },
  scanner: { name:'搜救设备', icon:'scanner', effect:value=>`半径 ${value(searchRadius)} 米 · 搜救 ${value(searchTime)} 秒` }
}

export function setupWorkshop(scene, sound, start, menu, account) {
  const $ = id => document.getElementById(id)
  const form = $('loadout'), stage = $('turntable')
  $('paints').innerHTML = Object.entries(paints).map(([value,name]) =>
    `<label title="${name}" style="--paint:${value}">
      <input type="radio" name="paint" value="${value}" aria-label="${name}" ${value===factoryPaint ? 'checked' : ''}>
    </label>`).join('')
  const groups = Object.keys(slots)
  for (const name of groups) {
    const empty = name==='equipment' ? 'stock' : 'none'
    $(name+'Slot').querySelector('.parts').innerHTML = [empty,...slots[name]].map(key =>
      `<label><input type="radio" name="${name}" value="${key}" ${key===empty ? 'checked' : ''}>
        ${icon(gear[key].icon)}<strong>${gear[key].name}</strong><small></small>
      </label>`).join('')
  }

  function loadout() {
    const selected = {}
    for (const name of groups) {
      const key = form.elements[name].value
      if (!slots[name].includes(key)) continue
      const level = account.level(key)
      if (!level) return null
      selected[key] = level
    }
    return selected
  }

  function updateSlot(name) {
    const section = $(name+'Slot'), radios = form.elements[name]
    for (const radio of radios) {
      const item = radio.value, level = account.level(item)
      radio.parentElement.querySelector('small').innerHTML = radio.defaultChecked ? '免费' :
        level ? 'LV. '+level : icon('coin')+pricesFor(item)[0]
    }
    const key = radios.value, level = account.level(key)
    const empty = !slots[name].includes(key)
    const price = empty ? null : pricesFor(key)[level]
    const hint = section.querySelector('h3 small'), buy = section.querySelector('button')
    const value = stat => level && price ? stat(level)+' → '+stat(level+1) : stat(level || 1)
    section.querySelector('output').value = gear[key].effect(value)
    buy.hidden = !price
    if (!price) {
      hint.textContent = empty ? '单选' : '已满级'
      return
    }
    buy.disabled = account.coins < price
    hint.textContent = buy.disabled ? `还差 ${price-account.coins} 金币` : level ? '可升至 LV. '+(level+1) : '未解锁'
    const action = level ? '升级' : '解锁'
    buy.innerHTML = action+icon('coin')+price
    buy.setAttribute('aria-label',action+gear[key].name+'，'+price+' 金币')
    buy.onclick = e => {
      if (e.detail>1) return
      if (account.buy(key,level)) sound.play('upgrade')
      apply()
    }
  }

  function apply() {
    const { paint,equipment,support } = form.elements
    scene.equip(paint.value,equipment.value,support.value)
    $('paintName').value = paints[paint.value]
    for (const name of groups) updateSlot(name)
    $('deploy').disabled = !loadout()
    $('deploy').querySelector('span').textContent = $('deploy').disabled ? '请先解锁' : '开始护送'
    $('restore').disabled = paint.value === factoryPaint && equipment.value === 'stock' && support.value === 'none'
    $('balance').textContent = account.coins
    $('temporary').hidden = account.persistent
  }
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
    for (const name of groups) {
      const radios = form.elements[name]
      if (!account.level(radios.value)) radios[0].checked = true
    }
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
  return { open, apply, loadout, preview:time => scene.preview(stage,yaw,time) }
}
