import { childrenOf } from '../equipmentCopies.js'
import { slotCount } from '../compartments.js'
import { dividers } from '../compartmentUI.js'
import { personal, size, carriedMass, worth } from '../cargo.js'
import { lootCatalog } from '../content/loot.js'
import { currentMap, zone } from '../content/maps/index.js'
import { characterOf } from '../content/characters.js'
import {
  accessorySlots,
  kitSlots,
  labels,
  gearId,
  gradeColors,
  parts,
  wearSlots,
  lifeOf,
} from '../kitCatalog.js'
import { partIcon } from '../kitIcon.js'
import { icon } from '../icons.js'
import { squadStatus } from './squad.js'

const { byId } = lootCatalog
const boxes = new Map(currentMap.containers.map((c) => [c.id, c]))
const zones = { rig: '胸挂', pocket: '口袋', pack: '背包', safe: '保险箱' }
const usable = { aid: '补充急救包', kit: '补充急救包', ammo: '补充储备', plate: '恢复护甲' }
const successful = {
  take: '已收入随身装备',
  equip: '已穿戴装备',
  secure: '已移入保险箱',
  restore: '已放回随身装备',
  use: '已使用补给',
  close: '已关闭容器',
}
const failures = {
  storage: '存档写入失败，物品变更已撤回',
  'out-of-range': '请靠近容器后重新搜索',
  stale: '物资已被移动，请重新选择',
  hidden: '搜索尚未完成',
  locked: '容器尚未解锁',
  full: '没有足够的连续空格',
  denied: '当前不能使用或剩余空间不足',
  busy: '正在等待同步，请稍后再试',
}
const outcomes = {
  storage: '存档异常，未确认入库',
  extracted: '撤离成功',
  eliminated: '行动失利',
  abandoned: '已放弃行动',
  disconnected: '连接超时',
  timeout: '行动时间耗尽',
}
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const number = (n) => (n ?? 0).toLocaleString('en-US')
const time = (s = 0) =>
  [Math.floor(s / 60), Math.floor(s % 60)].map((n) => String(Math.max(n, 0)).padStart(2, '0')).join(':')
const action = (type, content, cls = '') =>
  `<button type="button" class="rp-button ${cls}" data-room-action="${type}">${content}</button>`
const art = (id) => {
  const tile = byId[id].tile
  return (
    partIcon(id) ||
    `<i class="atlas" style="--u:${((tile % 4) * 100) / 3}%;--v:${(Math.floor(tile / 4) * 100) / 3}%"></i>`
  )
}
const price = (v) => `<b class="rp-money">◈ ${number(v)}</b>`
const tone = (id) => gradeColors[byId[id]?.grade] || '#9caeb7'
const bar = (title) => `<header class="rp-header">
  <i class="rp-badge">${icon('forward')}</i><b>${title}</b><span>峡谷水电站</span>
  <span class="rp-seat" data-rp="seat"></span>
  <strong data-rp="clock"></strong>
</header>`
const metric = (label, value) => `<div><small>${label}</small><b>${value}</b></div>`
const note = '<div class="rp-fine">本机联机房间　/　独立临时档案</div>'
const inventory = () =>
  bar('随身装备') +
  `
<main class="rp-columns">
  <section class="rp-pane">
    <h2>${icon('pilot')} 干员状态 <small data-rp="name"></small></h2>
    <div class="rp-vitals" data-rp="vitals"></div>
    <div class="rp-worn rp-scroll" data-rp="equipment"></div>
    <div class="rp-line"><span>随身负重</span><b data-rp="mass"></b></div>
  </section>
  <section class="rp-pane">
    <h2>${icon('bag')} 随身物资 <small data-rp="worth"></small></h2>
    <div class="rp-packs rp-scroll" data-rp="personal"></div>
    <div class="rp-choices" data-rp="choices"></div>
  </section>
  <section class="rp-pane" data-rp="source"></section>
</main>
<footer class="rp-foot">
  <span data-rp="hint" role="status"></span>
  ${action('play', '返回行动 <kbd>Tab</kbd>', 'rp-go')}
</footer>`

function welcome(mode) {
  const disconnected = mode === 'disconnected',
    ready = mode === 'ready',
    paused = mode === 'pause'
  const title = { ready: '准备入场', waiting: '等待其他干员', disconnected: '连接中断', pause: '行动菜单' }[
    mode
  ]
  return (
    bar('多人行动') +
    `<div class="rp-intro">
    <div class="rp-intro-text">
      <div class="rp-overline">随时随地搜打撤　　<span data-rp="area"></span></div>
      <h1>${title}</h1>
      <p data-rp="message" role="status"></p>
      ${ready ? '<div class="rp-keys"><kbd>WASD</kbd> 移动　 <kbd>F</kbd> 搜索　 <kbd>Tab</kbd> 背包　 <kbd>M</kbd> 地图　 <kbd>Esc</kbd> 菜单</div>' : ''}
    </div>
    <div class="rp-actions" data-rp="controls">
      ${ready || paused ? action('play', (paused ? '返回行动' : '加入并进入战场') + icon('forward'), 'rp-go') : ''}
      ${disconnected || paused ? action('reconnect', '重新连接', disconnected ? 'rp-go' : '') : ''}
      ${paused ? action('abandon', '放弃行动', 'rp-warning') : ''}
      ${disconnected || mode === 'waiting' ? action('lobby', '返回大厅') : ''}
      ${mode === 'waiting' ? '<div class="rp-wait"><i></i>等待房间就绪</div>' : ''}
    </div>
    ${
      paused
        ? `<div class="rp-actions" data-rp="confirm" hidden>
      <p>放弃后仅保留保险箱物资。</p>
      ${action('confirm', '确认放弃', 'rp-warning')}${action('cancel', '取消')}
    </div>`
        : ''
    }
  </div>${note}`
  )
}

function teamLine({ result: r, squad, actor }) {
  if (r.win && r.together?.length > 1)
    return `<div class="rp-together"><b>${r.together.length} 人同撤</b>${r.together.map(esc).join('　·　')}</div>`
  const mates = squad?.filter((m) => m.id !== actor)
  if (!mates?.length) return ''
  const statuses = mates.map((m) => `${esc(m.name)}　${esc(squadStatus(m))}`)
  return `<div class="rp-squad-status"><b>离场时的队友</b>${statuses.join('　·　')}</div>`
}

function results(snapshot, again) {
  const { result: r } = snapshot
  const exit = currentMap.exits.find((e) => e.id === r.departed)
  const tally = new Map()
  for (const id of r.found) tally.set(id, (tally.get(id) || 0) + 1)
  const cards = Array.from(
    tally,
    ([id, count]) => `<div class="rp-found" style="--tone:${tone(id)}">
    ${art(id)}<span>${esc(byId[id].name)} × ${count}</span>
  </div>`,
  ).join('')
  return (
    bar('行动报告') +
    `<section class="rp-results ${r.win ? '' : 'rp-loss'}">
    <div class="rp-overline">随时随地搜打撤　　${exit ? esc(exit.name) : '行动结束'}</div>
    <h1>${outcomes[r.reason] || (r.win ? '撤离成功' : '行动失利')}</h1>
    ${teamLine(snapshot)}
    <div class="rp-stats">
      ${metric('行动用时', time(r.seconds))}
      ${metric('击败', r.kills ?? 0)}
      ${metric('搜索容器', r.searches ?? 0)}
      ${metric('带出价值', price(r.value))}
    </div>
    <h2>${icon('crate')} ${r.win ? '新获物资' : '保险箱保留的新物资'}　${r.found.length} 件</h2>
    <div class="rp-list rp-scroll">${cards || '<p>本局没有带出新物资</p>'}</div>
    <div class="rp-result-foot">${note}${action('lobby', '返回大厅', again ? '' : 'rp-go')}
    ${again ? action('again', '再来一局 ' + icon('forward'), 'rp-go') : ''}</div>
  </section>`
  )
}

function equipment(p) {
  return kitSlots
    .filter((k) => !accessorySlots.includes(k) || p.gear[k])
    .map((k) => {
      const id = gearId(k, p.gear[k])
      const name = id ? esc(byId[id].name) : '空位'
      const extra = id && wearSlots.includes(k) ? '　' + lifeOf(p, k) + '%' : ''
      return `<div class="rp-slot ${id ? '' : 'rp-unused'}" style="--tone:${tone(id)}" title="${name}">
      <small>${esc(labels[k])}${extra}</small>${id ? art(id) : '<em>＋</em>'}<b>${name}</b>
    </div>`
    })
    .join('')
}

function itemButton(id, pos, index, key) {
  const [w, h] = size(id, pos.rot)
  const taking = key === 'contents',
    item = byId[id]
  const sub = childrenOf(pos)
  const label =
    (taking ? '收取 ' : '') +
    item.name +
    (sub.length ? ' · ' + sub.map((c) => byId[c.id].name).join(' / ') : '')
  return `<button type="button" data-room-action="${taking ? 'take' : 'pick'}" data-key="${key}" data-index="${index}"
    class="rp-item" aria-label="${esc(label)}" title="${esc(label)}　◈ ${number(worth([id], [pos]))}"
    style="--tone:${tone(id)};--w:${w};--h:${h};--tilt:${pos.rot ? 90 : 0}deg;grid-area:${pos.y + 1}/${pos.x + 1}/span ${h}/span ${w}">
    ${art(id)}<span>${esc(item.name)}${sub.length ? '　+' + sub.length : ''}</span>${pos.brought ? '<i class="rp-carried"></i>' : ''}
  </button>`
}

function packs(p) {
  return personal(p, (p.capacity ?? 12) / 4)
    .map((d) => {
      const { zone, key, rows, cols } = d
      let used = 0,
        cells = ''
      p[key].forEach((id, i) => {
        const pos = p.layout[key][i]
        if (pos?.zone !== zone) return
        used += byId[id].area
        cells += itemButton(id, pos, i, key)
      })
      return `<div class="rp-pack">
      <div><b>${zones[zone]}</b><span>${used} / ${slotCount(d)}</span>${zone === 'safe' ? '<small>失利保留</small>' : ''}</div>
      <div class="rp-grid op-grid" style="--cols:${cols};--rows:${rows}">${dividers(d)}${cells}</div>
    </div>`
    })
    .join('')
}

function selection(p, pick) {
  const id = pick && p[pick.key][pick.i]
  if (!id) return '<span>点击物资查看可用操作</span>'
  const safe = pick.key === 'secured'
  const pos = p.layout[pick.key][pick.i]
  const locked = pos?.locked
  const sub = childrenOf(pos)
  return `<div class="rp-line">${esc(byId[id].name)}${price(worth([id], [pos]))}</div>
    ${sub.length ? '<small>随整件转移　' + sub.map((c) => esc(byId[c.id].name)).join(' / ') + '</small>' : ''}
    <div class="rp-row">
    ${
      locked
        ? '物资已锁定'
        : [
            !safe && parts[id] ? action('equip', '穿戴', 'rp-go') : '',
            usable[id] ? action('use', usable[id]) : '',
            safe ? action('restore', '移回随身') : action('secure', '放入保险箱'),
          ].join('')
    }
    </div>`
}

const searchPanel = (name) => `
  <h2>${icon('crate')} ${esc(name)} <small data-rp="progress"></small></h2>
  <div class="rp-scan" data-rp="scan"></div>
  <div class="rp-box rp-scroll"><div class="rp-grid op-grid" style="--cols:4" data-rp="grid"></div></div>
  <div class="rp-source-foot">${action('close', '关闭容器')}${action('all', '全部收取', 'rp-go')}</div>`
const atMap = ({ x, z }) => `left:${50 + x / 11}%;top:${50 + z / 11}%`
function fieldMap(p) {
  const exits = currentMap.exits
  const markers = exits
    .map(
      (e) =>
        `<i title="${esc(e.name)}" class="${e.mode ? 'rp-conditional' : ''}" style="${atMap(e)}">${esc(e.id)}</i>`,
    )
    .join('')
  const nearby = exits
    .filter((e) => !e.mode)
    .map((e) => ({ ...e, d: Math.round(Math.hypot(p.x - e.x, p.z - e.z)) }))
    .sort((a, b) => a.d - b.d)
  return `<h2>${icon('pin')} ${esc(zone(p.x, p.z, p.y))} <small>峡谷水电站</small></h2>
    <div class="rp-tour rp-scroll">
      <div class="rp-map">${markers}<b style="${atMap(p)}"></b></div>
      <div class="rp-line"><b>常规撤离点</b><small>直线距离</small></div>
      ${nearby.map((e) => `<div class="rp-line"><span>${e.id}　${esc(e.name)}</span>${e.d} m</div>`).join('')}
    </div>
    <div class="rp-tip"><kbd>F</kbd> 搜索　 <kbd>G</kbd> 搜索并全部收取</div>`
}

// Keep command state outside of snapshots. Rendering new movement frames must
// not replace a button under a held pointer or reset scrolling.
export function createPanels(root, { send, play, reconnect, abandon, lobby, again }) {
  let mode, snapshot, context, picked, request, batch, hint, revision, source, shown, closeQueued
  const $ = (name) => root.querySelector('[data-rp="' + name + '"]')
  const button = (name) => root.querySelector('[data-room-action="' + name + '"]')
  function text(key, value) {
    const el = $(key)
    if (el && el.textContent !== value) el.textContent = value
  }
  const painted = new Map()
  function render(key, signature, make) {
    if (painted.has(key) && painted.get(key) === signature) return
    painted.set(key, signature)
    $(key).innerHTML = make()
  }
  function notify(message, bad = false) {
    hint = { message, bad, until: performance.now() + 2600 }
    showHint()
  }
  function showHint() {
    const active = hint && performance.now() < hint.until
    text('hint', active ? hint.message : '点击收取　/　右键快速移入或移出保险箱')
    $('hint').classList.toggle('rp-alert', !!(active && hint.bad))
  }
  function issue(type, fields) {
    if (request) return false
    const seq = send(type, fields)
    if (!seq) {
      batch = null
      notify(failures.busy, true)
      return false
    }
    request = { seq, type }
    return true
  }
  // Send one item per acknowledged revision, waiting for any hidden cells.
  // Skip pieces that do not fit. Another player's revision stops the batch.
  function advanceBatch() {
    const { search } = snapshot
    if (!batch || request) return
    if (search?.id !== batch.id || search.revision !== batch.revision) {
      batch = null
      notify(failures.stale, true)
      return
    }
    if (batch.index < search.items.length) {
      issue('take', { box: search.id, index: batch.index, revision: search.revision })
    } else if (search.items.length >= search.total) {
      const { taken, index } = batch
      batch = null
      const messages = []
      if (taken) messages.push('已收取 ' + taken + ' 件物资')
      if (index) messages.push('剩余物资无法放入')
      notify(messages.join('　') || '容器已空', !!index)
    }
  }
  function takeAll() {
    if (mode !== 'bag' || !snapshot?.search || request || batch) return
    const { id, revision } = snapshot.search
    batch = { id, revision, index: 0, taken: 0 }
    advanceBatch()
    drawSearch()
  }
  function consumeReceipt() {
    if (!request || snapshot.ack < request.seq) return
    const { seq, type } = request
    const code = snapshot.receipts.find((r) => r.seq === seq)?.code
    request = null
    if (batch) {
      if (code === 'ok') {
        batch.taken++
        batch.revision++
        return
      }
      if (code === 'full') {
        batch.index++
        return
      }
      batch = null
    }
    const ok = code === 'ok'
    notify(ok ? successful[type] : failures[code] || '操作未完成，请重新选择', !ok)
  }
  function drawSearch() {
    const { search, self: p } = snapshot
    const next = search?.id ?? 'map'
    if (source !== next) {
      source = next
      if (search) {
        const name =
          boxes.get(search.id)?.name ||
          snapshot.containers.find((c) => c.id === search.id)?.name ||
          '干员背包'
        $('source').innerHTML = searchPanel(name)
      } else $('source').innerHTML = fieldMap(p)
      shown = 0
      revision = null
    }
    if (!search) return
    const { items, layout, total } = search
    const scanning = items.length < total
    text(
      'progress',
      scanning
        ? '搜索中　' + items.length + ' / ' + total
        : total
          ? '搜索完毕　' + total + ' 件'
          : '容器已空',
    )
    $('scan').classList.toggle('rp-working', scanning)
    const grid = $('grid')
    if (revision !== search.revision) {
      revision = search.revision
      shown = 0
      grid.replaceChildren()
    }
    if (shown !== items.length || !shown) {
      let rows = 4
      items.forEach((id, i) => {
        const pos = layout?.[i] ?? { x: 0, y: i * 4, rot: false }
        rows = Math.max(rows, pos.y + size(id, pos.rot)[1])
        if (i >= shown) grid.insertAdjacentHTML('beforeend', itemButton(id, pos, i, 'contents'))
      })
      shown = items.length
      grid.style.setProperty('--rows', rows)
    }
    const all = button('all')
    all.disabled = !total || (!!request && !batch)
    const label = batch ? '停止收取' : '全部收取'
    if (all.textContent !== label) all.textContent = label
    button('close').disabled = !!request && !batch
  }
  function choices() {
    const p = snapshot.self
    render('choices', JSON.stringify(picked), () => selection(p, picked))
    for (const el of $('personal').querySelectorAll('[data-index]')) {
      const active = el.dataset.key === picked?.key && Number(el.dataset.index) === picked.i
      el.classList.toggle('rp-selected', active)
    }
  }
  function drawBag() {
    const { self: p } = snapshot
    consumeReceipt()
    if (closeQueued && !request) {
      closeQueued = false
      if (snapshot.search) issue('close')
    }
    advanceBatch()
    text('name', characterOf(p).name + '　/　' + characterOf(p).callSign)
    render('vitals', [p.hp, p.armor, p.meds, p.ammo, p.reserve].join('/'), () =>
      [
        metric('生命', Math.ceil(p.hp)),
        metric('护甲', Math.ceil(p.armor)),
        metric('急救包', p.meds),
        metric('弹量', p.ammo + ' / ' + p.reserve),
      ].join(''),
    )
    render('equipment', JSON.stringify([p.gear, p.condition]), () => equipment(p))
    if (picked && picked.inventory !== p.inventory) picked = null
    render('personal', p.inventory, () => {
      const items = [...p.bag, ...p.secured]
      text('mass', carriedMass(p).toFixed(1) + ' kg')
      text('worth', '◈ ' + number(worth(items, [...p.layout.bag, ...p.layout.secured])))
      return packs(p)
    })
    choices()
    drawSearch()
    showHint()
  }
  function update(state, info = {}) {
    if (!mode) return
    snapshot = state
    context = { ...context, ...info }
    const note = root.querySelector('.rp-fine')
    if (note && context.persistent)
      note.textContent = context.code
        ? '在线行动　/　' + context.code + '　/　服务器保存'
        : '独立多人档案　/　本机保存'
    const self = state?.self
    text('seat', state?.actor ?? context.seat ?? '')
    text('clock', self ? time(self.remaining) : context.count ? context.count + ' 人房间' : '')
    if (mode === 'bag') {
      if (self) drawBag()
      return
    }
    if (mode === 'result') return
    text('area', self ? zone(self.x, self.z, self.y) : '峡谷水电站')
    const defaults = {
      ready: '搜索物资，抵达撤离点并停留 5 秒。所有席位加入后开始行动。',
      waiting: context.code
        ? '正在等待其他干员载入地图，全员到齐后自动进入战场。'
        : '请使用各自的席位链接加入。全员到齐后将自动进入战场。',
      disconnected: '连接已断开，请尽快重新连接。',
      pause: '对局仍在继续，注意剩余时间。',
    }
    text('message', context.message || defaults[mode])
  }
  function hide() {
    mode = null
    snapshot = null
    picked = request = batch = hint = source = revision = null
    closeQueued = false
    painted.clear()
    root.hidden = true
    delete root.dataset.mode
    root.replaceChildren()
  }
  function show(next, state, info = {}) {
    if (next === mode) return update(state, info)
    hide()
    mode = next
    context = {}
    root.dataset.mode = mode
    root.style.setProperty(
      '--supply',
      'url("' +
        (globalThis.spillwayAssets?.['supply.png'] || new URL('assets/supply.png', document.baseURI).href) +
        '")',
    )
    root.style.setProperty(
      '--rp-map',
      'url("' +
        (globalThis.spillwayAssets?.['watershed.jpg'] ||
          new URL('assets/watershed.jpg', document.baseURI).href) +
        '")',
    )
    root.innerHTML =
      mode === 'bag' ? inventory() : mode === 'result' ? results(state, info.again) : welcome(mode)
    root.hidden = false
    update(state, info)
  }
  function transfer(type) {
    if (!picked || request || batch) return
    const { key, i: index, inventory } = picked
    issue(type, { index, inventory, ...(type === 'use' ? { key } : {}) })
  }
  function select(target) {
    picked = { key: target.dataset.key, i: Number(target.dataset.index), inventory: snapshot.self.inventory }
    choices()
  }
  function singleTake(target) {
    const { search } = snapshot
    if (!search || request || batch) return
    issue('take', { box: search.id, index: Number(target.dataset.index), revision: search.revision })
  }
  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-room-action]')
    if (!target || !mode || target.disabled) return
    const type = target.dataset.roomAction
    switch (type) {
      case 'play':
        return play()
      case 'reconnect':
        return reconnect()
      case 'again':
        return again()
      case 'lobby':
        return lobby()
      case 'abandon':
      case 'cancel':
        $('confirm').hidden = type === 'cancel'
        $('controls').hidden = type === 'abandon'
        return
      case 'confirm':
        if (!$('confirm').hidden) abandon()
        return
      case 'pick':
        return select(target)
      case 'take':
        return singleTake(target)
      case 'all':
        if (batch) {
          batch = null
          drawSearch()
          return
        }
        return takeAll()
      case 'close':
        batch = null
        if (request) closeQueued = true
        else issue('close')
        return
      case 'equip':
      case 'use':
      case 'secure':
      case 'restore':
        transfer(type)
    }
  })
  root.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    if (mode !== 'bag') return
    const target = event.target.closest('[data-index]')
    if (!target) return
    if (target.dataset.key === 'contents') return singleTake(target)
    select(target)
    transfer(picked.key === 'secured' ? 'restore' : 'secure')
  })
  return { show, update, hide, takeAll }
}
