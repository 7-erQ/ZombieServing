import { createScene } from './scene.js'
import { createGame, STEP, DASH_COOLDOWN, waveDistance, REACH, REPAIR, upgrades, turret } from './game.js'
import { setupWorkshop } from './workshop.js'
import { createAccount, earnings, rewards } from './progress.js'
import { icon } from './icons.js'
import { soundEffects } from './sound.js'

const $ = id => document.getElementById(id)
const sound = soundEffects()
const account = createAccount()
const keys = new Set()
const input = { x:0, z:0, dash:false }
let game, scene, workshop, pointer, motorOn = false
let clock = 0, last = 0, accumulator = 0, deathAge = 0
let receipt

for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon)
function tool(id, name, label) {
  const el = $(id)
  el.innerHTML = icon(name)
  el.title = label
  el.setAttribute('aria-label',label)
}
tool('sound','audio','关闭音效')
$('sound').onclick = () => {
  const on = sound.toggle()
  tool('sound',on ? 'audio' : 'mute', on ? '关闭音效' : '打开音效')
  if (on) sound.motor(motorOn)
  sound.play('select')
}
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange',() => {
  const full = document.fullscreenElement
  tool('fullscreen',full ? 'shrink' : 'expand',full ? '退出全屏' : '全屏')
})
$('pause').title = '暂停 (Esc)'
$('fullscreen').title = '全屏'

function updateText(id,value) {
  if ($(id).textContent !== String(value)) $(id).textContent = value
}

function exploration() {
  const { hero,truck,moving,sites } = game
  const range = unit => Math.hypot(unit.x-hero.x,unit.z-hero.z)
  const separation = range(truck)
  const tag = $('destination')
  $('guard').classList.toggle('danger',truck.hurt>0)
  updateText('guard',moving ? '补给车' : (truck.hurt ? '遇袭 ' : '驻守 ')+Math.round(separation)+'m')
  const returning = sites.find(s=>s.progress===1 && !s.delivered)
  let target, nearest = separation>10 ? 16 : 24
  if (!returning) for (const site of sites) {
    if (site.delivered) continue
    const d = range(site)
    if (d < nearest) { nearest = d; target = site }
  }
  tag.hidden = !target
  if (target) {
    const { x,z,rescue,progress } = target
    tag.classList.toggle('rescue',rescue)
    tag.lastElementChild.hidden = progress > 0
    tag.lastElementChild.style.transform = 'rotate('+Math.atan2(z-hero.z,x-hero.x)+'rad)'
    const name = rescue ? '生还者' : '维修箱'
    const action = rescue ? '接应中' : '搜集中'
    const point = scene.project(target)
    tag.style.setProperty('--x',(50+point.x*50)+'%')
    tag.style.setProperty('--y',(50-point.y*50)+'%')
    updateText('siteLabel',progress ? action+' '+Math.floor(progress*100)+'%' : name+' · '+Math.ceil(nearest)+' m')
  }
  if (game.warning>0) return '第 '+game.wave+' 波尸潮来袭'
  if (returning?.person?.boarding) return '生还者正在上车'
  if (returning) return (returning.rescue ? '生还者跟随中' : '已取得维修箱')+' · 返回护送圈'
  if (receipt && game.time<receipt.until) return receipt.text
  if (!moving) {
    if (Math.max(Math.abs(hero.x),Math.abs(hero.z-truck.z))>=REACH) return '已到探索边界 · 返回护送圈'
    if (target?.progress) return ''
    if (target && nearest<14) return target.rescue ? '进入绿圈，接应生还者' : '进入标记圈，搜集维修箱'
    return '返回护送圈，继续前进'
  }
  return game.time<5 ? '跟随补给车，或离车探索' : ''
}

function hud() {
  const { hero,truck,xp,required,level,kills,distance,warning } = game
  const health = (unit,label,bar) => {
    updateText(label, Math.ceil(unit.hp)+' / '+unit.maxHp)
    $(bar).style.width = unit.hp/unit.maxHp*100+'%'
    $(bar).classList.toggle('low',unit.hp/unit.maxHp<0.3)
  }
  health(hero,'hp','life')
  health(truck,'vp','hull')
  updateText('level','LV. '+String(level).padStart(2,'0'))
  updateText('xp',xp+' / '+required)
  $('xpFill').style.width = Math.min(1,xp/required)*100+'%'
  const lastWave = game.wave ? waveDistance(game.wave-1) : 0
  const nextWave = waveDistance(game.wave)
  updateText('mileage',Math.floor(distance)+' m')
  updateText('wave','第 '+(game.wave+1)+' 波 · '+Math.ceil(nextWave-distance)+' m')
  $('progress').style.width = (distance-lastWave)/(nextWave-lastWave)*100+'%'
  updateText('kills',kills)
  const notice = exploration()
  $('notice').hidden = !notice
  $('notice').classList.toggle('alert',warning>0)
  updateText('notice',notice)
  const cooldown = hero.cooldown
  $('dash').disabled = cooldown>0
  $('dash').style.setProperty('--ready',(1-cooldown/DASH_COOLDOWN)*360+'deg')
  const label = cooldown ? cooldown.toFixed(1)+'s' :
    matchMedia('(pointer:coarse)').matches ? '冲刺' : '空格'
  if ($('dash').lastElementChild.textContent !== label) $('dash').lastElementChild.textContent = label
  $('hud').style.setProperty('--damage',Math.max(hero.hurt,truck.hurt)*1.3)
}

function inventory() {
  const gun = game.truck.turret ? `<span title="${turret.name}">${icon(turret.icon)}<b>${game.truck.turret.level}</b></span>` : ''
  $('inventory').innerHTML = gun + Object.entries(game.ranks).filter(([,rank])=>rank)
    .map(([key,rank])=>`<span title="${upgrades[key].name}">${icon(upgrades[key].icon)}<b>${rank}</b></span>`).join('')
}

function dialog(kicker,title,content,actions = []) {
  $('tools').hidden = true
  $('modal').hidden = false
  $('eyebrow').textContent = kicker
  $('heading').textContent = title
  $('content').innerHTML = content
  $('options').replaceChildren()
  actions.forEach(([label,run],i) => {
    const button = document.createElement('button')
    button.className = i === 0 ? 'primary' : 'quiet'
    button.onclick = run
    button.textContent = label
    $('options').append(button)
  })
}
function closeDialog() {
  $('tools').hidden = false
  $('modal').hidden = true
  $('content').replaceChildren()
  $('options').replaceChildren()
  document.activeElement.blur()
}

function help() {
  dialog('FIELD MANUAL','操作指南',`
    <div class="guide">
      <p>${icon('wrench')}<span><b>改造工坊</b>免费换涂装。金币解锁和升级装备，每次选装一件。永久等级决定出发强度，局内强化仅当局有效。</span></p>
      <p>${icon('truck')}<span>金色圈内自动护送。离圈后车会驻守，远离时分屏，靠近时合屏。留意车况，及时返回。</span></p>
      <p>${icon('person')}<span>在路边标记圈内停留，带回维修箱可修复最多 ${REPAIR} 点车况。接应生还者后，带他们回车上。</span></p>
      <p>${icon('dash')}<span><b>WASD / 方向键</b> 或按住拖动来移动。按<b>空格</b>或点冲刺按钮，短时间避开伤害。</span></p>
      <p>${icon('ammo')}<span>步枪自动攻击最近的丧尸。击杀获得经验，升级时点选强化或按 <b>1 / 2 / 3</b>。</span></p>
      <p>${icon('flag')}<span>无尽公路没有终点。上方显示总里程与下波尸潮距离。人或车生命归零时结束，按 <b>Esc</b> 暂停。</span></p>
      <p>${icon('coin')}<span>每 ${rewards.metresPerCoin} 米、每击杀 ${rewards.killsPerCoin} 只各得 1 金币。维修箱送回 +${rewards.repair}，救援上车 +${rewards.rescue}。人车任一倒下自动结算，也可暂停后选<b>结束并领取</b>。金币和改造保存在本浏览器。</span></p>
    </div>`,[['开始护送',start],['返回',closeDialog]])
}
function showChoices() {
  sound.play('upgrade')
  const cards = game.choices.map((key,i)=>{
    const u = upgrades[key], rank = game.ranks[key]
    return `<button class="card"><span class="card-meta"><span>LV. ${rank+1}</span><kbd>${i+1}</kbd></span>
      ${icon(u.icon)}<strong>${u.name}</strong><span>${rank && u.next ? u.next : u.text}</span></button>`
  })
  dialog('LEVEL UP   /   LV. '+(game.level+1),'选择一项强化','<div id="choices">'+cards.join('')+'</div>')
  document.querySelectorAll('.card').forEach((btn,i)=>btn.onclick=()=>choose(i))
}
function choose(i) {
  if (game?.phase !== 'upgrade') return
  game.choose(i)
  inventory()
  sound.play('select')
  closeDialog()
}

function results() {
  const reason = game.hero.hp<=0 ? '幸存者倒下' : game.truck.hp<=0 ? '补给车被摧毁' : '主动结束护送'
  const {rows,total} = earnings(game)
  dialog('ENDLESS ESCORT   /   LV. '+game.level,'护送结算',
    `<div class="results">
      <div class="payout"><span>${reason}<small>遭遇 ${game.wave} 波尸潮</small></span>
        <b>${icon('coin')} +${total}</b></div>
      ${rows.map(([label,value,earned])=>`<div><span>${label}</span><strong>${value}</strong><b>+${earned}</b></div>`).join('')}
      <footer>${account.persistent ? '金币余额' : '存档不可用，仅本页有效'}<b>${icon('coin')} ${account.coins}</b></footer>
    </div>`,
    [['再次护送',start],['改造工坊',()=>{menu();workshop.open()}],['返回主菜单',menu]])
}

function pause() {
  if (game?.phase !== 'playing') return
  clearInput()
  game.phase = 'paused'
  sound.motor(false)
  motorOn = false
  dialog('PAUSED','暂停护送',
    `<p class="estimate">本局可领取 <b>${icon('coin')} ${earnings(game).total}</b></p>
    <p>直接重开或刷新将放弃本局金币</p>`,
    [['继续护送',resume],['结束并领取',()=>{game.end();results()}],['直接重开',start]])
}
function resume() {
  closeDialog()
  game.phase = 'playing'
  sound.unlock()
}

function menu() {
  closeDialog()
  clearInput()
  game = null
  scene.reset()
  workshop.apply()
  $('menu').hidden = false
  $('workshop').hidden = true
  $('hud').hidden = $('pause').hidden = true
}
function start() {
  const key = $('loadout').elements.equipment.value
  if (key!=='stock' && !account.level(key)) return
  closeDialog()
  clearInput()
  sound.unlock()
  sound.play('select')
  scene.reset()
  receipt = null
  game = createGame(Math.random,(type,a,b)=>{
    if (type === 'end') return account.credit(earnings(a).total)
    if (type === 'pickup') return sound.play('select')
    if (type === 'deliver') {
      const text = a.rescue ? '生还者已上车' : b ? '维修完成 · 车况 +'+Math.round(b) : '维修箱已送回 · 车况完好'
      receipt = { text, until:game.time+2.3 }
      sound.play('select')
      return
    }
    scene.event(type,a,b)
    sound.play(type)
  },key,account.level(key))
  inventory()
  $('menu').hidden = $('workshop').hidden = true
  $('hud').hidden = $('pause').hidden = false
  last = performance.now()
  accumulator = 0
  deathAge = 0
}

function clearInput() {
  keys.clear()
  pointer = null
  $('stick').hidden = true
  input.x = input.z = 0
  input.dash = false
}
$('start').onclick = start
$('help').onclick = help
$('pause').onclick = pause
$('dash').onclick = () => { input.dash = true }
window.addEventListener('blur', () => { clearInput(); pause() })
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })

window.addEventListener('keydown',e=>{
  if (!scene || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.code === 'Escape') {
    if (!$('workshop').hidden) $('back').click()
    else if (!game) closeDialog()
    else if (game.phase === 'paused') resume()
    else pause()
    return
  }
  if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') {
    e.preventDefault()
    if (!game || game.phase === 'ended' && !$('modal').hidden) start()
    else if (game.phase === 'paused') resume()
    return
  }
  if (game?.phase === 'upgrade' && /^[123]$/.test(e.key)) choose(Number(e.key)-1)
  else if (game?.phase === 'playing') {
    keys.add(e.code)
    if (e.code === 'Space') {
      e.preventDefault()
      input.dash = true
    }
  }
})
window.addEventListener('keyup',e=>keys.delete(e.code))
$('world').addEventListener('pointerdown',e=>{
  if (game?.phase !== 'playing' || pointer || e.button !== 0) return
  $('world').setPointerCapture(e.pointerId)
  pointer = { id:e.pointerId,x:e.clientX,y:e.clientY }
  $('stick').hidden = false
  $('stick').style.left = e.clientX+'px'
  $('stick').style.top = e.clientY+'px'
  $('stick').firstElementChild.style.transform = ''
})
$('world').addEventListener('pointermove',e=>{
  if (pointer?.id !== e.pointerId) return
  const dx = e.clientX-pointer.x, dy = e.clientY-pointer.y
  const length = Math.hypot(dx,dy)
  input.x = length > 6 ? dx/length : 0
  input.z = length > 6 ? dy/length : 0
  const k = Math.min(32,length)
  $('stick').firstElementChild.style.transform = `translate(${input.x*k}px,${input.z*k}px)`
})
$('world').addEventListener('lostpointercapture', e=>{
  if (pointer?.id === e.pointerId) clearInput()
})

function frame(now) {
  const active = game?.phase === 'playing'
  const elapsed = Math.max(0, Math.min((now-last)/1000,0.1))
  last = now
  if (!game || active) clock += elapsed
  if (active) {
    if (!pointer) {
      input.x = Number(keys.has('KeyD')||keys.has('ArrowRight')) - Number(keys.has('KeyA')||keys.has('ArrowLeft'))
      input.z = Number(keys.has('KeyS')||keys.has('ArrowDown')) - Number(keys.has('KeyW')||keys.has('ArrowUp'))
    }
    accumulator += elapsed
    while (accumulator >= STEP && game.phase === 'playing') {
      game.step(STEP,input)
      accumulator -= STEP
      input.dash = false
    }
    if (game.phase !== 'playing') {
      clearInput()
      if (game.phase === 'upgrade') showChoices()
      else if (game.hero.hp > 0) results()
    }
  }
  const moving = game?.phase === 'playing' && game.moving
  if (moving !== motorOn) {
    motorOn = moving
    sound.motor(moving)
  }
  const falling = game?.hero.hp === 0 && deathAge < scene.fallDuration
  if (falling) {
    deathAge = Math.min(scene.fallDuration,deathAge+elapsed)
    if (deathAge === scene.fallDuration) results()
  }
  if ($('workshop').hidden) scene.render(game,clock,active || falling ? elapsed : 0,game?.hero.hp === 0 ? deathAge : 0)
  else workshop.preview(clock)
  if (active) hud()
  requestAnimationFrame(frame)
}

try {
  scene = await createScene($('world'))
  workshop = setupWorkshop(scene,sound,start,menu,account)
  window.addEventListener('storage',()=>{
    account.refresh()
    if (!game) workshop.apply()
  })
  menu()
  frame(performance.now())
  $('loading').hidden = true
} catch (error) {
  $('loading').querySelector('p').textContent = '场景加载失败，请检查本地服务和 WebGL 2 支持后刷新页面。'
  console.error(error)
}
