import { arrange, container, insert, metadata, packs, personal, size, storeLoot } from '../../cargo.js'
import { identify, packedGear } from '../../equipmentCopies.js'
import { syncRack } from '../../kit.js'
import {
  accessorySlots, armorBonus, baseSlot, compatible, integrity, isGun, parts, socket, wearSlots,
} from '../../kitCatalog.js'
import { inReach } from '../interaction.js'
import { equipped, resizeMagazine, selectSlot, swapLongGuns } from '../weaponSlots.js'

// Resolve both ends against one snapshot before changing either. A loose gun
// owns its children; the same gun on a character projects into gear slots.
function equippedEnd(p, { slot, part }, touched) {
  if (part && (!isGun(slot) || !p.gear[slot])) return
  const key = part ? socket(slot, part) : slot
  const item = p.gear[key] ? packedGear(p, key, true) : null
  function write(k, copy) {
    p.gear[k] = copy ? parts[copy.id].t : 0
    delete p.gearUids[k]
    delete p.gearFound[k]
    delete p.condition[k]
    if (!copy) return
    p.gearUids[k] = identify(copy.id, copy).uid
    p.gearFound[k] = !copy.brought
    if (wearSlots.includes(k)) p.condition[k] = integrity(copy.condition)
  }
  return {
    item,
    accepts(copy) {
      if (!copy) return true
      const kind = parts[copy.id]
      return kind?.k === baseSlot(key) && (!part || compatible(p.gear[slot], part, kind.t))
    },
    put(copy) {
      touched.add(key)
      write(key, copy)
      if (isGun(key)) for (const child of accessorySlots) write(socket(key, child), copy?.attached?.[child])
    },
  }
}

function gridEnd(owner, { key, index, part }) {
  const ids = owner[key], layout = owner.layout?.[key]
  const pos = layout?.[index], id = ids?.[index]
  if (!pos || pos.locked || !id) return
  if (part) {
    const parent = parts[id]
    if (parent?.k !== 'weapon') return
    const item = pos.attached?.[part]
    if (item?.locked) return
    return {
      item,
      accepts(copy) {
        const kind = parts[copy?.id]
        return !copy || (kind?.k === part && compatible(parent.t, part, kind.t))
      },
      put(copy) {
        if (copy) (pos.attached ??= {})[part] = { id: copy.id, ...metadata(copy) }
        else if (pos.attached) {
          delete pos.attached[part]
          if (!Object.keys(pos.attached).length) delete pos.attached
        }
      },
    }
  }
  return {
    item: { id, ...metadata(pos, 'raid') },
    accepts: () => true,
    put(copy) {
      if (copy) {
        ids[index] = copy.id
        layout[index] = { x: pos.x, y: pos.y, rot: !!pos.rot, zone: pos.zone, ...metadata(copy) }
        // Keep compatible replacements in the same visible place. A larger
        // return or a different equipment type goes into the loose items row.
        const at = pos.lootAt
        if (at && (at.slot ? baseSlot(at.slot) === parts[copy.id]?.k :
          size(copy.id, at.rot).every((n, axis) => n <= size(id, at.rot)[axis])))
          layout[index].lootAt = at
      } else {
        ids.splice(index, 1)
        layout.splice(index, 1)
        if (key === 'contents') owner.revealed--
      }
    },
  }
}

function refresh(p, touched, previous) {
  if (!touched.size) return
  if (wearSlots.some(k => touched.has(k))) {
    // A hit already consumed protection and reduced the gear's condition.
    // Trading equipment only changes the contribution of the replaced piece.
    const before = armorBonus(previous.gear, previous.condition)
    const after = armorBonus(p.gear, p.condition)
    p.maxArmor = p.armorBase + after
    p.armor = Math.max(0, Math.min(p.maxArmor, p.armor + after - before))
  }
  if (touched.has('weapon') && touched.has('secondary')) swapLongGuns(p)
  for (const slot of ['weapon', 'secondary', 'sidearm']) {
    if (touched.has(slot) || (isGun(slot) && touched.has(socket(slot, 'mag'))))
      resizeMagazine(p, p.gear, slot === 'sidearm', slot === 'secondary')
    if (isGun(slot) && (touched.has(slot) || touched.has(socket(slot, 'device')))) p.moduleOn = false
  }
  if (!equipped(p.gear, p.slot)) selectSlot(p, [0, 3, 2, 1].find(s => equipped(p.gear, s)))
  syncRack(p)
}

function endpoints(msg) {
  if (msg.type === 'swap') return [msg.src, msg.dst]
  const src = { key: msg.from, slot: msg.slot, index: msg.index, part: msg.part }
  return [src, msg.target ? { key: 'equipped', slot: msg.target } : { key: 'empty' }]
}

const shared = end => end.key === 'contents'
const worn = end => end.key === 'equipped'
const parent = end => worn(end) ? end.slot : end.index
const changes = [
  'bag', 'secured', 'layout', 'gear', 'gearUids', 'gearFound', 'condition', 'collection',
  'armor', 'maxArmor', 'slot', 'switchTarget', 'ammo', 'magSize', 'otherAmmo',
  'secondaryAmmo', 'reserve', 'rounds', 'magAmmo', 'ammoLevel', 'alternateView', 'moduleOn',
]

export function moveGear(seat, msg, solids, stageDrop) {
  const { p } = seat
  if (msg.inventory !== seat.inventory) return 'stale'
  const [src, dst] = endpoints(msg)
  if (p.relief && [src, dst].some(end => worn(end) && end.slot === 'sidearm')) return 'denied'
  const world = shared(src) || shared(dst)
  if (shared(src) && shared(dst)) return 'denied'
  if (src.key === dst.key && parent(src) === parent(dst)) return 'denied'
  if (dst.key === 'ground' && (shared(src) || !stageDrop)) return 'denied'
  if (dst.key === 'collect' && (!shared(src) || !src.part)) return 'denied'
  if (dst.key === 'empty' && !src.part && !worn(src)) return 'denied'
  if ((worn(src) || worn(dst)) && (p.reload || p.switching || p.heal || p.traversal)) return 'busy'
  const box = world ? seat.focus : null
  if (world) {
    if (box?.id !== msg.box || !inReach(p, box, solids)) return 'out-of-range'
    if (box.revision !== msg.revision) return 'stale'
    if (!box.opened || box.calibration || (shared(src) ? src : dst).index >= box.revealed) return 'hidden'
  }
  const next = {
    ...p, rounds: { ...p.rounds }, magAmmo: { ...p.magAmmo }, gear: { ...p.gear }, gearFound: { ...p.gearFound }, gearUids: { ...p.gearUids },
    condition: { ...p.condition }, bag: [...p.bag], secured: [...p.secured], layout: structuredClone(p.layout),
  }
  const crate = box && { ...box, contents: [...box.contents], layout: structuredClone(box.layout) }
  const touched = new Set()
  const resolve = end => worn(end) ? equippedEnd(next, end, touched) : gridEnd(shared(end) ? crate : next, end)
  const a = resolve(src)
  if (!a?.item) return 'denied'
  const item = identify(a.item.id, a.item)
  const kind = parts[item.id]
  if (dst.key === 'ground' || dst.key === 'collect' || dst.key === 'empty') {
    a.put(null)
    if (dst.key === 'empty') {
      const grid = personal(next, next.capacity / 4).find(d => d.zone === msg.to)
      if (!grid || !insert(grid, item.id, { ...item, x: msg.x, y: msg.y, rot: msg.rot })) return 'full'
    }
    if (dst.key === 'collect' && !storeLoot(next, item.id, item)) return 'full'
  } else {
    // Dropping a loose mod on a weapon targets its corresponding socket.
    const dest = { ...dst }
    const owner = shared(dst) ? crate : next
    if (!dst.part && accessorySlots.includes(kind?.k) &&
        (worn(dst) ? isGun(dst.slot) : parts[owner[dst.key]?.[dst.index]]?.k === 'weapon')) dest.part = kind.k
    const b = resolve(dest)
    if (!b) return 'denied'
    if (!b.accepts(item)) return 'incompatible'
    const old = b.item
    if (old) identify(old.id, old)
    if (!a.accepts(old)) {
      // Different platforms may accept the new part but not the outgoing
      // one. Leave that part loose with its former counterpart, never delete it.
      if (!src.part || !dest.part) return 'incompatible'
      a.put(null)
      if (shared(src)) {
        crate.contents.splice(crate.revealed, 0, old.id)
        crate.layout.contents.splice(crate.revealed++, 0, metadata(old))
      } else if (!storeLoot(next, old.id, old)) return 'full'
    } else a.put(old)
    b.put(item)
  }

  const grids = personal(next, next.capacity / 4)
  if (src.key === 'secured' || dst.key === 'secured') {
    if (!arrange([grids[3]]) && !arrange([grids[3]], true)) return 'full'
  }
  if (src.key === 'bag' || dst.key === 'bag' || touched.has('pack') || touched.has('rig')) {
    const carried = packs(next)
    if (!arrange(carried) && !arrange(carried, true)) return 'full'
  }
  if (crate && !arrange([container(crate)])) return 'full'
  refresh(next, touched, p)
  if (dst.key === 'ground' && !stageDrop(item)) return 'denied'
  if (box) {
    box.contents = crate.contents
    box.layout = crate.layout
    box.revealed = crate.revealed
    box.revision++
  }
  for (const key of changes) p[key] = next[key]
  return 'ok'
}
