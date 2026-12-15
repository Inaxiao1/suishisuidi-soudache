import { parts } from './kitCatalog.js'
import { partIcon } from './kitIcon.js'
import { items, worth, slots, canPack } from './cargo.js'
import { sites } from './valley.js'
import { icon } from './icons.js'
import { cash } from './hud.js'
import {
  ids,
  wings,
  nextProject,
  stock,
  reserved,
  stockGroups,
  suggestions,
  displayItems,
  showcaseLimit,
  readyProject,
  recipes,
  remainingCraft,
  requisition,
  stampName,
} from './outpost.js'
const b = (a, t, cl = '', off = false) =>
  `<button class="${cl}" data-action="${a}" ${off ? 'disabled' : ''}>${t}</button>`
const money = (n) => '<span class="coin">◈</span> ' + cash(n)
const img = (id) => {
  const n = items[id][5]
  return (
    partIcon(id) ||
    `<i class="atlas" style="--u:${((n % 4) * 100) / 3}%;--v:${(Math.floor(n / 4) * 100) / 3}%"></i>`
  )
}
const sitesFor = {
  relay: 4,
  cell: 3,
  power: 9,
  wire: 0,
  part: 5,
  alloy: 0,
  board: 1,
  drive: 11,
  cable: 5,
  watch: 6,
  gold: 7,
  aid: 2,
  kit: 2,
  plate: 10,
  chronos: 8,
}
export const listCost = (c) =>
  Object.entries(c)
    .map(([id, n]) => items[id][0] + ' ×' + n)
    .join('、')
const options = { store: '背包扩容', work: '防护内衬', med: '医疗储备', tech: '补给配额' }
export function goalBadge(q) {
  const p = nextProject(q)
  if (!p) return b('base', icon('vault') + ' 行动基地　 /　选择下一个目标　›', 'base-chip')
  const need = Object.entries(p.materials).find(([id, n]) => stock(q, id) < n)
  const sub = readyProject(q, p.k)
    ? '可立即升级'
    : !(q.stamps[p.site] > 0)
      ? '前往' + sites[p.site][2] + '登记'
      : need
        ? items[need[0]][0] + ' ' + stock(q, need[0]) + '/' + need[1]
        : '筹集资金'
  return b(
    'goGoal',
    icon('vault') + '<span>' + p.name + ' Lv.' + p.level + '</span>　' + sub + '　›',
    'base-chip',
  )
}
function requirements(q, cost, onlyFound = false) {
  return Object.entries(cost)
    .map(([id, n]) => {
      const count = stock(q, id, onlyFound)
      return `<div class="hq-req ${count >= n ? 'satisfied' : ''}">${img(id)}<div>${items[id][0]}<small>${count >= n ? '已备齐' : id === 'core' ? '04 控制中心保险箱' : sites[sitesFor[id] ?? 4][2] + ' · 可搜集'}</small></div><strong>${count} / ${n}</strong>${onlyFound || id === 'core' ? '' : b('source-' + id, '采购')}</div>`
    })
    .join('')
}
export function hqChoice(s) {
  const q = s.raid.profile
  return s.hqWing ?? q.goal ?? 'store'
}
function projectPanel(q, k) {
  const p = nextProject(q, k),
    [name, , , desc] = wings[k],
    lv = q.baseLevels[k]
  const benefit = {
    store: '总计 ' + (90 + 18 * lv) + ' 格',
    trade: [5, 8, 11, 15][lv] + ' 个寄售位',
    gallery: showcaseLimit(q) + ' 个展位',
    work: lv + 1 + ' 次生产 / 局',
    med: lv + ' 张进阶配方',
    tech: lv + ' 张进阶配方',
    archive: '征集报酬为估值的 ' + (1.65 + lv * 0.15).toFixed(2) + ' 倍',
  }[k]
  const track = q.goal === k
  return `<div class="hq-bar">设施扩建 <span class="space"></span>${p ? b('track-' + k, track ? '✓ 跟踪中' : '＋ 跟踪目标', track ? 'chosen' : '') : ''}</div>
 <h2>${name} <em>Lv.${lv}</em></h2><p>${benefit}　${p ? ' /　' + desc : '·　已全部建成'}</p>${
   p
     ? `
 <div class="hq-cut">${options[k] && lv < 2 ? '同步解锁「' + options[k] + '」第 ' + (lv + 2) + ' 级购买资格' : '升级至 Lv.' + (lv + 1) + ' 所需物资'}</div>
 <div class="hq-req ${q.stamps[p.site] ? 'satisfied' : ''}">${icon('card')}<div>${stampName(p.site)}<small>前往登记点按 V，再成功撤离</small></div><strong>${q.stamps[p.site] || 0} / 1</strong>${b('cert-' + p.site, '定位')}</div>
 ${requirements(q, p.materials)}
 <p class="hq-fine">只统计未锁定的在库物资，优先提交绑定品。验收单每区每局最多签发 1 张，可从任一出口带回。</p>
 <div class="hq-total"><span>建设费用</span><b>${p.price ? money(p.price) : '免资金'}</b></div>
 ${b('build-' + k, readyProject(q, k) ? '提交物资并扩建' : q.credits < p.price ? '余额不足' : '尚未集齐', 'op-go', !readyProject(q, k))}
 `
     : ''
 }${b('hqTab-' + (k === 'gallery' ? 'exhibit' : k === 'archive' ? 'requests' : k === 'trade' ? 'trade' : 'craft'), { gallery: '进入收藏室', archive: '查看征集', trade: '前往交易所' }[k] || '查看生产配方', 'hq-more')}`
}
function productionPanel(s, q) {
  const remaining = remainingCraft(q)
  return `<div class="hq-bar">制造台 <span class="space"></span>剩余 ${remaining} / ${q.baseLevels.work + 1}</div><p>每次成功撤离后恢复次数。成品绑定，可自用或交给基地。确认后立即生产。</p>${recipes
    .map(([k, level, cost, out, n], i) => {
      const locked = q.baseLevels[k] < level
      const ready = Object.entries(cost).every(([id, qty]) => stock(q, id) >= qty)
      return `<div class="hq-req prod">${img(out)}<div>${items[out][0]} ×${n}<small>${listCost(cost)}</small></div>${locked ? b('wing-' + k, wings[k][0].slice(0, 2) + ' Lv.' + level) : b('craft-' + i, ready ? '制造' : '缺料', '', !remaining || !ready)}</div>`
    })
    .join('')}`
}
function requestsPanel(q) {
  const now = requisition(q),
    next = requisition(q, 1)
  return `<div class="hq-bar">区域征集　 /　${now.period + 1} <span class="space"></span>${2 - (q.runs % 2)} 局后轮换</div>
 <h2>${now.name}</h2><p>仅收未绑定且未锁定的在库物资。每期一次，报酬已计入水文档案室加成。</p>
 ${requirements(q, now.cost, true)}
 <div class="hq-total">交付报酬 <b>${money(now.amount)}</b></div>
 ${b('deliver-' + now.period, now.paid ? '本期已完成' : '确认交付', 'op-go', now.paid || !now.can)}
 <div class="hq-cut">下期预告　/　${next.name}</div>
 <p>${listCost(next.cost)}</p>
 <div class="hq-cut">验收凭证　/　选择地区规划路线</div>
 <div class="hq-districts">${sites.map(([, , t], i) => b('cert-' + i, t + '　' + (q.stamps[i] || 0), q.stamps[i] ? 'chosen' : '')).join('')}</div>`
}
function exhibitPanel(s, q) {
  const id = s.piece ?? displayItems[0],
    owned = q.exhibits[id],
    count = Object.keys(q.exhibits).length
  return `<div class="hq-bar">典藏陈列 <span class="space"></span>${count} / ${showcaseLimit(q)} 展位</div><p>可预览全部藏品。陈列会占用一件实物，取下后退回仓库。升级收藏室增加展位。</p>
 ${displayItems.map((v, i) => b('piece-' + v, `<small>0${i + 1}</small>${items[v][0]}<span class="space"></span>${q.exhibits[v] ? '已陈列' : '库存 ' + stock(q, v)}`, 'hq-piece ' + (id === v ? 'chosen' : ''))).join('')}
 <div class="hq-total">${owned ? '第 ' + owned.round + ' 局后入藏' : '预览估价'} <b>${money(items[id][1])}</b></div>
 ${b('showcase-' + id, owned ? '取下并返还' : count >= showcaseLimit(q) ? '需要扩建展位' : stock(q, id) ? '放入展柜' : '暂无可用藏品', 'op-go', !owned && (!stock(q, id) || count >= showcaseLimit(q)))}
 <p class="hq-fine">已陈列总价值　${money(worth(Object.keys(q.exhibits)))}</p>`
}
export function outpostPage(s) {
  const q = s.raid.profile,
    k = hqChoice(s),
    view = s.hqTab || 'expand',
    [name, , en] = wings[k]
  const exhibit = view === 'exhibit',
    piece = s.piece ?? 'watch'
  return `<div class="hq"><aside class="hq-nav op-scroll"><div class="hq-title"><small>随时随地搜打撤</small><h1>行动基地</h1></div>
 ${ids.map((id, i) => b('wing-' + id, `${icon(wings[id][1])}<div><b>${wings[id][0]}</b><small>${wings[id][2]}</small></div><span class="space"></span><em>${q.goal === id ? '◇ ' : ''}Lv.${q.baseLevels[id]}</em>`, 'hq-wing ' + (id === k ? 'lit' : ''))).join('')}</aside>
 <div class="hq-vista" data-spin><div class="hq-caption"><small>${exhibit ? (q.exhibits[piece] ? 'ON DISPLAY　/　已入藏' : 'PREVIEW　/　未入藏') : en + '　 /　分区 0' + (ids.indexOf(k) + 1)}</small><h1>${exhibit ? items[piece][0] : name}</h1></div>
 <div class="hq-bottom">拖动旋转　 /　 滚轮缩放　 /　 双击复位</div></div>
 <section class="hq-main"><div class="hq-tabs">${[
   ['expand', '设施'],
   ['craft', '制造'],
   ['requests', '征集'],
   ['exhibit', '收藏'],
 ]
   .map(([id, t]) => b('hqTab-' + id, t, view === id ? 'active' : ''))
   .join('')}</div>
 <div class="hq-details op-scroll">${view === 'craft' ? productionPanel(s, q) : view === 'requests' ? requestsPanel(q) : exhibit ? exhibitPanel(s, q) : projectPanel(q, k)}</div></section></div>`
}
export function stashPane(s, d, grid) {
  const q = s.raid.profile,
    n = slots(q.stash),
    mail = s.showMail
  const mode = s.filterType || '',
    query = s.stockQuery || ''
  const marked = s.batchSale,
    sale = marked ? [...marked] : suggestions(q, mode, query)
  const filter = `<div class="stash-tools">${[
    ['', '全部'],
    ['goods', '材料'],
    ['gear', '装备'],
    ['supplies', '补给'],
    ['wanted', '目标'],
    ['rare', '藏品'],
    ['locked', '锁定'],
  ]
    .map(([id, t]) => b('stockFilter-' + id, t, mode === id ? 'chosen' : ''))
    .join(
      '',
    )}<span class="space"></span><input id="stashQuery" placeholder="搜索物资" maxlength="20" autocomplete="off" value="${query.replace(/[&"<>]/g, (c) => '&#' + c.charCodeAt(0) + ';')}"></div>`
  const letters = q.inbox
    .map(
      ({ id, locked }, i) =>
        `<div class="hq-req">${img(id)}<div>${items[id][0]}<small>占 ${items[id][2]} 格　${locked ? '已锁定' : ''}</small></div>${b('mailSell-' + i, '回收 ' + cash(items[id][1]), '', locked)}${b('mailGet-' + i, '入库')}</div>`,
    )
    .join('')
  const normal = s.grouped ? stockList(q, mode, query) : grid()
  return `<section class="store-pane"><div class="op-head">仓库　${money(worth(q.stash, q.layout.stash))}<span class="space"></span><small>${n} / ${d.rows * d.cols} 格</small>
 ${!mail ? b('stockMode', s.grouped ? '格子' : '合并', '', !!marked) : ''}${b('mail', mail ? '返回仓库' : '收件 ' + q.inbox.length, q.inbox.length ? 'arrived' : '')}${mail ? b('claim', '一键入库', '', !q.inbox.length) : b('sortStore', '整理', '', !!marked)}</div>
 ${mail ? '' : filter}<div class="op-scroll stock-inner">${mail ? '<p>超出仓库容量的物资暂存在此。清理空间后可入库。</p>' + (letters || '<p>收件区为空</p>') : normal}</div>
 <div class="sheet-row">${mail ? b('goGoal', '基地扩建　›') : marked ? b('batch', '取消') + b('pickAll', '全选可售') + b('pickExtra', '只选多余') : b('batch', '批量选择') + b('goGoal', '基地扩建') + '<span class="space"></span>'}
 ${mail ? '' : b('sellAsk', (marked ? '回收 ' + sale.length + ' 件' : '回收多余') + '　' + money(worth(sale.map((i) => q.stash[i]))), '', !sale.length)}</div></section>`
}
export function stashTags(s, at, i, id, d) {
  const q = s.raid.profile
  const find = nextProject(q)?.materials[id]
  return (
    (d.zone === 'stash' && s.batchSale?.has(i) ? '<i class="tag-check">✓</i>' : '') +
    (at.locked
      ? '<i class="tag-limit">锁</i>'
      : find
        ? '<i class="tag-limit want">◇</i>'
        : at.bound
          ? '<i class="tag-limit">绑</i>'
          : '')
  )
}
export function stashActions(q, i) {
  const id = q.stash[i],
    pos = q.layout.stash[i],
    locked = pos.locked
  const label =
    {
      kit: '卸回装备',
      market: '交易所',
      shop: '补给站',
      legacy: '原有库存',
      raid: '行动搜获',
      craft: '制造',
      starter: '初始发放',
    }[pos.source] || '个人库存'
  return [
    label +
      (pos.condition != null ? ' · 耐久 ' + pos.condition + '%' : '') +
      ' · ' +
      (pos.bound ? '绑定' : id === 'horse' || id === 'core' ? '特殊物资' : '非绑定') +
      (reserved(q).has(i) ? ' · 预留' : ''),
    b('pinStock', locked ? '解锁' : '锁定') +
      b('reserve', '预留 ' + (q.reserves[id] || 0)) +
      b('listStock', '寄售', '', locked || pos.bound || !!pos.attached || ['core', 'horse'].includes(id)) +
      (parts[id] ? b('bench-' + id, '试装', '', locked) : b('carry', '带入', '', !canPack(id) || locked)) +
      (pos.attached
        ? Object.values(pos.attached)
            .map((c) => b('detach-' + c.uid, '取下 ' + items[c.id][0], '', locked))
            .join('')
        : b('sell', '回收', 'op-go', locked)),
  ]
}
function stockList(q, mode, query) {
  const held = reserved(q)
  const groups = stockGroups(q, mode, query)
  return (
    '<div class="stock-note">同类物资按耐久、绑定与锁定状态分组，仍按实际格数占用。</div>' +
    (groups
      .map(({ id, indices, locked, bound }) => {
        const i = indices[0],
          n = indices.length,
          kept = indices.filter((j) => held.has(j)).length
        return (
          '<div class="hq-req stock-group">' +
          img(id) +
          '<div>' +
          items[id][0] +
          '　× ' +
          n +
          '<small>' +
          (locked ? '锁定' : bound ? '绑定' : '非绑定') +
          '　' +
          n * items[id][2] +
          ' 格' +
          (q.layout.stash[i]?.condition != null ? '　耐久 ' + q.layout.stash[i].condition + '%' : '') +
          (kept ? '　预留 ' + kept : '') +
          '</small></div>' +
          (locked
            ? b('stockGroup-' + i, '查看锁定物资')
            : (canPack(id) ? b('splitPack-' + i, '拆分带入') : '') + b('splitSale-' + i, '拆分回收')) +
          '</div>'
        )
      })
      .join('') || '<p>没有符合条件的物资</p>')
  )
}
