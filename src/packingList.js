import { canPack, insert, personal } from './cargo.js'

// A saved packing list contains item types and positions, never account indices.
// Exact inventory references are resolved afresh against the quoted revision.
export const maxPackingRows = 100
const keys = ['prepared', 'secured']
const zoneKey = (zone) => (zone === 'safe' ? 'secured' : 'prepared')
const point = (p) => ({ x: p.x, y: p.y, ...(p.rot ? { rot: true } : {}) })
export function packingList(owner) {
  const result = []
  for (const key of keys) {
    const name = key === 'prepared' && !owner.prepared ? 'bag' : key
    for (const [i, id] of (owner[name] ?? []).entries()) {
      const pos = owner.layout?.[name]?.[i]
      if (canPack(id) && pos) result.push([id, pos.zone, pos.x, pos.y, ...(pos.rot ? [1] : [])])
    }
  }
  return result
}
export function validPacking(list, q, gear) {
  if (!Array.isArray(list) || list.length > maxPackingRows) return false
  const owner = {
    gear,
    carrierLayout: q.carrierLayout,
    prepared: [],
    secured: [],
    layout: { prepared: [], secured: [] },
  }
  const grids = personal(owner, 3 + (q.levels?.[0] ?? 0))
  for (const row of list) {
    if (!Array.isArray(row) || !(row.length === 4 || (row.length === 5 && row[4] === 1))) return false
    const [id, zone, x, y, rot] = row
    const d = grids.find((v) => v.zone === zone)
    if (!d || typeof id !== 'string' || !canPack(id) || !insert(d, id, { x, y, rot: !!rot })) return false
  }
  return true
}
export function planMoves(q, list, gear) {
  if (!validPacking(list, q, gear)) return null
  const stock = [...keys, 'stash'].flatMap((from) =>
    q[from].flatMap((id, i) => (canPack(id) ? [{ id, from, i, pos: q.layout[from][i] }] : [])),
  )
  const available = new Set(stock)
  const jobs = []
  const missing = []
  // Reserve exact matches first. This also protects locked copies and permits
  // a full-grid swap with no spare cell.
  for (const [id, to, x, y, rot] of list) {
    const found = stock.find(
      (it) =>
        available.has(it) &&
        it.from === zoneKey(to) &&
        it.id === id &&
        it.pos.zone === to &&
        it.pos.x === x &&
        it.pos.y === y &&
        !!it.pos.rot === !!rot,
    )
    if (found) available.delete(found)
    else missing.push({ id, to, at: point({ x, y, rot }) })
  }
  for (const { id, to, at } of missing) {
    const match = stock.find((it) => available.has(it) && !it.pos.locked && it.id === id)
    if (match) {
      available.delete(match)
      jobs.push({ from: match.from, i: match.i, to, at })
    } else jobs.push({ from: 'shop', id, to, at })
  }
  for (const it of available) {
    if (it.from === 'stash') continue
    if (it.pos.locked) return null
    jobs.push({ from: it.from, i: it.i, to: 'stash' })
  }
  return jobs
}
