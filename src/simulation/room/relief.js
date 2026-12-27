import { gearId, parts } from '../../kitCatalog.js'
import { loadWeapons } from '../weaponSlots.js'
import { initAmmo, refreshAmmo } from '../ammo.js'

export function needsRelief(profile, gear, bag, secured) {
  const { weapon, secondary, sidearm } = gear
  if (weapon || secondary || sidearm || !(profile.credits < parts[gearId('sidearm', 1)].value)) return false
  const gun = (id) => ['weapon', 'sidearm'].includes(parts[id]?.k)
  return !profile.stash.some(gun) && !bag.some(gun) && !secured.some(gun)
}

// Issue after embark. The loan never gets an inventory UID or a stash entry.
export function issueRelief(profile, p) {
  if (!needsRelief(profile, p.gear, p.bag, p.secured)) return
  p.relief = true
  p.gear.sidearm = 1
  Object.assign(p, loadWeapons(p.gear))
  initAmmo(p, 0)
  p.rounds[p.magAmmo.sidearm] = p.magSize * 2
  refreshAmmo(p)
}

export function reclaimRelief(p) {
  if (!p.relief) return
  p.gear.sidearm = 0
  delete p.relief
}

// A player who picked up a long gun no longer needs the extra reaction time.
export const reliefDelay = (p) => (p.relief && !p.gear.weapon && !p.gear.secondary ? 0.65 : 0)
