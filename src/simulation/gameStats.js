import { fireResponse } from '../content/fireResponse.js'
import { automaticSidearms, gameBases, sidearmBases, itemBonuses, moduleBonuses, curves, maxGameRange } from '../content/gameBalance.js'
import { asWeapon, accessorySlots, compatible, tierOf, magSize, groupForPrimary } from '../kitCatalog.js'
const cache = new Map()
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const rounded = (n) => Math.round(n * 1000) / 1000
export { maxGameRange }
// Cache by catalog identity, not by object: a player can change their draft
// in place. Results are never written into a save file or supplied by clients.
export function gameStats(gear, active = false, slot = 0) {
  if (slot === 3) gear = asWeapon(gear, 'secondary')
  const pistol = slot === 2 && sidearmBases[tierOf(gear, 'sidearm')]
  const tier = tierOf(gear, 'weapon') || 1
  let key = pistol ? 'p' + gear.sidearm : String(tier) + ':'
  if (!pistol) {
    for (const k of accessorySlots) key += String.fromCharCode(48 + tierOf(gear, k))
    key += active ? '!' : '-'
  }
  const known = cache.get(key)
  if (known) return known
  const automatic = pistol ? automaticSidearms.includes(gear.sidearm) : null
  if (pistol) gear = {} // No primary attachments or powered devices.
  const base = pistol || gameBases[tier]
  const a = { ...base }
  function add(mod) {
    for (const [field, n] of Object.entries(mod)) {
      if (field === 'control') {
        a.vertical += n * 0.5
        a.horizontal += n * 0.5
      } else a[field] += n
    }
  }
  for (const k of accessorySlots) {
    const n = tierOf(gear, k)
    if (n && compatible(tier, k, n)) add(itemBonuses[k][n - 1])
  }
  const hasModule = !!(gear?.device && compatible(tier, 'device', gear.device))
  if (active && hasModule) add(moduleBonuses[gear.device - 1])
  const group = pistol ? 1 : groupForPrimary(tier)
  const [mid, far, second, third, last] = curves[group]
  const range = clamp(a.range, 4, 99)
  const falloff = Object.freeze(
    [
      { to: range, factor: 1 },
      { to: Math.min(110, range + mid), factor: second },
      { to: Math.min(117, range + far), factor: third },
      { to: maxGameRange, factor: last },
    ].map(Object.freeze),
  )
  const control = Math.round((a.vertical + a.horizontal) * 0.5)
  const handling = clamp(a.handling, 10, 110),
    stability = clamp(a.stability, 10, 112)
  const hip = Math.max(8, a.hip)
  const factor = 2 ** ((50 - stability) / 48)
  const sway = rounded(0.18 * factor)
  const regions = Object.freeze({
    head: Math.round(a.damage * 1.56),
    body: a.damage,
    limb: Math.round(a.damage * 0.68),
  })
  // Half angle in degrees, shared with the HUD and fitting comparison.
  const spread = rounded(fireResponse.spread.idle * 2 ** ((50 - hip) / 37))
  const stats = Object.freeze({
    ...a,
    capacity: tierOf(gear, 'weapon') ? magSize(gear) : base.capacity,
    range,
    falloff,
    regions,
    control,
    handling,
    stability,
    hip,
    hasModule,
    mode: (automatic ?? [0, 1, 5].includes(group)) ? '全自动' : '单发',
    kickV: rounded(2 ** ((50 - a.vertical) / 43)),
    kickH: rounded(2 ** ((50 - a.horizontal) / 43)),
    adsMs: Math.round(202 * 2 ** ((50 - handling) / 67)),
    sprintMs: Math.round(60 * 2 ** ((50 - handling) / 47)),
    walkSpeed: rounded(2.38 * 2 ** ((handling - 50) / 116)),
    sway,
    holdSway: rounded(sway * 0.22),
    holdSeconds: rounded(6 / factor),
    holdControl: rounded(clamp(0.8 - (stability - 50) * 0.004, 0.5, 0.96)),
    flinch: rounded(factor),
    movingSway: rounded(1.45 * factor),
    shake: rounded(factor),
    spread,
    movingSpread: rounded(spread * fireResponse.spread.moving),
    maxSpread: rounded(spread * fireResponse.spread.maximum),
  })
  if (cache.size >= 512) cache.delete(cache.keys().next().value)
  cache.set(key, stats)
  return stats
}
export const damageFactor = (stats, distance) => stats.falloff.find((row) => row.to >= distance)?.factor ?? 0
export function gameDamage(stats, distance, zone = 'body') {
  return Math.round(stats.regions[zone] * damageFactor(stats, distance))
}
export const canRepeat = (p) => p.slot === 1 || gameStats(p.gear, p.moduleOn, p.slot).mode === '全自动'
