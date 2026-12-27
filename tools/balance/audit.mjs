// Offline analysis. No network, production data, player identifiers or writes.
// node tools/balance/audit.mjs > output/summary.json
import { pathToFileURL } from 'node:url'
import { grades, tiers, matrix, simulate, survey, weapons } from './combat.mjs'
import { ammoFor, ammunition } from '../../src/content/ammunition.js'
import { compatible, gearId, parts, primaryGroups } from '../../src/kitCatalog.js'
import { gearOffer } from '../../src/application/procurement.js'
import { loadProfile } from '../../src/application/profile.js'
import { sell } from '../../src/rules.js'
import { items, prices } from '../../src/cargo.js'
import { priceRange, saleTerms, tradeItems } from '../../src/application/tradeRules.js'
import { refreshCost } from '../../src/kit.js'
import { newPlayer } from '../../src/simulation/player.js'
import { fillMagazine } from '../../src/simulation/ammo.js'
import { applyArenaLoadout } from '../../src/simulation/room/arena.js'
import { ARENA_LOADOUTS } from '../../src/content/arena.js'
import { currentMap } from '../../src/content/maps/index.js'
import { contentVersion } from '../../src/content/manifest.js'
import { patrols } from '../../src/content/maps/patrols.js'
import { patrolDuty } from '../../src/simulation/room/patrolDuty.js'
import { dispatch, stream, loadCases, escortLoops } from '../../src/dispatch.js'

const starter = { weapon: 1 }
const ids = ammoFor(starter)
const cost = (k, t, runs = 0) => (t ? gearOffer({ runs }, gearId(k, t)).cost : 0)

export function economy() {
  const q = loadProfile().profile
  const cash = q.credits
  const sellAll = sell(q, 'all')
  const kit = tiers.map((t) => {
    const helmet = cost('helmet', t),
      vest = cost('vest', t)
    const pair = helmet + vest
    return {
      t,
      helmet,
      vest,
      pair,
      fromEmpty: pair + cost('weapon', 1),
      plusAmmo: ids.map((id) => pair + prices[id]),
    }
  })
  const p = newPlayer({ ...loadProfile().profile, prepared: [ids[2]] })
  const read = () => ({
    grade: p.ammoLevel,
    mag: p.ammo,
    reserve: p.reserve,
    boxes: p.bag.length,
    meds: p.meds,
  })
  const before = read()
  fillMagazine(p)
  return {
    cash,
    sellAll,
    kit,
    ammo: ids.map((id) => prices[id]),
    supplies: [prices.aid, prices.kit, prices.plate],
    before,
    after: read(),
    nextGun: cost('sidearm', 1, 1),
  }
}

// A comparison of reference offers, not an estimate of filled player orders.
export function pricing() {
  const totals = {
    tradable: tradeItems.length,
    belowRecycle: 0,
    withSupplier: 0,
    aboveSupplier: 0,
    noMargin: [],
  }
  for (const id of tradeItems) {
    const { min, suggested } = priceRange(id)
    const recycle = items[id][1]
    if (saleTerms(id, min).net < recycle) totals.belowRecycle++
    const supplier = prices[id] ?? (parts[id] && gearOffer({}, id)?.cost)
    if (!supplier) continue
    totals.withSupplier++
    if (suggested > supplier) totals.aboveSupplier++
    const net = saleTerms(id, supplier)?.net
    if (net <= recycle) totals.noMargin.push({ id, net, recycle, supplier })
  }
  const repair = { comparisons: 0, moreAtZero: 0, moreAtHalf: 0 }
  for (let runs = 0; runs < 50; runs++)
    for (const t of tiers.slice(1))
      for (const k of ['helmet', 'vest']) {
        const replace = cost(k, t, runs) - items[gearId(k, t)][1]
        repair.comparisons++
        if (refreshCost(k, t, 0) > replace) repair.moreAtZero++
        if (refreshCost(k, t, 50) > replace) repair.moreAtHalf++
      }
  const barrels = weapons
    .filter((w) => w.k === 'weapon' && compatible(w.t, 'barrel', 3))
    .map(({ gear, name }) => {
      const before = simulate({ gear, vest: 0 }),
        after = simulate({ gear: { ...gear, barrel: 3 }, vest: 0 })
      return { name, before: before.time, after: after.time }
    })
  return {
    totals,
    repair,
    barrels: {
      compatible: barrels.length,
      quicker: barrels.filter((r) => r.before > r.after),
      slower: barrels.filter((r) => r.before < r.after).length,
    },
  }
}

export function duels() {
  const p = newPlayer(loadProfile().profile)
  return ARENA_LOADOUTS.map((preset) => {
    applyArenaLoadout(p, preset)
    const { gear, ammoLevel: grade } = p
    const test = (candidate, g) =>
      simulate({ gear, grade: g, vest: gear.vest, helmet: gear.helmet, candidate }).count
    const paired = Math.ceil(gear.vest / 2)
    return {
      name: preset.name,
      grade,
      current: test(false, grade),
      sameAmmo: test(true, grade),
      paired,
      pairedHits: test(true, paired),
    }
  })
}

function locality(entry) {
  return currentMap.containers
    .map(({ x, z, base, name }, i) => ({ i, d: Math.hypot(x - entry.x, z - entry.z), base, name }))
    .filter(({ base, name }) => base === 0 && !['机密箱', '保险箱'].includes(name))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
    .map((r) => r.i)
}

// Sample the real full map seed stream. These are five nearby ground-floor sites,
// not an assertion about navigation, who opens them first or what can be evacuated.
export function supply(samples = 1000, seed = 61214) {
  const rng = stream(seed)
  const places = currentMap.entries.map((entry) => ({
    name: entry.name,
    ids: locality(entry),
    gun: 0,
    vest: 0,
    ammo: 0,
    fit: 0,
    upgrade: 0,
  }))
  const world = { ammo: [0, 0, 0], fit: [0, 0, 0], vest: tiers.map(() => 0), guns: 0 }
  const guards = {
    rank: [0, 0, 0, 0],
    armor: tiers.map(() => 0),
    ammo: grades.map(() => 0),
    vsStarter: [0, 0, 0],
    trial: [0, 0, 0],
  }
  // For repeated NPC kits, reuse the deterministic counts, not the RNG.
  const matchups = new Map()
  for (let i = 0; i < samples; i++) {
    const manifest = dispatch(Math.floor(rng() * 4294967296))
    const boxes = loadCases(currentMap.containers, manifest)
    for (const box of boxes)
      for (const id of box.contents) {
        const part = parts[id],
          boxAmmo = ammunition[id]
        if (boxAmmo) {
          world.ammo[boxAmmo.level - 1]++
          if (ids.includes(id)) world.fit[boxAmmo.level - 1]++
        }
        if (part?.k === 'vest') world.vest[part.t]++
        if (part?.k === 'weapon' || part?.k === 'sidearm') world.guns++
      }
    for (const place of places) {
      const loot = place.ids.flatMap((k) => boxes[k].contents)
      place.gun += Number(loot.some((id) => ['weapon', 'sidearm'].includes(parts[id]?.k)))
      place.vest += Number(loot.some((id) => parts[id]?.k === 'vest'))
      place.ammo += Number(loot.some((id) => ammunition[id]))
      place.fit += Number(loot.some((id) => ids.includes(id)))
      place.upgrade += Number(loot.some((id) => ids.includes(id) && ammunition[id].level > 1))
    }
    const routes = [...patrols, ...escortLoops(manifest)]
    for (const [index, points] of routes.entries()) {
      const { rank, gear, ammoLevel } = patrolDuty(
        points,
        index >= patrols.length,
        (manifest.seed ^ 0x6abae33) + Math.imul(index, 0x9e3779b1),
      )
      guards.rank[rank]++
      const { vest = 0, helmet = 0 } = gear
      guards.armor[vest]++
      guards.ammo[ammoLevel - 1]++
      const key = 10 * vest + helmet
      if (!matchups.has(key))
        matchups.set(
          key,
          [false, true].map((candidate) =>
            grades.map((grade) => simulate({ gear: starter, vest, helmet, grade, candidate }).count),
          ),
        )
      const [a, b] = matchups.get(key)
      for (let j = 0; j < 3; j++) {
        guards.vsStarter[j] += a[j]
        guards.trial[j] += b[j]
      }
    }
  }
  const n = guards.rank.reduce((a, b) => a + b, 0)
  for (const k of ['vsStarter', 'trial']) guards[k] = guards[k].map((total) => +(total / n).toFixed(3))
  return { samples, seed, boxes: currentMap.containers.length, places, world, guards }
}

export function counters(distance, candidate) {
  let headPenalty = 0,
    legAdvantage = 0
  const legsByGrade = [0, 0, 0],
    legsByTier = tiers.map(() => 0)
  for (const { gear } of weapons)
    for (const vest of tiers.slice(1))
      for (const grade of grades) {
        const count = (pattern) => simulate({ gear, vest, grade, pattern, distance, candidate }).count
        const body = count('body')
        if (count('opening') > body) headPenalty++
        if (count('limb') < body) {
          legAdvantage++
          legsByGrade[grade - 1]++
          legsByTier[vest]++
        }
      }
  return { headPenalty, legAdvantage, legsByGrade, legsByTier }
}
export function overview() {
  const byGroup = [...primaryGroups.map((g) => g.label), '手枪']
  return {
    contentVersion,
    weapons: weapons.length,
    economy: economy(),
    pricing: pricing(),
    duel: duels(),
    shots: [false, true].map((candidate) => ({
      candidate,
      starter: matrix({ gear: starter, candidate }).map((row) => row.map((x) => x.count)),
      ranges: [10, 40, 80].map((distance) => ({
        distance,
        ...survey(weapons, { distance, candidate }),
        ...counters(distance, candidate),
      })),
      groups: byGroup.map((group) => ({
        group,
        ...survey(
          weapons.filter((w) => w.group === group),
          { candidate },
        ),
      })),
    })),
    supply: supply(),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(overview(), null, 2))
