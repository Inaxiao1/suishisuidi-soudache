import { labelKey } from './catalogText.js'
import { equipment, rackKeys } from './content/equipment.js'

export const { families, library, defaultRack } = equipment
export const isDesign = (id) => Number.isInteger(id) && Object.hasOwn(library, id)
export function selected(q, slot = 'primary') {
  const id = q?.collection?.[slot]
  return isDesign(id) && library[id].slot === slot ? library[id] : library[defaultRack[slot]]
}
export function rackOf(q) {
  return Object.fromEntries(rackKeys.map((slot) => [slot, selected(q, slot).id]))
}
export function install(q, id) {
  if (!isDesign(id)) return false
  q.collection = { ...rackOf(q), [library[id].slot]: id }
  return true
}
export function favorites(q) {
  return Array.isArray(q?.starredDesigns) ? [...new Set(q.starredDesigns.filter(isDesign))] : []
}
export function star(q, id) {
  if (!isDesign(id)) return false
  const saved = favorites(q)
  q.starredDesigns = saved.includes(id) ? saved.filter((v) => v !== id) : [...saved, id]
  return true
}
export function newGallery(q, id = selected(q).id) {
  return {
    id: isDesign(id) ? id : defaultRack.primary,
    painted: false,
    auto: false,
    compare: null,
    flat: false,
    reverse: false,
    full: false,
    revision: 0,
    stars: false,
  }
}
// A gallery link only sets the initial view. Equipping and saving remain explicit actions.
export function previewFromHash(q, hash) {
  if (typeof hash !== 'string') return null
  const match = /^#gallery=(0|[1-9][0-9]{0,2})$/.exec(hash)
  if (!match || !isDesign(Number(match[1]))) return null
  return { ...newGallery(q, Number(match[1])), origin: 'ready', flat: true, reverse: true }
}
export function galleryList(q, g) {
  return g.stars ? favorites(q).map((i) => library[i]) : families[library[g.id].group].entries
}
export const indexed = (n) => String(n).padStart(2, '0')

export const rackSlots = rackKeys
export function validRack(rack) {
  return (
    !!rack &&
    typeof rack === 'object' &&
    !Array.isArray(rack) &&
    rackSlots.every((slot) => {
      const id = rack[slot]
      return isDesign(id) && library[id].slot === slot
    })
  )
}
// Rack labels from the first published text format are input aliases only.
// The numeric inventory keys and the DL2/DL3 plans stay unchanged.
const archivedLabels = new Map([
  ['VX-17', 0],
  ['VX-24', 1],
  ['CL-46', 2],
  ['NW-09', 3],
  ['RS-11', 4],
  ['RS-26', 5],
  ['VP-32', 6],
  ['CX-05', 7],
  ['HV-71', 8],
  ['HV-82', 9],
  ['YL-40', 10],
  ['AE-91', 11],
  ['DF-21', 12],
  ['DF-33', 13],
  ['HV-43', 14],
  ['ARX-56', 15],
  ['HKV-08', 16],
  ['TR-27', 17],
  ['ST-49', 18],
  ['RL-18', 19],
  ['TG-42', 20],
  ['TG-66', 21],
  ['OC-53', 22],
  ['BX-80', 23],
  ['LR-02', 28],
  ['LR-03', 29],
  ['LR-08', 30],
  ['LR-09', 31],
])
const publishedCodes = new Map(archivedLabels)
for (const entry of library) {
  if (publishedCodes.has(entry.code) && publishedCodes.get(entry.code) !== entry.id)
    throw new TypeError('Conflicting historical rack label ' + entry.code)
  publishedCodes.set(entry.code, entry.id)
}
const searchIndex = library.map((item) => {
  const previous = [...archivedLabels].find(([, value]) => value === item.id)?.[0]
  const fields = [item.code, item.title, item.label, item.slotName, previous].filter(Boolean)
  return { item, terms: fields.map(labelKey) }
})
export function searchDesigns(query, catalogOnly = false) {
  const key = labelKey(query)
  if (!key && String(query ?? '').trim()) return []
  return searchIndex
    .filter(
      ({ item, terms }) =>
        (!catalogOnly || Object.hasOwn(equipment.catalogue, item.id)) && terms.some((t) => t.includes(key)),
    )
    .sort((a, b) => Number(b.terms.includes(key)) - Number(a.terms.includes(key)))
    .map((row) => row.item)
}
export function rackCode(rack) {
  return validRack(rack) ? rackSlots.map((slot) => library[rack[slot]].code).join(' · ') : ''
}
export function readRack(text) {
  if (typeof text !== 'string') return null
  const codes = text.split(/ [·\/] /u)
  if (codes.length !== rackSlots.length) return null
  const rack = Object.fromEntries(rackSlots.map((slot, i) => [slot, publishedCodes.get(codes[i])]))
  return validRack(rack) ? rack : null
}
export function wardrobeSource(s) {
  if (s.page === 'bag') return s.raid.p
  if (s.page === 'loadout' && s.lo?.draft?.collection) {
    const src = s.raid.profile,
      { special, melee } = s.lo.draft.collection
    return { ...src, collection: { ...rackOf(src), special, melee } }
  }
  return s.raid.profile
}
