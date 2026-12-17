import { labelMatches } from './catalogText.js'
import { lootCatalog } from './content/loot.js'
import {
  items,
  worth,
  canPack,
  deposit,
  withdraw,
  canDeposit,
  personal,
  warehouse,
  transfer,
} from './cargo.js'
import { sites } from './valley.js'
import { currentMap } from './content/maps/index.js'

// Regional sign-offs are a separate ledger. They cannot occupy a safe slot
// or change hands and only become spendable after a successful extraction.
export const desks = currentMap.desks
export const stampName = (i) => sites[i][2] + '验收单'
export const wings = {
  store: [
    '物资仓库',
    'vault',
    'WAREHOUSE',
    '存储上限 +18 格',
    [
      [4, 0, { relay: 3 }],
      [5, 32000, { part: 4, board: 2, wire: 5 }],
      [0, 88000, { alloy: 4, power: 2, cable: 2 }],
    ],
  ],
  med: [
    '医疗中心',
    'heal',
    'INFIRMARY',
    '解锁医疗生产线',
    [
      [2, 6800, { wire: 2, cell: 1 }],
      [7, 22000, { kit: 2, power: 1 }],
      [8, 48000, { chronos: 1, drive: 2, relay: 2 }],
    ],
  ],
  tech: [
    '技术研究室',
    'chip',
    'DEVELOPMENT',
    '解锁电子生产线',
    [
      [1, 11000, { board: 1, part: 2 }],
      [3, 28500, { cable: 2, cell: 2 }],
      [11, 63000, { drive: 3, alloy: 2, relay: 3 }],
    ],
  ],
  work: [
    '后勤中心',
    'gear',
    'LOGISTICS',
    '每级增加 1 次生产上限',
    [
      [5, 8500, { wire: 3, part: 2 }],
      [10, 25000, { plate: 2, power: 2, relay: 1 }],
      [9, 51000, { alloy: 3, cable: 3, part: 5 }],
    ],
  ],
  trade: [
    '交易中心',
    'coin',
    'EXCHANGE',
    '增加寄售位置',
    [
      [6, 12000, { watch: 1, relay: 1 }],
      [8, 35000, { drive: 2, watch: 2 }],
      [10, 72000, { gold: 2, board: 2 }],
    ],
  ],
  archive: [
    '水文档案室',
    'disk',
    'ARCHIVES',
    '每级提高 0.15 倍基础估值',
    [
      [11, 16000, { core: 1 }],
      [4, 36000, { drive: 2, core: 1 }],
      [1, 82000, { core: 3, chronos: 1 }],
    ],
  ],
  gallery: [
    '私人收藏室',
    'watch',
    'COLLECTION',
    '扩建藏品展位',
    [
      [8, 12000, { watch: 1, wire: 2 }],
      [6, 32000, { gold: 1, part: 2 }],
      [7, 62000, { chronos: 1, cable: 1 }],
    ],
  ],
}
export const ids = Object.keys(wings)
export const { displayItems } = lootCatalog
export const showcaseLimit = (q) => [1, 2, 3, 5][q.baseLevels.gallery]
export function initOutpost(q) {
  q.baseLevels ??= {}
  for (const k of ids)
    if (!Number.isInteger(q.baseLevels[k]) || q.baseLevels[k] < 0 || q.baseLevels[k] > 3) q.baseLevels[k] = 0
  q.stamps ??= {}
  q.exhibits ??= {}
  q.inbox ??= []
  if (q.goal === undefined) q.goal = 'store'
  if (!ids.includes(q.goal) || q.baseLevels[q.goal] === 3) q.goal = null
  q.reserves ??= {}
  return q
}
export function nextProject(q, k = q?.goal) {
  if (!q || !k || !ids.includes(k)) return null
  const row = wings[k][4][q.baseLevels[k]]
  if (!row) return null
  const [site, price, materials] = row
  return { k, site, price, materials, name: wings[k][0], level: q.baseLevels[k] + 1 }
}
export function stock(q, id, onlyFound = false) {
  return q.stash.reduce(
    (n, v, i) =>
      n + Number(v === id && !q.layout.stash[i]?.locked && (!onlyFound || !q.layout.stash[i]?.bound)),
    0,
  )
}
function availableMaterial(q, id, p) {
  let count = stock(q, id)
  if (p) {
    for (const carried of p.bag) if (carried === id) count++
    for (const carried of p.secured) if (carried === id) count++
  }
  return count
}
export function need(q, id, p) {
  const target = nextProject(q)?.materials[id]
  return target ? Math.max(0, target - availableMaterial(q, id, p)) : 0
}
export function reserved(q) {
  const totals = { ...q.reserves }
  for (const [k, n] of Object.entries(nextProject(q)?.materials || {}))
    totals[k] = Math.max(totals[k] || 0, n)
  const marked = new Set()
  for (const bound of [true, false])
    q.stash.forEach((id, i) => {
      const pos = q.layout.stash[i]
      if (!pos?.locked && !!pos?.bound === bound && totals[id] > 0) {
        marked.add(i)
        totals[id]--
      }
    })
  return marked
}
function allocate(q, cost, onlyFound = false) {
  const take = []
  for (const [k, n] of Object.entries(cost)) {
    const available = []
    q.stash.forEach((v, i) => {
      const pos = q.layout.stash[i]
      if (v === k && !pos?.locked && (!onlyFound || !pos?.bound)) available.push(i)
    })
    if (available.length < n) return null
    available.sort((a, b) => Number(!!q.layout.stash[b]?.bound) - Number(!!q.layout.stash[a]?.bound))
    take.push(...available.slice(0, n))
  }
  return take.sort((a, b) => b - a)
}
export function upgradeProject(q, k, expectedLevel) {
  const plan = nextProject(q, k)
  if (!plan || plan.level !== expectedLevel || !q.stamps[plan.site] || q.credits < plan.price) return false
  const take = allocate(q, plan.materials)
  if (!take) return false
  take.forEach((i) => withdraw(q, i))
  q.stamps[plan.site]--
  q.credits -= plan.price
  q.baseLevels[k]++
  if (q.goal === k && q.baseLevels[k] === 3) q.goal = null
  return true
}
export function readyProject(q, k) {
  const p = nextProject(q, k)
  return !!(p && q.stamps[p.site] > 0 && q.credits >= p.price && allocate(q, p.materials))
}
// Existing entitlements survive migration. Only new high tiers need facilities.
export const upgradeLinks = ['store', 'work', 'med', 'tech']
export function entitlement(q, i) {
  const k = upgradeLinks[i],
    lv = q.levels[i]
  return q.baseLevels?.[k] >= lv || !lv ? '' : wings[k][0] + ' Lv.' + lv
}
export function visit(q, p, i, box) {
  if (
    !Number.isInteger(i) ||
    !desks[i] ||
    !box ||
    Math.hypot(p.x - box.x, p.z - box.z) > 3.6 ||
    Math.abs(p.y - (box.base || 0)) > 1.4
  )
    return false
  const list = (p.inspections ??= [])
  if (list.includes(i)) return false
  list.push(i)
  return true
}
export function confirmReturn(q, p, report) {
  if (Array.isArray(report.verified)) return report
  const verified = report.win
    ? [...new Set(p.inspections ?? [])].filter((i) => Number.isInteger(i) && !!desks[i])
    : []
  for (const i of verified) q.stamps[i] = (q.stamps[i] || 0) + 1
  report.verified = verified
  report.returned = report.recovered.length - report.found.length + (report.kit?.found?.length || 0)
  report.safe = p.secured.length
  const key = nextProject(q)
  report.target = key && report.found.filter((id) => key.materials[id]).length
  return report
}
export const recipes = [
  ['work', 0, { wire: 1 }, 'aid', 1],
  ['work', 0, { cell: 1, wire: 1 }, 'plate', 2],
  ['med', 1, { aid: 2, wire: 1 }, 'kit', 1],
  ['med', 2, { part: 1 }, 'aid', 3],
  ['med', 3, { power: 1, wire: 1 }, 'kit', 2],
  ['tech', 1, { cell: 1, wire: 2 }, 'relay', 1],
  ['tech', 2, { part: 2, relay: 1 }, 'board', 1],
  ['tech', 3, { board: 1, wire: 1 }, 'pass', 2],
]
export const craftLimit = (q) => 1 + q.baseLevels.work
export const remainingCraft = (q) =>
  craftLimit(q) - (q.production?.round === q.wins ? q.production.used : 0)
export function produce(q, index) {
  const row = recipes[index]
  if (!row || remainingCraft(q) < 1) return false
  const [k, lv, cost, output, count] = row
  if (q.baseLevels[k] < lv) return false
  const take = allocate(q, cost)
  if (!take) return false
  const batch = {
    ...q,
    stash: q.stash.slice(),
    layout: { ...q.layout, stash: structuredClone(q.layout.stash) },
    inbox: [],
  }
  take.forEach((i) => withdraw(batch, i))
  for (let i = 0; i < count; i++) if (!deposit(batch, output, { source: 'craft', bound: true })) return false
  q.stash = batch.stash
  q.layout.stash = batch.layout.stash
  if (q.production?.round !== q.wins) q.production = { round: q.wins, used: 0 }
  q.production.used++
  return true
}
const requests = [
  ['泵房翻修', { wire: 2, part: 1 }],
  ['医疗巡检', { aid: 2, kit: 1 }],
  ['应急供电', { power: 1, cell: 2 }],
  ['档案解密', { drive: 1, board: 1 }],
  ['展览筹备', { watch: 2, gold: 1 }],
  ['检修备料', { relay: 2, cable: 1 }],
]
export const recoveryFactor = (q) => 1.65 + 0.15 * q.baseLevels.archive
export function requisition(q, offset = 0) {
  const period = Math.floor(q.runs / 2) + offset
  const [name, cost] = requests[period % requests.length]
  const value = Object.entries(cost).reduce((v, [k, n]) => v + n * items[k][1], 0)
  return {
    period,
    name,
    cost,
    paid: q.orderPeriod === period,
    amount: Math.round(value * recoveryFactor(q)),
    can: !!allocate(q, cost, true),
  }
}
export function deliver(q, period) {
  const r = requisition(q)
  if (period !== r.period || r.paid || !r.can) return false
  allocate(q, r.cost, true).forEach((i) => withdraw(q, i))
  q.orderPeriod = period
  q.credits += r.amount
  return true
}
export function toggleExhibit(q, id, remove = false) {
  if (!displayItems.includes(id)) return false
  const entry = q.exhibits[id]
  if (remove) {
    if (!entry) return false
    deposit(q, id, entry)
    delete q.exhibits[id]
  } else {
    if (entry || Object.keys(q.exhibits).length >= showcaseLimit(q)) return false
    const i = q.stash.findIndex((v, i) => v === id && !q.layout.stash[i]?.locked)
    if (i === -1) return false
    q.exhibits[id] = { ...withdraw(q, i), round: q.runs }
  }
  return true
}
export function collectMail(q, index) {
  const entry = q.inbox[index]
  if (!entry || !canDeposit(q, entry.id)) return false
  if (!deposit(q, entry.id, entry)) return false
  q.inbox.splice(index, 1)
  return true
}
export function saleValue(q, indices) {
  return worth(indices.map((i) => q.stash[i]), indices.map((i) => q.layout.stash[i]))
}

export function disposal(q, indices, confirmedTotal) {
  if (
    !indices.length ||
    new Set(indices).size !== indices.length ||
    indices.some(
      (i) => !Number.isInteger(i) || !q.stash[i] || q.layout.stash[i]?.locked ||
        (q.layout.stash[i]?.attached && confirmedTotal === undefined),
    )
  )
    return 0
  const v = saleValue(q, indices)
  if (confirmedTotal !== undefined && v !== confirmedTotal) return 0
  indices
    .slice()
    .sort((a, b) => b - a)
    .forEach((i) => withdraw(q, i))
  q.credits += v
  return v
}
export function matches(q, i, mode, query = '') {
  const id = q.stash[i],
    at = q.layout.stash[i]
  return (
    labelMatches(items[id][0],query) &&
    (!mode ||
      (mode === 'locked' && at?.locked) ||
      (mode === 'wanted' && nextProject(q)?.materials[id]) ||
      mode === lootCatalog.byId[id].category)
  )
}
export function suggestions(q, mode, query) {
  const keep = reserved(q)
  return q.stash.flatMap((id, i) =>
    lootCatalog.byId[id].category === 'goods' &&
    !q.layout.stash[i]?.locked &&
    !keep.has(i) &&
    matches(q, i, mode, query)
      ? [i]
      : [],
  )
}

// Only owned supplies count. Do not inspect a container before a search completes.
export function fieldProgress(q, p) {
  const goal = nextProject(q)
  if (!goal) return null
  const district = sites[goal.site][2]
  const registered = p.inspections?.includes(goal.site)
  const status =
    q.stamps[goal.site] > 0 ? '已持验收单' : registered ? '已登记 · 撤离签发' : district + ' · F 搜索登记'
  const materials = Object.entries(goal.materials).map(([id, target]) => ({
    id,
    target,
    count: availableMaterial(q, id, p),
  }))
  const missing = materials.find((m) => m.count < m.target)
  const progress = missing ? items[missing.id][0] + ' 还缺 ' + (missing.target - missing.count) : '材料齐备'
  return { name: goal.name, status, materials, progress, complete: !missing }
}

export function goalText(q, p) {
  const goal = fieldProgress(q, p)
  return goal ? goal.status + '　' + goal.progress : ''
}

export function nearbyDesk(raid) {
  if (raid.trial || Math.abs(raid.p.y) > 1.4) return -1
  return desks.findIndex((j, i) => {
    const c = raid.crates[j]
    return c && !raid.p.inspections?.includes(i) && Math.hypot(raid.p.x - c.x, raid.p.z - c.z) <= 3.6
  })
}

// A stack is a projection of physical grid entries. Its members retain slots,
// origin, binding and locks, including when only part of the group is taken.
export function stockGroups(q, mode = '', query = '') {
  const groups = new Map()
  for (const [i, id] of q.stash.entries()) {
    if (!matches(q, i, mode, query)) continue
    const { locked, bound } = q.layout.stash[i]
    const pos = q.layout.stash[i]
    const key = pos.attached ? 'assembly.' + pos.uid : [id, !!locked, !!bound, pos.condition ?? 100].join('.')
    if (!groups.has(key)) groups.set(key, { id, bound, locked, indices: [] })
    groups.get(key).indices.push(i)
  }
  return [...groups.values()].sort(
    (a, b) => items[b.id][3] - items[a.id][3] || b.indices.length - a.indices.length,
  )
}
export function splitStock(q, first, count, action) {
  if (!Number.isInteger(count) || count < 1) return false
  const group = stockGroups(q).find((g) => g.indices[0] === first)
  if (!group || group.locked || count > group.indices.length) return false
  const { indices, id } = group
  const keep = reserved(q)
  indices.sort((a, b) => Number(keep.has(a)) - Number(keep.has(b)))
  const subset = indices.slice(0, count).sort((a, b) => b - a)
  if (action === 'sell') return disposal(q, subset) > 0
  if (action !== 'pack' || !canPack(id)) return false
  const draft = {
    ...q,
    stash: q.stash.slice(),
    prepared: q.prepared.slice(),
    layout: { ...q.layout, stash: q.layout.stash.slice(), prepared: q.layout.prepared.slice() },
  }
  const from = warehouse(draft)
  const zones = personal(draft, 3 + q.levels[0]).slice(0, 3)
  for (const i of subset) if (!zones.some((z) => transfer(from, i, z))) return false
  q.stash = draft.stash
  q.prepared = draft.prepared
  q.layout = draft.layout
  return true
}
