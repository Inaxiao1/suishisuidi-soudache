import { ammunition, boxRounds } from '../content/ammunition.js'
import { fitsAmmo } from '../simulation/ammo.js'
import { gameMark } from '../branding.js'
import { drawFallen } from './raidLoot.js'
import { bindInspector, weaponDetail } from './weaponDetail.js'
import { settingsView } from './controlSettings.js'
import { keyHint, mobile, playHints } from './controls.js'
import { caseTitle } from '../content/maps/furnishing.js'
import { num, currency } from '../currency.js'
import { childrenOf, packedGear } from '../equipmentCopies.js'
import {
  inventoryColumns,
  firearm,
  equipment,
  shelves,
  itemCell,
  copyNote,
  art,
  tint as tone,
} from './inventoryView.js'
import { escapeHtml as esc } from './lobbyText.js'
import { rankOf } from '../content/rank.js'
import { rankBadgeSvg } from './rankBadges.js'
import { appearanceOf } from '../kit.js'
import { carriedTotals } from '../packingRoom.js'
import { collected } from '../rules.js'
import { size, worth } from '../cargo.js'
import { bindRaidPacking, raidRegions } from './packing.js'
import { lootCatalog } from '../content/loot.js'
import { currentMap, zone } from '../content/maps/index.js'
import { accessorySlots, compatible, gunSlots, parts } from '../kitCatalog.js'
import { LOOT_HEIGHT, LOOT_RADIUS } from '../simulation/interaction.js'
import { icon } from '../icons.js'
import { squadStatus } from './squad.js'

const { byId } = lootCatalog
const boxes = new Map(currentMap.containers.map((c) => [c.id, c]))
const usable = { aid: '急救', kit: '使用医疗箱', plate: '恢复护甲' }
const successful = {
  open: '已查看地面物资',
  swap: '物品已互换',
  take: '已收入随身装备',
  repack: '已调整物资位置',
  equip: '已穿戴装备',
  gear: '装备已更新',
  secure: '已移入安全箱',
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
  incompatible: '装备栏或枪械型号不匹配',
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

const time = (s = 0) =>
  [Math.floor(s / 60), Math.floor(s % 60)].map((n) => String(Math.max(n, 0)).padStart(2, '0')).join(':')
const action = (type, content, cls = '') =>
  `<button type="button" class="rp-button ${cls}" data-room-action="${type}">${content}</button>`
const price = (v) => `<b class="rp-money">${currency(v)}</b>`
const bar = (title) => `<header class="rp-header">
  <i class="rp-badge">${gameMark}</i><b>${title}</b><span>峡谷水电站</span>
  <span class="rp-seat" data-rp="seat"></span>
  <strong data-rp="clock"></strong>
</header>`
const metric = (label, value) => `<div><small>${label}</small><b>${value}</b></div>`
const note = '<div class="rp-fine"></div>'
const inventory = () => `
<header class="rp-header">
  <div class="sw-wordmark"><i>${gameMark}</i><b>随身装备<small>峡谷水电站</small></b></div>
  <div class="rp-vitals" data-rp="vitals"></div>
  <span class="rp-seat" data-rp="seat"></span>
  <strong data-rp="clock"></strong>
</header>
<main class="rp-inventory">
  <div class="sw-rotate doll" data-orbit title="拖动旋转 · 滚轮缩放 · 双击复位"></div>
  <article class="wh-room">
    ${inventoryColumns({ caption: '本局收获', footer: '<div class="rp-choices" data-rp="choices"></div>' })}
    <section class="rp-pane" data-rp="source"></section>
    <aside class="rp-inspector" data-rp="inspector" role="dialog" aria-labelledby="rp-gun-name" hidden></aside>
  </article>
</main>
<footer class="rp-foot">
  <span data-rp="hint" role="status"></span>
  <button type="button" class="rp-button" data-room-action="ground" hidden>查看地面</button>
  ${action('drop', '丢到地面', 'rp-drop')}
  ${action('play', '返回行动 '+keyHint('Tab'), 'rp-go')}
</footer>`

function welcome(mode, info) {
  const disconnected = mode === 'disconnected',
    paused = mode === 'pause'
  const title = { waiting: '等待其他干员', disconnected: '连接中断', pause: '行动菜单' }[mode]
  return (
    bar(info.arena ? (info.ranked ? '1v1 排位' : '1v1 竞技场') : info.count === 1 ? '单人行动' : '多人行动') +
    `<div class="rp-intro">
    <div class="rp-intro-text">
      <div class="rp-overline">随时随地搜打撤　　<span data-rp="area"></span></div>
      <h1>${title}</h1>
      <p data-rp="message" role="status"></p>
      ${mode === 'waiting' ? '<div class="rp-keys">'+playHints()+'</div>' : ''}
    </div>
    <div class="rp-actions" data-rp="controls">
      ${paused ? action('play', '返回行动' + icon('forward'), 'rp-go') : ''}
      ${paused ? action('settings','操作设置') : ''}
      ${disconnected || (paused && !info.preview) ? action('reconnect', '重新连接', disconnected ? 'rp-go' : '') : ''}
      ${paused ? action('abandon', '放弃行动', 'rp-warning') : ''}
      ${disconnected || mode === 'waiting' ? action('lobby', '返回大厅') : ''}
      ${mode === 'waiting' ? '<div class="rp-wait"><i></i>等待房间就绪</div>' : ''}
    </div>
    ${
      paused
        ? `<div class="rp-actions" data-rp="confirm" hidden>
      <p>${info.arena ? (info.ranked ? '退出排位将按弃赛扣分，仓库装备不受影响。' : '退出本次对决不计排位积分，原装备保留。') : info.practice ? '结束训练后保留原装备，本局物资不带出。' : '放弃后仅保留安全箱物资。'}</p>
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
  if (r.arena) {
    const a = r.arena
    const title = r.reason === 'draw' ? '对决平局' : r.reason === 'abandoned' ? '已退出对决'
      : r.reason === 'disconnected' ? '断线判负' : a.forfeit && r.win ? '对手退出，获胜' : r.win ? '对决胜利' : '对决失利'
    const st = a.stats || { shots: 0, hits: 0, headshots: 0, accuracyPct: 0, headshotPct: 0, avgDamage: 0 }
    const rk = a.ranked && a.rank ? a.rank : null
    const afterRank = rk ? rankOf(rk.afterRp) : null
    const sign = (v) => (v > 0 ? `+${v}` : String(v))
    let rankBlock = ''
    if (rk && afterRank) {
      const pct = Math.round(afterRank.progress * 100)
      const statusTag = rk.promoted ? '段位晋升' : rk.demoted ? '段位变更' : '排位积分结算'
      const bd = rk.breakdown || {}
      const factors = [
        ['胜负与段位差', bd.base],
        ['命中率', bd.accuracy],
        ['爆头率', bd.headshot],
        ['局势表现', bd.dominance],
        ['场均输出', bd.damage],
        ['弃赛罚分', bd.abandon],
      ]
        .filter(([, v]) => Number.isFinite(v) && v !== 0)
        .map(([k, v]) => `<span class="${v > 0 ? 'rp-f-pos' : 'rp-f-neg'}">${k} <b>${sign(v)}</b></span>`)
        .join('')
      rankBlock = `<div class="rp-rank-card" style="--rk:${afterRank.color}">
        ${rankBadgeSvg(afterRank.tierId, 64, afterRank.label)}
        <div class="rp-rank-body">
          <div class="rp-rank-top">
            <div>
              <small class="${rk.promoted ? 'rp-rank-up' : ''}">${statusTag}</small>
              <strong style="color:${afterRank.color}">${esc(afterRank.label)}</strong>
            </div>
            <b class="rp-rank-delta ${rk.delta >= 0 ? 'pos' : 'neg'}">${sign(rk.delta)} RP</b>
          </div>
          <div class="rp-rank-rail"><i style="width:${pct}%"></i></div>
          <div class="rp-rank-sub">
            <span>${rk.beforeRp.toLocaleString('zh-CN')} → ${rk.afterRp.toLocaleString('zh-CN')} RP</span>
            <span>${afterRank.isTop ? '最高段位' : `距 ${afterRank.nextLabel} 还差 ${afterRank.toNext} RP`}</span>
          </div>
        </div>
      </div>
      ${factors ? `<div class="rp-rank-factors">${factors}</div>` : ''}`
    }
    const oppSuffix = a.ranked && a.opponentRankLabel ? `（${esc(a.opponentRankLabel)}）` : !a.ranked ? '（非排位）' : ''
    return (
      bar(a.ranked ? '1v1 排位战报' : '1v1 对决报告') +
      `<section class="rp-results ${r.win ? '' : 'rp-loss'}">
      <div class="rp-overline">${esc(a.zoneName)}　·　对手 ${esc(a.opponentName || '对手')}${oppSuffix}</div>
      <h1>${title}　${a.myScore} : ${a.enemyScore}</h1>
      ${rankBlock}
      ${a.forfeit && !a.rounds && !a.rewardCredits ? '<div class="rp-fine">首回合未完成，本次约战不发放奖励</div>' : ''}
      ${a.rewardCredits ? `<div class="rp-fine rp-rewards">对决奖励 +${price(a.rewardCredits)}　·　零战损，原装备已保留</div>` : ''}
      <div class="rp-stats">
        ${metric('命中率', `${st.accuracyPct.toFixed(1)}%`)}
        ${metric('爆头率', `${st.headshotPct.toFixed(1)}%`)}
        ${metric('场均输出', `${st.avgDamage}`)}
        ${metric('行动用时', time(r.seconds))}
      </div>
      <p>${r.reason === 'draw' ? '五回合总比分相同，积分不变，原装备保留。' : a.ranked ? '综合胜负、段位差距、命中率、爆头率与局势表现计算排位积分；原装备与仓库物资保持不变。' : '本场为非排位对决，不计入排位积分；仓库物资与装备耐久保持不变。'}</p>
      <div class="rp-result-foot">${action('lobby', '返回大厅', 'rp-go')}</div>
    </section>`
    )
  }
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
    bar(r.practice ? '自定义训练报告' : '行动报告') +
    `<section class="rp-results ${r.win ? '' : 'rp-loss'}">
    ${exit ? `<div class="rp-overline">${esc(exit.name)}</div>` : ''}
    <h1>${outcomes[r.reason] || (r.win ? '撤离成功' : '行动失利')}</h1>
    ${teamLine(snapshot)}
    ${r.earned ? `<div class="rp-fine rp-rewards">等级 ${r.earned.level}　·　经验 +${r.earned.xp}${r.earned.ticket ? '　·　抽奖券 +1' : ''}</div>` : ''}
    ${r.bonus || r.freight || r.verified ? `<div class="rp-fine rp-rewards">${[r.bonus && `合约 +${price(r.bonus)}`, r.freight && `货运 +${price(r.freight)}`, r.verified && `验收单 ${r.verified} 张`].filter(Boolean).join('　·　')}</div>` : ''}
    <div class="rp-stats">
      ${metric('行动用时', time(r.seconds))}
      ${metric('击败', r.kills ?? 0)}
      ${metric('搜索容器', r.searches ?? 0)}
      ${r.practice ? metric('装备', '已保留') : metric('带出价值', price(r.value))}
    </div>
    ${
      cards
        ? `<h2>${icon('crate')} ${r.win ? '新获物资' : '安全箱保留的新物资'}　${r.found.length} 件</h2>
    <div class="rp-list rp-scroll">${cards}</div>`
        : r.practice ? '<p>训练物资不带出，仓库、战绩和合约进度保持不变。</p>'
        : r.reason === 'storage'
          ? ''
          : '<p>本局没有带出新物资</p>'
    }
    <div class="rp-result-foot">${action('lobby', '返回大厅')}
    ${again ? action('again', '再来一局 ' + icon('forward'), 'rp-go') : action('stash', '整理仓库') + action('kit', '出战配装 ' + icon('forward'), 'rp-go')}</div>
  </section>`
  )
}

function itemButton(id, pos, index, key) {
  const taking = key === 'contents'
  const sub = childrenOf(pos)
  const label =
    (taking ? '收取 ' : '') +
    byId[id].name +
    (sub.length ? ' · ' + sub.map((c) => byId[c.id].name).join('、') : '')
  return itemCell(id, pos, index, {
    action: `data-rot="${!!pos.rot}" ${firearm(id) ? 'aria-haspopup="dialog"' : ''} data-room-action="${taking ? 'take' : 'pick'}" data-key="${key}" data-from="${taking ? 'contents' : pos.zone}" draggable="${!pos.locked}"`,
    label,
    title: label + '　估值 ' + num(worth([id], [pos])) + (pos.brought ? '　出战携带' : ''),
    badge: pos.locked ? '已锁' : taking && !sub.length && !ammunition[id] ? '' : copyNote(id, pos),
    marker: pos.brought ? '<i class="rp-carried"></i>' : '',
  })
}

function equipActions(gear, part) {
  if (!part) return ''
  if (part.k !== 'weapon' && !accessorySlots.includes(part.k)) return action('equip', '穿戴', 'rp-go')
  return gunSlots.map((gun) => {
    if (part.k !== 'weapon' && !compatible(gear[gun],part.k,part.t)) return ''
    return action(gun === 'secondary' ? 'equipSecondary' : 'equipPrimary', gun === 'secondary' ? '装到副武器' : '装到主武器', 'rp-go')
  }).join('')
}

function selection(p, pick) {
  const id = pick?.id
  if (!id) return '<span>单击选择 · 拖到目标上直接互换</span>'
  const kind = parts[id]
  if (pick.from === 'equipped') {
    const other = pick.slot === 'weapon' ? 'secondary' : 'weapon'
    if (kind?.k === 'weapon' || (pick.part && compatible(p.gear[other], pick.part, kind.t))) {
      const move = other === 'secondary' ? action('equipSecondary', '移到副武器') : action('equipPrimary', '移到主武器')
      return '<div class="rp-row">' + move + '</div>'
    }
    return '<span>拖入空格卸下 · 双击丢到地面</span>'
  }
  if (pick.from === 'contents' || pick.part) {
    const take = pick.from === 'contents' ? action('collect', '拾取') : ''
    return '<div class="rp-row">' + (take + equipActions(p.gear, kind) || '<span>拖到空格拆下</span>') + '</div>'
  }
  const safe = pick.key === 'secured'
  const medical = id === 'aid' || id === 'kit'
  const label = p.heal ? '治疗中' : p.hp >= p.maxHp ? '生命已满' : usable[id] + '　+55'
  const use = ammunition[id] ? (fitsAmmo(p, id)
    ? action('use', `拆盒补充 ${boxRounds} 发`)
    : '<button class="rp-button" disabled>当前武器不适配</button>') : medical && (p.heal || p.hp >= p.maxHp) ? `<button class="rp-button" disabled>${label}</button>` :
    usable[id] ? action('use', medical ? label : usable[id], medical ? 'rp-go' : '') : ''
  return `<div class="rp-row">
    ${equipActions(p.gear, kind)}
    ${use}
    ${safe ? action('restore', '移回随身') : action('secure', '放入安全箱')}
  </div>`
}

const searchPanel = (name, fallen) => `
  <h2>${icon('crate')} ${esc(name)} <small data-rp="progress"></small></h2>
  <div class="rp-scan" data-rp="scan"></div>
  <div class="rp-box rp-scroll"><div class="${fallen ? 'rp-fallen' : 'sw-grid'}" style="--cols:4" data-rp="grid"></div></div>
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
    <div class="rp-tip">${keyHint('KeyF')}搜索　 ${keyHint('KeyG')}搜索并全部收取</div>`
}

// Keep command state outside of snapshots. Rendering new movement frames must
// not replace a button under a held pointer or reset scrolling.
export function createPanels(root, { send, play, show: navigate, reconnect, abandon, lobby, again }) {
  let mode, snapshot, context, picked, request, batch, hint, revision, source, shown, closeQueued
  let lastTap, gun, releaseInspector
  const packing = bindRaidPacking(root, {
    read: () => (mode === 'bag' && !request && !batch ? snapshot : null),
    issue,
    info: (message) => notify(message, true),
  })
  const $ = (name) => root.querySelector('[data-rp="' + name + '"]')
  const button = (name) => root.querySelector('[data-room-action="' + name + '"]')
  function text(key, value) {
    const el = $(key)
    if (el && el.textContent !== value) el.textContent = value
  }
  const painted = new Map()
  function render(key, signature, make) {
    if (painted.has(key) && painted.get(key) === signature) return false
    painted.set(key, signature)
    const node = $(key)
    const offset = node.scrollTop
    node.innerHTML = make()
    if (offset) node.scrollTop = offset
    return true
  }
  function notify(message, bad = false) {
    hint = { message, bad, until: performance.now() + 2600 }
    showHint()
  }
  function showHint() {
    const active = hint && performance.now() < hint.until
    const p = snapshot.self
    const id = picked?.id
    let pos
    if (id && !picked.part) {
      if (picked.from === 'equipped' && firearm(id)) pos = packedGear(p, picked.slot)
      else if (picked.key === 'contents') pos = snapshot.search?.layout[picked.index]
      else pos = p.layout[picked.key]?.[picked.index]
    }
    const detail =
      id &&
      [byId[id].name, '估值 ' + num(worth([id], [pos])), ...childrenOf(pos).map((c) => byId[c.id].name)].join(
        '　',
      )
    const help = mobile() ? '双击丢弃或拾取 · 长按拖动互换' : '双击丢弃或拾取　·　拖到目标上互换　·　Shift 旋转'
    text('hint', active ? hint.message : detail || help)
    if ($('hint').title !== (detail || '')) $('hint').title = detail || ''
    $('hint').classList.toggle('rp-alert', !!(active && hint.bad))
  }
  function issue(type, fields) {
    if (snapshot?.self?.relief && (
      (fields?.from === 'equipped' && fields.slot === 'sidearm') || fields?.target === 'sidearm' ||
      [fields?.src, fields?.dst].some(end => end?.key === 'equipped' && end.slot === 'sidearm')
    )) {
      notify('借用手枪本局不可转移', true)
      return false
    }
    if (request) return false
    const seq = send(type, fields)
    if (!seq) {
      batch = null
      notify(failures.busy, true)
      return false
    }
    const part = fields?.part || fields?.src?.part || fields?.dst?.part
    request = { seq, type, destination: fields?.dst?.key, part, requestWorld: !!fields?.box }
    packing.check()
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
      batch.remaining = search.total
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
    if (batch) {
      batch = null
      drawSearch()
      return
    }
    if (mode !== 'bag' || !snapshot?.search || request || closeQueued) return
    const { id, revision } = snapshot.search
    batch = { id, revision, index: 0, taken: 0 }
    advanceBatch()
    drawSearch()
  }
  function consumeReceipt() {
    if (!request || snapshot.ack < request.seq) return
    const { seq, type, destination, part, requestWorld } = request
    const code = snapshot.receipts.find((r) => r.seq === seq)?.code
    request = null
    if (batch) {
      if (code === 'ok') {
        batch.taken++
        batch.revision++
        // The last acknowledged pickup removes a ground pile in this tick.
        if (!snapshot.search && batch.remaining === 1) {
          notify('已收取 ' + batch.taken + ' 件物资')
          batch = null
        }
        return
      }
      if (code === 'full') {
        batch.index++
        return
      }
      batch = null
    }
    const ok = code === 'ok'
    if (ok && part && gun) {
      // Our successful socket operation may advance the shared revision once.
      // A further advance means another player could have removed this gun.
      if (gun.from === 'contents' && snapshot.search?.revision === gun.revision + 1 && requestWorld)
        gun.revision++
      if (gun.slot) gun.inventory = snapshot.self.inventory
    }
    const done = destination === 'ground' ? '已丢到地面' : destination === 'collect' ? successful.take :
      type === 'swap' && part ? '配件已装入' : successful[type]
    notify(ok ? type === 'use' && snapshot.self.heal ? '开始治疗　结束后恢复最多 55 点生命' : done : failures[code] || '操作未完成，请重新选择', !ok)
  }
  function drawSearch() {
    const { search, self: p } = snapshot
    const next = search?.id ?? 'map'
    if (source !== next) {
      source = next
      $('source').classList.toggle('rp-spoils', !!search?.fallen)
      if (search) {
        const name =
          caseTitle(boxes.get(search.id)) ||
          snapshot.containers.find((c) => c.id === search.id)?.name ||
          '干员背包'
        $('source').innerHTML = searchPanel(search.fallen ? '战利品' : name, search.fallen)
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
        ? '搜索中　已发现 ' + items.length + ' 件，共 ' + total + ' 件'
        : total
          ? '搜索完毕　' + total + ' 件'
          : '容器已空',
    )
    $('scan').classList.toggle('rp-working', scanning)
    const grid = $('grid')
    const changed = revision !== search.revision
    if (changed) {
      revision = search.revision
      shown = 0
      if (!search.fallen) grid.replaceChildren()
    }
    if (search.fallen) {
      if (changed || shown !== items.length) {
        const scroller = grid.parentElement
        const offset = scroller.scrollTop
        drawFallen(grid, search, shown, itemButton)
        scroller.scrollTop = offset
        shown = items.length
      }
    } else if (changed || shown !== items.length) {
      let rows = 4
      items.forEach((id, i) => {
        const pos = layout?.[i] ?? { x: 0, y: i * 4, rot: false }
        rows = Math.max(rows, pos.y + size(id, pos.rot)[1])
        if (i >= shown) {
          grid.insertAdjacentHTML('beforeend', itemButton(id, pos, i, 'contents'))
        }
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
    const inspecting = gun && picked && firearm(picked.id)
    if (!render('choices', JSON.stringify([picked, !!inspecting, !!p.heal, p.hp >= p.maxHp]), () =>
      inspecting && parts[gun.id].k === 'weapon'
        ? '<span>拖出配件拆下 · 拖入同类槽位安装</span>' : selection(p, inspecting ? null : picked))) return
    const last = root.querySelector('[data-selected]')
    last?.removeAttribute('data-selected')
    if (last?.hasAttribute('aria-pressed')) last.setAttribute('aria-pressed', 'false')
    if (!picked) return
    const parent = picked.from === 'equipped' ? '[data-slot="' + picked.slot + '"]' :
      '[' + (picked.part ? 'data-parent' : 'data-index') + '="' + picked.index + '"]'
    const child = picked.part ? '[data-part="' + picked.part + '"]' : ':not([data-part])'
    const cell = root.querySelector('[data-from="' + picked.from + '"]' + parent + child)
    cell?.setAttribute('data-selected', '')
    if (cell?.hasAttribute('aria-pressed')) cell.setAttribute('aria-pressed', 'true')
  }
  function dismiss() {
    if (!gun) return false
    gun = lastTap = null
    const panel = $('inspector')
    panel.hidden = true
    panel.replaceChildren()
    panel.removeAttribute('style')
    painted.delete('inspector')
    if (picked?.part || firearm(picked?.id)) picked = null
    choices()
    showHint()
    return true
  }
  function inspect(item) {
    gun = { ...item }
    if (gun.key && gun.key !== 'contents') gun.uid = snapshot.self.layout[gun.key][gun.index].uid
    painted.delete('inspector')
    const panel = $('inspector')
    panel.hidden = false
    panel.classList.toggle('rp-left', gun.from !== 'contents' && !!snapshot.search)
    drawInspector()
    panel.querySelector('.rp-scroll').scrollTop = 0
  }
  function drawInspector() {
    if (!gun) return
    const { self, search } = snapshot
    if (gun.from === 'contents') {
      if (gun.box !== search?.id || gun.revision !== search.revision || gun.id !== search.items[gun.index])
        return dismiss()
    } else if (gun.slot) {
      if (gun.inventory !== self.inventory) return dismiss()
    } else {
      const positions = self.layout[gun.key]
      if (gun.uid) gun.index = positions.findIndex(pos => pos.uid === gun.uid)
      else if (gun.inventory !== self.inventory) return dismiss()
      if (self[gun.key][gun.index] !== gun.id || positions[gun.index].locked) return dismiss()
      gun.from = positions[gun.index].zone
    }
    gun.inventory = self.inventory
    const scroll = $('inspector').querySelector('.rp-scroll')?.scrollTop ?? 0
    const stamp = [gun.inventory, gun.revision, gun.index, gun.slot, self.slot, self.ammo, self.otherAmmo, self.secondaryAmmo]
    if (render('inspector', stamp.join(','), () => weaponDetail(gun, snapshot, action)))
      $('inspector').querySelector('.rp-scroll').scrollTop = scroll
  }
  function nearbyGround() {
    const p = snapshot.self
    let closest, distance = LOOT_RADIUS
    for (const c of snapshot.containers ?? []) {
      if (!c.loose || c.empty || Math.abs(c.base - p.y) >= LOOT_HEIGHT) continue
      const d = Math.hypot(c.x - p.x, c.z - p.z)
      if (d < distance) {
        distance = d
        closest = c
      }
    }
    return closest
  }
  function drawBag() {
    const { self: p } = snapshot
    consumeReceipt()
    if (closeQueued && !request) {
      closeQueued = false
      if (snapshot.search) issue('close')
    }
    advanceBatch()
    packing.check()

    render('vitals', [p.hp, p.armor, p.meds, Math.ceil(p.heal * 2.25), p.ammo, p.reserve].join('/'), () =>
      [
        metric('生命', Math.ceil(p.hp)),
        metric('护甲', Math.ceil(p.armor)),
        metric(p.heal ? '治疗中' : '急救包', p.heal ? Math.ceil(p.heal * 2.25) + ' 秒' : p.meds),
        metric('弹量', p.ammo + '　备 ' + p.reserve),
      ].join(''),
    )
    const appearance = p.cosmetics ?? appearanceOf(p)
    render('equipment', JSON.stringify([p.gear, p.condition, appearance, p.slot, p.ammo, p.secondaryAmmo, p.otherAmmo]), () =>
      equipment({ ...p, appearance }, true),
    )
    if (picked && (picked.inventory !== p.inventory || (picked.from === 'contents' &&
      (snapshot.search?.id !== picked.box || snapshot.search.revision !== picked.revision)))) picked = lastTap = null
    render('personal', p.inventory, () => {
      const { weight } = carriedTotals(p)
      text('mass', weight.toFixed(1) + ' 千克')
      text('worth', num(worth(collected(p))))
      const zones = raidRegions(p)
      return shelves({ gear: p.gear, zones, practice: context.practice }, itemButton, true)
    })
    drawSearch()
    drawInspector()
    choices()
    const pile = nearbyGround()
    button('ground').hidden = !pile || snapshot.search?.id === pile.id
    showHint()
  }
  function update(state, info = {}) {
    if (!mode) return
    snapshot = state
    context = { ...context, ...info }
    const note = root.querySelector('.rp-fine:not(.rp-rewards)')
    if (note && context.practice) note.textContent = '自定义训练 · 装备不消耗，物资不带出'
    else if (note && context.persistent)
      note.textContent = context.code
        ? '在线行动 ' + context.code + ' · 服务器保存'
        : '行动档案 · 服务器保存'
    const self = state?.self
    text('seat', context.playerName || state?.actor || context.seat || '')
    text(
      'clock',
      mode === 'result'
        ? context.persistent && state.result.reason !== 'storage'
          ? '已结算'
          : ''
        : self
          ? time(Math.ceil(self.remaining))
          : context.count > 1
            ? context.count + ' 人房间'
            : '',
    )
    if (mode === 'bag') {
      if (self) drawBag()
      return
    }
    if (mode === 'result'||mode==='settings') return
    text('area', self ? zone(self.x, self.z, self.y) : '峡谷水电站')
    const defaults = {
      waiting: context.arena ? '等待双方载入热区。开战前任一方退出将取消对局，不结算积分。' : context.code
        ? '正在等待其他干员载入地图，到齐或等待超时后将自动进入战场；退出仅影响本人，其余干员不受影响。'
        : '请使用各自的席位链接加入。全员到齐后将自动进入战场。',
      disconnected: '连接已断开，请尽快重新连接。',
      pause: context.ranked ? '排位仍在进行，离开对局将按弃赛扣分。' : '对局仍在继续，注意剩余时间。',
    }
    if (mode === 'disconnected') button('reconnect').hidden = !context.canReconnect
    text('message', context.message || defaults[mode])
  }
  function hide() {
    mode = null
    packing.check()
    snapshot = null
    releaseInspector?.()
    gun = releaseInspector = null
    lastTap = picked = request = batch = hint = source = revision = null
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
      mode === 'settings' ? settingsView(true) : mode === 'bag' ? inventory() : mode === 'result' ? results(state, info.again) : welcome(mode, info)
    root.hidden = false
    if (mode === 'bag') releaseInspector = bindInspector($('inspector'))
    update(state, info)
  }
  function transfer(type, gun) {
    if (!picked || request || batch) return
    const { key, index, inventory } = picked
    if (type === 'equip') return packing.move(picked, 'equipped', { slot: gun || parts[picked.id].k })
    issue(type, { index, inventory, ...(type === 'use' ? { key } : {}) })
  }
  function select(cell, tap) {
    if (request || batch) return
    const item = packing.source(cell)
    if (!item) return notify('物资已锁定或已更新', true)
    const now = performance.now()
    if (tap && lastTap?.cell === cell && now - lastTap.time <= 380 &&
        picked?.inventory === item.inventory && picked?.id === item.id) {
      lastTap = null
      return packing.quick(item)
    }
    lastTap = tap ? { cell, time: now, x: tap.clientX, y: tap.clientY } : null
    if (tap && firearm(item.id)) inspect(item)
    picked = item
    hint = null
    choices()
    showHint()
  }
  root.addEventListener('click', (event) => {
    const inside = event.target.closest('.rp-inspector')
    // The first click can place the preview directly under the pointer.
    // A second click there still belongs to the original weapon card.
    if (inside && gun && lastTap && firearm(picked?.id) && performance.now() - lastTap.time <= 380 &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 7) {
      lastTap = null
      return packing.quick(gun)
    }
    const cell = event.target.closest('[data-from]')
    if (mode === 'bag' && cell) return select(cell, event)
    lastTap = null
    const target = event.target.closest('[data-room-action]')
    if (!target || !mode || target.disabled) {
      if (gun && !inside) dismiss()
      return
    }
    const type = target.dataset.roomAction
    if (inside) {
      if (type === 'dismiss') return dismiss()
      if (!gun || request || batch) return
      if (type === 'drop' || type === 'collect') return packing.quick(gun)
      const slot = { equip: 'sidearm', equipPrimary: 'weapon', equipSecondary: 'secondary' }[type]
      if (slot) return packing.move(gun, 'equipped', { slot })
      return
    }
    switch (type) {
      case 'pause':
      case 'settings':
        if (mode === 'pause' || mode === 'settings') navigate(type)
        return
      case 'play':
        return play()
      case 'reconnect':
        return reconnect()
      case 'again':
        return again()
      case 'stash':
      case 'kit':
      case 'lobby':
        return lobby(type)
      case 'abandon':
      case 'cancel':
        $('confirm').hidden = type === 'cancel'
        $('controls').hidden = type === 'abandon'
        return
      case 'confirm':
        if (!$('confirm').hidden) abandon()
        return
      case 'drop':
        if (!picked || picked.from === 'contents') return notify('先选中自己的物品，或直接拖到这里')
        return packing.quick(picked)
      case 'collect':
        if (picked?.from === 'contents') packing.quick(picked)
        return
      case 'ground': {
        const pile = nearbyGround()
        if (pile && !batch && !request) issue('open', { box: pile.id })
        return
      }
      case 'all':
        return takeAll()
      case 'close':
        batch = null
        if (request) closeQueued = true
        else issue('close')
        return
      case 'equipSecondary':
        return transfer('equip', 'secondary')
      case 'equipPrimary':
        return transfer('equip', 'weapon')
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
    const target = event.target.closest('[data-from]')
    const item = packing.source(target)
    if (!item) return
    if (item.from === 'contents') return packing.quick(item)
    if (item.part || item.from === 'equipped') return
    select(target)
    transfer(item.key === 'secured' ? 'restore' : 'secure')
  })
  // An open or first drop can acquire focus after Tab has already closed the bag.
  const opening = () => request?.type === 'open' || request?.destination === 'ground'
  return { show, update, hide, takeAll, opening, dismiss }
}
