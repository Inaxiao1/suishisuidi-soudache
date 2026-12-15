import { maxPackingRows } from './packingList.js'
import { canPack, personal, warehouse, arrange, insert, room, metadata } from './cargo.js'
import { goodsOffer } from './application/procurement.js'

// All references are relative to the original locked inventory, even after
// the gear stage removed stock. The exchange and grids commit together.
export const zoneNames = { rig: '胸挂', pocket: '口袋', pack: '背包', safe: '安全箱', stash: '仓库' }
export function stageCarry(next, original, stockIndices, moves = []) {
  const grids = [warehouse(next), ...personal(next, 3 + next.levels[0])]
  const targets = new Map(grids.map((d) => [d.zone, d]))
  const refs = {
    stash: [...stockIndices],
    prepared: original.prepared.map((_, i) => i),
    secured: original.secured.map((_, i) => i),
  }
  // Replacing a full load can require a return and an addition per occupied cell.
  if (!Array.isArray(moves) || moves.length > 2 * maxPackingRows) return null
  const units = new Map()
  const used = new Set(),
    jobs = []
  let cost = 0
  for (const move of moves) {
    const { from, i, to, at } = move ?? {}
    if (!targets.has(to)) return null
    if (
      at !== undefined &&
      (!Number.isInteger(at?.x) ||
        !Number.isInteger(at?.y) ||
        to === 'stash' ||
        (at.rot !== undefined && typeof at.rot !== 'boolean'))
    )
      return null
    const point = at ? { x: at.x, y: at.y, rot: !!at.rot } : null
    if (from === 'shop') {
      const { id } = move
      if (typeof id !== 'string' || !canPack(id) || to === 'stash') return null
      const position = units.get(id) ?? 0
      const offer = goodsOffer(original, id, position)
      units.set(id, position + 1)
      cost += offer.cost
      jobs.push({
        from,
        i: jobs.length,
        to,
        id,
        ...offer,
        pos: { bound: true, source: offer.marketOrder ? 'market' : 'shop' },
        at: point,
      })
      continue
    }
    if (typeof from !== 'string' || !Object.hasOwn(refs, from) || !Number.isSafeInteger(i) || i < 0)
      return null
    const id = original[from][i],
      pos = original.layout[from][i]
    if (
      !canPack(id) ||
      !pos ||
      pos.locked ||
      used.has(from + i) ||
      !refs[from].includes(i) ||
      (pos.zone === to && !at)
    )
      return null
    used.add(from + i)
    jobs.push({ from, i, to, id, pos: metadata(pos), at: point })
  }
  for (const { from, i } of jobs) {
    if (from === 'shop') continue
    const index = refs[from].indexOf(i)
    refs[from].splice(index, 1)
    next[from].splice(index, 1)
    next.layout[from].splice(index, 1)
  }
  if (!arrange(grids.slice(1, 4))) return { error: '当前携具空间不足，请先减少随身物资' }
  for (const [index, originalIndex] of refs.prepared.entries()) {
    const old = original.layout.prepared[originalIndex],
      at = next.layout.prepared[index]
    if (old?.locked && (old.zone !== at.zone || old.x !== at.x || old.y !== at.y || !!old.rot !== !!at.rot))
      return { error: '锁定物品无法移动，请先解锁或更换携具' }
  }
  for (const { from, i, to, id, pos, at: point } of jobs) {
    const d = targets.get(to),
      at = point ?? room(d, id)
    if (!at || !insert(d, id, { ...at, ...pos })) return { error: zoneNames[to] + ' 没有连续空格' }
    refs[d.key].push(from + '-' + i)
  }
  next.credits -= cost
  return { refs, jobs, cost }
}
