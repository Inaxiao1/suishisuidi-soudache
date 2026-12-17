import { gameStats, gameDamage } from '../simulation/gameStats.js'
import { gearOf } from '../kitCatalog.js'

// The same small panel sits inside the three hosts (inventory, workshop and kit).
// Carry a snapshot of model tiers only. No save, market or copy metadata belongs here.
const primary = [
  ['damage', '基础伤害', 'M2 8h8l4 4-4 4H2m4-5h4m4-5 2-3m2 6 4-2m-4 8 4 2m-8 1 2 3'],
  ['range', '优势射程', 'M2 12h15m-4-4 4 4-4 4M21 5v14M3 9v6', ' 米'],
  ['control', '后坐力控制', 'M4 19V7m-3 3 3-3 3 3M5 20h14m-3-3 3 3-3 3M9 15l3-5 4 2 4-8'],
  ['handling', '操控速度', 'M6 6h11l5 6-10 6H3m6-9 5 3-6 3M2 9h3m-4 3h5'],
  ['stability', '据枪稳定性', 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M1 12h8m6 0h8M12 1v8m0 6v8M10 12h4m-2-2v4'],
  ['hip', '腰际射击精度', 'M2 12h5m10 0h5M12 2v5m0 10v5M10 12h4m-2-2v4'],
]
const groups = primary.filter(([id]) => id !== 'range')
const metresPerSecond = (value) => `每秒 ${value} 米`
const secondary = [
  ['armor', '护甲伤害'],
  ['rpm', '射速', ' RPM'],
  ['capacity', '容量'],
  ['mode', '开火模式'],
  ['speed', '枪口初速', metresPerSecond],
  ['sound', '枪声传播距离', ' 米'],
]
const descriptions = {
  damage: '拖动标尺，查看不同距离下未受防护时的分部位伤害。',
  control: '分别显示游戏里的上下与左右偏移。控制分数越高，对应方向的偏移倍率越小。',
  handling: '影响进入瞄准的用时、结束奔跑后的恢复用时和瞄准移动速度。换弹与切换装备单独计时。',
  stability: '影响瞄准时的呼吸与移动晃动、屏息时长、屏息时后坐力、受击时的视角上抬及开火时的镜头抖动。',
  hip: '显示未进入瞄准时的游戏散布。分数可超过 100，范围图按当前数值与原值等比例绘制。',
}
const icon = (d) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
const number = (v, n = 2) => (typeof v === 'string' ? v : String(Number(v.toFixed(n))))
const polarity = (delta) => (delta > 0 ? 'ga-up' : delta < 0 ? 'ga-down' : '')
const signed = (v) => `${v > 0 ? '+' : ''}${number(v)}`
const fmt = (value, unit, digits) => typeof unit === 'function' ? unit(number(value, digits)) : number(value, digits) + unit
function difference(value, old, unit = '', lower = false) {
  if (typeof value === 'string' || number(value) === number(old)) return fmt(value, unit)
  const delta = Number((value - old).toFixed(2))
  const amount = `${number(value)}<span class="ga-delta">(${signed(delta)})</span>`
  return `<span class="${polarity(lower ? -delta : delta)}">${fmt(amount, unit)}</span>`
}
function meter(value, original) {
  // Preserve the interval past 100 when a build exceeds the ordinary scale.
  const scale = 100 / Math.max(100, value, original)
  const low = Math.min(value, original) * scale
  const length = Math.abs(value - original) * scale
  return `<span class="ga-meter" aria-hidden="true"><i style="width:${low}%"></i><i style="width:${length}%" class="${polarity(value - original)}"></i>${length ? `<u style="left:${original * scale}%"></u>` : ''}</span>`
}
function headline([key, name, symbol, unit], next, prev) {
  return `<span class="ga-key">${icon(symbol)}${name}</span><span class="ga-amount">${difference(next[key], prev[key], unit)}</span>${meter(next[key], prev[key])}`
}
// Non-interactive raid readout, with the same labels, units and scales as the bench.
export function statLines(stats) {
  return `<div class="ga-summary">${primary.map(row =>
    `<div class="ga-line">${headline(row, stats, stats)}</div>`).join('')}</div>`
}

function getView({ gear, base, initial, moduleOn }) {
  const naked = { weapon: gear.weapon }
  const active = gameStats(gear, moduleOn)
  const prev = gameStats(initial ? naked : base)
  const next = initial ? prev : active
  return { next, prev, initial, moduleOn, hasModule: active.hasModule }
}
function controls({ initial, moduleOn, hasModule }) {
  return `${hasModule ? `<button type="button" data-attr-module role="checkbox" aria-checked="${moduleOn}" title="仅预览镭射开启时的属性" ${initial ? 'disabled' : ''}><i></i>镭射预览</button>` : ''}
 <button type="button" data-attr-reset role="checkbox" aria-checked="${initial}" title="仅显示同型号未改装时的属性"><i></i>初始属性</button>`
}
function summaryContents(state) {
  const view = getView(state)
  const { next, prev } = view
  const secondaryRows = secondary
    .map(
      ([key, name, unit]) =>
        `<div class="ga-secondary"><span>${name}</span><span>${difference(next[key], prev[key], unit, key === 'sound')}</span></div>`,
    )
    .join('')
  return `<div class="ga-fields">${primary.map((row) => `<button type="button" class="ga-line" data-attr-open="${row[0]}" aria-haspopup="dialog" title="查看${row[1]}详情">${headline(row, next, prev)}</button>`).join('')}</div>
 <div class="ga-options">${controls(view)}</div>
 <div class="ga-aux" ${state.folded ? 'hidden' : ''}>${secondaryRows}</div>
 <div class="ga-bottom">
   <button type="button" data-attr-open="all" aria-haspopup="dialog">${icon('M4 5h2M10 5h10M4 12h2M10 12h10M4 19h2M10 19h10')}详细属性</button>
   ${state.compact ? `<button type="button" data-attr-more aria-expanded="${!state.folded}">${state.folded ? '更多' : '收起'}${icon('M5 9l7 7 7-7')}</button>` : ''}
 </div>`
}

export function attributeSummary(gear, { base, compact = false } = {}) {
  if (!gear?.weapon) return ''
  const value = gearOf({ gear })
  if (!value.weapon) return ''
  const original = gearOf({ gear: base?.weapon === value.weapon ? base : { weapon: value.weapon } })
  const state = { gear: value, base: original, initial: false, moduleOn: false, compact, folded: compact }
  return `<div class="ga-summary" data-attr-state='${JSON.stringify(state)}'>${summaryContents(state)}</div>`
}

// Original, front-facing operator diagram. Its centre line is x=0. The same
// drawing at different scales keeps references aligned across the five tabs.
function figure(x, y, scale) {
  const side = `
 <path fill="#394451" d="M-10 38l-9-1-7 5-5 13-5 8-5 19-7 13 5 4 11-12 8-15 6-10 2 23-4 12v11l20 3V37Z"/>
 <path d="M-19 39l-5 6-6 13 9 4 6-12m-15 6 10 4m-8-13 8 4m-11 11 5 4-9 13m5-13-11 20 6 4m-2-13 5 5M-44 90l6 5m-5-8 7 4" fill="#2f3742"/>
 <path d="M-45 92l-5 5-2 8 2 6h2l-1-8 4-3-1 6 2 1 4-8-1-4Z" fill="#3b4650"/>
 <path d="M-19 95l18 9-2 36-1 14 1 6-4 22-2 19 2 7-1 9-5 2-10-2 1-8 3-7-3-25 1-16-1-7 1-10-3-25Z" fill="#313945"/>
 <path d="M-20 96l6 17-1 20 3 9m-7-13-3-4M-9 114l1 26 3 5m-15 23 4 19m12-25-7 7 1 17m-10-14 7 2m-8 7 10 3m-7 7 9-1" fill="none"/>
 <path d="M-22 111l12 2-2 14-10-2Zm0 4 12 2m-4-2-2 4M-21 144l10-2 4 5-2 12-10 1-3-6ZM-19 149l8-2v8l-6 1Z" fill="#3b4350"/>
 <path d="M-18 191l9-1v9l2 7v11l-11 2-6-2 1-9 4-8Zm-5 18 14-1m-12-5 10-1m-11 11h14m-9-18 7 2m-9 2 9-4" fill="#2c353f"/>
 <path d="M-6 33l-11 2-4 7 3 14 2 17h14V53l-9-5Zm-11 3 7 2m-9 2 9 3" fill="#45515a"/>
 <path d="M-18 77l15 1v12h-16Zm-3 4h5v11h-6Zm4 1 14 1" fill="#454e56"/>`
  return `<g transform="translate(${x} ${y}) scale(${scale})" stroke-width=".72" stroke="#909da5" stroke-linecap="round" stroke-linejoin="round">
 <g fill="#2b3540"><path d="M-8 22l-2 24H9L7 22Z"/>
 ${side}<g transform="scale(-1 1)">${side}</g>
 <path d="M-12 17v-6Q-10 1 0 1t12 10v8l-3 8-5 6H-4l-5-6Z" fill="#46545d"/>
 <path d="M-11 17l8-2H6l5 2-2 5-5 3H-5l-4-3Z" fill="#161f27"/>
 <path d="M-11 14h21l-2 13-5 5h-6l-5-5ZM-13 13Q-12 2 0 2t13 11l-3 3-5-3H-7l-3 3ZM-8 5l1 8m14 0L8 5M-4 9h8v5h-8Z" fill="#303944"/>
 <path d="M-13 16h3v8h-3l-1-5Zm26 0h-3v8h3l1-5ZM-11 22l6 5h4" fill="#3c4750"/>
 <path d="M-14 57l4-10H9l5 10 2 22H-16Z" fill="#3d4954"/>
 <path d="M-12 56h24m-25 4h26m-26 4h26m-26 4h26M-6 49H6v5H-6Z" fill="#2b3540"/>
 <path d="M-15 68h30v11h-30Zm0 3h30m-20-3v11M5 68v11M-17 85h34v8h-34Zm12 1H5v6H-5Z" fill="#34414c"/>
 <path d="M-7 98h14l1 5-2 6H-6l-2-6Z"/></g></g>`
}
const chartWidth = 296
const chartHeight = 151
const plot = 'translate(28 5)'
const tick = (x, y, w, h) =>
  `<path d="M${x} ${y}h${w}v${h}" stroke="#adbecf30" fill="none" stroke-width=".7"/>`
function stepCurve(stats, end, color) {
  let d = 'M0 0'
  for (const { to, factor } of stats.falloff)
    d += 'V' + (1 - factor) * chartHeight + 'H' + Math.min(1, to / end) * chartWidth
  return `<path d="${d}" stroke="${color}" stroke-width="1.2" fill="none" stroke-linejoin="round"/>`
}
function bodyChart() {
  const labels = [
    ['head', 32, 31, 109],
    ['body', 32, 86, 106],
    ['limb', 199, 88, 136],
    ['limb', 199, 120, 159],
    ['limb', 199, 187, 130],
    ['limb', 199, 238, 130],
  ]
  return `<svg class="ga-diagram" viewBox="0 0 224 278" role="img" aria-label="游戏角色各部位伤害">
  ${figure(112, 8, 1.17)}
  ${labels.map(([zone, x, y, to]) => `<path d="M${x} ${y}H${to}" stroke="#b4c5d18a" stroke-width=".7"/><circle cx="${to}" cy="${y}" r="1.4" fill="#cedde8"/><text data-ga-zone="${zone}" x="${x + (x < 100 ? -6 : 5)}" y="${y + 3.8}" text-anchor="${x < 100 ? 'end' : 'start'}"></text>`).join('')}
 </svg>`
}
function damageChart(next, prev, distance) {
  const end = next.falloff.at(-1).to
  const changed = JSON.stringify(next.falloff) !== JSON.stringify(prev.falloff)
  return `<div class="ga-subtitle"><strong>伤害衰减倍率</strong><output data-ga-factor></output></div>
 <div class="ga-curve">
 <svg viewBox="0 0 335 183" class="ga-graph" aria-hidden="true">
   <g transform="${plot}">
     ${Array.from({ length: 6 }, (_, i) => `${tick(0, (i * chartHeight) / 5, chartWidth, 0)}<text x="-7" y="${(i * chartHeight) / 5 + 4}" text-anchor="end">${(1 - i / 5).toFixed(1)}</text>`).join('')}
     ${Array.from({ length: 5 }, (_, i) => `${tick((i * chartWidth) / 4, 0, 0, chartHeight)}<text x="${(i * chartWidth) / 4}" y="169" text-anchor="${i === 4 ? 'end' : 'middle'}">${(i * end) / 4}${i === 4 ? ' (米)' : ''}</text>`).join('')}
     ${changed ? stepCurve(prev, end, '#bac6cd80') : ''}
     ${stepCurve(next, end, changed ? '#58c5f5' : '#b4c2ce')}
     <path data-ga-mark stroke="#adccdb" stroke-width=".75" stroke-dasharray="3 3" fill="none"/>
     <circle data-ga-dot r="3" fill="#daf1ff" stroke="#4286ba" stroke-width="1.3"/>
   </g>
 </svg>
 <input type="range" min="0" max="${end}" value="${distance}" data-attr-distance aria-label="查看距离" step="1">
 </div>
 ${
   changed
     ? legend([
         ['原值', '#aab7c4'],
         ['当前', '#58c5f5'],
       ])
     : ''
 }`
}
function showDistance(sheet, next, distance) {
  const { factor } = next.falloff.find(({ to }) => to >= distance) ?? next.falloff.at(-1)
  const x = (distance * chartWidth) / next.falloff.at(-1).to
  const dot = sheet.querySelector('[data-ga-dot]')
  dot.setAttribute('cx', x)
  dot.setAttribute('cy', (1 - factor) * chartHeight)
  sheet.querySelector('[data-ga-mark]').setAttribute('d', `M${x} 0V${chartHeight}`)
  sheet.querySelector('[data-ga-factor]').textContent = `${distance} 米　${number(factor, 3)}×`
  sheet
    .querySelector('[data-attr-distance]')
    .setAttribute('aria-valuetext', `${distance} 米，倍率 ${number(factor, 3)}`)
  for (const el of sheet.querySelectorAll('[data-ga-zone]'))
    el.textContent = gameDamage(next, distance, el.dataset.gaZone)
}

const details = {
  control: [
    ['vertical', '垂直后坐力控制'],
    ['horizontal', '水平后坐力控制'],
    ['kickV', '垂直偏移倍率', '×', true],
    ['kickH', '水平偏移倍率', '×', true],
  ],
  handling: [
    ['adsMs', '当前开镜时间', ' ms', true],
    ['sprintMs', '当前跑停恢复时间', ' ms', true],
    ['walkSpeed', '开镜时移动速度', metresPerSecond],
  ],
  stability: [
    ['sway', '当前呼吸晃动范围', '°', true],
    ['holdSeconds', '当前屏息时长', ' 秒'],
    ['holdControl', '当前屏息状态后坐力减免', '×', true],
    ['flinch', '当前受击上抬倍率', '×', true],
    ['movingSway', '当前移动稳定性', '×', true],
    ['shake', '当前开火时镜头稳定性', '×', true],
  ],
  hip: [
    ['spread', '当前站姿腰际射击散布范围', '°', true],
    ['maxSpread', '站姿最大开火射击散布范围', '°', true],
  ],
}
const light = '#c5d2dd'
const mint = '#58c5f5'
const coral = '#e78982'
function legend(items) {
  return `<div class="ga-legend">${items.map(([caption, color]) => `<span style="--ga-color:${color}"><i></i>${caption}</span>`).join('')}</div>`
}
function lines(id, next, prev) {
  return `<div class="ga-breakdown">${details[id]
    .map(([k, label, unit = '', lower]) => {
      const format = (v) => fmt(v, unit, ['sway', 'maxSpread', 'spread'].includes(k) ? 3 : 2)
      const changed = format(next[k]) !== format(prev[k])
      const dir = polarity((next[k] - prev[k]) * (lower ? -1 : 1))
      return `<div data-ga-detail="${k}"><span>${label}</span><span>${changed ? `<span class="ga-was">${format(prev[k])}</span><i class="${dir}">➜</i>` : ''}${format(next[k])}</span></div>`
    })
    .join('')}</div>`
}
function dispersion(id, next, prev) {
  const hip = id === 'hip'
  const layers = hip
    ? [
        ['movingSpread', '站立移动时散布范围', light],
        ['spread', '站立静止时散布范围', mint],
        ['maxSpread', '最大散布范围', coral],
      ]
    : [
        ['sway', '呼吸晃动范围', light],
        ['holdSway', '屏息时呼吸晃动范围', mint],
      ]
  const radius = hip ? 72 : 40
  const scale = radius / Math.max(hip ? 0.8 : 0.2, ...layers.flatMap(([k]) => [next[k], prev[k]]))
  const paths = layers
    .map(
      ([k, , color]) =>
        `<circle r="${next[k] * scale}" stroke="${color}" fill="${color}" stroke-width="1.1" fill-opacity=".052"/>`,
    )
    .join('')
  return `<svg class="ga-visual" viewBox="0 0 224 224" aria-hidden="true">
  <circle cx="112" cy="112" r="111" fill="#0a122441"/>
  <path d="M112 0V224M0 112H224" stroke="#95afc226" stroke-width=".75"/>
  ${hip ? figure(112, 15, 0.91) : figure(112, 104, 0.34)}
  <g transform="translate(112 112)">
    ${paths}
    <path d="M-4 0h8M0 -4v8" stroke="#e1ecf2" stroke-width=".85"/>
  </g>
 </svg>
 ${legend(layers.map(([k, label, color]) => [`${label}　${number(next[k], 3)}°`, color]))}`
}
function comparison(id, next, prev) {
  const control = id === 'control'
  const fields = control ? details[id].slice(2) : details[id]
  return `<svg class="ga-visual" viewBox="0 0 224 224" role="img" aria-label="分项变化图">
  ${fields
    .map(([k, label], i) => {
      const scale = 168 / Math.max(prev[k], next[k])
      const y = control ? 48 + i * 90 : 28 + i * 69
      const color =
        next[k] === prev[k] ? light : (next[k] - prev[k]) * (k === 'walkSpeed' ? 1 : -1) > 0 ? mint : coral
      return `<g transform="translate(22 ${y})">
    <text x="0" y="0">${label}</text>
    <path d="M0 10h180M0 20h180" stroke="#8fabc119" stroke-width="5"/>
    <path d="M0 10h${prev[k] * scale}" stroke="#8499ab" stroke-width="5"/>
    <path d="M0 20h${next[k] * scale}" stroke="${color}" stroke-width="5"/>
   </g>`
    })
    .join('')}
 </svg>
 ${legend([
   ['原值', '#8499ab'],
   ['当前', mint],
 ])}`
}
function sheetContents(state) {
  const view = getView(state)
  const { next, prev } = view
  const id = state.tab
  const row = groups.find(([key]) => key === id)
  const chartTitle = {
    damage: '分部位伤害',
    stability: '呼吸晃动图例',
    hip: '腰际散布图例',
    handling: '操控变化',
    control: '偏移倍率',
  }
  const visual =
    id === 'damage'
      ? bodyChart()
      : id === 'stability' || id === 'hip'
        ? dispersion(id, next, prev)
        : comparison(id, next, prev)
  return `<div class="ga-banner">
    <h2>${icon('M12 2 2 20h20L12 2Zm0 6v5m0 2v2')}详细属性</h2>
    <div class="ga-options">${controls(view)}</div>
  </div>
  <section class="ga-sheet">
    <nav aria-label="属性分类">${groups.map(([key, name]) => `<button type="button" data-attr-tab="${key}" aria-pressed="${id === key}">${name}</button>`).join('')}</nav>
    <div class="ga-pane">
      <div class="ga-over">
        <div class="ga-line">${headline(row, next, prev)}</div>
        <p>${descriptions[id]}</p>
        ${id === 'damage' ? damageChart(next, prev, state.distance) : `<div class="ga-subtitle"><strong>${row[1]}细分属性</strong></div>${lines(id, next, prev)}`}
      </div>
      <div class="ga-side">
        <div class="ga-subtitle"><strong>${chartTitle[id]}</strong></div>
        ${visual}
      </div>
    </div>
  </section>
  <button type="button" data-attr-close><kbd>Esc</kbd> 返回</button>`
}
let openSheet
export function isAttributesOpen() {
  return !!openSheet?.open
}

const updateFlag = (state, btn) => {
  if (btn.hasAttribute('data-attr-reset')) state.initial = !state.initial
  else if (btn.hasAttribute('data-attr-module')) state.moduleOn = !state.moduleOn
  else if (btn.hasAttribute('data-attr-more')) state.folded = !state.folded
}
const flagSelector = (btn) =>
  btn.hasAttribute('data-attr-reset')
    ? '[data-attr-reset]'
    : btn.hasAttribute('data-attr-module')
      ? '[data-attr-module]'
      : '[data-attr-more]'
function openDetail(summary, state, btn) {
  if (isAttributesOpen()) return
  const sheet = document.createElement('dialog')
  openSheet = sheet
  sheet.dataset.attributes = ''
  sheet.setAttribute('aria-label', '详细属性')
  const key = btn.dataset.attrOpen
  state.tab = groups.some(([k]) => k === key) ? key : 'damage'
  state.distance = key === 'range' ? getView(state).next.range : 0
  function paint(selector) {
    sheet.innerHTML = sheetContents(state)
    if (state.tab === 'damage') showDistance(sheet, getView(state).next, state.distance)
    if (selector) sheet.querySelector(selector)?.focus({ preventScroll: true })
  }
  function close() {
    if (sheet.open) sheet.close()
  }
  // Losing the containing view (e.g. a match launch or server reconnect)
  // must not leave an inert game behind an orphaned native dialog.
  const parent = summary.closest('#ops') || summary.parentNode
  const observer = new MutationObserver(() => {
    if (!summary.isConnected) close()
  })
  observer.observe(parent, { childList: true, subtree: true })
  sheet.addEventListener('click', (e) => {
    e.stopPropagation()
    const button = e.target.closest('button')
    if (!button) {
      if (e.target === sheet) close()
      return
    }
    if (button.hasAttribute('data-attr-close')) return close()
    if (button.dataset.attrTab) {
      state.tab = button.dataset.attrTab
      paint('[data-attr-tab][aria-pressed=true]')
    } else {
      updateFlag(state, button)
      paint(flagSelector(button))
    }
  })
  sheet.addEventListener('input', (e) => {
    if (e.target.hasAttribute('data-attr-distance')) {
      state.distance = e.target.valueAsNumber
      showDistance(sheet, getView(state).next, state.distance)
    }
  })
  sheet.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    if (
      e.target.hasAttribute('data-attr-tab') &&
      ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.key)
    ) {
      e.preventDefault()
      const delta = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1
      state.tab =
        groups[(groups.findIndex(([k]) => k === state.tab) + delta + groups.length) % groups.length][0]
      paint('[data-attr-tab][aria-pressed=true]')
      sheet
        .querySelector('[data-attr-tab][aria-pressed=true]')
        .scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  })
  sheet.addEventListener(
    'close',
    () => {
      observer.disconnect()
      if (openSheet === sheet) openSheet = null
      sheet.remove()
      if (summary.isConnected) {
        const visible = btn.matches(':focus-visible')
        const { tab, distance, ...kept } = state
        summary.dataset.attrState = JSON.stringify(kept)
        summary.innerHTML = summaryContents(kept)
        if (visible) summary.querySelector(`[data-attr-open="${key}"]`)?.focus({ preventScroll: true })
      }
    },
    { once: true },
  )
  document.body.append(sheet)
  paint()
  sheet.querySelector('[data-attr-tab][aria-pressed=true]').autofocus = true
  sheet.showModal()
}

// A lobby repaints its contents often. Delegate once per host while allowing
// settings and selections to remain scoped to the summary that opened them.
const attached = new WeakSet()
export function bindAttributes(root) {
  if (attached.has(root)) return
  attached.add(root)
  root.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest('.ga-summary button')
      if (!btn || btn.disabled) return
      const summary = btn.closest('.ga-summary')
      if (!summary || !root.contains(summary)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const state = JSON.parse(summary.dataset.attrState)
      if (btn.hasAttribute('data-attr-open')) return openDetail(summary, state, btn)
      const visible = btn.matches(':focus-visible')
      updateFlag(state, btn)
      summary.dataset.attrState = JSON.stringify(state)
      summary.innerHTML = summaryContents(state)
      if (visible) summary.querySelector(flagSelector(btn))?.focus({ preventScroll: true })
    },
    true,
  )
}
