import { ammunition, boxRounds } from '../content/ammunition.js'
import { stockLocked } from './queue.js'
import { num, currency } from '../currency.js'
import { lootCatalog } from '../content/loot.js'
import { canDeposit, prices } from '../cargo.js'
import { preferPlayer } from '../application/procurement.js'
import {
  bandNames,
  blockedReason,
  hasConditions,
  policy,
  priceRange,
  saleTerms,
  tradeGroups,
  tradeItems,
  tradeSlots,
} from '../application/tradeRules.js'
import { art, money, tint } from './lobbyStock.js'
import { escapeHtml as text, returnLabel } from './lobbyText.js'
import { currentBook, offersFor, purchaseOptions } from './market.js'

const { byId } = lootCatalog
const tabs = { buy: '购买', sell: '寄售', orders: '我的委托', history: '交易记录' }
const kinds = { listed: '上架', bought: '买入', sold: '售出', cancelled: '撤回', expired: '到期' }
const picture = (id) => `<span class="mx-icon" style="--tone:${tint(id)}">${art(id)}</span>`
const btn = (key, value, label, active, disabled = false, style = '') =>
  `<button data-mx="${key}" data-value="${text(value)}" class="${style}" ${active === undefined ? '' : 'aria-pressed="' + active + '"'} ${disabled ? 'disabled' : ''}>${label}</button>`
const valueRow = (label, amount, style = '') =>
  `<div class="sw-line ${style}"><span>${label}</span><b>${amount}</b></div>`
const muted = (title, detail = '', links = '') =>
  `<div class="mx-empty"><i aria-hidden="true">◇</i><h3>${title}</h3><p>${detail}</p>${links}</div>`
const clock = new Intl.DateTimeFormat('zh-CN', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const wear = (id, life) => (hasConditions(id) ? '　耐久 ' + (life ?? 100) + '%' : '')
const pager = (operation, n, max) =>
  btn(operation, n - 1, '−', undefined, n <= 1) +
  `<b>${n}</b>` +
  btn(operation, n + 1, '＋', undefined, n >= max)

function directory(m, q, restricted = false) {
  const selling = m.tab === 'sell'
  const available = Object.create(null)
  for (const row of m.snapshot?.stock ?? []) {
    const entry = (available[row.item] ??= { price: row.price, quantity: 0 })
    entry.quantity += row.quantity
    entry.price = Math.min(entry.price, row.price)
  }
  if (!selling) {
    for (const [id, price] of Object.entries(prices)) {
      if (m.snapshot?.paused || !preferPlayer(available[id]?.price, id))
        available[id] = { price, system: true }
    }
  }
  const input = m.search.trim().toLowerCase().replace(/(\d)x(?=\d)/g, '$1×')
  const favorites = m.snapshot?.favorites ?? []
  const purchased = m.snapshot?.purchases ?? []
  const recent = m.category === 'recent'
  const saved = m.category === 'favorites'
  const ids = saved
    ? favorites
    : recent
      ? purchased.map((row) => row.item)
      : m.category
        ? tradeGroups[m.category]
        : tradeItems
  const selection = selling
    ? q.stash
        .map((id, i) => ({ id, i, reason: blockedReason(q, i) }))
        .sort((a, b) => Number(!!a.reason) - Number(!!b.reason))
    : ids.map((id) => ({ id }))
  if (!selling && !recent) selection.sort((a, b) => Number(!!available[b.id]) - Number(!!available[a.id]))
  const shown = selection.filter(({ id, reason }) => {
    if (restricted && !available[id]) return false
    if (!byId[id].name.toLowerCase().includes(input)) return false
    if (!m.eligible) return true
    return selling ? !reason : !!available[id]
  })
  const rows = shown
    .map(({ id, i, reason }) => {
      const item = byId[id],
        pos = q.layout.stash[i],
        offer = available[id]
      const selected = selling ? i === m.index : id === m.item
      const last = recent && purchased.find((row) => row.item === id)
      const extra = last
        ? '上次买入 ' + currency(last.price) + (hasConditions(id) ? ' · ' + bandNames[last.band] : '')
        : selling
          ? `仓位 ${String.fromCharCode(65 + pos.x)}${pos.y + 1}${wear(id, pos.condition)}`
          : ammunition[id] ? `每盒 ${boxRounds} 发` : `${item.tradeGroup}　${item.area} 格`
      const label = selling ? reason || '可寄售' : offer?.system ? '系统补给' : offer ? num(offer.quantity) + ' 件' : '暂无挂单'
      const tail = selling ? money(item.value) : offer ? money(offer.price) : '—'
      return btn(
        selling ? 'index' : 'item',
        selling ? i : id,
        `${picture(id)}
      <span><b>${!selling && favorites.includes(id) ? '<i class="mx-star">★</i> ' : ''}${text(item.name)}</b><small>${extra}</small></span>
      <span class="mx-state ${selling ? (!reason ? 'yes' : '') : offer ? 'yes' : ''}">${label}</span><span>${tail}</span>`,
        selected,
        !!reason,
        'mx-row',
      )
    })
    .join('')
  const groups = { '': '全部', favorites: '我的收藏', recent: '最近购买', 收藏: '收藏品' }
  const options = selling || restricted
    ? ''
    : `<div class="mx-groups" data-band="mx-groups">
    ${['', '补给', 'favorites', 'recent', ...Object.keys(tradeGroups).filter((key) => key !== '补给')].map((k) => btn('group', k, groups[k] ?? k, m.category === k)).join('')}</div>`
  const hint = selling ? '只看可寄售' : '只看有货'
  const reset = btn('clear', '', '浏览全部物资', undefined, false, 'sw-btn')
  const blank =
    saved && !favorites.length
      ? muted('尚未收藏物资', '选中物资后点星标，缺货时也能在这里找到。', reset)
      : recent && !purchased.length
        ? muted('还没有买入记录', '玩家寄售的物资成交后会出现在这里。', reset)
        : input || m.eligible || m.category
          ? muted('没有符合条件的物资', '', btn('clear', '', '清除筛选', undefined, false, 'sw-btn'))
          : muted('仓库暂无物资', '行动后带回的物资会出现在这里。')
  const visible = shown.some((row) => (selling ? m.index === row.i : m.item === row.id))
  const html = `<section class="mx-directory">
    <div class="mx-toolbar"><h3>${selling ? '我的仓库' : '物资目录'} <small>${shown.length}</small></h3>
      <input type="search" name="mxQuery" value="${text(m.search)}" placeholder="搜索物资" aria-label="搜索物资" maxlength="40" autocomplete="off">
      ${restricted ? '' : btn('eligible', '', '<i></i>' + hint, m.eligible, false, 'mx-filter')}</div>
    ${options}
    <div class="mx-labels"><span>物资名称</span><span>${selling ? '物资状态' : '货源及数量'}</span><span>${selling ? '回收价' : '最低单价'}</span></div>
    <div class="mx-rows" data-scroll="mx-${m.tab}-${text(m.category)}">${rows || blank}</div>
  </section>`
  return { visible, html }
}

function chart(m, book) {
  if (!book) return '<div class="mx-chart-empty">正在读取最新挂单…</div>'
  if (!book.depth.length)
    return `<div class="mx-chart-empty"><b>当前没有其他玩家在售</b><small>有新挂单时会自动更新</small></div>`
  const selling = m.tab === 'sell'
  const levels = book.depth.slice(0, 7)
  const max = Math.max(...levels.map((r) => r.quantity))
  let qty = 0
  const bars = levels
    .map(({ price, quantity }) => {
      qty += quantity
      const active = selling ? price === Number(m.price) : qty - quantity < m.count
      const disabled = selling ? !saleTerms(m.item, price) : qty - quantity >= book.lots.length
      return btn(
        selling ? 'price' : 'amount',
        selling ? price : Math.min(qty, book.lots.length),
        `<i style="--mx-scale:${quantity / max}"><b>${num(quantity)}</b></i><small>${num(price)}</small>`,
        active,
        disabled,
      )
    })
    .join('')
  return `<div class="mx-chart" aria-label="在售报价，柱顶显示挂单数量">${bars}</div>`
}

function tradePanel(model) {
  const m = model.market,
    q = model.data.profile
  const id = m.item,
    selling = m.tab === 'sell'
  if (!m.snapshot) return muted('正在同步交易行')
  if (!id || (selling && blockedReason(q, m.index)))
    return selling
      ? muted(
          '暂无可寄售物资',
          '成功撤离带回未绑定物资后，就能在这里定价上架。绑定物资可以在仓库回收。',
          '<button data-lobby="stash" class="sw-btn">打开仓库</button>',
        )
      : muted(
          '当前没有在售物资',
          '这里展示其他玩家的真实挂单。可以先选择左侧物资查看详情，或寄售撤离带回的物资。',
          btn('tab', 'sell', '查看我的物资', undefined, false, 'sw-btn'),
        )
  const item = byId[id],
    book = currentBook(m)
  const first = book?.lots[0],
    band = m.band
  const offer = offersFor(m, id).find((row) => row.band === band)
  const condition = hasConditions(id)
    ? selling
      ? `<small>${bandNames[band]}${wear(id, q.layout.stash[m.index].condition)}</small>`
      : `<div class="mx-bands">${Object.entries(bandNames)
          .map(([key, label]) => btn('band', key, label, m.band === key))
          .join('')}</div>`
    : ''
  const starred = m.snapshot.favorites.includes(id)
  const star = btn('favorite', '', starred ? '★ 已收藏' : '☆ 收藏', starred, false, 'mx-favorite')
  const { supplied, system, quote, limit } = purchaseOptions(m)
  const choices = supplied && !selling
    ? `<div class="mx-sources" role="group" aria-label="选择货源">
        ${btn('source', 'player', `<span>玩家寄售${offer ? ' · ' + offer.quantity + ' 件' : ''}</span>${m.snapshot.paused ? '维护中' : first ? money(first.price) : book || !offer ? '暂无挂单' : '读取中'}`, !system, !first || m.snapshot.paused)}
        ${btn('source', 'system', `<span>系统补给</span>${money(prices[id])}`, system)}
      </div>`
    : ''
  const depth = choices
    ? choices + (system ? '' : chart(m, book))
    : `<div class="mx-depth"><div class="sw-line"><b>在售挂单　<small>${offer?.quantity ?? 0} 件</small></b>
        <small>最低价　${first ? money(first.price) : '—'}</small></div>
        ${chart(m, book)}</div>`
  const header = `<div class="mx-product">${picture(id)}
    <div><small>${text(item.tradeGroup)} · ${item.area} 格　·　${item.kg} kg</small><h2>${text(item.name)}</h2>${condition}</div>
    ${selling ? '' : star}
    </div>
    ${depth}`
  const mode = stockLocked(model)
    ? '请先在大厅取消准备'
    : m.snapshot.paused && (selling || !system)
      ? '寄售维护中，可撤回委托'
      : m.snapshot.policy.version !== policy.version
        ? '规则已更新，请重新载入网页'
        : ''
  if (selling) {
    const price = Number(m.price),
      terms = saleTerms(id, price)
    const { min, max, step } = priceRange(id)
    const range = num(min) + ' – ' + num(max)
    const reason =
      mode ||
      (!terms
        ? '请输入范围内的价格'
        : q.credits < terms.listing
          ? '余额不足以支付上架费'
          : m.snapshot.orders.length >= tradeSlots(q)
            ? '寄售位已满'
            : '')
    const diff = terms ? terms.net - item.value : 0
    return (
      header +
      `<div class="mx-action"><div class="sw-line"><label for="mx-price">寄售单价</label>
      <div class="mx-step">${btn('price', Math.min(max, Math.max(min, price - step)), '−', undefined, price <= min)}
        <input id="mx-price" name="mxPrice" value="${text(m.price)}" aria-label="寄售单价" inputmode="numeric" autocomplete="off" maxlength="9">
        ${btn('price', Math.max(min, Math.min(max, price + step)), '＋', undefined, price >= max)}</div></div>
      <div class="sw-line"><small>限价　${range}</small><small>回收价　${currency(item.value)}</small></div>
      <div class="mx-fees">${valueRow('上架即扣 · ' + policy.listingPercent + '%', terms ? '− ' + currency(terms.listing) : '—')}
      ${valueRow('成交手续费 · ' + policy.commissionPercent + '%', terms ? '− ' + currency(terms.fee) : '—')}</div>
      ${valueRow('预计净收入', terms ? money(terms.net) : '—', 'mx-total')}
      <small class="${diff < 0 ? 'mx-warn' : ''}">${terms ? '比直接回收' + (diff < 0 ? '少' : '多') + ' ' + num(Math.abs(diff)) + '　·　' : ''}上架费不退</small>
      ${btn('list', '', reason || '上架寄售 ' + policy.durationHours + ' 小时', undefined, !!reason, 'sw-cta')}</div>`
    )
  }
  const room = quote && canDeposit(q, id, m.count)
  const reason =
    mode ||
    (!quote ? '暂无可购买挂单' : q.credits < quote.total ? '余额不足' : !room ? '仓库空间不足，请先整理' : '')
  const stock = q.stash.filter((item) => item === id).length
  const last = m.snapshot.purchases.find((row) => row.item === id && row.band === band)
  const inventory = `<div class="sw-line mx-owned"><small>仓库已有　${stock} 件</small>
    <small>${last ? '上次买入　' + currency(last.price) : '回收价　' + currency(item.value)}</small>
    <small>占用　${item.area * m.count} 格</small></div>`
  const details =
    hasConditions(id) && quote
      ? `<small>实际耐久　${book.lots
          .slice(0, m.count)
          .map((r) => r.life + '%')
          .join(' · ')}</small>`
      : ''
  return (
    header +
    inventory +
    `<div class="mx-action"><div class="sw-line"><b>购买数量</b><div class="mx-step">${pager('amount', m.count, limit)}</div></div>
    ${details}
    ${valueRow('合计', quote ? money(quote.total) : '—', 'mx-total')}
    <small>${system ? '系统固定价，直接入库。' : '先买最低价，同价按上架顺序成交。'}买入物资绑定，可自用或回收。</small>
    ${btn('buy', '', reason || (system ? '购买系统补给' : '确认购买') + '　× ' + m.count, undefined, !!reason, 'sw-cta')}</div>`
  )
}

function timeLeft(row, now) {
  const minutes = Math.max(1, Math.ceil((row.expires - now) / 60000))
  return (minutes >= 60 ? Math.floor(minutes / 60) + ' 小时 ' : '') + (minutes % 60) + ' 分'
}
function ledger(model) {
  const { snapshot, tab } = model.market
  if (!snapshot) return muted('正在同步交易记录')
  const active = tab === 'orders',
    rows = snapshot[tab]
  if (!rows.length)
    return active
      ? muted(
          '没有正在寄售的物资',
          '寄售期间离线也能成交，到期未售出的物资会自动退回。',
          btn('tab', 'sell', '前往寄售', undefined, false, 'sw-btn'),
        )
      : muted('还没有交易记录', '上架、成交、撤回和到期返还都会保存在这里。')
  const labels = active
    ? ['寄售物资', '单价', '上架费', '预计净收入', '剩余时间', '操作']
    : ['物资', '类型', '单价', '账户变动', '记账时间', '说明']
  return `<section class="mx-ledger">
    <div class="mx-columns mx-head">${labels.map((name) => '<span>' + name + '</span>').join('')}</div>
    <div data-scroll="mx-${tab}">${rows
      .map((r) => {
        const name = byId[r.item]?.name ?? '历史物资'
        const note = {
          listed: '已扣上架费',
          bought: '已绑定',
          sold: '已扣手续费 ' + num(r.fee),
          cancelled: r.mailed ? '待收取' : '已退回仓库',
          expired: r.mailed ? '待收取' : '已退回仓库',
        }
        const content = active
          ? `<b data-cell="${labels[1]}">${currency(r.price)}</b><span data-cell="${labels[2]}">${currency(r.listing)}</span><span data-cell="${labels[3]}">${money(r.price - r.fee - r.listing)}</span>
          <span data-cell="${labels[4]}">${timeLeft(r, snapshot.now)}</span><span>${btn('cancel', r.order, '撤回', undefined, stockLocked(model), 'sw-btn')}</span>`
          : `<span data-cell="${labels[1]}">${kinds[r.kind]}</span><span data-cell="${labels[2]}">${currency(r.price)}</span><b data-cell="${labels[3]}" class="${r.delta > 0 ? 'sw-mint' : r.delta < 0 ? 'mx-warn' : ''}">${r.delta > 0 ? '+' : ''}${num(r.delta)}</b>
          <span data-cell="${labels[4]}">${clock.format(r.at)}</span><small>${note[r.kind]}</small>`
        return `<div class="mx-columns"><div>${byId[r.item] ? picture(r.item) : ''}<span><b>${text(name)}</b><small>#${r.order}${wear(r.item, r.life)}</small></span></div>${content}</div>`
      })
      .join('')}</div></section>`
}

export function marketPane(model) {
  const m = model.market,
    q = model.data.profile
  const used = m.snapshot?.orders.length ?? 0
  const history = m.tab === 'history'
  const list = history || m.tab === 'orders'
  const page = list ? null : directory(m, q, false)
  const panel = list
    ? ''
    : !m.item || page.visible
      ? tradePanel(model)
      : muted('请从列表选择物资', '筛选结果有变化，请重新选择。')
  const summary = m.snapshot?.paused
    ? '维护中 · 可撤单'
    : history
      ? '最近 50 条　·　收支按实际入账显示'
      : '寄售位　' + used + ' 个，共 ' + tradeSlots(q) + ' 个'
  const tip = stockLocked(model)
    ? '已准备，仅可浏览'
    : m.snapshot?.paused
      ? '玩家寄售维护中，仍可购买系统补给或撤回委托。'
      : history
        ? '上架费和售出到账分别记账。'
        : m.tab === 'sell'
          ? '上架前请比较净收入和回收价。'
          : '卖家离线仍可成交，货款回到大厅自动到账。'
  return `<main class="sw-main mx">
    <div class="mx-top"><h2>交易行</h2>
      <nav>${Object.entries(tabs)
        .map(([k, v]) => btn('tab', k, v + (k === 'orders' && used ? '　' + used : ''), k === m.tab))
        .join('')}</nav>
      <span class="sw-spacer"></span><small>${summary}</small>${btn('refresh', '', '刷新', undefined, false, 'sw-btn')}</div>
    <div class="mx-body ${list ? 'mx-single' : ''}">
      ${list ? ledger(model) : page.html + `<aside data-scroll="mx-box-${m.tab}">${panel}</aside>`}
    </div>
  </main>
  <footer class="sw-rail"><div><button data-lobby="back"><kbd>Esc</kbd>　${returnLabel(model.previous)}</button></div><small>${tip}</small><span class="sw-mono">${m.tab === 'buy' ? '交易行' : '玩家寄售'}</span></footer>`
}

export function marketDialog(model) {
  const { command: cmd, item, terms, lots, listing } = model.market.ticket
  const label = { list: '确认上架', buy: '确认付款', cancel: '确认撤回', supply: '确认补购' }[cmd.kind]
  const detail =
    cmd.kind === 'supply'
      ? `<p>系统补给　${money(prices[item])} × ${cmd.quantity} 件</p>
        <p>入库后绑定，可自用或回收。系统补给不计入玩家寄售记录。</p>
        ${valueRow('合计付款', money(cmd.total))}`
    : cmd.kind === 'list'
      ? `<p>单价 ${money(cmd.price)}，寄售 ${policy.durationHours} 小时。立即扣除上架费 ${currency(terms.listing)}，成交时扣除手续费 ${currency(terms.fee)}。上架费不退。</p>
       ${valueRow('预计净收入', money(terms.net))}`
      : cmd.kind === 'buy'
        ? `<p>玩家寄售　购买 ${lots.length} 件，入库后绑定。${hasConditions(item) ? '实际耐久为 ' + lots.map((o) => o.life + '%').join('、') + '。' : ''}如挂单有变化，将取消本次付款。</p>
         ${valueRow('合计付款', money(cmd.total))}`
        : `<p>物资将退回仓库。仓库满时转入待收取。已支付的 ${currency(listing)} 上架费不退。</p>`
  return `<div class="sw-modal"><section role="dialog" aria-modal="true" aria-label="${label}">
    <h2>${label}　·　${text(byId[item].name)}</h2>${detail}
    <div class="sw-controls"><button class="sw-btn" data-lobby="cancel">取消</button>
    <button class="sw-cta" data-lobby="confirm">${label}</button></div></section></div>`
}
