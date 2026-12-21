import { gameName, lookHeader, currentHeader } from './branding.js'
import { kitValue } from './kitCatalog.js'
import { library, readRack, validRack, rackOf } from './armory.js'
import { button, art, safe } from './planUI.js'
import { studio, paintAction, paintDialog, lookText } from './atelier.js'
import { lookOf, validLook, lookQuote, applyLook, formatLook, parseLook } from './livery.js'
import {
  items,
  prices,
  slots,
  worth,
  mass,
  canPack,
  plans,
  quote,
  equipPlan,
  personalCapacity,
} from './cargo.js'
import { icon } from './icons.js'

const fixed = ['轻装机动', '常规探索', '深区回收']
const supply = Object.keys(prices)
const limit = 5
const capacity = personalCapacity
const count = (ids, id) => ids.filter((x) => x === id).length
const matches = (a, b) => a.length === b.length && supply.every((id) => count(a, id) === count(b, id))
const cash = (n) => n.toLocaleString('en-US')
const money = (n) => '<span class="lo-money"><i>◈</i> ' + cash(n) + '</span>'
const validName = (t) =>
  typeof t === 'string' && t.trim().length > 0 && t.length <= 16 && !/[\p{C}<>]/u.test(t)
const validIds = (ids) =>
  Array.isArray(ids) &&
  ids.length <= 60 &&
  ids.every((id) => supply.includes(id) && canPack(id)) &&
  slots(ids) <= 60

// Original checklists stored all four display slots. Only two still describe
// free appearances. Strip the owned slots at every storage and import boundary.
function cosmeticPair(rack) {
  if (!rack || typeof rack !== 'object' || Array.isArray(rack)) return null
  if (('primary' in rack || 'sidearm' in rack) && !validRack(rack)) return null
  const { special, melee } = rack
  if (!Number.isInteger(special) || library[special]?.slot !== 'special') return null
  if (!Number.isInteger(melee) || library[melee]?.slot !== 'melee') return null
  return { special, melee }
}
function pairCode(rack) {
  const pair = cosmeticPair(rack)
  return pair ? library[pair.special].code + ' · ' + library[pair.melee].code : ''
}
function readPair(text) {
  const codes = text.split(/ [·\/] /u)
  if (codes.length !== 2) return null
  const [special, melee] = codes.map((code) => library.find((item) => item.code === code)?.id)
  return cosmeticPair({ special, melee })
}
const notebook = (q) =>
  Array.isArray(q.planBook)
    ? q.planBook
        .filter(
          (p) =>
            validName(p?.name) &&
            validIds(p.ids) &&
            (p.collection === undefined || cosmeticPair(p.collection)) &&
            (p.look === undefined || validLook(p.look)),
        )
        .slice(0, limit)
        .map((p) => (p.collection ? { ...p, collection: cosmeticPair(p.collection) } : p))
    : []
// Plain-text interchange deliberately excludes stock ownership, currency,
// placements, item metadata, and the protected compartment.
const header = gameName + ' · 配装清单 V1'
const roomy = gameName + ' · 扩容清单 V1'
export function formatPlan(name, ids, look, collection) {
  if (!validName(name) || !validIds(ids)) return ''
  const lines = supply.filter((id) => ids.includes(id)).map((id) => items[id][0] + ' × ' + count(ids, id))
  if (look && !validLook(look)) return ''
  if (collection !== undefined && !cosmeticPair(collection)) return ''
  return [
    slots(ids) > 36 ? roomy : header,
    name,
    ...(lines.length ? lines : ['无额外补给']),
    ...(collection ? ['背挂与近战 ' + pairCode(collection)] : []),
    ...(look ? [formatLook(name, look)] : []),
  ].join('\n')
}

export function parsePlan(text) {
  if (typeof text !== 'string' || text.length > 512) return null
  const [startLine, name, ...lines] = text
    .trim()
    .split(/\r?\n/)
    .map((t) => t.trim())
  const first = currentHeader(startLine)
  const start = lines.findIndex((line) => currentHeader(line) === lookHeader)
  const extra = {}
  if (start >= 0) {
    const look = parseLook(lines.splice(start).join('\n'))
    if (!look || look.name !== name) return null
    extra.look = lookOf(look)
  }
  const legacy = lines.at(-1)?.startsWith('外观款式 ')
  if (legacy || lines.at(-1)?.startsWith('背挂与近战 ')) {
    const row = lines.pop()
    extra.collection = legacy
      ? cosmeticPair(readRack(row.slice('外观款式 '.length)))
      : readPair(row.slice('背挂与近战 '.length))
    if (!extra.collection) return null
  }
  if (
    (first !== header && first !== roomy) ||
    !validName(name) ||
    !lines.length ||
    lines.length > supply.length
  )
    return null
  const ids = []
  if (lines.length === 1 && ['基础装备', '无额外补给'].includes(lines[0])) return { name, ids, ...extra }
  for (const line of lines) {
    const row = line.match(/^(.+?)\s*[×xX]\s*([1-9]\d?)$/u)
    if (!row) return null
    const id = row[1] === '弹药补给' ? 'ammo' : supply.find((id) => items[id][0] === row[1])
    if (!id || ids.includes(id) || Number(row[2]) > 60) return null
    ids.push(...Array(Number(row[2])).fill(id))
  }
  return validIds(ids) && (first === roomy || slots(ids) <= 36) ? { name, ids, ...extra } : null
}

function snapshot(s) {
  const q = s.raid.profile
  const lo = (s.lo ??= {})
  const draft = lo.draft ?? { ids: q.prepared, name: '当前携带' }
  const order = quote(q, draft.ids)
  const applied =
    matches(q.prepared, draft.ids) &&
    (!draft.collection || pairCode(rackOf(q)) === pairCode(draft.collection)) &&
    (!draft.look || lookText(q) === lookText(draft.look))
  return { q, lo, draft, order, applied, book: notebook(q) }
}

function templateCards({ q, lo }) {
  const cards = [...plans, validIds(q.lastPlan) ? q.lastPlan : null]
  return (
    '<div class="lo-cards">' +
    cards
      .map((ids, i) => {
        const name = fixed[i] ?? '上次补给'
        const bill = ids && quote(q, ids)
        const selected = lo.draft?.fixed === i
        const summary = !ids
          ? '暂无记录'
          : i === 0
            ? '无额外补给'
            : !bill.valid
              ? '暂不可用'
              : bill.price === 0
                ? '库存齐备'
                : '补购 ' + money(bill.price)
        const tiles = ids?.length
          ? [...new Set(ids)].map((id) => art(id)).join('')
          : icon(i === 3 ? 'clock' : 'bag')
        return button(
          'loPlan-' + i,
          '<span><strong>' +
            name +
            '</strong><small>' +
            summary +
            '</small></span>' +
            '<span class="lo-thumbs">' +
            tiles +
            '</span>',
          'lo-card' + (selected ? ' selected' : ''),
          !ids,
        )
      })
      .join('') +
    '</div>'
  )
}

function manifest({ q, draft, order }) {
  const used = slots(draft.ids),
    room = capacity(q)
  const top =
    '<div class="lo-line"><strong>' +
    safe(draft.name) +
    '</strong>' +
    '<small>' +
    used +
    ' 格，共 ' +
    room +
    ' 格</small><span class="space"></span>' +
    button('loCurrent', '按当前携带', 'lo-minor') +
    button('loSave', '＋ 保存', 'lo-save') +
    '</div>'
  const rows = supply
    .map((id) => {
      const amount = count(draft.ids, id),
        lack = count(order.missing, id)
      const available =
        count(q.prepared, id) + q.stash.filter((k, i) => k === id && !q.layout?.stash?.[i]?.locked).length
      const name = items[id][0]
      return (
        '<div class="lo-row' +
        (amount ? ' filled' : '') +
        '">' +
        art(id) +
        '<span><strong>' +
        name +
        '</strong><small>' +
        items[id][2] +
        ' 格　' +
        money(prices[id]) +
        '</small></span>' +
        '<span class="lo-stock">可用 ' +
        available +
        (lack ? '<em>补购 ' + lack + '</em>' : '') +
        '</span>' +
        '<div class="lo-step">' +
        button('loSub-' + id, '−', '', !amount, '减少' + name) +
        '<b>' +
        amount +
        '</b>' +
        button('loAdd-' + id, '＋', '', used + items[id][2] > room, '增加' + name) +
        '</div></div>'
      )
    })
    .join('')
  return (
    top +
    (draft.look
      ? '<div class="lo-paint-link">' +
        button('loStudio', lookText(draft.look) + '　›', 'lo-minor') +
        button('loUnlink', '移除', 'lo-minor') +
        '</div>'
      : '') +
    '<div class="lo-bar"><i style="width:' +
    Math.min(100, (100 * used) / room) +
    '%"></i></div>' +
    rows
  )
}

function summary({ q, order, draft, applied }) {
  const short = order.price - q.credits
  const pendingLook = draft.look && !lookQuote(q, draft.look).unlocked
  const problem = pendingLook
    ? '此涂装待解锁，可从清单移除后单独整备'
    : !order.valid
      ? order.reason
      : short > 0
        ? '余额还差 ◈ ' + cash(short)
        : ''
  const weight = mass(draft.ids) + mass(q.secured)
  const hint = problem || (applied ? '补给已就绪' : '优先取用库存') + '　·　枪械、配件和护具在改装台管理'
  return (
    '<footer class="lo-totals"><div class="lo-metrics">' +
    '<span>物资重量<b>' +
    weight.toFixed(2) +
    ' kg</b></span>' +
    '<span title="含补给、枪械、配件和护具，不含保险箱">失败损失估值<b>' +
    money(worth(draft.ids) + kitValue(q.gear)) +
    '</b></span>' +
    '<span>补购 ' +
    order.missing.length +
    ' 件<b>' +
    money(order.price) +
    '</b></span></div>' +
    '<p class="' +
    (problem ? 'lo-warn' : '') +
    '" role="status">' +
    safe(hint) +
    '</p>' +
    '<div class="lo-line">' +
    button('stash', icon('vault') + '手动整理', 'lo-outline') +
    (pendingLook
      ? button('loStudio', '前往工坊解锁　›', 'op-go')
      : applied
        ? button('play', '确认出发 ' + icon('forward'), 'op-go')
        : button(
            'loApply',
            '确认整备 ' + (order.price ? money(order.price) : icon('forward')),
            'op-go',
            !!problem,
          )) +
    '</div></footer>'
  )
}

function personalBook({ book, q }) {
  return (
    '<div class="lo-library">' +
    (book.length
      ? book
          .map(({ name, ids, look }, i) => {
            const bill = quote(q, ids)
            const note = bill.valid
              ? bill.price
                ? '补购 ' + money(bill.price)
                : '库存齐备'
              : safe(bill.reason)
            return (
              '<div>' +
              button(
                'loChoose-' + i,
                '<span><b>' +
                  safe(name) +
                  '　›</b><small>' +
                  slots(ids) +
                  ' 格　' +
                  note +
                  (look ? '　◇ 涂装' : '') +
                  '</small></span>',
                'lo-open',
              ) +
              button('loRename-' + i, '改名', 'lo-minor') +
              button('loErase-' + i, '删除', 'lo-danger') +
              '</div>'
            )
          })
          .join('')
      : '<p>尚无自定义方案。选好补给数量后，点击「保存」即可留用。</p>') +
    '</div>'
  )
}

function receipt({ draft, order, q }) {
  return (
    '<p>多余补给退回仓库。枪械、配件、护具和保险箱保持不变。</p>' +
    (draft.collection ? '<p>背挂与近战　' + pairCode(draft.collection) + '</p>' : '') +
    (draft.look ? '<p>同步应用　' + lookText(draft.look) + '</p>' : '') +
    '<div class="lo-receipt">' +
    (draft.ids.length
      ? supply
          .filter((id) => draft.ids.includes(id))
          .map((id) => {
            const n = count(draft.ids, id),
              missing = count(order.missing, id)
            return (
              '<div>' +
              art(id) +
              '<span>' +
              items[id][0] +
              ' × ' +
              n +
              '</span><small>已有 ' +
              (n - missing) +
              '　补购 ' +
              missing +
              '</small><b>' +
              money(prices[id] * missing) +
              '</b></div>'
            )
          })
          .join('')
      : '<p>本次不带额外补给。</p>') +
    '<div><strong>补购后余额</strong><span class="space"></span>' +
    money(q.credits - order.price) +
    '</div></div>'
  )
}

function dialog(data) {
  const { lo, draft, book, order, q } = data
  const d = lo.dialog
  if (!d) return ''
  const saving = d.type === 'save'
  const entry = book[d.i]
  let title,
    body,
    submit = '',
    close = '取消',
    primary = 'loConfirm'
  if (lo.studio) {
    const result = paintDialog(data)
    if (!result) return ''
    ;({ title, body, submit, primary, close } = result)
  } else
    switch (d.type) {
      case 'book':
        title = '我的方案　' + book.length + ' 套，共 ' + limit + ' 套'
        body = personalBook(data)
        close = '返回'
        break
      case 'save':
      case 'rename': {
        title = saving ? '保存自定义方案' : '方案改名'
        const value =
          d.value ??
          (saving ? (draft.name === '当前携带' ? '自定义 ' + (book.length + 1) : draft.name) : entry.name)
        body =
          '<label for="lo-data">名称（最多 16 个字符）</label><input id="lo-data" type="text" maxlength="16" autocomplete="off" value="' +
          safe(value) +
          '">' +
          (saving
            ? '<p>保存补给数量、背挂和近战外观。枪械、配件和护具请在改装台另存方案。' +
              (draft.look ? '包含涂装　' + lookText(draft.look) : '加载时重新核对库存和价格。') +
              '</p>'
            : '')
        if (saving && book.length === limit)
          body +=
            '<p>已用完 5 个位置，请选择要替换的方案。</p><div class="lo-targets">' +
            book
              .map(({ name }, i) =>
                button('loTarget-' + i, safe(name), i === d.i ? 'lo-outline starred' : 'lo-outline'),
              )
              .join('') +
            '</div>'
        if (saving && entry) body += button('loOverwrite', '更新「' + safe(entry.name) + '」', 'lo-outline')
        submit = saving ? (book.length < limit ? '另存为新方案' : '') : '确认改名'
        break
      }
      case 'delete':
        title = '删除方案'
        body = '<p>删除「' + safe(entry.name) + '」后无法恢复。清单中的物资会保留。</p>'
        submit = '确认删除'
        break
      case 'apply':
        title = '核对整备 · ' + safe(draft.name)
        body = receipt(data)
        submit = order.price ? '确认补购 ' + money(order.price) : '确认整备'
        break
      case 'import':
        title = '导入清单'
        body =
          '<label for="lo-data">粘贴「' + gameName + '」配装清单</label><textarea id="lo-data" rows="6" maxlength="512" spellcheck="false" placeholder="' + header + '"></textarea>' +
          '<p>仅导入补给、涂装和背挂与近战外观。旧清单的主副武器不会替换当前装备。</p>'
        submit = '导入预览'
        break
      case 'share':
        title = '分享清单'
        body =
          '<label for="lo-data">复制以下文字，在另一份游戏的配装页导入。</label><textarea id="lo-data" rows="6" readonly>' +
          safe(
            formatPlan(draft.name, draft.ids, draft.look, draft.collection || (q.collection && rackOf(q))),
          ) +
          '</textarea>'
        submit = '复制清单'
        primary = 'loCopy'
        close = '完成'
        break
      default:
        return ''
    }
  return (
    '<div class="shade lo-shade"><section class="lo-dialog" role="dialog" aria-modal="true" aria-labelledby="lo-title">' +
    '<div class="op-head" id="lo-title">' +
    title +
    '</div><div class="lo-body">' +
    body +
    '<span id="lo-error" class="lo-warn" role="alert"></span></div><div class="sheet-row">' +
    button('loClose', close, 'lo-outline') +
    (submit
      ? button(primary, submit, 'op-go', d.type === 'apply' && (!order.valid || q.credits < order.price))
      : '') +
    '</div></section></div>'
  )
}

export function loadoutPane(s) {
  const data = snapshot(s)
  if (data.lo.studio) return studio(data) + dialog(data)
  return (
    '<section class="loadout-pane lo-panel">' +
    '<div class="op-head">补给方案' +
    (data.applied ? '' : '<small class="lo-pending">待整备</small>') +
    '<span class="space"></span>' +
    button(
      'loStudio',
      '<i class="lo-swatch ' + (data.draft.look || lookOf(data.q)).finish + '"></i>外观工坊　›',
      'lo-launch',
    ) +
    '</div>' +
    '<div class="lo-scroll op-scroll">' +
    templateCards(data) +
    '<div class="lo-menu">' +
    button('loBook', '我的方案　' + data.book.length + ' 套，共 ' + limit + ' 套') +
    '<span class="space"></span>' +
    button('loImport', '导入') +
    button('loShare', '分享') +
    '</div>' +
    manifest(data) +
    '</div>' +
    summary(data) +
    dialog(data) +
    '</section>'
  )
}
const element = (id) => globalThis.document?.getElementById(id)

function afterModal() {
  // Repaint replaces the subtree. Give the fresh text field focus and
  // select its contents after the shared inventory delegate has returned.
  queueMicrotask(() => {
    const input = element('lo-data')
    if (input) {
      input.focus()
      input.select()
    } else globalThis.document?.querySelector?.('.lo-dialog button')?.focus()
  })
}
function copyText(info) {
  const field = element('lo-data')
  if (!field) return
  field.focus()
  field.select()
  const fallback = () => {
    try {
      if (document.execCommand?.('copy')) return info('清单已复制')
    } catch {}
    info('清单已选中，请按 Ctrl 或 ⌘ + C 复制')
  }
  if (!globalThis.navigator?.clipboard?.writeText) return fallback()
  navigator.clipboard.writeText(field.value).then(() => info('清单已复制'), fallback)
}

export function loadoutAction(s, a, raw, { done, repaint, info }) {
  if (s.page !== 'loadout' || !/^lo[A-Z]/.test(a)) return false
  const { q, lo, draft, order, book } = snapshot(s)
  const i = Number(raw),
    d = lo.dialog,
    entry = book[d?.i]
  const open = (type, index) => {
    lo.dialog = { type, i: index, price: order.price }
    repaint()
    afterModal()
  }
  const edit = (name, ids, misc = {}) => {
    lo.dialog = null
    lo.draft = { name, ids: [...ids], ...misc }
    if (misc.collection) lo.draft.collection = cosmeticPair(misc.collection)
    repaint()
  }
  const fail = (message) => {
    const el = element('lo-error')
    if (el) el.textContent = message
    else info(message)
  }
  if (lo.studio) {
    paintAction({ lo, q, draft }, a, raw, { done, repaint, info, open, element, fail, copyText })
    return true
  }
  const confirm = () => {
    if (!d) return
    if (d.type === 'import') {
      const plan = parsePlan(element('lo-data')?.value)
      if (!plan) return fail('格式无效。请粘贴用「分享」生成的完整清单。')
      edit(plan.name, plan.ids, { look: plan.look, collection: plan.collection })
      info('补给清单已载入，保留当前枪械与护具')
      return
    }
    if (d.type === 'apply') {
      if (!order.valid || order.price > q.credits) return fail(order.reason || '余额不足')
      if (order.price !== d.price) {
        open('apply')
        return fail('价格已变化，请重新确认。')
      }
      if (draft.look && !lookQuote(q, draft.look).unlocked) return fail('请先在工坊解锁，或从清单移除涂装。')
      if (!equipPlan(q, draft.ids)) return fail('库存已变化，请重新核对清单。')
      if (draft.look) applyLook(q, draft.look)
      const pair = cosmeticPair(draft.collection)
      if (pair) q.collection = { ...q.collection, ...pair }
      lo.draft = lo.dialog = null
      done(order.price ? '整备完成　− ◈ ' + cash(order.price) : '整备完成，未花费游戏币', 'equip')
      return
    }
    if (d.type === 'delete') {
      if (!entry) return
      book.splice(d.i, 1)
      if (lo.draft?.index === d.i) delete lo.draft.index
      else if (lo.draft?.index > d.i) lo.draft.index--
    } else if (d.type === 'save' || d.type === 'rename') {
      const rename = d.type === 'rename',
        replace = a === 'loOverwrite' || rename
      if (replace && !entry) return fail('请重新选择方案')
      if (!replace && book.length >= limit) return fail('自定义方案已满')
      const name = element('lo-data')?.value.trim()
      if (!validName(name)) return fail('请输入 1 至 16 个字符，不含尖括号和控制符。')
      const index = replace ? d.i : book.length
      if (book.some((p, j) => p.name === name && index !== j)) return fail('名称已使用，请修改名称。')
      const ids = rename ? entry.ids : draft.ids
      if (!validIds(ids)) return fail('清单包含不可保存的物资')
      book[index] = { name, ids: ids.slice() }
      const look = rename ? entry.look : draft.look
      if (look) book[index].look = lookOf(look)
      const pair = cosmeticPair(rename ? entry.collection : draft.collection || q.collection)
      if (pair) book[index].collection = pair
      if (!rename) lo.draft = { ...structuredClone(book[index]), index }
      else if (lo.draft?.index === index) lo.draft.name = name
    } else return
    q.planBook = book
    lo.dialog = d.type === 'save' ? null : { type: 'book' }
    done(d.type === 'delete' ? '方案已删除' : d.type === 'rename' ? '名称已更新' : '方案已保存')
    if (lo.dialog) afterModal()
  }
  switch (a) {
    case 'loPlan': {
      const ids = i === 3 ? q.lastPlan : plans[i]
      if (validIds(ids))
        edit(fixed[i] ?? '上次补给', ids, {
          fixed: i,
          ...(i === 3 && cosmeticPair(q.lastCollection) ? { collection: q.lastCollection } : {}),
          ...(i === 3 && validLook(q.lastLook) ? { look: lookOf(q.lastLook) } : {}),
        })
      break
    }
    case 'loCurrent':
      lo.draft = null
      repaint()
      break
    case 'loSub':
    case 'loAdd': {
      if (!supply.includes(raw) || !canPack(raw)) break
      const ids = draft.ids.slice()
      if (a === 'loSub') {
        if (!ids.includes(raw)) break
        ids.splice(ids.lastIndexOf(raw), 1)
      } else {
        ids.push(raw)
        if (slots(ids) > capacity(q)) {
          info('超出物资容量')
          break
        }
      }
      edit(draft.index === undefined ? '自定义清单' : draft.name, ids, {
        index: draft.index,
        look: draft.look,
        collection: draft.collection,
      })
      break
    }
    case 'loChoose':
      if (book[i])
        edit(book[i].name, book[i].ids, { index: i, look: book[i].look, collection: book[i].collection })
      break
    case 'loBook':
      open('book')
      break
    case 'loRename':
      if (book[i]) open('rename', i)
      break
    case 'loErase':
      if (book[i]) open('delete', i)
      break
    case 'loSave':
      open('save', draft.index)
      break
    case 'loTarget':
      if (d?.type === 'save' && book[i]) {
        d.value = element('lo-data')?.value
        d.i = i
        repaint()
      }
      break
    case 'loShare':
      open('share')
      break
    case 'loCopy':
      copyText(info)
      break
    case 'loImport':
      open('import')
      break
    case 'loApply':
      if (draft.look && !lookQuote(q, draft.look).unlocked) info('请先解锁或移除关联涂装')
      else if (!order.valid || order.price > q.credits) info(order.reason || '余额不足')
      else open('apply')
      break
    case 'loOverwrite':
    case 'loConfirm':
      confirm()
      break
    case 'loClose':
      if (d?.type === 'rename' || d?.type === 'delete') open('book')
      else {
        lo.dialog = null
        repaint()
      }
      break
    case 'loStudio':
      lo.studio = { ...lookOf(draft.look || q), role: false, auto: false }
      s.pick = null
      repaint()
      break
    case 'loUnlink':
      if (lo.draft) delete lo.draft.look
      repaint()
      break
    default:
      return false
  }
  return true
}

export function loadoutKeys(s, e) {
  if (s.page !== 'loadout') return false
  const { dialog, studio } = s.lo ?? {}
  if (!dialog && !studio) return false
  if (e.isComposing || e.keyCode === 229) return true
  const run = (action) => {
    e.preventDefault()
    if (!e.repeat)
      globalThis.document?.querySelector('#ops [data-action="' + action + '"]:not(:disabled)')?.click()
  }
  if (e.code === 'Escape') run(dialog ? 'loClose' : 'loLeave')
  else if (dialog) {
    const panel = globalThis.document?.querySelector('.lo-dialog')
    if (e.key === 'Tab' && panel) {
      const nodes = [...panel.querySelectorAll('button:not(:disabled),input,textarea')]
      const index = nodes.indexOf(document.activeElement)
      e.preventDefault()
      nodes[(index + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length]?.focus()
    }
    if (e.key === 'Enter' && e.target?.id === 'lo-data') {
      if (
        ['rename', 'paintRename'].includes(dialog.type) ||
        (['save', 'paintSave'].includes(dialog.type) && dialog.i === undefined)
      )
        run('loConfirm')
      else if (['import', 'paintImport'].includes(dialog.type) && (e.metaKey || e.ctrlKey)) run('loConfirm')
    }
  } else if (e.code === 'Space' && e.target?.tagName !== 'BUTTON') run('loSpin')
  return true
}
