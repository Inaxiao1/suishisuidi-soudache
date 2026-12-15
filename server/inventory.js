import { personal, transfer, arrange, container, metadata, remove } from '../src/cargo.js'
import { equipLoot } from '../src/kit.js'
import { kitSlots, accessorySlots } from '../src/kitCatalog.js'
import { markCarried, packedGear } from '../src/equipmentCopies.js'
import { floorAt } from '../src/simulation/geometry.js'
import { inReach } from '../src/simulation/interaction.js'
import { useEntryPass, openContainer, takeLoot } from '../src/simulation/loot.js'
import { saveRun } from '../src/application/expedition.js'
import { dialPhase, dialAligned, DIAL_COLUMNS, DIAL_ROWS } from '../src/simulation/calibration.js'
import { stream } from '../src/dispatch.js'
import { TICK_HZ } from '../src/simulation/timing.js'

// Copy only what the defeated account lost. Bound items keep their binding
// and wear, but "brought" and user locks refer to the prior owner only.
export function fallenPack(p, solids) {
  const contents = [...p.bag]
  const origin = p.bag.map((_, i) => p.layout.bag[i])
  for (const slot of kitSlots) {
    if (!p.gear[slot] || accessorySlots.includes(slot)) continue
    const copy = packedGear(p, slot)
    contents.push(copy.id)
    origin.push(copy)
  }
  if (!contents.length) return null
  const box = {
    x: p.x,
    z: p.z,
    base: floorAt(p, solids),
    dynamic: true,
    name: '干员背包',
    contents,
    opened: false,
    revision: 0,
    revealed: 0,
    scan: 0,
  }
  arrange([container(box)])
  box.layout.contents.forEach((at, i) => {
    Object.assign(at, metadata(origin[i]), { source: 'raid', locked: false })
    markCarried(at, false)
  })
  return box
}

function useSupply(p, key, i) {
  const id = p[key][i]
  if (!id || p.layout[key][i]?.locked) return false
  if (id === 'plate') {
    if (p.armor >= p.maxArmor) return false
    p.armor = Math.min(p.maxArmor, p.armor + 35)
  } else if (id === 'ammo') p.reserve += 30
  else if (id === 'aid' || id === 'kit') p.meds += id === 'kit' ? 3 : 1
  else return false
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
export function registerSearch(seat, searching) {
  const { focus: box, p } = seat
  if (!box || box.calibration) return
  if (box.contents.length && !seat.searched.has(box.id)) {
    seat.searched.add(box.id)
    p.searches++
    if (box.shipment) p.shipments++
  }
  searching.add(box)
}

// These commands run on one room owner. No await between checking versions,
// reserving grid space and removing the source item.
export function interact(seat, msg, boxes, solids, tick) {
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
      const code = takeLoot(p, box, msg.index, msg.revision)
      if (code !== 'ok') return code
      changed = true
      break
    }
    case 'equip':
    case 'use':
    case 'secure':
    case 'restore': {
      if (msg.inventory !== seat.inventory) return 'stale'
      const [rig, pocket, pack, safe] = personal(p, p.capacity / 4)
      if (msg.type === 'equip') changed = !equipLoot(p, msg.index)
      else if (msg.type === 'use') changed = useSupply(p, msg.key, msg.index)
      else if (msg.type === 'secure') changed = transfer(rig, msg.index, safe)
      else changed = [rig, pocket, pack].some((target) => transfer(safe, msg.index, target))
      break
    }
  }
  if (!changed) return 'denied'
  seat.inventory++
  saveRun(seat.profile, p)
  return 'ok'
}
