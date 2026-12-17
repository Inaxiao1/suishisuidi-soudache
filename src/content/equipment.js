import { freezeTree } from './immutable.js'
// This module is shared by the browser, the offline handbook and Node. No
// scene, wallet or mutable instance state belongs in an equipment definition.
import { extensionSlots } from './attachmentData.js'
import { equipmentData } from './equipmentData.js'

// The slot order is a wire contract for published DL2 and rack codes. Neither
// rearranging the UI nor sorting authoring files may change it.
export const equipmentSlots = Object.freeze([
  'weapon',
  'sidearm',
  'mag',
  'muzzle',
  'support',
  'helmet',
  'vest',
  'rig',
  'pack',
  ...extensionSlots,
])
export const rackKeys = Object.freeze(['primary', 'special', 'sidearm', 'melee'])

export const equipmentSource = freezeTree(equipmentData)

const positive = (n) => Number.isSafeInteger(n) && n > 0
const text = (s) => typeof s === 'string' && s.trim() && !/[<>&"']/.test(s)
function check(ok, reason) {
  if (!ok) throw new TypeError('Equipment catalog: ' + reason)
}

function buildGallery(rows, defaultRack) {
  check(Object.keys(defaultRack).length === rackKeys.length, 'unexpected rack slots')
  const catalog = new Map(),
    codes = new Set(),
    groups = new Set()
  const families = rows.map(({ family, label, slot, slotName, abbr, entries }, group) => {
    check(text(family) && !groups.has(family), 'invalid or duplicate family ' + family)
    check(
      rackKeys.includes(slot) && entries.length && [label, slotName, abbr].every(text),
      'invalid family ' + family,
    )
    groups.add(family)
    const designs = entries.map(({ id, code, name, index, subtitle = name }) => {
      check(Number.isSafeInteger(id) && id >= 0 && !catalog.has(id), 'invalid or duplicate design ID ' + id)
      check(text(code) && !code.includes('/') && !codes.has(code), 'invalid or duplicate design code ' + code)
      check(text(name) && text(subtitle) && Number.isSafeInteger(index) && index >= 0, 'invalid design ' + id)
      const design = { id, code, name, subtitle, title: code + ' ' + subtitle, group, index, family, label, slotName, slot }
      catalog.set(id, design)
      codes.add(code)
      return design
    })
    return { family, label, abbr, slotName, group, slot, entries: designs }
  })
  // Older renderers expect library[id]. New IDs are appended, even when a
  // design is inserted into an earlier family in the visible gallery.
  const library = [...catalog.values()].sort((a, b) => a.id - b.id)
  check(
    library.every((d, i) => d.id === i),
    'design IDs must be dense from zero',
  )
  for (const k of rackKeys) check(catalog.get(defaultRack[k])?.slot === k, 'invalid default rack ' + k)
  return { families, library }
}

export function createEquipmentCatalog(source = equipmentSource) {
  const { slots, grades, defaultRack, families: rows, items, inventoryArt } = structuredClone(source)
  const { families, library } = buildGallery(rows, defaultRack)
  const { icon, tile } = inventoryArt
  check(text(icon) && Number.isSafeInteger(tile) && tile >= 0, 'invalid inventory art')
  check(
    grades.length && grades.every((g) => text(g.label) && /^#[0-9a-f]{6}$/i.test(g.color)),
    'invalid grade table',
  )
  check(Object.keys(slots).length === equipmentSlots.length, 'unknown or missing slot')
  const bySlot = {},
    byDesign = {},
    ids = new Set()
  for (const k of equipmentSlots) {
    const s = slots[k]
    check(
      s && text(s.label) && positive(s.width) && positive(s.height) && Number.isFinite(s.kg) && s.kg > 0,
      'invalid slot ' + k,
    )
    check(['equipment', 'accessory', 'armor', 'storage'].includes(s.category), 'invalid category ' + k)
    if (s.category === 'equipment')
      check(['primary', 'sidearm'].includes(s.designSlot), 'invalid gallery slot ' + k)
    else check(s.designSlot === undefined, 'unexpected gallery slot ' + k)
    bySlot[k] = []
  }
  check(positive(slots.mag.baseCapacity), 'invalid default capacity')

  for (const item of items) {
    const { id, slot: k, tier: t, grade, value, designId } = item
    check(
      typeof id === 'string' &&
        /^[A-Za-z][A-Za-z0-9_]*$/.test(id) &&
        !(id in Object.prototype) &&
        !ids.has(id),
      'invalid or duplicate item ID ' + id,
    )
    ids.add(id)
    check(Object.hasOwn(bySlot, k), 'unknown slot ' + k)
    // DL2 has two decimal places for the first slot and one for each other slot.
    check(positive(t) && t <= (k === 'weapon' ? 99 : 9), 'tier out of DL2 range ' + id)
    check(
      positive(value) && Number.isInteger(grade) && grade >= 0 && grade < grades.length,
      'invalid price or grade ' + id,
    )
    const { width, height, kg, designSlot, category } = slots[k]
    let name = item.name
    if (designSlot) {
      const d = library[designId]
      check(
        Number.isInteger(designId) && d?.slot === designSlot && !byDesign[designId],
        'unknown, duplicate or mismatched design for ' + id,
      )
      name = d.title
    } else check(designId === undefined && text(name), 'invalid item name or design ' + id)
    if (category === 'armor') check(positive(item.protection), 'missing protection ' + id)
    if (k === 'mag') check(positive(item.capacity), 'missing capacity ' + id)
    // The tuple only exists to support inventory views that still use the old ABI.
    const spec = [name, value, width * height, grade, icon, tile, width, height, kg]
    const part = { ...item, k, t, name, width, height, kg, icon, tile, category, spec }
    bySlot[k].push(part)
    if (designSlot) byDesign[designId] = part
  }
  for (const k of equipmentSlots) {
    const list = bySlot[k]
    list.sort((a, b) => a.t - b.t)
    check(list.length && list.every((p, i) => p.t === i + 1), 'missing or duplicate tier in ' + k)
  }
  for (const d of library) {
    if (d.slot === 'primary' || d.slot === 'sidearm')
      check(byDesign[d.id], 'unlinked inventory design ' + d.id)
  }
  // Canonical order also keeps seeded loot and the exchange stable.
  const parts = Object.fromEntries(equipmentSlots.flatMap((k) => bySlot[k].map((p) => [p.id, p])))
  const primaryGroups = families
    .filter((f) => f.slot === 'primary')
    .map(({ family, label, entries }) => ({
      family,
      label,
      tiers: entries.map((d) => byDesign[d.id].t),
    }))
  // Permanent designs share the catalogue, but have no tradable copy or physical grid footprint.
  // Their tier is the stable rack ID already stored in loadout presets.
  const catalogue = { ...byDesign }
  for (const d of library) {
    if (d.slot !== 'melee') continue
    catalogue[d.id] = { id: 'design-' + d.id, k: d.slot, t: d.id, name: d.title, designId: d.id, permanent: true }
  }
  return freezeTree({ families, library, defaultRack, slots, grades, parts, bySlot, byDesign, catalogue, primaryGroups })
}

export const equipment = createEquipmentCatalog()
