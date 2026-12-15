import { parts, details, armorBonus } from './kitCatalog.js'
import { partIcon } from './kitIcon.js'
import { items, canDeposit } from './cargo.js'
import { need, reserved } from './outpost.js'
import { icon } from './icons.js'
import {
  tradeItems,
  tradeGroups,
  conditions,
  hasConditions,
  tradeSlots,
  blockedReason,
  marketQuote,
  buyQuote,
  fees,
  buyExchange,
  consign,
  cancelExchange,
  historyLimit,
} from './exchange.js'

const tabs = { buy: '购买', sell: '寄售', orders: '我的委托', records: '交易记录' }
const groups = ['全部', ...Object.keys(tradeGroups)]
const tones = ['#b0c0c7', '#7bda92', '#75bcff', '#c69dff', '#ffcb76', '#ff8279']
const categories = ['普通', '优良', '精良', '稀有', '珍贵', '典藏']
const cash = (n) => n.toLocaleString('en-US')
const money = (n) => '<span class="ex-money"><i>◈</i> ' + cash(n) + '</span>'
const btn = (key, label, cls = '', disabled = false, title = '') =>
  '<button type="button" data-action="' +
  key +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled ' : '') +
  (title ? 'title="' + title + '" aria-label="' + title + '"' : '') +
  '>' +
  label +
  '</button>'
const groupOf = (id) => groups.find((group) => tradeGroups[group]?.includes(id)) || '收藏'
const selected = (v) => (v ? ' is-picked' : '')
const clamp = (v, a, b) => Math.min(b, Math.max(v, a))
const badge = (id) => {
  const [, , , tier, , n] = items[id]
  const art = partIcon(id)
  if (art) return '<span class="ex-art" style="--tone:' + tones[tier] + '">' + art + '</span>'
  return (
    '<span class="ex-art" style="--tone:' +
    tones[tier] +
    '"><i class="atlas" style="--u:' +
    ((n % 4) * 100) / 3 +
    '%;--v:' +
    (Math.floor(n / 4) * 100) / 3 +
    '%"></i></span>'
  )
}
const copies = (q, id) => q.stash.reduce((n, k) => n + (k === id), 0)
function header(q, tab) {
  const n = q.exchange?.orders.length || 0
  return (
    '<div class="ex-head"><div class="ex-nav">' +
    Object.entries(tabs)
      .map(([key, name]) =>
        btn(
          'exTab-' + key,
          name + (key === 'orders' ? '<small>' + n + ' / ' + tradeSlots(q) + '</small>' : ''),
          'ex-tab' + selected(tab === key),
        ),
      )
      .join('') +
    '</div><div class="ex-pulse"><b>离线模拟</b><span>第 ' +
    (q.runs + 1) +
    ' 期　·　行动结算后更新</span></div></div>'
  )
}
function categoryBar(s) {
  return (
    '<div class="ex-filters">' +
    groups.map((g, i) => btn('exGroup-' + i, g, selected(i === s.exGroup))).join('') +
    '</div>'
  )
}
const lifeFor = (s, id) => (s.exTab === 'buy' && hasConditions(id) ? (s.exLife ?? 100) : 100)
function catalogue(q, s, sell) {
  const ids = sell ? q.stash : tradeItems
  const held = sell ? reserved(q) : null
  const rows = ids
    .map((id, i) => {
      if (s.exGroup && groupOf(id) !== groups[s.exGroup]) return ''
      const quote = marketQuote(q, id, lifeFor(s, id))
      const pos = q.layout?.stash?.[i]
      const reason = sell && blockedReason(q, i)
      const count = sell
        ? reason
          ? pos?.locked
            ? '已锁定'
            : pos?.bound
              ? '已绑定'
              : '不可售'
          : held.has(i)
            ? '预留'
            : '可寄售'
        : quote.available
          ? quote.available + ' 件'
          : '售罄'
      const status = sell
        ? pos
          ? '仓位 ' + String.fromCharCode(65 + pos.x) + (pos.y + 1)
          : '仓库'
        : '持有 ' + copies(q, id)
      return btn(
        sell ? 'exSell-' + i : 'exBuy-' + id,
        badge(id) +
          '<span><strong>' +
          items[id][0] +
          '</strong><small>' +
          status +
          '　/　' +
          items[id][2] +
          ' 格</small></span>' +
          '<span class="ex-count ' +
          (reason || held?.has(i) ? 'ex-alert' : '') +
          '">' +
          count +
          '</span><span>' +
          (quote?.best ? money(quote.best) : '—') +
          '</span>',
        'ex-product' + selected(sell ? s.exIndex === i : s.exItem === id),
        false,
        items[id][0] + ' · ' + status + (reason ? ' · ' + reason : ''),
      )
    })
    .join('')
  return (
    '<section class="ex-shelf">' +
    categoryBar(s) +
    '<div class="ex-cols"><span>' +
    (sell ? '仓库物资' : '物资名称') +
    '</span><span>' +
    (sell ? '状态' : '在售') +
    '</span><span>最低价</span></div>' +
    '<div class="op-scroll ex-list">' +
    (rows || '<div class="ex-empty">' + icon('vault') + '仓库中没有这类物资</div>') +
    '</div></section>'
  )
}
function summary(q, id, life) {
  const p = parts[id]
  const [name, base, , tier, , , w, h, kg] = items[id]
  return (
    '<div class="ex-focus">' +
    badge(id) +
    '<div><strong>' +
    name +
    '</strong><small><span style="color:' +
    tones[tier] +
    '">' +
    categories[tier] +
    '</span>　·　' +
    groupOf(id) +
    '　·　' +
    w +
    ' × ' +
    h +
    ' 格　·　' +
    kg +
    ' kg</small>' +
    (parts[id]
      ? '<small class="kt-benefit">' +
        (hasConditions(id)
          ? '防护值 ' + armorBonus({ [p.k]: p.t }, { [p.k]: life }) + '　耐久 ' + life + '%'
          : details(p.k, p.t)) +
        '　' +
        btn('bench-' + id, '试装　›') +
        '</small>'
      : '') +
    '</div>' +
    '<div class="ex-hold"><small>仓库持有</small><b>' +
    copies(q, id) +
    ' 件</b><small>回收价 ' +
    money(base) +
    '</small></div></div>'
  )
}
function depth(book, sell, value) {
  let remaining = value
  const max = Math.max(1, ...book.asks.map((t) => t.left))
  const change = book.previous ? (100 * (book.open / book.previous - 1)).toFixed(1) : null
  const trend = change
    ? '　<small class="' +
      (change > 0 ? 'ex-alert' : 'ex-gain') +
      '">开盘 ' +
      (change > 0 ? '+' : '') +
      change +
      '%</small>'
    : ''
  return (
    '<div class="ex-depth"><div class="ex-pair"><b>在售分布' +
    trend +
    '</b><small>' +
    (sell ? '点击价格档位调整挂价' : '点击买至该档') +
    '</small></div><div class="ex-chart">' +
    book.asks
      .map(({ price, left }, i) => {
        const active = left && (sell ? value === price : remaining > 0)
        remaining -= left
        return btn(
          'exTier-' + i,
          '<span class="ex-column"><i style="--n:' +
            (left * 100) / max +
            '%"></i><b>' +
            left +
            '</b></span><span>' +
            cash(price) +
            '</span>',
          'ex-tier' + selected(active),
          !left,
          '单价 ' + cash(price) + '，剩余 ' + left + ' 件，' + (sell ? '设为寄售价' : '买至此档'),
        )
      })
      .join('') +
    '</div></div>'
  )
}
const stepper = (key, value, min, max, title) =>
  '<span class="ex-step">' +
  btn(key + '-less', '−', '', value <= min, '降低' + title) +
  '<b>' +
  cash(value) +
  '</b>' +
  btn(key + '-more', '＋', '', value >= max, '增加' + title) +
  '</span>'
function submit(s, kind, amount, problem) {
  if (problem)
    return (
      '<div class="ex-submit ex-problem"><b>' +
      problem +
      '</b>' +
      btn('stash', '查看仓库　›', 'ex-quiet') +
      '</div>'
    )
  const sale = kind === 'list'
  if (s.pick?.exchange === kind)
    return (
      '<div class="ex-submit">' +
      btn('exAccept', '确认' + (sale ? '寄售' : '购买') + '　' + cash(sale ? s.exPrice : amount), 'op-go') +
      btn('exDismiss', '取消', 'ex-quiet') +
      '</div>'
    )
  return (
    '<div class="ex-submit"><span>' +
    (sale ? '成交净得' : '本次支付') +
    '　' +
    money(amount) +
    '</span>' +
    btn('exReview-' + kind, sale ? '上架寄售' : '购买入库', 'op-go') +
    '</div>'
  )
}
function purchase(q, s, book) {
  const quote = buyQuote(q, s.exItem, s.exCount, book.condition)
  const wear = hasConditions(s.exItem)
  const filters = wear
    ? '<div class="ex-condition">' +
      conditions
        .map((life, i) =>
          btn(
            'exLife-' + life,
            ['全新', '几乎全新', '破损'][i] + ' ' + life + '%',
            selected(life === book.condition),
          ),
        )
        .join('') +
      '</div>'
    : ''
  const problem = !quote
    ? '本期已售罄'
    : q.credits < quote.cost
      ? '余额不足'
      : !canDeposit(q, quote.id, quote.count)
        ? '仓库缺少连续空间'
        : ''
  const gap = need(q, s.exItem)
  const fill = gap
    ? btn('exQty-need', '目标缺 ' + gap + ' 件', 'is-picked', !book.available, '按当前扩建目标的缺口选择数量')
    : ''
  return (
    filters +
    depth(book, false, s.exCount) +
    '<div class="ex-terms"><div class="ex-pair"><b>购买数量</b><div class="ex-choose">' +
    fill +
    stepper('exQty', s.exCount, 1, book.available, '数量') +
    '</div></div>' +
    '<div class="ex-pair"><span>入库占用</span><b>' +
    items[book.id][2] * s.exCount +
    ' 格</b></div>' +
    '<div class="ex-pair"><span>最低单价</span><b>' +
    (book.best ? money(book.best) : '—') +
    '</b></div>' +
    (wear
      ? '<p class="ex-note">购入后绑定，按所选耐久入库。各成色独立计量。</p></div>'
      : '<p class="ex-note">购入后绑定，可自用或回收，无法再次寄售。<br>本期库存有限，跨档购买按各档单价合计。</p></div>') +
    submit(s, 'buy', quote?.cost, problem)
  )
}
function listing(q, s, book) {
  const problem = blockedReason(q, s.exIndex)
  if (problem)
    return (
      '<div class="ex-empty">' + icon('vault') + problem + btn('stash', '前往仓库　›', 'ex-quiet') + '</div>'
    )
  const { deposit, fee, net } = fees(s.exPrice, s.exTerm)
  const fail =
    (q.exchange?.orders.length || 0) >= tradeSlots(q)
      ? '委托位已满'
      : deposit > q.credits
        ? '余额不足以支付保证金'
        : ''
  const warning = reserved(q).has(s.exIndex)
    ? '<span class="ex-alert">此件已预留，寄售后会移出仓库。</span>'
    : net < book.base
      ? '<span class="ex-alert">成交净额低于仓库回收价。</span>'
      : '每局结束按报价从低到高撮合。'
  return (
    depth(book, true, s.exPrice) +
    '<div class="ex-terms"><div class="ex-pair"><b>寄售价</b><div class="ex-choose">' +
    btn('exPrice-min', '底价') +
    btn('exPrice-follow', '跟价') +
    stepper('exPrice', s.exPrice, book.min, book.max, '寄售价') +
    '</div></div>' +
    '<div class="ex-pair"><span>期限与手续费</span><div class="ex-choose">' +
    [1, 3]
      .map((term) =>
        btn('exTerm-' + term, term + ' 局　' + (term === 1 ? 6 : 8) + '%', selected(term === s.exTerm)),
      )
      .join('') +
    '</div></div>' +
    '<div class="ex-pair"><span>预付保证金 ' +
    money(deposit) +
    '</span><span>成交扣费 ' +
    money(fee) +
    '</span></div>' +
    '<p class="ex-note">物资上架后由交易所托管。' +
    warning +
    '<br>成交时退回保证金，撤单或到期只返还物资。</p></div>' +
    submit(s, 'list', net, fail)
  )
}
const empty = (title, action, key) =>
  '<div class="ex-empty">' +
  icon('crate') +
  '<b>' +
  title +
  '</b>' +
  btn('exTab-' + key, action + '　›', 'ex-quiet') +
  '</div>'
function orders(q, s) {
  const list = q.exchange?.orders || []
  return (
    '<section class="ex-book"><div class="ex-hint"><b>委托位　' +
    list.length +
    ' / ' +
    tradeSlots(q) +
    '</b><span>每次行动后撮合。撤单和到期均退回原物，保证金不返还。</span></div><div class="op-scroll ex-list">' +
    (list
      .map(({ id, serial, expiry, price, term }) => {
        const { deposit, net } = fees(price, term)
        const armed = s.pick?.exchange === 'cancel' && s.pick.serial === serial
        return (
          '<div class="ex-order">' +
          badge(id) +
          '<div><b>' +
          items[id][0] +
          '</b><small>委托单 #' +
          serial +
          '</small></div><div><small>寄售价</small>' +
          money(price) +
          '</div><div><small>已付保证金</small>' +
          money(deposit) +
          '</div><div><small>成交净得</small>' +
          money(net) +
          '</div><b>剩余 ' +
          (expiry - q.runs) +
          ' 局</b><div class="ex-choose">' +
          (armed
            ? btn('exAccept', '确认撤单', 'ex-alert') + btn('exDismiss', '取消')
            : btn('exCancel-' + serial, '撤单')) +
          '</div></div>'
        )
      })
      .join('') || empty('暂无托管物资', '去寄售', 'sell')) +
    '</div></section>'
  )
}
function records(q) {
  const labels = { buy: '购买', listed: '上架', sold: '成交', cancel: '撤单', expired: '到期' }
  return (
    '<section class="ex-book"><div class="ex-hint"><b>最近 ' +
    historyLimit +
    ' 条流水</b><span>按余额实际变动记录，成交入账含退还的保证金。</span></div><div class="op-scroll ex-list">' +
    ((q.exchange?.history || [])
      .map((row) => {
        const { id, type, serial, price, term, delta } = row
        const note =
          type === 'buy'
            ? '物资已绑定入库' + (row.condition ? ' · 耐久 ' + row.condition + '%' : '')
            : type === 'listed'
              ? term + ' 局 · 扣除保证金'
              : type === 'sold'
                ? '净得 ' + cash(fees(price, term).net) + ' · 保证金已退'
                : row.mailed
                  ? '仓库已满，转入收件区'
                  : '原物已退回仓库'
        return (
          '<div class="ex-record">' +
          badge(id) +
          '<b>' +
          items[id][0] +
          (row.count ? ' × ' + row.count : '') +
          '</b><span>第 ' +
          (row.round + 1) +
          ' 期</span><span>' +
          labels[type] +
          (serial ? '　#' + serial : '') +
          '</span><span>' +
          note +
          '</span><b class="' +
          (delta > 0 ? 'ex-gain' : '') +
          '">' +
          (delta > 0 ? '+ ' : '') +
          cash(delta) +
          '</b></div>'
        )
      })
      .join('') || empty('还没有发生交易', '浏览在售物资', 'buy')) +
    '</div></section>'
  )
}
function clearTicket(s) {
  if (s.pick?.exchange) s.pick = null
}
function choose(s, id, i) {
  clearTicket(s)
  if (!hasConditions(id) || i != null) s.exLife = 100
  s.exItem = id
  s.exIndex = i
  s.exCount = 1
  s.exTerm = 1
  const book = marketQuote(s.raid.profile, id)
  s.exPrice = book?.best ?? book?.open
}
export function focusExchange(s, id, i) {
  const q = s.raid.profile
  s.exRound = q.runs
  s.exTab = i == null ? 'buy' : 'sell'
  s.exGroup = id ? groups.indexOf(groupOf(id)) : 0
  choose(s, id, i)
}
function syncPage(s) {
  const q = s.raid.profile
  if (!Object.hasOwn(tabs, s.exTab) || s.exRound !== q.runs) focusExchange(s)
  const sell = s.exTab === 'sell'
  const keys = sell ? q.stash : tradeItems
  const matches = (id) => id && (!s.exGroup || groupOf(id) === groups[s.exGroup])
  if (!['sell', 'buy'].includes(s.exTab)) return
  if (!matches(s.exItem) || (sell ? q.stash[s.exIndex] !== s.exItem : !tradeItems.includes(s.exItem))) {
    let i = keys.findIndex((k, j) => matches(k) && (!sell || !blockedReason(q, j)))
    if (i < 0) i = keys.findIndex(matches)
    choose(s, keys[i], sell ? i : undefined)
  }
}
export function exchangePage(s) {
  syncPage(s)
  const q = s.raid.profile,
    sel = s.exItem,
    sell = s.exTab === 'sell'
  const detail = () => {
    if (!sel) return empty('没有可供寄售的物资', '浏览在售物资', 'buy')
    const book = marketQuote(q, sel, lifeFor(s, sel))
    return (
      summary(q, sel, sell ? (q.layout?.stash?.[s.exIndex]?.condition ?? 100) : book.condition) +
      (sell ? listing(q, s, book) : purchase(q, s, book))
    )
  }
  const body =
    s.exTab === 'orders'
      ? orders(q, s)
      : s.exTab === 'records'
        ? records(q)
        : '<div class="ex-main">' +
          catalogue(q, s, sell) +
          '<section class="ex-ticket op-scroll">' +
          detail() +
          '</section></div>'
  return '<div class="ex-market op-scroll">' + header(q, s.exTab) + body + '</div>'
}
export function exchangeAction(s, a, raw, { done, repaint, info }) {
  if (s.page !== 'exchange' || !a.startsWith('ex')) return false
  const q = s.raid.profile,
    i = Number(raw)
  const old = s.pick
  clearTicket(s)
  const book = marketQuote(q, s.exItem, lifeFor(s, s.exItem))
  switch (a) {
    case 'exTab':
      if (!Object.hasOwn(tabs, raw)) return false
      s.exTab = raw
      s.exGroup = 0
      choose(s, raw === 'buy' ? tradeItems[0] : undefined)
      break
    case 'exGroup':
      if (groups[i]) s.exGroup = i
      break
    case 'exBuy':
      if (s.exTab === 'buy' && tradeItems.includes(raw)) choose(s, raw)
      break
    case 'exSell':
      if (s.exTab === 'sell' && q.stash[i]) choose(s, q.stash[i], i)
      break
    case 'exLife':
      if (s.exTab === 'buy' && hasConditions(s.exItem) && conditions.includes(i)) {
        s.exLife = i
        s.exCount = 1
      }
      break
    case 'exQty':
      if (book?.available)
        s.exCount = clamp(
          raw === 'need' ? need(q, s.exItem) : s.exCount + (raw === 'more' ? 1 : -1),
          1,
          book.available,
        )
      break
    case 'exPrice':
      if (book)
        s.exPrice =
          raw === 'min'
            ? book.min
            : raw === 'follow'
              ? (book.best ?? book.open)
              : clamp(s.exPrice + (raw === 'more' ? 1 : -1) * book.step, book.min, book.max)
      break
    case 'exTier':
      if (!book?.asks[i]?.left) break
      if (s.exTab === 'buy') s.exCount = book.asks.slice(0, i + 1).reduce((n, t) => n + t.left, 0)
      else s.exPrice = book.asks[i].price
      break
    case 'exTerm':
      if ([1, 3].includes(i)) s.exTerm = i
      break
    case 'exCancel':
      if (s.exTab === 'orders') s.pick = { exchange: 'cancel', serial: i }
      break
    case 'exReview':
      if (raw === 'buy' && s.exTab === 'buy')
        s.pick = { exchange: 'buy', quote: buyQuote(q, s.exItem, s.exCount, book?.condition) }
      if (raw === 'list' && s.exTab === 'sell')
        s.pick = {
          exchange: 'list',
          id: s.exItem,
          i: s.exIndex,
          price: s.exPrice,
          term: s.exTerm,
          period: q.runs,
          pos: q.layout?.stash?.[s.exIndex],
        }
      break
    case 'exDismiss':
      break
    case 'exAccept': {
      let message
      if (old?.exchange === 'buy' && buyExchange(q, old.quote)) {
        message = items[old.quote.id][0] + ' × ' + old.quote.count + ' 已入库'
        s.exCount = 1
      } else if (
        old?.exchange === 'list' &&
        old.period === q.runs &&
        old.pos === q.layout?.stash?.[old.i] &&
        consign(q, old.i, old.id, old.price, old.term)
      ) {
        message = '寄售已上架，行动结束时撮合'
        choose(s, undefined)
        s.exTab = 'orders'
      } else if (old?.exchange === 'cancel') {
        const result = cancelExchange(q, old.serial)
        if (result) message = result.mailed ? '仓库已满，物资转入收件区' : '已撤单，物资退回仓库'
      }
      if (message) done(message)
      else {
        repaint()
        info('委托信息已变更，请重新确认')
      }
      return true
    }
    default:
      return false
  }
  repaint()
  return true
}
