import { ammoFor } from '../content/ammunition.js'
import { ammoSlot, creditRounds, refreshAmmo } from './ammo.js'
import { magSize, asWeapon } from '../kitCatalog.js'
import { sidearmBases } from '../content/gameBalance.js'

// Stable wire slots. Melee leaves the primary magazine in the active bank.
export const slotKeys = Object.freeze(['Digit1', 'Digit2', 'Digit3', 'Digit4'])
export const longGun = (slot) => (slot === 3 ? 'secondary' : 'weapon')
export const heldTier = (gear, slot) => (slot === 2 ? gear?.sidearm : gear?.[longGun(slot)])
export const equipped = (gear, slot) => slot === 1 || ([0, 2, 3].includes(slot) && !!heldTier(gear, slot))
export const activeGear = (p) => asWeapon(p.gear, longGun(p.slot))
export const usingRifle = (p) => (!p.slot || p.slot === 3) && !!p.gear?.[longGun(p.slot)]
const capacity = (gear, slot) =>
  slot === 2 ? (sidearmBases[gear.sidearm]?.capacity ?? 0) : magSize(asWeapon(gear, longGun(slot)))
// ammo is the held magazine. The inactive bank of the held weapon parks
// the primary magazine until we return to slot 0 or melee.
function bank(active, slot) {
  if (slot === (active === 1 ? 0 : active)) return 'ammo'
  const key = slot || active
  return key === 3 ? 'secondaryAmmo' : 'otherAmmo'
}

export function loadedRounds(p, slot) {
  const index = slot === 'secondary' ? 3 : slot === 'sidearm' ? 2 : 0
  return p[bank(p.slot, index)] ?? 0
}

export function cycleKey(p, direction) {
  const step = direction < 0 ? -1 : 1
  for (let i = 1; i < slotKeys.length; i++) {
    const index = (p.slot + step * i + slotKeys.length) % slotKeys.length
    if (equipped(p.gear, index)) return slotKeys[index]
  }
}

// Exchanging the two equipped long guns moves their loaded rounds too.
export function swapLongGuns(p) {
  const first = bank(p.slot, 0), second = bank(p.slot, 3)
  const rounds = p[first]
  p[first] = p[second]
  p[second] = rounds
  const prior = p.magAmmo.weapon
  p.magAmmo.weapon = p.magAmmo.secondary
  p.magAmmo.secondary = prior
}

export function loadWeapons(gear) {
  const slot = gear.weapon ? 0 : gear.secondary ? 3 : gear.sidearm ? 2 : 1
  const state = { slot, switchTarget: slot, magSize: capacity(gear, slot) }
  for (const index of [0, 2, 3]) state[bank(slot, index)] = capacity(gear, index)
  return state
}

export function resizeMagazine(p, gear, pistol, secondary = false) {
  const slot = pistol ? 2 : secondary ? 3 : 0
  const key = bank(p.slot ?? 0, slot)
  const size = capacity(gear, slot)
  if (key === 'ammo') p.magSize = size
  const rounds = p[key] ?? 0
  const name = ammoSlot(slot)
  const ids = ammoFor(gear, name)
  const loaded = p.magAmmo[name]
  // Replacing a gun of another caliber unloads into the old reserve.
  p[key] = ids?.includes(loaded) ? Math.min(rounds, size) : 0
  creditRounds(p, loaded, rounds - p[key])
  p.magAmmo[name] = p[key] ? loaded : ids?.[0]
}

export function startSwitch(p, slot) {
  if (!equipped(p.gear, slot) || p.slot === slot || p.heal || p.switching) return false
  p.switchTarget = slot
  p.switching = 1
  p.reload = p.swing = p.fireBuffer = 0
  p.wait = Math.max(p.wait || 0, 0.26)
  return true
}

export function advanceSwitch(p, dt) {
  if (!p.switching) return
  const before = p.switching
  p.switching = Math.max(0, before - dt / 0.34)
  if (before <= 0.5 || p.switching > 0.5) return
  selectSlot(p, p.switchTarget)
}

// Inventory removal can also change the held bank, without playing a
// switch to a gun that has already left the loadout.
export function selectSlot(p, slot) {
  if (!equipped(p.gear, slot)) return
  p.switchTarget = slot
  for (const index of [p.slot, slot]) {
    if (index !== 2 && index !== 3) continue
    const key = bank(index, 0)
    const rounds = p.ammo
    p.ammo = p[key] ?? 0
    p[key] = rounds
  }
  p.magSize = capacity(p.gear, slot)
  if (slot === 3 || p.slot === 3) {
    p.moduleOn = false
    p.alternateView = false
  }
  p.slot = slot
  refreshAmmo(p)
}
