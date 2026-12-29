import { turret, upgrades } from './game.js'
import { factoryPaint } from './truck.js'
import { icon } from './icons.js'

const paints = {
  [factoryPaint]:'荒漠黄', '#b7311c':'铁锈红', '#607342':'橄榄绿',
  '#226884':'深海蓝', '#d8d6bc':'象牙白', '#31353b':'石墨黑'
}
const gear = {
  stock: { name:'原厂配置', icon:'truck', text:'开局不携带额外装备' },
  turret: { ...turret, text:`射程 ${turret.range} 米，每秒 ${turret.rate} 发，每发 ${turret.damage} 点伤害` },
  pulse: upgrades.pulse,
  armor: upgrades.armor
}

export function setupWorkshop(scene, sound, start, menu) {
  const $ = id => document.getElementById(id)
  const form = $('loadout'), stage = $('turntable')
  $('paints').innerHTML = Object.entries(paints).map(([value,name]) =>
    `<label title="${name}" style="--paint:${value}">
      <input type="radio" name="paint" value="${value}" aria-label="${name}" ${value===factoryPaint ? 'checked' : ''}>
    </label>`).join('')
  $('gear').innerHTML = Object.entries(gear).map(([key,item]) =>
    `<label><input type="radio" name="equipment" value="${key}" ${key==='stock' ? 'checked' : ''}>
      ${icon(item.icon)}<strong>${item.name}</strong><span>${item.text}</span>
    </label>`).join('')

  function apply() {
    const { paint, equipment } = form.elements
    scene.equip(paint.value, equipment.value)
    $('paintName').value = paints[paint.value]
    $('gearEffect').value = gear[equipment.value].text
    $('restore').disabled = paint.value === factoryPaint && equipment.value === 'stock'
  }
  apply()
  form.onchange = () => { apply(); sound.play('select') }
  form.onsubmit = e => { e.preventDefault(); start() }
  $('restore').onclick = () => { form.reset(); apply(); sound.play('select') }

  let yaw, drag
  $('modify').onclick = () => {
    sound.unlock()
    sound.play('select')
    yaw = -0.95
    $('menu').hidden = true
    $('workshop').hidden = false
    document.activeElement.blur()
  }
  $('back').onclick = () => { menu(); $('modify').focus() }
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
  return time => scene.preview(stage,yaw,time)
}
