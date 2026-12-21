import { ammunition } from '../../content/ammunition.js'
import { openAmmo, refreshAmmo } from '../ammo.js'
import { moveGear } from './raidGear.js'
import { requestAction } from './contest.js'
import { visit, desks } from '../../outpost.js'
import { currentMap } from '../../content/maps/index.js'
import { personal, transfer, arrange, container, metadata, remove } from '../../cargo.js'
import { equipLoot } from '../../kit.js'
import { loadoutSlots, baseSlot, accessorySlots } from '../../kitCatalog.js'
import { childrenOf, markCarried, packedGear } from '../../equipmentCopies.js'
import { floorAt } from '../geometry.js'
import { inReach } from '../interaction.js'
import { useEntryPass, openContainer, takeLoot } from '../loot.js'
import { saveRun } from '../../application/expedition.js'
import { dialPhase, dialAligned, DIAL_COLUMNS, DIAL_ROWS } from '../calibration.js'
import { stream } from '../../dispatch.js'
import { TICK_HZ } from '../timing.js'

// A mod can leave on somebody else's weapon and later return on another
// gun. Its deployment status belongs to the seat, not the shared container.
function packedCopies(p) {
  return [...p.layout.bag, ...p.layout.secured].flatMap(pos => [pos, ...childrenOf(pos)])
}
export function deployedCopies(p) {
  return new Set([...Object.values(p.gearUids), ...packedCopies(p).map(it => it.uid)].filter(Boolean))
}
function reconcileCopies({ p, deployed }) {
  if (!deployed) return
  for (const it of packedCopies(p)) {
    if (!it.uid) continue
    if (deployed.has(it.uid)) it.brought = true
    else delete it.brought
  }
  for (const [key, uid] of Object.entries(p.gearUids)) {
    if (uid) (p.gearFound ??= {})[key] = !deployed.has(uid)
  }
}

// Copy only what the defeated account lost. Bound items keep their binding
// and wear, but "brought" and user locks refer to the prior owner only.
export function fallenPack(p, solids) {
  const contents = [...p.bag]
  // A patrol has no inventory screen, so give its rolled items real grid
  // coordinates once. Never repack a player's hand-arranged belongings.
  const owner = { ...p, layout: { bag: p.layout.bag } }
  const grids = personal(owner, (p.capacity ?? 12) / 4).slice(0, 3)
  if (p.bot) arrange(grids)
  const origin = [...owner.layout.bag]
  const places = contents.map((_, i) => {
    const { zone, x, y, rot } = origin[i] ?? {}
    return grids.some(d => d.zone === zone) ? { zone, x, y, rot: !!rot } : null
  })
  for (const slot of loadoutSlots) {
    if (!p.gear[slot] || accessorySlots.includes(baseSlot(slot))) continue
    const copy = packedGear(p, slot)
    contents.push(copy.id)
    origin.push(copy)
    places.push({ slot })
  }
  if (!contents.length) return null
  const box = {
    x: p.x,
    z: p.z,
    base: floorAt(p, solids),
    dynamic: true,
    name: '干员背包',
    fallen: Object.fromEntries(grids.map(({ zone, cols, rows, sections }) =>
      [zone, { cols, rows, ...(sections && { sections }) }])),
    contents,
    opened: false,
    revision: 0,
    revealed: 0,
    scan: 0,
  }
  arrange([container(box)])
  box.layout.contents.forEach((at, i) => {
    Object.assign(at, metadata(origin[i]), { source: 'raid', locked: false })
    if (places[i]) at.lootAt = places[i]
    markCarried(at, false)
  })
  return box
}

function useSupply(p, key, i, tick) {
  const id = p[key][i]
  if (!id || p.layout[key][i]?.locked) return false
  if (id === 'plate') {
    if (p.armor >= p.maxArmor) return false
    p.armor = Math.min(p.maxArmor, p.armor + 35)
  } else if (ammunition[id]) {
    if (!openAmmo(p, id)) return false
  } else if (id === 'aid' || id === 'kit') {
    if (p.hp >= p.maxHp || p.heal || p.reload || p.switching) return false
    const count = id === 'kit' ? 3 : 1
    p.meds += count
    if (requestAction(p, { type: 'heal' }, tick) !== 'ok') {
      p.meds -= count
      return false
    }
  } else return false
  remove(personal(p)[key === 'bag' ? 0 : 3], i)
  return true
}

function newDial(id, startTick) {
  // Decorative glyphs must never reveal or consume the room's loot seed.
  let visualSeed = startTick
  for (const ch of id) visualSeed = Math.imul(visualSeed, 31) + ch.charCodeAt(0)
  const rng = stream(visualSeed)
  const glyphs = '24379QCLHTVY'
  const symbols = Array.from({ length: DIAL_COLUMNS }, () =>
    Array.from({ length: DIAL_ROWS }, () => glyphs[Math.floor(rng() * glyphs.length)]).join(''),
  )
  return { id, startTick, locks: 0, symbols }
}

function calibrate(seat, msg, solids, tick) {
  const box = seat.focus
  if (box?.id !== msg.box || !inReach(seat.p, box, solids)) return 'out-of-range'
  const dial = box.calibration
  if (!dial || msg.index !== dial.locks) return 'stale'
  if (tick < seat.nextCalibration) return 'denied'
  if (!dialAligned(dialPhase(dial, dial.locks, tick))) {
    seat.nextCalibration = tick + Math.ceil(TICK_HZ / 4)
    return 'miss'
  }
  if (++dial.locks === DIAL_COLUMNS) {
    box.calibration = null
    box.unlocked = true
    openContainer(box)
  }
  return 'ok'
}

function inspect(seat, box, solids, tick) {
  const { p } = seat
  if (!inReach(p, box, solids)) return 'out-of-range'
  if (!box.opened && box.name === '保险箱' && !box.unlocked) {
    box.calibration ??= newDial(box.id, tick)
    seat.focus = box
    return 'ok'
  }
  if (!box.opened && box.name === '机密箱') {
    if (!useEntryPass(p)) return 'locked'
    seat.inventory++
    saveRun(seat.profile, p)
  }
  openContainer(box)
  seat.focus = box
  return 'ok'
}

// Everyone still present when a shared dial completes can inspect it, but
// no search, loot or contract credit is granted for simply starting a dial.
const inspectionSites = new Map(desks.map((i, site) => [currentMap.containers[i].id, site]))
export function registerSearch(seat, searching) {
  const { focus: box, p } = seat
  if (!box || box.calibration || box.loose) return
  const site = inspectionSites.get(box.id)
  if (site !== undefined && !box.dynamic) visit(seat.profile, p, site, box)
  if (box.contents.length && !seat.searched.has(box.id)) {
    seat.searched.add(box.id)
    p.searches++
    if (box.shipment) p.shipments++
  }
  searching.add(box)
}

// These commands run on one room owner. No await between checking versions,
// reserving grid space and removing the source item.
export function interact(seat, msg, boxes, solids, tick, stageDrop) {
  const { p } = seat
  let changed = false
  switch (msg.type) {
    case 'open':
      return inspect(seat, boxes.get(msg.box), solids, tick)
    case 'calibrate':
      return calibrate(seat, msg, solids, tick)
    case 'close':
      seat.focus = null
      return 'ok'
    case 'take': {
      const box = seat.focus
      if (box?.id !== msg.box || !inReach(p, box, solids)) return 'out-of-range'
      if (box.calibration) return 'locked'
      if (msg.to && msg.inventory !== seat.inventory) return 'stale'
      const code = takeLoot(p, box, msg.index, msg.revision, msg.to ? msg : undefined)
      if (code !== 'ok') return code
      changed = true
      break
    }
    case 'swap':
    case 'gear': {
      const code = moveGear(seat, msg, solids, stageDrop)
      if (code !== 'ok') return code
      changed = true
      break
    }
    case 'repack': {
      if (msg.inventory !== seat.inventory) return 'stale'
      const grids = personal(p, p.capacity / 4)
      const from = grids.find((d) => d.zone === msg.from)
      const to = grids.find((d) => d.zone === msg.to)
      const { index, x, y, rot } = msg
      // Rig, pocket and pack share the same item array. Check the actual
      // source compartment before using the index, including for rotations.
      if (!from || !to || p.layout[from.key][index]?.zone !== msg.from) return 'stale'
      changed = transfer(from, index, to, { x, y, rot })
      break
    }
    case 'equip':
    case 'use':
    case 'secure':
    case 'restore': {
      if (msg.inventory !== seat.inventory) return 'stale'
      const [rig, pocket, pack, safe] = personal(p, p.capacity / 4)
      if (msg.type === 'equip') changed = !equipLoot(p, msg.index, msg.gun)
      else if (msg.type === 'use') changed = useSupply(p, msg.key, msg.index, tick)
      else if (msg.type === 'secure') changed = transfer(rig, msg.index, safe)
      else changed = [rig, pocket, pack].some((target) => transfer(safe, msg.index, target))
      break
    }
  }
  if (!changed) return 'denied'
  if (msg.box) reconcileCopies(seat)
  refreshAmmo(p)
  seat.inventory++
  saveRun(seat.profile, p)
  return 'ok'
}
