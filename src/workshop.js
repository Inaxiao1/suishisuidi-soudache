import { orderForKit } from './exchange.js'
import { gearOffer } from './application/procurement.js'
import { deposit, withdraw, mass, worth } from './cargo.js'
import { compatible, accessorySlots, parts } from './kitCatalog.js'
import { ensureCopies, validUid } from './equipmentCopies.js'

// This edit owns only the selected warehouse copy and loose inventory.
// Slot values are owned UIDs, explicit buy requests, or null to remove.
// No catalogue price, parent type, ownership flags or item data come from the client.
function stage(q, parent, changes) {
  if (q.pending || !validUid(parent) || !changes || typeof changes !== 'object' || Array.isArray(changes))
    return null
  const i = q.layout.stash.findIndex((at) => at.uid === parent)
  const id = q.stash[i],
    pos = q.layout.stash[i]
  if (i < 0 || parts[id]?.k !== 'weapon' || pos.locked) return null
  const before = pos.attached ?? {},
    after = { ...before }
  const buys = []
  let cost = 0
  const take = [],
    back = []
  for (const [slot, uid] of Object.entries(changes)) {
    if (!accessorySlots.includes(slot)) return null
    const order = typeof uid === 'string' && uid.startsWith('buy:') ? uid.slice(4) : null
    if (uid !== null && !validUid(uid) && !order) return null
    if ((before[slot]?.uid ?? null) === uid) continue
    if (before[slot]) back.push(before[slot])
    delete after[slot]
    if (uid === null) continue
    if (order) {
      const part = parts[order]
      if (part?.k !== slot || !compatible(parts[id].t, slot, part.t)) return null
      const ticket = gearOffer(q, order)
      if (!ticket) return null
      buys.push({
        id: order,
        cost: ticket.cost,
        ...(ticket.marketOrder ? { marketOrder: ticket.marketOrder } : {}),
      })
      cost += ticket.cost
      after[slot] = { id: order, bound: true, source: 'market' }
      continue
    }
    const from = q.layout.stash.findIndex((at) => at.uid === uid)
    if (
      from < 0 ||
      q.layout.stash[from].locked ||
      parts[q.stash[from]]?.k !== slot ||
      !compatible(parts[id].t, slot, parts[q.stash[from]].t)
    )
      return null
    take.push({ slot, from })
  }
  const next = {
    credits: q.credits,
    runs: q.runs,
    exchange: structuredClone(q.exchange),
    stash: q.stash.slice(),
    layout: { stash: structuredClone(q.layout.stash) },
    inbox: q.inbox.slice(),
    baseLevels: q.baseLevels,
  }
  const ready = buys.every(({ id, cost, marketOrder }) => {
    if (!marketOrder) return orderForKit(next, id)
    next.credits -= cost
    return next.credits >= 0
  })
  const anchor = next.layout.stash[i]
  // Remove all candidates first so a swap can use the vacated rectangles.
  for (const { slot, from } of take.sort((a, b) => b.from - a.from)) after[slot] = withdraw(next, from)
  if (Object.keys(after).length) anchor.attached = structuredClone(after)
  else delete anchor.attached
  for (const item of back) deposit(next, item.id, item)
  const report = {
    id,
    before,
    after,
    back,
    take,
    cost,
    buys,
    ready,
    changed: !!(take.length || back.length || buys.length),
    mail: next.inbox.length - q.inbox.length,
    value: worth([id], [anchor]),
    weight: mass([id], [anchor]),
    oldValue: worth([id], [pos]),
    oldWeight: mass([id], [pos]),
  }
  return { next, report }
}
export const previewStored = (q, parent, changes) => stage(q, parent, changes)?.report
export function applyStored(q, parent, changes, expectedCost = 0) {
  const result = stage(q, parent, changes)
  if (!result?.report.changed || !result.report.ready || expectedCost !== result.report.cost) return false
  const { next } = result
  const checked = { ...q, ...next, layout: { ...q.layout, ...next.layout } }
  ensureCopies(checked)
  if (result.report.cost) {
    q.credits = next.credits
    q.exchange = next.exchange
  }
  q.stash = next.stash
  q.layout.stash = next.layout.stash
  q.inbox = next.inbox
  return true
}
export function detachCopy(q, parent, child) {
  if (!validUid(parent) || !validUid(child)) return false
  const at = q.layout.stash.find((pos) => pos.uid === parent)
  const slot = accessorySlots.find((k) => at?.attached?.[k]?.uid === child)
  return !!slot && applyStored(q, parent, { [slot]: null })
}
