import { gameName } from './branding.js'
import { slotCount } from './compartments.js'
import { dividers } from './compartmentUI.js'
import { characterOf } from './content/characters.js'
import { benchPage, wearRail, packTile, kitStatus } from './kitUI.js'
import { kitValue, parts } from './kitCatalog.js'
import { partIcon } from './kitIcon.js'
import { armoryPage } from './armoryUI.js'
import { defaultRack, selected, wardrobeSource } from './armory.js'
import { exchangePage } from './exchangeUI.js'
import { lookText } from './atelier.js'
import { loadoutPane } from './loadouts.js'
import { stashPane, stashActions, stashTags, outpostPage, goalBadge } from './outpostUI.js'
import { fieldProgress, matches, entitlement, nextProject, need } from './outpost.js'
import { areaLabel } from './valley.js'
import { tallyPay } from './dispatch.js'
import { entries, outlets } from './basin.js'
import { icon } from './icons.js'
import { cash, clock, el } from './hud.js'
import { contracts, upgrades, collected } from './rules.js'
import {
  items,
  contents,
  layout,
  slots,
  size,
  warehouse,
  personal,
  container,
  worth,
  mass,
  carriedMass,
  prices,
  canPack,
} from './cargo.js'

export const opsPages = [
  'ready',
  'operator',
  'armory',
  'bench',
  'stash',
  'loadout',
  'market',
  'missions',
  'bag',
  'decode',
  'exchange',
  'base',
]
const tabs = [
  ['ready', '行动大厅'],
  ['stash', '仓库'],
  ['loadout', '配装'],
  ['armory', '武器库'],
  ['bench', '改装台'],
  ['base', '行动基地'],
  ['exchange', '交易所'],
  ['market', '补给站'],
  ['missions', '合约'],
]
const tones = ['#9ca8b5', '#70ca95', '#69b8ff', '#bd90fa', '#ffc66c', '#ff645e']
const kinds = ['普通', '优良', '精良', '稀有', '珍贵', '典藏']
const url = (name) => globalThis.spillwayAssets?.[name] ?? new URL('assets/' + name, document.baseURI).href
const cashTag = (v) => '<span class="coin">◈</span> ' + cash(v)
const btn = (key, txt, cls = '', disabled = false) =>
  '<button data-action="' +
  key +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  txt +
  '</button>'
const keycap = (label) => '<kbd>' + label + '</kbd>'
export const art = (n) =>
  '<i class="atlas" style="--u:' + ((n % 4) * 100) / 3 + '%;--v:' + (Math.floor(n / 4) * 100) / 3 + '%"></i>'
const emblem =
  '<svg viewBox="0 0 44 44" fill="currentColor"><path d="M0 5h36L22 18H11l7-7H6zm43 4L26 27H12l-5-5h15zm-2 15L26 40h-5L11 30h17z"/></svg>'
const tier = (id) => tones[items[id][3]]
const orbitHandle = () => '<div class="orbit" data-orbit title="拖动旋转 · 滚轮缩放 · 双击复位"></div>'
const orbitBar = () =>
  '<div class="orbit-bar">' +
  btn('around', '转身') +
  btn('portrait', '远近') +
  btn('recenter', '复位') +
  '</div>'
function showcase(s) {
  const prism = s.raid.profile.finish === 'prism'
  return (
    orbitHandle() +
    '<div class="portrait-veil"></div><div class="showcase-nav">' +
    btn('back', (s.fromLibrary ? '‹　武器库 ' : '‹　行动大厅 ') + keycap('Esc')) +
    '<span class="space"></span>' +
    btn('gesture', '待机动作 ' + keycap('R')) +
    btn('spin', '自动旋转') +
    btn('chrome', '隐藏界面 ' + keycap('V')) +
    '</div>' +
    '<aside class="subject-card"><div class="overline">随时随地搜打撤</div><h2>' +
    characterOf(s.raid.profile).name +
    ' <small>' +
    characterOf(s.raid.profile).callSign +
    '</small></h2>' +
    '<div class="views">' +
    [
      ['body', '全身'],
      ['half', '半身'],
      ['head', '面部'],
      ['hold', '持握'],
      ['pack', '背包'],
    ]
      .map(([name, label]) => btn('focus-' + name, label, s.view === name ? 'active' : ''))
      .join('') +
    '</div></aside>' +
    '<div class="exhibit-finish"><div class="overline">' +
    (s.raid.profile.gear?.weapon ? selected(s.raid.profile).code : '主武器空位') +
    '</div><div class="swatches">' +
    btn('skin-prism', '<i></i>棱镜', prism ? 'active' : '') +
    btn('skin-graphite', '<i></i>石墨', !prism ? 'active' : '') +
    '</div></div>' +
    '<div class="exhibit-help">拖动旋转　 /　 滚轮缩放　 /　 双击复位</div>'
  )
}
function header(state) {
  const { profile } = state.raid
  if (state.page === 'bag')
    return (
      '<div class="op-bar inside-bar">' +
      emblem +
      '<b>随身装备</b>' +
      btn('map', '战术地图 ' + keycap('M')) +
      '<span class="space"></span>' +
      icon('clock') +
      '<strong id="bagClock">' +
      clock(state.raid.p.clock) +
      '</strong>' +
      btn('back', '关闭 ' + keycap('Tab'), 'op-back') +
      '</div>'
    )
  return (
    '<div class="op-bar"><div class="op-brand">' +
    emblem +
    gameName + '</div>' +
    tabs.map(([id, name]) => btn(id, name, state.page === id ? 'nav active' : 'nav')).join('') +
    '<span class="space"></span><span class="wallet">' +
    cashTag(profile.credits) +
    '</span>' +
    btn(
      'fullscreen',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6"/></svg><span class="a11y">全屏</span>',
      'op-tool',
    ) +
    btn('settings', icon('gear') + '<span class="a11y">设置</span>', 'op-tool') +
    '</div>'
  )
}
function lobby(state) {
  const { profile: q, selectedExit } = state.raid
  const contract = contracts[q.mission % contracts.length]
  return (
    orbitHandle() +
    '<div class="ops-vignette"></div><div class="turn-help">拖动旋转　·　滚轮缩放</div>' +
    orbitBar() +
    '<div class="op-callsign"><div class="portrait-mini">17</div><div><div class="overline">随时随地搜打撤</div><strong>' +
    characterOf(q).name +
    ' <small>LV. ' +
    (1 + Math.floor((q.runs + q.wins * 2 + q.kills) / 5)) +
    '</small></strong></div></div>' +
    btn('operator', '检视干员 ' + keycap('J') + '　›', 'cast-link') +
    '<div class="lobby-left"><div class="overline">CURRENT CONTRACT</div>' +
    btn('missions', '<span>' + icon('pin') + '　' + contract[0] + '</span><b>›</b>', 'mission-link') +
    '<p>' +
    contract[1] +
    '</p><div class="reward">合约奖励　' +
    cashTag(contract[2]) +
    '</div>' +
    goalBadge(q) +
    '</div>' +
    '<div class="lobby-foot">' +
    btn('trial', icon('rifle') + '装备试用 ' + keycap('T')) +
    btn('stash', icon('vault') + '物资仓库 ' + keycap('B')) +
    '</div>' +
    '<div class="sortie"><div class="sortie-info"><span>单人行动　 /　PvE</span><span>20:00</span></div>' +
    btn(
      'map',
      '<span class="overline">' +
        areaLabel +
        '　/　' +
        entries[state.raid.entry].name +
        '</span><strong>峡谷水电站</strong><span>' +
        icon('pin') +
        ' ' +
        (selectedExit
          ? '撤离点 ' + selectedExit.id + ' · ' + selectedExit.name
          : state.raid.via?.name || state.raid.waypoint?.name || '选择入场与撤离路线') +
        '</span><b>›</b>',
      'route-card',
    ) +
    btn(
      'loadout',
      icon('bag') +
        '整备物资<span class="space"></span>' +
        cashTag(worth(q.prepared) + worth(q.secured) + kitValue(q.gear)) +
        '　›',
      'kit-line',
    ) +
    '<button id="play" class="op-go" data-action="play">' +
    icon('forward') +
    '开始行动' +
    keycap('Enter') +
    '</button></div>'
  )
}

export function zones(state) {
  const { p, profile } = state.raid,
    live = state.page === 'bag'
  const grids = personal(live ? p : profile, 3 + profile.levels[0])
  if (!live) grids.push(warehouse(profile))
  if (live && state.opened) grids.push(container(state.opened))
  return Object.fromEntries(grids.map((d) => [d.zone, d]))
}

function drawGrid(state, d) {
  const a = contents(d),
    coords = layout(d),
    box = state.opened
  let html =
    '<div class="op-grid" data-zone="' +
    d.zone +
    '" style="--cols:' +
    d.cols +
    ';--rows:' +
    d.rows +
    '">' +
    dividers(d)
  for (let i = 0; i < a.length; i++) {
    const at = coords[i]
    if (at?.zone !== d.zone) continue
    const id = a[i],
      [label, val, , , glyph, tile] = items[id],
      [w, h] = size(id, at.rot)
    const locked = d.zone === 'contents' && i >= box.revealed
    const next = locked && i === box.revealed
    const brought = state.page === 'bag' && at.brought
    const mask = d.zone === 'stash' && !matches(state.raid.profile, i, state.filterType, state.stockQuery)
    const active = state.pick?.zone === d.zone && state.pick.i === i
    const style =
      '--x:' +
      at.x +
      ';--y:' +
      at.y +
      ';--w:' +
      w +
      ';--h:' +
      h +
      ';--tilt:' +
      (at.rot ? '90deg' : '0deg') +
      ';--tone:' +
      (locked ? '#69737a' : tier(id))
    html +=
      '<button class="cell' +
      (active ? ' chosen' : '') +
      (mask ? ' stock-dim' : '') +
      (locked ? ' unknown' : '') +
      (next ? ' scanning' : '') +
      '" style="' +
      style +
      '" ' +
      (locked
        ? 'disabled'
        : 'data-slot="' + i + '" title="' + label + '　◈ ' + cash(val) + '　' + w + '×' + h + '"') +
      '>' +
      (locked
        ? next
          ? '<i class="glass"></i><span id="scanBar"></span>'
          : ''
        : (partIcon(id) || art(tile)) +
          stashTags(state, at, i, id, d) +
          (brought ? '<i class="carried" title="自带物资"></i>' : '') +
          '<small>' +
          label +
          '</small>') +
      '</button>'
  }
  return html + '</div>'
}
function pocket(state, d, name, tile) {
  const a = contents(d).filter((_, i) => layout(d)[i]?.zone === d.zone)
  return (
    '<section class="pocket"><div class="pocket-title">' +
    name +
    '<span>' +
    slots(a) +
    ' / ' +
    slotCount(d) +
    '</span>' +
    (d.zone === 'safe' ? '<em>失败保留</em>' : '') +
    '</div><div class="pocket-body">' +
    (tile !== null ? packTile(state, d.zone, art(tile)) : '') +
    drawGrid(state, d) +
    '</div></section>'
  )
}
function load(state, grids) {
  const { p, profile } = state.raid,
    live = state.page === 'bag'
  const all = live ? collected(p) : [...profile.prepared, ...profile.secured]
  return (
    '<section class="carry"><div class="op-head">' +
    (live ? '本局搜获' : '带入物资') +
    '　' +
    cashTag(worth(all)) +
    '<span class="space"></span>' +
    (live ? '' : btn('bench', '改装台')) +
    btn('sortKit', '整理') +
    '</div><div class="pockets op-scroll">' +
    pocket(state, grids.rig, '胸挂', 2) +
    pocket(state, grids.pocket, '口袋', null) +
    pocket(state, grids.pack, '背包', 3) +
    pocket(state, grids.safe, '保险箱', 5) +
    '</div></section>'
  )
}
function paperDoll(state) {
  const { p, profile: q } = state.raid,
    live = state.page === 'bag',
    source = wardrobeSource(state),
    look = (state.page === 'loadout' && state.lo?.draft?.look) || q,
    prism = look.finish === 'prism'
  const all = live ? [...p.bag, ...p.secured] : [...q.prepared, ...q.secured]
  return (
    '<section class="doll">' +
    orbitHandle() +
    orbitBar() +
    '<div class="gear-rail">' +
    wearRail(state) +
    '<div class="worn">' +
    art(4) +
    '<small>急救包</small><em>× ' +
    p.meds +
    '</em></div>' +
    '</div>' +
    '<div class="doll-meta"><div class="op-name">' +
    characterOf(source).name +
    ' <small> / ' +
    characterOf(source).callSign +
    '</small></div><p><span id="remaining">' +
    p.hp +
    ' HP</span><span id="protection">' +
    icon('shield') +
    p.armor +
    ' / ' +
    p.maxArmor +
    '</span></p><p>' +
    icon('bag') +
    ' ' +
    (16 + (live ? carriedMass(p) : mass(all, [...q.layout.prepared, ...q.layout.secured]))).toFixed(1) +
    ' kg</p></div>' +
    '<div class="rack">' +
    (!source.gear?.weapon
      ? '<div class="rifle-tile no-primary" ' +
        (live ? '' : 'data-action="armory-' + defaultRack.primary + '"') +
        '>主武器空位</div>'
      : '<div class="rifle-tile ' +
        (prism ? 'prism' : '') +
        '" ' +
        (live ? '' : 'data-action="armory-' + selected(source).id + '" ') +
        'title="' +
        lookText(look) +
        '">' +
        selected(source).code +
        '　' +
        (prism ? '棱镜' : '石墨') +
        (look.livery?.pattern || look.livery?.accent ? '　◇' : '') +
        '<canvas class="rack-art" aria-label="' +
        lookText(look) +
        '"></canvas>' +
        '<em>' +
        p.ammo +
        ' / ' +
        p.reserve +
        '</em></div>') +
    '<div class="rack-mini">' +
    ['sidearm', 'melee', 'special']
      .map((slot) => {
        if (slot === 'sidearm' && !source.gear?.sidearm)
          return live
            ? '<div class="no-side"><span>副武器<br>空位</span></div>'
            : '<button class="no-side" data-action="armory-' +
                defaultRack.sidearm +
                '"><span>副武器<br>空位</span></button>'
        const v = selected(source, slot)
        const desc = v.label + ' · ' + v.title
        const content = '<canvas data-mini="' + slot + '"></canvas><span>' + v.name + '</span>'
        return live
          ? '<div title="' + desc + '">' + content + '</div>'
          : '<button data-action="armory-' +
              v.id +
              '" title="' +
              desc +
              '" aria-label="' +
              desc +
              '">' +
              content +
              '</button>'
      })
      .join('') +
    '</div></div></section>'
  )
}
function searchPane(s, d) {
  const { profile: q, p, trial } = s.raid,
    goal = !trial && fieldProgress(q, p),
    b = s.opened
  const checklist = goal
    ? goal.materials.map(({ id, count, target }) => items[id][0] + ' ' + count + '/' + target).join('　')
    : ''
  if (!b) {
    const c = contracts[q.mission % contracts.length]
    return (
      '<section class="log-sheet op-scroll"><div class="op-head">行动记录</div>' +
      kitStatus(p) +
      (goal
        ? '<p class="goal-note">◇　' + goal.name + '　/　' + goal.status + '<br>' + checklist + '</p>'
        : '') +
      '<h3>' +
      c[0] +
      '</h3><p>' +
      c[1] +
      '</p><b>' +
      cashTag(c[2]) +
      '</b><hr><p>已搜索　' +
      s.raid.p.searches +
      '　 /　 击败　' +
      s.raid.p.kills +
      '</p><hr><h3>◈　' +
      s.raid.manifest.name +
      '　' +
      s.raid.shipments +
      '/3</h3><p>' +
      s.raid.manifest.site +
      '　·　查齐撤离 +' +
      cash(tallyPay) +
      '</p><p>从 ' +
      s.raid.manifest.destination +
      ' 点撤离再加 ' +
      cash(s.raid.manifest.premium) +
      '</p><p>按 M 规划货运路线</p></section>'
    )
  }
  const scanning = b.revealed < b.contents.length
  return (
    '<section class="loot-pane"><div class="op-head ' +
    (scanning ? 'busy' : '') +
    '">' +
    icon('crate') +
    ' ' +
    (b.shipment ? '◈ ' + s.raid.shipments + '/3　' : '') +
    b.name +
    '<span class="space"></span>' +
    (scanning
      ? '搜索中 ' + b.revealed + '/' + b.contents.length
      : b.contents.length
        ? '搜索完毕'
        : '已搜空') +
    '</div>' +
    (goal
      ? '<div class="loot-goal" title="' +
        goal.name +
        ' · 在库与随身合计　' +
        checklist +
        '"><span>◇ ' +
        goal.status +
        '</span><b class="' +
        (goal.complete ? 'met' : '') +
        '">' +
        goal.progress +
        '</b></div>'
      : '') +
    '<div class="op-scroll">' +
    drawGrid(s, d) +
    '</div>' +
    '<div class="sheet-row">' +
    btn(
      'takeAll',
      (scanning ? (b.auto ? '取消自动收取' : '搜完自动收取') : '全部收取') + ' ' + keycap('G'),
      'op-go',
      !b.contents.length,
    ) +
    '</div></section>'
  )
}
function footer(s, z) {
  const live = s.page === 'bag',
    pick = s.pick,
    grid = z[pick?.zone],
    id = grid && (pick.zone !== 'contents' || pick.i < s.opened.revealed) && contents(grid)[pick.i]
  let actions = '',
    text = ''
  if (id) {
    const [name, val, , rarity, , , w, h, kg] = items[id]
    text =
      '<b style="color:' +
      tier(id) +
      '">' +
      name +
      '</b>　' +
      cashTag(val) +
      '　' +
      kinds[rarity] +
      '　' +
      kg +
      ' kg'
    if (live && !s.raid.trial && nextProject(s.raid.profile)?.materials[id]) {
      const remaining = need(s.raid.profile, id, s.raid.p)
      text += remaining ? '　◇ 基地还缺 ' + remaining + ' 件' : '　◇ 此项已齐'
    }
    if (live && layout(grid)[pick.i].brought) text += '　·　自带物资'
    if (w !== h) actions += btn('rotate', '旋转 ' + keycap('R'))
    if (pick.zone === 'stash') {
      const [tag, buttons] = stashActions(s.raid.profile, pick.i)
      text += '　' + tag
      actions += buttons
    } else if (pick.zone === 'contents') actions += btn('take', '收取', 'op-go')
    else {
      if (live && grid.key === 'bag' && parts[id]) {
        const at = layout(grid)[pick.i]
        if (at.condition != null) text += '　耐久 ' + at.condition + '%'
        actions += btn('wearLoot', at.bound ? '立即装备' : '装备并绑定', 'op-go')
      }
      if (live && ['aid', 'ammo', 'plate', 'kit'].includes(id))
        actions += btn(
          'use',
          { aid: '加入急救栏', ammo: '补充备弹', plate: '修复护甲', kit: '急救包 +3' }[id],
          'op-go',
        )
      actions += btn(
        pick.zone === 'safe' ? 'unsafe' : 'secure',
        pick.zone === 'safe' ? '移回背包' : '放入保险箱',
      )
      actions += live ? btn('drop', s.opened ? '放回容器' : '丢在地面', 'drop') : btn('return', '放回仓库')
    }
  } else
    text = live
      ? '点击收取　 拖动摆放　 R 旋转　 右键快速转移'
      : s.batchSale
        ? '勾选需要回收的物资　·　锁定品不可选　·　只选多余会保留补给和目标材料'
        : s.page === 'stash'
          ? '◇ 跟踪材料　 锁 禁止移出　 绑 禁止寄售　 /　 右键快速转移'
          : '拖动摆放　 R 旋转　 右键快速转移　 物资按实际尺寸占格'
  return (
    '<div class="op-foot"><span>' +
    text +
    '</span><div class="space"></div>' +
    actions +
    btn('back', live ? '返回行动 ' + keycap('Tab') : '返回大厅 ' + keycap('Esc')) +
    '</div>'
  )
}
function market(s) {
  const q = s.raid.profile
  return (
    '<div class="trade op-scroll"><div><div class="op-head">补给采购　/　物资入库</div>' +
    Object.entries(prices)
      .map(
        ([id, v]) =>
          '<div class="offer">' +
          art(items[id][5]) +
          '<div><b>' +
          items[id][0] +
          '</b><p>库存　' +
          q.stash.filter((k) => k === id).length +
          '　·　' +
          items[id][2] +
          ' 格</p></div>' +
          btn('order-' + id, cashTag(v) + '　购买', '', q.credits < v) +
          '</div>',
      )
      .join('') +
    '</div><div><div class="op-head">永久整备　/　基地联动</div>' +
    upgrades
      .map(([name, note, cost, max, symbol], i) => {
        const lv = q.levels[i],
          price = cost * (lv + 1)
        return (
          '<div class="offer">' +
          icon(symbol) +
          '<div><b>' +
          name +
          '　<em>Lv.' +
          lv +
          '</em></b><p>' +
          note +
          '</p></div>' +
          btn(
            'buy-' + i,
            lv >= max ? '已升满' : entitlement(q, i) || cashTag(price) + '　升级',
            '',
            lv >= max || (!entitlement(q, i) && price > q.credits),
          ) +
          '</div>'
        )
      })
      .join('') +
    btn('stash', '前往仓库 ' + icon('forward'), 'op-go') +
    '</div></div>'
  )
}
function missions(s) {
  const { profile: q, manifest: m } = s.raid
  const delivery = outlets.find((e) => e.id === m.destination)
  return (
    '<div class="trade op-scroll"><div><div class="op-head">回收合约　/　' +
    (q.mission + 1) +
    '</div>' +
    contracts
      .map(
        ([name, note, reward], i) =>
          '<div class="offer ' +
          (i === q.mission % contracts.length ? 'current' : '') +
          '"><div><b>' +
          name +
          '</b><p>' +
          note +
          '</p></div><span>' +
          cashTag(reward) +
          '</span></div>',
      )
      .join('') +
    '</div><div class="report"><div class="op-head">个人记录</div>' +
    [
      ['行动次数', q.runs],
      ['撤离成功', q.wins],
      ['撤离率', Math.round((100 * q.wins) / Math.max(1, q.runs)) + '%'],
      ['击败巡逻员', q.kills],
      ['累计搜获', cashTag(q.total)],
    ]
      .map(([k, v]) => '<p>' + k + '<b>' + v + '</b></p>')
      .join('') +
    '<div class="op-head">本班货运　/　' +
    m.name +
    '</div><p>' +
    m.site +
    '　查齐三箱后撤离<b>+' +
    cashTag(tallyPay) +
    '</b></p><p>经 ' +
    m.destination +
    ' ' +
    delivery.name +
    ' 撤离再加<b>+' +
    cashTag(m.premium) +
    '</b></p>' +
    btn('map', '规划货运与撤离　›', 'op-go') +
    '</div></div>'
  )
}
function dialog(s) {
  const m = s.modal
  if (!m) return ''
  return (
    '<div class="shade"><div class="op-dialog"><div class="op-head">' +
    m.name +
    '</div><p>' +
    m.note +
    '</p>' +
    (m.id || m.kind === 'reserve' || m.kind === 'split'
      ? (m.kind === 'split'
          ? '<input id="splitAmount" aria-label="拆分件数" type="range" min="1" max="' +
            m.max +
            '" value="' +
            m.count +
            '">'
          : '') +
        '<div class="quantity">' +
        btn('qty-dec', '−') +
        '<b id="opCount">' +
        m.count +
        ' 件</b>' +
        btn('qty-inc', '＋') +
        '</div>'
      : '') +
    '<div class="sheet-row">' +
    btn('dismiss', '取消') +
    btn(
      'confirmOp',
      m.label + (m.price ? '　' + cashTag(m.price * (m.count || 1)) : ''),
      'op-go',
      !m.income && m.kind !== 'sale' && s.raid.profile.credits < m.price * (m.count || 1),
    ) +
    '</div></div></div>'
  )
}
function decode(s) {
  return (
    '<div class="op-dialog decoder"><div class="op-head">保险箱　/　信号校准<span class="space"></span>' +
    keycap('Esc') +
    '</div><p>从左向右，当高亮列的绿色字符到达中线，按空格锁定。</p><div class="tumbler"></div><div class="sheet-row">' +
    btn('back', '退出') +
    btn('stopDial', '锁定 ' + keycap('Space'), 'op-go') +
    '</div></div>'
  )
}
export function drawOps(s) {
  const root = el('ops')
  document.documentElement.style.setProperty('--supply', 'url("' + url('supply.png') + '")')
  root.hidden = !opsPages.includes(s.page)
  if (root.hidden) {
    root.innerHTML = ''
    return
  }
  for (const n of ['supply', 'station'])
    root.style.setProperty('--' + n, 'url("' + url(n + (n === 'station' ? '.jpg' : '.png')) + '")')
  root.className = 'screen-' + s.page
  if (s.page === 'loadout' && s.fitting && !s.supplyWorkshop) {
    s.fitting.paint()
    return
  }
  const z = zones(s)
  let body,
    foot = ''
  if (s.page === 'operator') {
    root.innerHTML = showcase(s)
    return
  }
  if (s.page === 'decode') {
    root.innerHTML = decode(s)
    return
  }
  if (s.page === 'ready') body = lobby(s)
  else if (s.page === 'armory') body = armoryPage(s)
  else if (s.page === 'bench') body = benchPage(s)
  else if (['base', 'exchange', 'market', 'missions'].includes(s.page)) {
    body = { market, missions, base: outpostPage, exchange: exchangePage }[s.page](s)
    foot =
      '<div class="op-foot">' +
      (s.page === 'base'
        ? '基地管理　/　验收单须成功撤离带回'
        : s.page === 'exchange'
          ? '本地经济　/　离线模拟'
          : '行动整备') +
      '<span class="space"></span>' +
      btn('stash', '物资仓库') +
      btn('back', '返回大厅 ' + keycap('Esc')) +
      '</div>'
  } else {
    const right =
      s.page === 'bag'
        ? searchPane(s, z.contents)
        : s.page === 'stash'
          ? stashPane(s, z.stash, () => drawGrid(s, z.stash))
          : loadoutPane(s)
    body = '<div class="op-content">' + paperDoll(s) + load(s, z) + right + '</div>'
    foot = footer(s, z)
  }
  root.innerHTML = header(s) + body + foot + dialog(s)
  if (s.page === 'bench') {
    s.bench.viewport = root.querySelector('.kt-canvas')
    // Rebuilding the panel must keep the selected slot and its item visible.
    for (const key of ['.kt-slot.on', '.kt-att.on', '.kt-choice.on']) {
      const selected = root.querySelector(key)
      if (selected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
}
