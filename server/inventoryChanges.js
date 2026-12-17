import { applyLook } from '../src/livery.js'
import { moveInventory, sortInventory } from '../src/packingRoom.js'
import { supplyQuote } from '../src/application/procurement.js'
import { buySupply, worth, insert, room, warehouse, personal, transfer } from '../src/cargo.js'
import { packedGear, validUid } from '../src/equipmentCopies.js'
import { gunSlots, baseSlot, socket, isGun, accessorySlots, bodySlots, parts } from '../src/kitCatalog.js'
import { outfit, previewKit, selectCopy, syncRack } from '../src/kit.js'
import { buy } from '../src/rules.js'
import {
  disposal,
  ids,
  nextProject,
  upgradeProject,
  deliver,
  produce,
  toggleExhibit,
} from '../src/outpost.js'

// Called inside the same profile transaction as loadout and market changes.
// Validate the requested quantity and recalculate costs from server data.
export function inventoryChange(q, data) {
  const { kind, key, index, level } = data
  switch (kind) {
    case 'look':
      // Appearance only. This endpoint never spends materials or unlocks styles.
      return applyLook(q, data.look, false) ? '' : '外观尚未解锁'
    case 'equip':
      return equipStock(q, data)
    case 'stow':
    case 'sellWorn':
      return removeWorn(q, data)
    case 'move':
      return moveInventory(q, data)
    case 'sort':
      return sortInventory(q)
    case 'bulk': {
      const list = data.indices
      if (
        !Array.isArray(list) ||
        !list.length ||
        list.length > q.stash.length ||
        list.some((i) => !Number.isSafeInteger(i) || !q.stash[i]) ||
        !Number.isSafeInteger(data.total)
      )
        return '回收清单或金额已变化'
      return disposal(q, list, data.total) ? '' : '出售清单或金额已变动，请检查锁定状态并重新选择'
    }
    case 'lock': {
      const pos = Number.isSafeInteger(index) && q.layout.stash[index]
      if (!pos || typeof data.locked !== 'boolean') return '仓位无效'
      pos.locked = data.locked
      return ''
    }
    case 'track':
      if (key !== null && (!ids.includes(key) || !nextProject(q, key))) return '该项目无法追踪'
      q.goal = key
      return ''
    case 'supply': {
      // Original clients request a single item without quoting an amount.
      const single = data.quantity === undefined && data.total === undefined
      const order = supplyQuote(key, single ? 1 : data.quantity)
      if (!order || (!single && order.total !== data.total)) return '系统补给报价已变化，请重新确认'
      return buySupply(q, key, order.quantity) ? '' : '请检查补给、余额和仓库空间'
    }
    case 'upgrade':
      if (ids.includes(key) && upgradeProject(q, key, level)) return ''
      return '验收单、材料或资金不足'
    case 'benefit':
      if (Number.isSafeInteger(index) && buy(q, index)) return ''
      return '请检查设施等级与资金'
    case 'craft':
      if (Number.isSafeInteger(index) && produce(q, index)) return ''
      return '请检查设施、材料、生产次数和仓库空间'
    case 'deliver':
      return deliver(q, index) ? '' : '订单已更新或未绑定材料不足'
    case 'exhibit':
      return toggleExhibit(q, key, data.remove === true) ? '' : '请检查展位和可用库存'
    default:
      return '无效仓库操作'
  }
}

const wearable = [...gunSlots, 'sidearm', ...bodySlots]

// A warehouse swap can only use the named copy. It cannot procure anything
// or silently mail a displaced item when the warehouse is full.
function equipStock(q, { slot, uid }) {
  if (!wearable.includes(slot) || !validUid(uid)) return '装备栏无效'
  const i = q.layout.stash.findIndex((pos) => pos.uid === uid)
  const part = parts[q.stash[i]]
  if (part?.k !== baseSlot(slot) || q.layout.stash[i].locked) return '装备已移动或已锁定'
  const plan = outfit(q)
  selectCopy(q, plan, slot, part.t, i)
  const staged = previewKit(q, plan)
  if (!staged?.report.ready || staged.report.cost) return staged?.report.reason || '无法更换该装备'
  if (staged.report.mail) return '请先给换下的装备留出仓库空间'
  Object.assign(q, staged.next)
  return ''
}

// Reserve the exact drop rectangle first, then empty the removed carrier.
// A failure at any point keeps the complete previous loadout and wallet.
function removeWorn(q, { kind, slot, uid, at, total }) {
  if (!wearable.includes(slot) || !validUid(uid) || !q.gear[slot] || q.gearUids[slot] !== uid)
    return '装备已变化，请重新选择'
  const item = packedGear(q, slot)
  const next = structuredClone(q)
  const store = warehouse(next)
  if (kind === 'sellWorn') {
    const value = worth([item.id], [item])
    if (total !== value) return '出售金额已变化'
    next.credits += value
  } else {
    if (
      at !== undefined &&
      (!Number.isSafeInteger(at?.x) || !Number.isSafeInteger(at?.y) || typeof at.rot !== 'boolean')
    )
      return '目标格无效'
    const point = at ?? room(store, item.id)
    if (!point || !insert(store, item.id, { ...item, x: point.x, y: point.y, rot: point.rot }))
      return '仓库没有足够的连续空格'
  }
  if (slot === 'rig' || slot === 'pack') {
    const src = personal(next, 3 + next.levels[0]).find((d) => d.zone === slot)
    for (let i = next.prepared.length - 1; i >= 0; i--) {
      const pos = next.layout.prepared[i]
      if (pos.zone !== slot) continue
      if (pos.locked || !transfer(src, i, store)) return '容器内物资无法全部入库，请先腾出空间或解除锁定'
    }
  }
  for (const key of isGun(slot) ? [slot, ...accessorySlots.map((k)=>socket(slot,k))] : [slot]) {
    next.gear[key] = 0
    delete next.gearUids[key]
    delete next.condition?.[key]
  }
  syncRack(next)
  Object.assign(q, next)
  return ''
}
