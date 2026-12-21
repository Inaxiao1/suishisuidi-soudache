import { inventoryChange } from './inventoryChanges.js'
import { writeTemplate, validOrderLife } from '../planLibrary.js'
import { sell } from '../rules.js'
import { collectMail } from '../outpost.js'
import { applyKit, decodeKit, kitQuote, resolveCopies } from '../kit.js'
import { detachCopy, applyStored, previewStored } from '../workshop.js'
import { gearOffer } from './procurement.js'
import { buyExchange } from '../exchange.js'
import { canDeposit } from '../cargo.js'
import { accessorySlots, parts } from '../kitCatalog.js'

function fail(message, status = 409) {
  throw Object.assign(new Error(message), { status })
}

const looseFields = new Set(['loose', 'cost', 'orders', 'revision', 'requestId', 'stamp'])
function buyAccessory(profile, data) {
  const { loose: id, cost, orders = [] } = data
  if (
    Object.keys(data).some((key) => !looseFields.has(key)) ||
    typeof id !== 'string' || !Object.hasOwn(parts, id) || !accessorySlots.includes(parts[id].k)
  ) fail('请选择单件枪械配件', 400)
  if (profile.pending) fail('当前对局尚未结束')
  const offer = gearOffer(profile, id)
  if (!offer) fail('配件已售罄')
  if (offer.cost !== cost) fail('配件报价已变化，请重新选择')
  if (!Array.isArray(orders) || orders.length !== (offer.marketOrder ? 1 : 0) || orders[0] !== offer.marketOrder)
    fail('玩家挂单已变化，请重新核价')
  if (profile.credits < cost) fail('余额不足')
  if (offer.marketOrder) {
    // The market deposits the seller's original copy in this same transaction.
    if (!canDeposit(profile, id)) fail('仓库没有足够空间')
    profile.credits -= cost
  } else if (!buyExchange(profile, offer)) fail('仓库没有足够空间')
  return { loose: id, cost, buys: [offer] }
}

export function edit(profile, revision, op, data) {
  if (data.revision !== revision) fail('仓库已更新，请刷新后重新确认')
  if (op === 'inventory') {
    const reason = inventoryChange(profile, data)
    if (reason) fail(reason)
    return
  }
  if (op === 'template') {
    if (!writeTemplate(profile, data)) fail('方案或名称无效，请检查后重试')
    return
  }
  if (op === 'workshop') {
    if (Object.hasOwn(data, 'loose')) return buyAccessory(profile, data)
    const offer = previewStored(profile, data.parent, data.changes)
    if (!applyStored(profile, data.parent, data.changes, data.cost)) fail('所选装备已变化、已锁定或没有改动')
    return offer
  }
  if (op === 'detach') {
    if (!detachCopy(profile, data.parent, data.child)) fail('所选装备已变化或已锁定，请重新确认')
    return
  }
  if (op === 'kit') {
    const plan = decodeKit(data.code)
    if (plan && data.copies !== undefined && !resolveCopies(profile, plan, data.copies))
      fail('所选库存已变化或已锁定，请重新确认')
    if (plan && data.moves !== undefined) plan.moves = data.moves
    if (plan && data.appearance !== undefined) plan.appearance = data.appearance
    if (plan && data.orderLife !== undefined) {
      if (!validOrderLife(data.orderLife)) fail('补购成色无效')
      plan.orderLife = data.orderLife
    }
    const offer = plan && kitQuote(profile, plan)
    if (offer?.moves?.some((m) => m.from === 'shop') && data.cost !== offer.cost) fail('请先确认补购金额')
    if (data.cost !== undefined && data.cost !== offer?.cost) fail('配装报价已变化，请重新确认')
    if (!offer || !offer.ready || !applyKit(profile, plan, offer))
      fail(offer?.reason || '该方案无效或与当前装备相同')
    return offer
  }
  if (!Number.isSafeInteger(data.index) || data.index < 0) fail('物资位置无效', 400)
  if (op === 'sell') {
    if (!sell(profile, data.index)) fail('物资不可出售或已锁定')
  } else if (!collectMail(profile, data.index)) fail('仓库空间不足或物资已领取')
}
