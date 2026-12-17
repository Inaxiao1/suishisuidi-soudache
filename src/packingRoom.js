import { loadoutSlots, gearId, kitValue } from './kitCatalog.js'
import { arrange, canPack, mass, worth, personal, transfer, warehouse } from './cargo.js'

// The client names the source at a specific profile revision. Metadata and
// capacity always come from the saved copy, never from a client-side tile.
export function moveInventory(q, { from, index, to, at }) {
  const grids = [warehouse(q), ...personal(q, 3 + q.levels[0])]
  const src = grids.find((d) => d.zone === from)
  const dst = grids.find((d) => d.zone === to)
  if (!src || !dst || !Number.isSafeInteger(index) || index < 0) return '物资位置无效'
  const pos = q.layout[src.key][index]
  const id = q[src.key][index]
  if (!id || pos?.zone !== from) return '物资已移动，请重新选择'
  if (pos.locked) return '物资已锁定'
  if (to !== 'stash' && !canPack(id)) return '这件物资不能放入随身容器'
  if (
    at !== undefined &&
    (!Number.isInteger(at?.x) || !Number.isInteger(at?.y) || typeof at.rot !== 'boolean')
  )
    return '目标格无效'
  const point = at && { x: at.x, y: at.y, rot: at.rot }
  if (!transfer(src, index, dst, point)) return '无法放入，请检查物品尺寸、分区和剩余空间'
  return ''
}
export function sortInventory(q) {
  return arrange([warehouse(q)], true) ? '' : '仓库空间不足，已保留原位置'
}

// A warehouse sort, a sale or a wallet credit must not invalidate a
// previously accepted set of carried items. Finishing a raid always does.
export const wornStamp = (q) =>
  JSON.stringify([
    q.runs,
    q.gear,
    q.gearUids,
    q.condition,
    q.collection,
    q.prepared,
    q.layout.prepared,
    q.secured,
    q.layout.secured,
    q.carrierLayout,
    q.levels,
  ])

// Use the same set of objects for the briefing, warehouse and in-raid panel.
// A deployed player's prepared cargo is called bag until settlement.
export function carriedTotals(owner, gear = owner.gear) {
  const key = owner.bag ? 'bag' : 'prepared'
  const equipment = loadoutSlots.map((k) => gearId(k, gear[k])).filter(Boolean)
  return {
    weight: mass(equipment) + mass(owner[key], owner.layout[key]) + mass(owner.secured, owner.layout.secured),
    value: kitValue(gear) + worth(owner[key], owner.layout[key]) + worth(owner.secured, owner.layout.secured),
  }
}
