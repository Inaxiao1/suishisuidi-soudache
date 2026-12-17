import { tierOf, integrity } from './kitCatalog.js'
import { carrierGrids, sectionAt, slotCount } from './compartments.js'
import { lootCatalog } from './content/loot.js'
import { childrenOf, identify } from './equipmentCopies.js'

export const { items, prices, plans, roll, gearSources } = lootCatalog
export const slots = (arr) => arr.reduce((n, id) => n + items[id][2], 0)
function sum(arr, positions, field) {
  let total = 0
  for (let i = 0; i < arr.length; i++) {
    total += items[arr[i]][field]
    if (positions?.[i]?.attached)
      for (const child of childrenOf(positions[i])) total += items[child.id][field]
  }
  return total
}
export const worth = (arr, positions) => sum(arr, positions, 1)
export const mass = (arr, positions) => sum(arr, positions, 8)
export const carriedMass = (p) => mass(p.bag ?? [], p.layout?.bag) + mass(p.secured ?? [], p.layout?.secured)
export const canPack = (id) => Object.hasOwn(prices, id)

export const storage = (owner, key, cols, rows, zone = key) => ({ owner, key, cols, rows, zone })
export function personal(owner, rows = 3) {
  const key = owner.prepared ? 'prepared' : 'bag'
  const grids = [
    storage(owner, key, 4, 2 + tierOf(owner.gear, 'rig'), 'rig'),
    storage(owner, key, 4, 1, 'pocket'),
    storage(owner, key, 4, rows + tierOf(owner.gear, 'pack'), 'pack'),
    storage(owner, 'secured', 2, 2, 'safe'),
  ]
  carrierGrids(owner, grids[0], grids[1], grids[3], tierOf(owner.gear, 'rig'))
  return grids
}
export function personalCapacity(
  owner,
  rows = owner.capacity != null ? owner.capacity / 4 : 3 + (owner.levels?.[0] ?? 0),
) {
  return personal(owner, rows)
    .slice(0, 3)
    .reduce((n, d) => n + slotCount(d), 0)
}
// A position records the identity of *one* copy. Never copy its old grid
// coordinates when it changes ownership, e.g. to a market listing or inbox.
export function metadata(pos, fallback = 'legacy') {
  if (typeof pos === 'boolean') pos = { brought: pos }
  const source = pos?.source || (pos?.brought ? 'legacy' : fallback)
  const meta = { source, bound: !!pos?.bound, locked: !!pos?.locked }
  if (pos?.attached) meta.attached = structuredClone(pos.attached)
  if (integrity(pos?.condition) < 100) meta.condition = pos.condition
  if (pos?.brought) meta.brought = true
  if (pos?.uid !== undefined) meta.uid = pos.uid
  return meta
}
const origin = (d) => (d.key === 'contents' || d.owner.bag ? 'raid' : 'legacy')
const placement = (d, pos, meta) => ({
  x: pos.x,
  y: pos.y,
  rot: !!pos.rot,
  zone: d.zone,
  ...metadata(meta, origin(d)),
})
// World containers may grow for returned items. The warehouse has a hard limit.
function occupiedRows(owner, key) {
  return (owner.layout?.[key] ?? []).reduce(
    (n, pos, i) => (!Number.isInteger(pos?.y) || !owner[key][i] ? n : Math.max(n, pos.y + size(owner[key][i], pos.rot)[1])),
    0,
  )
}
export const warehouse = (profile) => storage(profile, 'stash', 9, 10 + 2 * (profile.baseLevels?.store || 0))
export const container = (box) =>
  storage(
    box,
    'contents',
    4,
    Math.max(4, occupiedRows(box, 'contents'), Math.ceil(slots(box.contents) / 3) + 2),
  )
export function layout(d) {
  const owner = d.owner
  owner.layout ??= {}
  return (owner.layout[d.key] ??= [])
}
export const contents = (d) => d.owner[d.key]
export function size(id, rot = false) {
  const item = items[id]
  return rot ? [item[7], item[6]] : [item[6], item[7]]
}
export function fits(d, id, x, y, rot, ignore = -1) {
  const [w, h] = size(id, rot)
  if (x < 0 || y < 0 || x + w > d.cols || y + h > d.rows || !Number.isInteger(x) || !Number.isInteger(y))
    return false
  if (d.zone === 'pocket' && w * h !== 1) return false
  if (d.sections && !sectionAt(d, x, y, w, h)) return false
  const arr = contents(d)
  return !layout(d).some((at, i) => {
    if (!at || i === ignore || at.zone !== d.zone || i >= arr.length) return false
    const [a, b] = size(arr[i], at.rot)
    return x < at.x + a && x + w > at.x && y < at.y + b && y + h > at.y
  })
}
export function room(d, id, ignore = -1) {
  for (const rot of [false, true]) {
    const [w, h] = size(id, rot)
    if (rot && w === h) break
    for (let y = 0; y <= d.rows - h; y++)
      for (let x = 0; x <= d.cols - w; x++)
        if (fits(d, id, x, y, rot, ignore)) return { zone: d.zone, x, y, rot }
  }
}
// Stage all zones before committing. A failed sort must not move even the
// first item. Old saves can contain thousands of items in a bottomless stash;
// the temporary collision array stays bounded by the actual number of cells.
function packZones(grids, sort, migrate) {
  const d = grids[0],
    { key, owner } = d
  const ids = contents(d),
    old = owner.layout?.[key] ?? []
  const placed = [],
    result = new Array(ids.length)
  const scratch = { [key]: [], layout: { [key]: placed } }
  const zones = grids.map((grid) => ({ ...grid, owner: scratch }))
  const save = (i, zone, position) => {
    const pos = placement(zone, position, metadata(old[i], origin(d)))
    // This address belongs only to the search view, never to a carried copy.
    if (key === 'contents' && old[i]?.lootAt) pos.lootAt = old[i].lootAt
    result[i] = pos
    scratch[key].push(ids[i])
    placed.push(pos)
  }
  const order = []
  for (const [i, id] of ids.entries()) {
    const pos = old[i]
    const zone = pos && (!sort || pos.locked) && zones.find((z) => z.zone === pos.zone)
    if (zone && fits(zone, id, pos.x, pos.y, pos.rot)) save(i, zone, pos)
    else order.push(i)
  }
  order.sort((i, j) => items[ids[j]][2] - items[ids[i]][2] || items[ids[j]][3] - items[ids[i]][3])
  const noRoom = new Set()
  for (const i of order) {
    const id = ids[i]
    if (noRoom.has(id)) continue
    const preferPack = (key === 'bag' || key === 'prepared') && !canPack(id) && items[id][2] > 1
    const targets = preferPack
      ? [...zones].sort((a, b) => +(b.zone === 'pack') - +(a.zone === 'pack'))
      : zones
    for (const zone of targets) {
      const pos = room(zone, id)
      if (pos) {
        save(i, zone, pos)
        break
      }
    }
    if (!result[i] && key === 'contents') {
      // Newly dropped copies carry metadata before they have grid coordinates.
      zones[0].rows += Math.max(...size(id))
      const pos = room(zones[0], id)
      if (pos) save(i, zones[0], pos)
    }
    if (!result[i]) {
      if (!migrate) return null
      noRoom.add(id)
    }
  }
  return { result, rows: zones[0].rows }
}
export function arrange(grids, sort = false) {
  const staged = []
  for (const key of new Set(grids.map((d) => d.key))) {
    const zones = grids.filter((d) => d.key === key)
    const plan = packZones(zones, sort, false)
    if (!plan) return false
    staged.push([zones[0], plan])
  }
  for (const [d, { result, rows }] of staged) {
    d.owner.layout ??= {}
    d.owner.layout[d.key] = result
    d.rows = rows
  }
  return true
}
export function remove(d, i) {
  layout(d).splice(i, 1)
  return contents(d).splice(i, 1)[0]
}
export function insert(d, id, pos = room(d, id)) {
  if (!pos || !fits(d, id, pos.x, pos.y, pos.rot)) return false
  layout(d)[contents(d).length] = identify(id, placement(d, pos, pos))
  contents(d).push(id)
  return true
}
export function transfer(from, i, to, at) {
  const arr = contents(from),
    id = arr[i]
  const prev = layout(from)[i]
  if (!id || prev?.locked) return false
  const same = arr === contents(to)
  const pos = at ? { ...at } : room(to, id, same ? i : -1)
  if (!pos || !fits(to, id, pos.x, pos.y, pos.rot, same ? i : -1)) return false
  const next = placement(to, pos, metadata(prev, origin(from)))
  if (same) layout(to)[i] = next
  else {
    if (!insert(to, id, next)) return false
    remove(from, i)
  }
  return true
}
export const packs = (p) => personal(p, p.capacity / 4).slice(0, 3)
export function storeLoot(p, id, meta) {
  const [rig, pocket, pack] = packs(p)
  const zones = canPack(id) ? [rig, pocket, pack] : [pack, pocket, rig]
  return zones.some((d) => {
    const pos = room(d, id)
    return !!pos && insert(d, id, { ...pos, ...metadata(meta, 'raid') })
  })
}
export function catalog(profile) {
  profile.stash ??= []
  profile.prepared ??= []
  profile.secured ??= []
  profile.layout ??= {}
  profile.inbox ??= []
  const worn = personal(profile, 3 + (profile.levels?.[0] || 0))
  for (const grids of [[warehouse(profile)], worn.slice(0, 3), [worn[3]]]) {
    const { key } = grids[0]
    const { result } = packZones(grids, false, true)
    const kept = [],
      positions = []
    for (const [i, id] of profile[key].entries()) {
      if (result[i]) {
        kept.push(id)
        positions.push(result[i])
      } else profile.inbox.push({ id, ...metadata(profile.layout[key]?.[i]) })
    }
    if (kept.length !== profile[key].length) profile[key] = kept
    profile.layout[key] = positions
  }
}

// Deliveries are never lost. Purchases preflight their entire batch first
// because an unaffordable or oversized order must not create mailbox items.
export function deposit(profile, id, meta = {}) {
  if (!Object.hasOwn(items, id)) return false
  if (profile.layout?.stash?.length !== profile.stash?.length) catalog(profile)
  const d = warehouse(profile)
  const pos = room(d, id)
  if (pos && insert(d, id, { ...pos, ...metadata(meta) })) return true
  profile.inbox ??= []
  profile.inbox.push(identify(id, { id, ...metadata(meta) }))
  return false
}

export function withdraw(profile, index) {
  if (!Number.isInteger(index) || !profile.stash[index]) return null
  const pos = profile.layout?.stash?.[index]
  if (pos?.locked) return null
  return { id: remove(warehouse(profile), index), ...metadata(pos) }
}

function stageOrder(profile, id, count) {
  if (!Object.hasOwn(items, id) || !Number.isInteger(count) || count < 1) return null
  const d = warehouse(profile)
  if (count * items[id][2] + slots(profile.stash) > d.rows * d.cols) return null
  const next = {
    baseLevels: profile.baseLevels,
    stash: [...profile.stash],
    layout: { stash: [...(profile.layout?.stash || [])] },
  }
  const grid = warehouse(next)
  if (!arrange([grid])) return null
  for (let i = 0; i < count; i++) {
    const pos = room(grid, id)
    if (!pos || !insert(grid, id, { ...pos, source: 'shop', bound: true })) return null
  }
  return next
}
export function canDeposit(profile, id, count = 1) {
  return !!stageOrder(profile, id, count)
}
export const maxSupply = 20
export function buySupply(profile, id, count = 1) {
  if (
    !canPack(id) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > maxSupply ||
    profile.credits < prices[id] * count
  )
    return false
  const next = stageOrder(profile, id, count)
  if (!next) return false
  profile.stash = next.stash
  profile.layout ??= {}
  profile.layout.stash = next.layout.stash
  profile.credits -= prices[id] * count
  return true
}

function planOrder(profile, request) {
  const ids = Array.isArray(request) ? request : Number.isInteger(request) ? plans[request] : undefined
  const missing = []
  const report = {
    available: [...profile.stash, ...profile.prepared],
    missing,
    price: 0,
    valid: false,
    reason: '',
  }
  const invalid = (reason) => ({ report: { ...report, reason } })
  if (!ids || !ids.every(canPack)) return invalid('方案包含不可带入的物品')
  const rows = 3 + profile.levels[0]
  if (slots(ids) > personalCapacity(profile, rows)) return invalid('方案超出随身容量')
  // Use locked worn copies in place. For the remaining demand prefer a
  // bound copy to a tradable one, breaking ties in favor of what is worn.
  const stock = ['stash', 'prepared'].flatMap((key) =>
    profile[key].map((id, index) => ({ id, key, pos: profile.layout?.[key]?.[index] })),
  )
  const rank = (it) => (it.pos?.locked ? 4 : it.pos?.bound ? 2 : 0) + Number(it.key === 'prepared')
  const eligible = stock
    .filter((it) => it.key === 'prepared' || !it.pos?.locked)
    .sort((a, b) => rank(b) - rank(a))
  const chosen = ids.map((id) => {
    const item = eligible.find((it) => !it.used && it.id === id)
    if (!item) {
      missing.push(id)
      report.price += prices[id]
      return { source: 'shop', bound: true }
    }
    item.used = true
    return item.pos?.locked ? item.pos : metadata(item.pos)
  })
  const leftover = stock.filter((it) => !it.used)
  if (leftover.some((it) => it.key === 'prepared' && it.pos?.locked))
    return invalid('请先解锁要撤回的随身物品')
  report.available = leftover.map((it) => it.id)
  const next = {
    baseLevels: profile.baseLevels,
    carrierLayout: profile.carrierLayout,
    gear: profile.gear,
    stash: report.available,
    prepared: ids.slice(),
    layout: { stash: leftover.map((it) => it.pos), prepared: chosen },
  }
  if (!arrange(personal(next, rows).slice(0, 3))) return invalid('随身没有足够的连续空格')
  if (!arrange([warehouse(next)])) return invalid('仓库空间不足，请先为撤回物资腾出空位')
  report.valid = true
  return { report, next }
}
export function quote(profile, request) {
  return planOrder(profile, request).report
}
export function equipPlan(profile, request) {
  const { report, next } = planOrder(profile, request)
  if (!report.valid || profile.credits < report.price) return false
  profile.credits -= report.price
  profile.stash = next.stash
  profile.prepared = next.prepared
  profile.layout ??= {}
  Object.assign(profile.layout, next.layout)
  return true
}
