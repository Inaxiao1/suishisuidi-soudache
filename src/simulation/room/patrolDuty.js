import { ammoFor, ammunition } from '../../content/ammunition.js'
import { roll } from '../../cargo.js'
import { blocks } from '../../content/maps/spillway.js'
import { stream } from '../../dispatch.js'
import { armorBonus, compatible, magSize, parts } from '../../kitCatalog.js'

// Skill changes how a guard observes, moves, shoots and reacts. Protection
// comes exclusively from the physical helmet and vest, including wear.
const duties = [
  { watch: 18, chase: 29, hear: 9, reaction: 0.87, pace: 1.29, error: 1.25, pause: 1.26, burst: 0 },
  { watch: 23, chase: 34, hear: 12, reaction: 0.68, pace: 1.44, error: 1, pause: 1.06, burst: 0.08 },
  { watch: 26, chase: 37, hear: 14, reaction: 0.56, pace: 1.53, error: 0.89, pause: 0.95, burst: 0.17 },
  { watch: 29, chase: 40, hear: 15, reaction: 0.49, pace: 1.61, error: 0.77, pause: 0.85, burst: 0.28 },
]
const weapons = [[1, 5, 17], [1, 2, 5, 6], [2, 3, 7, 13], [3, 4, 8, 22]]
const valuable = new Set(['01', '03', '05', '21', '31', '61', '72', '74', '76'])
function rankAt(points, escort, random) {
  if (escort) return 2
  const [x, z, y = 0] = points[0]
  if (Math.abs(x) < 45 && z >= -136 && z < -90) return 3
  const block = blocks.find(([a, b, w, d]) => Math.abs(a - x) <= w / 2 && Math.abs(b - z) <= d / 2)
  if (block && valuable.has(block[4])) return 2
  if (points.some(([, , floor]) => floor >= 4) || y < 0) return random() < 0.35 ? 2 : 1
  // Leave the starting yard lightly guarded. Outer posts vary each raid.
  if (Math.hypot(x, z) < 15) return 0
  return random() < 0.56 ? 0 : 1
}

export function patrolDuty(points, escort, seed) {
  const random = stream(Math.imul(seed, 0x7feb352d))
  const pick = pool => pool[Math.floor(random() * pool.length)]
  const rank = rankAt(points, escort, random)
  const weapon = pick(weapons[rank])
  const gear = { weapon }
  if (rank > 0) {
    gear.vest = rank + Number(random() < (rank === 3 ? 0.72 : 0.38))
    gear.helmet = rank === 1 && random() < 0.42 ? 0 : rank + Number(random() < 0.22)
    gear.rig = rank === 3 ? 2 : 1
    if (rank >= 2) gear.pack = rank - 1
  }
  const mod = pick(['mag', 'optic'])
  for (const slot of rank >= 2 ? ['optic', 'mag', pick(['frontGrip', 'muzzle'])] : [mod]) {
    if (compatible(weapon, slot, 1)) gear[slot] = 1
  }
  const bag = roll('巡逻背包', random)
    .filter(id => !parts[id] && (rank || !['chronos', 'drive', 'pass', 'kit'].includes(id)))
    .slice(0, rank + 1)
  if (rank >= 2) bag.push(pick(['aid', 'ammo', 'plate']))
  if (rank === 3) bag.push(pick(['kit', 'watch', 'relay', 'pass', 'drive']))
  if (!bag.length) bag.push(pick(['aid', 'ammo']))
  const ammoLevel = Math.max(1, rank)
  const supply = ammoFor(gear)[ammoLevel - 1]
  for (let i = 0; i < bag.length; i++) if (ammunition[bag[i]]) bag[i] = supply
  const capacity = magSize(gear)
  const armor = armorBonus(gear)
  return {
    rank, duty: duties[rank], gear, bag, condition: {}, maxArmor: armor, armor,
    ammoLevel, ammo: capacity, magSize: capacity, reserve: capacity * (rank < 2 ? 2 : 3),
    reload: 0, heal: 0, burst: 0, shotsFired: 0,
  }
}
