import { compatible, socket, baseSlot, isGun, accessorySlots, gearId, loadoutSlots, lifeOf, parts } from './kitCatalog.js'

// A type in the catalogue can have many copies. The opaque ID travels with
// the copy, including between accounts. It never includes an account or a seed.
function newUid() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
}
export const validUid = (value) => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value)
export function identify(id, meta) {
  if (Object.hasOwn(parts, id)) meta.uid ??= newUid()
  return meta
}
export const childrenOf = (meta) => Object.values(meta?.attached ?? {})
export function markCarried(meta, brought) {
  for (const entry of [meta, ...childrenOf(meta)]) {
    if (brought) entry.brought = true
    else delete entry.brought
  }
}

// While worn, the runtime uses its existing flat slot projection. On removal
// a parent owns its children again. Only the parent consumes a grid rectangle.
export function packedGear(owner, k, inRaid = false) {
  const item = {
    id: gearId(k, owner.gear[k]),
    uid: owner.gearUids?.[k],
    bound: true,
    source: 'kit',
  }
  if (inRaid && !owner.gearFound?.[k]) item.brought = true
  if (isGun(k)) {
    for (const slot of accessorySlots) {
      const key = socket(k, slot)
      if (owner.gear[key]) (item.attached ??= {})[slot] = packedGear(owner, key, inRaid)
    }
  } else if (!accessorySlots.includes(baseSlot(k))) item.condition = lifeOf(owner, k)
  return item
}

// Upgrade older saves once. Reject duplicate or structurally invalid existing
// IDs instead of turning corrupt data into additional tradeable copies.
export function ensureCopies(q) {
  const seen = new Set()
  function check(uid) {
    if (!validUid(uid) || seen.has(uid)) throw Error('存档含重复或无效的装备编号')
    seen.add(uid)
    return uid
  }
  function visit(id, meta) {
    if (!meta) return
    if (Object.hasOwn(parts, id)) check(identify(id, meta).uid)
    if (!meta.attached) return
    if (parts[id]?.k !== 'weapon' || typeof meta.attached !== 'object' || Array.isArray(meta.attached))
      throw Error('无效的装备组合')
    for (const [slot, child] of Object.entries(meta.attached)) {
      if (
        !accessorySlots.includes(slot) ||
        parts[child?.id]?.k !== slot ||
        !compatible(parts[id].t, slot, parts[child.id].t) ||
        child.attached ||
        child.locked
      )
        throw Error('装备所含物品与栏位不匹配')
      visit(child.id, child)
    }
  }
  const worn = {}
  for (const k of loadoutSlots) if (q.gear?.[k]) worn[k] = check(q.gearUids?.[k] ?? newUid())
  q.gearUids = worn
  for (const key of ['stash', 'prepared', 'secured']) {
    q[key].forEach((id, i) => visit(id, q.layout[key][i]))
  }
  for (const item of q.inbox) visit(item.id, item)
  for (const order of q.exchange?.orders ?? []) visit(order.id, order.item)
  q.copyVersion = 1
}
