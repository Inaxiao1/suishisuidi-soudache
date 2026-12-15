import {
  nextProject,
  stampName,
  upgradeProject,
  produce,
  remainingCraft,
  deliver,
  recipes,
  requisition,
  toggleExhibit,
  collectMail,
  matches,
  stockGroups,
  splitStock,
  suggestions,
  reserved,
  disposal,
  wings,
} from './outpost.js'
import { listCost } from './outpostUI.js'
import { focusExchange } from './exchangeUI.js'
import { cash } from './hud.js'
import { items, worth, slots } from './cargo.js'
import { detachCopy } from './workshop.js'

export function baseAction(s, a, raw, { go, info, repaint, done }) {
  const q = s.raid.profile,
    i = Number(raw),
    sel = s.pick?.i,
    id = q.stash[sel]
  function review(kind, name, note, label, fields = {}) {
    s.modal = { kind, name, note, label, price: 0, ...fields }
    repaint()
  }
  function wing(key) {
    s.hqWing = key
    s.hqTab = 'expand'
    if (s.page !== 'base') go('base')
    else repaint()
  }
  switch (a) {
    case 'detach': {
      const pos = q.layout.stash[sel]
      const before = q.inbox.length
      if (detachCopy(q, pos?.uid, raw))
        done(q.inbox.length > before ? '仓库已满，已移至收件区' : '已移入仓库')
      else info('所选物品已变化或已锁定')
      break
    }
    case 'goGoal':
      wing(q.goal || 'store')
      break
    case 'wing':
      wing(raw)
      break
    case 'track':
      q.goal = q.goal === raw ? null : raw
      done(q.goal ? '大厅与仓库已跟踪目标' : '已取消跟踪')
      break
    case 'hqTab':
      if (raw === 'trade') {
        go('exchange')
        break
      }
      s.hqTab = raw
      if (raw === 'exhibit') s.hqWing = 'gallery'
      if (raw === 'requests') s.hqWing = 'archive'
      repaint()
      break
    case 'piece':
      s.piece = raw
      repaint()
      break
    case 'showcase':
      {
        const take = !!q.exhibits[raw]
        if (toggleExhibit(q, raw, take)) done(take ? '已取下，满仓时可在收件区领取' : '已移入私人展柜')
        else info('库存或展位不足')
      }
      break
    case 'source':
      focusExchange(s, raw)
      go('exchange')
      break
    case 'listStock':
      if (id) {
        focusExchange(s, id, sel)
        go('exchange')
      }
      break
    case 'build': {
      const goal = nextProject(q, raw)
      if (goal)
        review(
          'building',
          goal.name + '　/　Lv.' + goal.level,
          '提交 ' + stampName(goal.site) + ' ×1、' + listCost(goal.materials) + '。已锁定的物资不会被消耗。',
          '确认扩建',
          { price: goal.price, key: raw, level: goal.level },
        )
      break
    }
    case 'craft': {
      const [, , cost, out, n] = recipes[i]
      review(
        'production',
        '生产　/　' + items[out][0] + ' ×' + n,
        '消耗 ' +
          listCost(cost) +
          ' 和 1 次生产机会。优先消耗绑定品，可能使用预留物资。剩余次数 ' +
          remainingCraft(q) +
          '。',
        '确认生产',
        { index: i },
      )
      break
    }
    case 'deliver': {
      const order = requisition(q)
      review(
        'requisition',
        order.name,
        '提交 ' + listCost(order.cost) + '。仅消耗非绑定、未锁定物资，可能包含预留材料。',
        '确认交付　+' + cash(order.amount),
        { index: i },
      )
      break
    }
    case 'mail':
      s.showMail = !s.showMail
      s.pick = s.batchSale = null
      repaint()
      break
    case 'mailGet':
      if (collectMail(q, i)) done('已入库')
      else info('仓库没有连续空间')
      break
    case 'claim': {
      let n = 0
      for (let j = 0; j < q.inbox.length; ) {
        if (collectMail(q, j)) n++
        else j++
      }
      if (n) done('已入库 ' + n + ' 件，剩余 ' + q.inbox.length + ' 件')
      else info('没有足够的连续空间')
      break
    }
    case 'mailSell': {
      const entry = q.inbox[i]
      if (entry?.attached) return info('请先领取并拆下所含物品')
      if (entry && !entry.locked)
        review(
          'mailSale',
          '收件区回收',
          '回收 ' + items[entry.id][0] + ' ×1。请确认它不属于你的扩建材料。',
          '确认回收',
          { index: i, price: items[entry.id][1], income: true },
        )
      break
    }
    case 'stockMode':
      s.grouped = !s.grouped
      s.pick = null
      repaint()
      break
    case 'stockGroup':
      s.grouped = false
      s.pick = { zone: 'stash', i }
      repaint()
      break
    case 'splitPack':
    case 'splitSale': {
      const stack = stockGroups(q).find((g) => g.indices[0] === i)
      if (!stack || stack.locked) break
      if (a === 'splitSale' && stack.indices.some((j) => q.layout.stash[j]?.attached))
        return info('请先拆下所含物品')
      const { indices, id } = stack
      const pack = a === 'splitPack',
        max = indices.length
      const mark = reserved(q),
        num = indices.filter((j) => mark.has(j)).length
      review(
        'split',
        (pack ? '拆分带入' : '拆分回收') + '　/　' + items[id][0],
        '此组 ' +
          max +
          ' 件，每件占 ' +
          items[id][2] +
          ' 格。' +
          (num ? '其中 ' + num + ' 件为预留材料，先取未预留部分。' : '') +
          (pack ? '按胸挂、口袋、背包顺序放入。' : '确认后立即回收。'),
        pack ? '确认带入' : '确认回收　+',
        {
          income: true,
          price: pack ? 0 : items[id][1],
          index: i,
          count: 1,
          mode: pack ? 'pack' : 'sell',
          max,
        },
      )
      break
    }
    case 'stockFilter':
      s.filterType = raw
      s.pick = null
      s.batchSale?.clear()
      repaint()
      break
    case 'pinStock':
      if (id) {
        const at = q.layout.stash[sel]
        at.locked = !at.locked
        done(at.locked ? '已锁定，禁止移出或消耗' : '已解除锁定')
      }
      break
    case 'reserve':
      if (id)
        review(
          'reserve',
          '预留　/　' + items[id][0],
          '快捷回收时至少保留此数量。手动操作和生产仍可使用预留品，锁定可禁止消耗。',
          '保存',
          { key: id, count: q.reserves[id] ?? 0 },
        )
      break
    case 'batch':
      s.grouped = false
      s.batchSale = s.batchSale ? null : new Set()
      s.pick = null
      repaint()
      break
    case 'pickAll':
      s.batchSale = new Set(
        q.stash.flatMap((id, j) =>
          !q.layout.stash[j]?.locked && matches(q, j, s.filterType, s.stockQuery) ? [j] : [],
        ),
      )
      repaint()
      break
    case 'pickExtra':
      s.batchSale = new Set(suggestions(q, s.filterType, s.stockQuery))
      repaint()
      break
    case 'sell':
    case 'sellAsk': {
      const indices =
        a === 'sell' ? [sel] : s.batchSale ? [...s.batchSale] : suggestions(q, s.filterType, s.stockQuery)
      if (indices.some((j) => q.layout.stash[j]?.attached)) return info('请先拆下所含物品')
      if (!indices.length || indices.some((j) => !q.stash[j] || q.layout.stash[j]?.locked)) {
        info('请选择可回收的物品')
        break
      }
      const goods = indices.map((j) => q.stash[j]),
        protectedSet = reserved(q)
      const retained = indices.filter((j) => protectedSet.has(j)).length
      const grouped = goods.reduce((m, x) => {
        m[x] = (m[x] || 0) + 1
        return m
      }, {})
      const summary =
        '共 ' +
        goods.length +
        ' 件，释放 ' +
        slots(goods) +
        ' 格。' +
        (retained ? '注意，包含 ' + retained + ' 件预留物资。' : '') +
        (a === 'sellAsk' && !s.batchSale ? '已跳过补给、门卡、藏品、锁定和预留物资。' : '') +
        '<br>' +
        listCost(grouped)
      review('recycle', '确认回收', summary, '确认回收　+', { indices, price: worth(goods), income: true })
      break
    }
    default:
      return false
  }
  return true
}
export function baseConfirm(s, { done, info }) {
  const q = s.raid.profile,
    m = s.modal
  let message = null
  switch (m.kind) {
    case 'split':
      if (splitStock(q, m.index, m.count, m.mode))
        message =
          m.mode === 'sell'
            ? '已回收 ' + m.count + ' 件　+' + cash(m.count * m.price)
            : '已带入 ' + m.count + ' 件'
      else info('随身空间不足或物品发生变化，本次未转移')
      if (!message) return true
      break
    case 'reserve':
      q.reserves[m.key] = m.count
      message = '已更新预留数量'
      break
    case 'mailSale': {
      const entry = q.inbox[m.index]
      if (entry && !entry.locked && !entry.attached) {
        q.credits += items[entry.id][1]
        q.inbox.splice(m.index, 1)
        message = '已回收　+' + cash(m.price)
      }
      break
    }
    case 'recycle': {
      const sum = disposal(q, m.indices)
      if (sum) {
        s.batchSale = null
        message = '已回收 ' + m.indices.length + ' 件　+' + cash(sum)
      }
      break
    }
    case 'building':
      if (upgradeProject(q, m.key, m.level)) message = wings[m.key][0] + ' 已升至 Lv.' + m.level
      break
    case 'production':
      if (produce(q, m.index)) message = '生产完成，成品已入库'
      break
    case 'requisition':
      if (deliver(q, m.index)) message = '交付完成，报酬已到账'
      break
    default:
      return false
  }
  if (message) done(message, 'equip')
  else info('未完成，请检查余额、物资和仓库剩余空间')
  return true
}
