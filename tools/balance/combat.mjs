// Offline experiments only. Do not add an alternate ruleset to a live room.
import { gameImpact, losses } from '../../src/simulation/fieldEffects.js'
import { gameStats } from '../../src/simulation/gameStats.js'
import { cadence } from '../../src/action.js'
import { armorBonus, levels, partName, primaryGroups } from '../../src/kitCatalog.js'
import { characterOf } from '../../src/content/characters.js'

export const grades = [1, 2, 3]
export const tiers = [0, 1, 2, 3, 4, 5, 6]
export const zones = ['head', 'body', 'limb']
export const patterns = {
  body: ['body'],
  head: ['head'],
  limb: ['limb'],
  opening: ['head', 'body'],
  mixed: ['body', 'body', 'limb', 'body', 'head'],
}
const groups = [
  ...primaryGroups,
  { label: '手枪', tiers: Array.from({ length: levels.sidearm }, (_, i) => i + 1) },
]
export const weapons = groups.flatMap(({ label, tiers }, i) => {
  const k = i < primaryGroups.length ? 'weapon' : 'sidearm'
  return tiers.map((t) => ({ k, t, group: label, name: partName(k, t), gear: { [k]: t } }))
})

export function gunInfo(gear) {
  const slot = gear.weapon ? 0 : 2
  const stats = gameStats(gear, false, slot)
  return { stats, ms: cadence(gear, false, slot) * 1000 }
}

// Rows: protection tier. Columns: grade 1, 2, 3. No extra damage to bare health.
// Reduce durability and damage separately. 1 remaining point buys a fraction of a hit.
export const mitigation = [
  [0, 0, 0],
  [0.58, 0.16, 0.04],
  [0.63, 0.35, 0.09],
  [0.74, 0.55, 0.14],
  [0.81, 0.66, 0.29],
  [0.89, 0.75, 0.43],
  [0.9, 0.82, 0.54],
]
export const wear = [0.72, 1.02, 1.16]
export const helmetWear = 0.5
export const limbRatio = 0.52

export function candidateHit(hp, remaining, tier, { points, armorPoints }, grade, zone) {
  if (zone === 'limb' || !remaining || !tier || !armorPoints)
    return { healthLoss: Math.min(hp, points), armorLoss: 0 }
  const cost = Math.max(1, Math.round(armorPoints * wear[grade - 1] * (zone === 'head' ? helmetWear : 1)))
  const armorLoss = Math.min(remaining, cost)
  // An opening head hit should never waste a shot relative to center mass.
  const ratio = mitigation[tier][grade - 1]
  const fraction = zone === 'head' ? Math.min(0.35, 0.44 * ratio) : ratio
  const blocked = Math.round((points * fraction * armorLoss) / cost)
  return { healthLoss: Math.min(hp, points - blocked), armorLoss }
}

// Run identical, uninterrupted, fully connected shots. Time begins at first hit.
// For magazines that cannot finish the series, don't pretend reloads are free.
export function simulate({
  gear,
  distance = 10,
  pattern = 'body',
  grade = 1,
  vest = 4,
  helmet = vest,
  life = 100,
  candidate = false,
  trace = false,
}) {
  const { stats, ms } = gunInfo(gear)
  const sequence = patterns[pattern]
  const model = candidate
    ? { ...stats, regions: { ...stats.regions, limb: Math.round(stats.damage * limbRatio) } }
    : stats
  const hit = Object.fromEntries(zones.map((z) => [z, gameImpact(model, distance, z)]))
  const condition = { vest: life, helmet: life }
  const pools = { head: armorBonus({ helmet }, condition), body: armorBonus({ vest }, condition), limb: 0 }
  let total = pools.head + pools.body
  let hp = characterOf({}).maxHp
  let count = 0
  const history = trace ? [] : null
  let first
  while (hp > 0) {
    const zone = sequence[pattern === 'opening' ? Math.min(count, 1) : count % sequence.length]
    const impact = hit[zone]
    if (!impact.points || count >= 100) throw Error('射程或伤害异常')
    const { healthLoss, armorLoss } = candidate
      ? candidateHit(hp, pools[zone], zone === 'head' ? helmet : vest, impact, grade, zone)
      : losses(hp, total, impact.points, impact.armorPoints, grade)
    if (candidate) pools[zone] -= armorLoss
    total -= armorLoss
    hp -= healthLoss
    first ??= healthLoss
    count++
    history?.push({
      zone,
      healthLoss,
      armorLoss,
      hp,
      total,
      head: candidate ? pools.head : null,
      body: candidate ? pools.body : null,
    })
  }
  return { count, first, time: count > stats.capacity ? null : Math.round(ms * (count - 1)), history }
}

export const matrix = (options) =>
  grades.map((grade) => tiers.map((vest) => simulate({ ...options, grade, vest, helmet: vest })))

export function survey(list = weapons, options = {}) {
  let cases = 0,
    same12 = 0,
    same23 = 0,
    same13 = 0,
    armorTies = 0,
    armorPairs = 0
  let worse = 0,
    jumps = 0
  for (const { gear } of list) {
    const rows = matrix({ ...options, gear })
    for (const t of tiers.slice(1)) {
      const [a, b, c] = rows.map((r) => r[t].count)
      cases++
      same12 += Number(a === b)
      same23 += Number(b === c)
      same13 += Number(a === c)
      jumps += Number(a - c >= 2)
      if (a < b || b < c) worse++
      for (const row of rows) {
        if (row[t].count < row[t - 1].count) worse++
        if (t > 1) {
          armorPairs++
          armorTies += Number(row[t].count === row[t - 1].count)
        }
      }
    }
  }
  return { cases, same12, same23, same13, jumps, armorTies, armorPairs, worse }
}
