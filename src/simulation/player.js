import { skinSelection } from '../content/weaponSkins.js'
import { initAmmo } from './ammo.js'
import { loadWeapons } from './weaponSlots.js'
import { characterOf } from '../content/characters.js'
import { gearOf, armorBonus, itemForDesign } from '../kitCatalog.js'
import { rackOf, selected } from '../armory.js'
import { lookOf } from '../livery.js'
import { actionState } from '../action.js'
import { personal, arrange } from '../cargo.js'
import { markCarried } from '../equipmentCopies.js'
import { RAID_SECONDS } from './timing.js'
import { entries } from '../basin.js'
export function newPlayer(profile, spawn = entries[0]) {
  const character = characterOf(profile)
  const [bag, armor, heals, ammo] = profile.levels
  const gear = gearOf(profile),
    condition = { ...profile.condition }
  if (!profile.gear) gear.weapon = itemForDesign(selected(profile)).t
  const protection = 15 * armor + armorBonus(gear, condition)
  const p = {
    characterId: character.id,
    x: spawn.x,
    z: spawn.z,
    y: spawn.y ?? 0,
    yaw: spawn.yaw ?? 0,
    pitch: 0.062,
    vx: 0,
    vz: 0,
    vy: 0,
    height: character.height,
    ground: true,
    traversal: null,
    hp: character.maxHp,
    maxHp: character.maxHp,
    gear,
    gearUids: { ...profile.gearUids },
    condition,
    armorBase: 15 * armor,
    armor: protection,
    maxArmor: protection,
    meds: 2 + heals,
    ...loadWeapons(gear),
    stamina: character.maxStamina,
    maxStamina: character.maxStamina,
    bag: [...profile.prepared],
    capacity: 12 + bag * 4,
    ...(profile.carrierLayout ? { carrierLayout: profile.carrierLayout } : {}),
    secured: [...(profile.secured ?? [])],
    layout: {
      bag: profile.prepared.map((_, i) => ({ source: 'legacy', ...profile.layout?.prepared?.[i] })),
      secured: (profile.secured ?? []).map((_, i) => ({ source: 'legacy', ...profile.layout?.secured?.[i] })),
    },
    get safe() {
      return this.secured[0] ?? null
    },
    set safe(id) {
      this.secured = id ? [id] : []
      this.layout.secured = []
    },
    ...lookOf(profile),
    ...skinSelection(profile),
    ...(profile.career?.copySkins && !profile.wornSkins ? { copySkins: { ...profile.career.copySkins } } : {}),
    collection: rackOf(profile),
    searches: 0,
    shipments: 0,
    departed: null,
    kills: 0,
    clock: RAID_SECONDS,
    escape: 0,
    aim: 0,
    sprint: 0,
    strafe: 0,
    land: 0,
    landV: 0,
    glide: 0,
    eliminated: false,
    precise: false,
    bob: 0,
    phase: 0,
    swayX: 0,
    swayY: 0,
    ...actionState(gear),
    moduleOn:false,
    swing: 0,
    heal: 0,
    switching: 0,
    reload: 0,
    wait: 0,
    pain: 0,
    crouch: 0,
    slide: 0,

    roll: 0,
    hit: 0,
  }
  arrange(personal(p, 3 + bag))
  for (const pos of [...p.layout.bag, ...p.layout.secured]) markCarried(pos, true)
  initAmmo(p, ammo * 30)
  return p
}
