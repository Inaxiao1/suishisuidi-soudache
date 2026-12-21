import { ammoFor } from '../../content/ammunition.js'
import { loadProfile } from '../../application/profile.js'
import { catalog } from '../../cargo.js'
import { stream } from '../../dispatch.js'
import { ensureCopies } from '../../equipmentCopies.js'
import { syncRack } from '../../kit.js'
import { compatible } from '../../kitCatalog.js'

// Modest, physical field kits. Rare items must be found in the same shared
// containers as everyone else's. IDs are fresh even when a seed repeats.
export function raiderProfile(seed, number) {
  const random = stream(seed ^ Math.imul(number, 0x4fac3719))
  const profile = loadProfile().profile
  const gear = profile.gear
  const pool = [1, 2, 5, 6, 7, 13, 17]
  gear.weapon = pool[Math.floor(random() * pool.length)]
  gear.sidearm = random() < 0.4 ? 1 : 0
  gear.helmet = random() < 0.68 ? 1 : 0
  gear.vest = random() < 0.42 ? 2 : 1
  gear.pack = random() < 0.25 ? 2 : 1
  gear.rig = 1
  for (const slot of ['optic', 'frontGrip', 'mag']) {
    if (random() < 0.36 && compatible(gear.weapon, slot, 1)) gear[slot] = 1
  }
  profile.gearUids = {}
  const ammo = ammoFor(gear)[0]
  profile.prepared = random() < 0.5 ? [ammo, 'aid'] : [ammo, ammo, 'aid']
  profile.layout.prepared = profile.prepared.map(() => ({ source: 'kit', bound: true }))
  catalog(profile)
  ensureCopies(profile)
  syncRack(profile)
  return profile
}
