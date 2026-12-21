import { ammoFor, boxRounds } from './ammunition.js'
import { gameBalance } from './gameBalance.js'
import { slotLayout, supportsDesign } from './attachmentData.js'
import { buildCharacters, characterSource, defaultCharacter } from './characters.js'
import { equipment as activeEquipment } from './equipment.js'
import { lootCatalog } from './loot.js'
import { currentMap, defineMap } from './maps/index.js'

// A compatibility stamp, not an authentication mechanism. JSON object keys
// are unordered. Sequences that affect play (including weighted draws) are
// encoded as arrays before canonicalization.
function fingerprint(config) {
  const data = JSON.stringify(config, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Content: non-finite value')
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    const keys = Object.keys(value).sort()
    return Object.fromEntries(keys.map((k) => [k, value[k]]))
  })
  // FNV-1a 64 over UTF-8, identical in Node and the offline browser build.
  let hash = 0xcbf29ce484222325n
  for (const byte of new TextEncoder().encode(data))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n)
  return 'c1-' + hash.toString(16).padStart(16, '0')
}

function check(ok, message) {
  if (!ok) throw Error('Content: ' + message)
}

const fields = ['id', 'slot', 'tier', 'name', 'value', 'grade', 'icon', 'tile', 'width', 'height', 'kg']

// Accept compiled catalogs, so CI can exercise draft definitions without
// replacing the libraries in a running raid.
export function validateContent({
  characters = characterSource,
  equipment = activeEquipment,
  loot = lootCatalog,
  map = currentMap,
  balance = gameBalance,
} = {}) {
  const roster = buildCharacters(characters)
  const { parts, library, defaultRack, slots, grades } = equipment
  const { byId, prices, plans, displayItems, tradeGroups, tradeItems, pools } = loot
  const ref = (id, path) => {
    check(typeof id === 'string' && Object.hasOwn(byId, id), path + ' unknown item ' + id)
    return byId[id]
  }
  for (const [id, part] of Object.entries(parts)) {
    const item = ref(id, 'equipment')
    check(item.category === 'gear', 'missing gear metadata ' + id)
    for (const key of fields) check(part[key] === item[key], 'equipment ' + id + ' mismatched ' + key)
    if (part.designId != null) {
      const design = library[part.designId]
      check(
        design?.id === part.designId && design.slot === slots[part.slot]?.designSlot,
        'equipment ' + id + ' unknown design ' + part.designId,
      )
    }
  }
  for (const [id, item] of Object.entries(byId)) {
    check(item.id === id, 'inconsistent item key ' + id)
    check(Number.isInteger(item.grade) && !!grades[item.grade], 'unknown grade for ' + id)
    if (item.category === 'gear') check(Object.hasOwn(parts, id), 'orphan equipment ' + id)
  }
  for (const id of Object.keys(prices)) ref(id, 'prices')
  for (const id of displayItems) ref(id, 'displayItems')
  for (const [i, ids] of plans.entries()) for (const id of ids) ref(id, 'plans[' + i + ']')
  for (const id of tradeItems) ref(id, 'tradeItems')
  for (const [group, ids] of Object.entries(tradeGroups))
    for (const id of ids) check(ref(id, group).tradeGroup === group, 'trade group mismatch ' + id)

  const draws = {}
  for (const [name, pool] of Object.entries(pools)) {
    check(pool.name === name, 'inconsistent pool key ' + name)
    const weights = Object.entries(pool.weights)
    check(weights.length, 'empty pool ' + name)
    for (const [id, weight] of weights) {
      ref(id, name)
      check(Number.isFinite(weight) && weight > 0, 'invalid weight ' + name + ' ' + id)
    }
    draws[name] = { min: pool.min, max: pool.max, weights }
  }

  // Reuse the map compiler for every bonus, guaranteed item, reader, quest,
  // freight destination and container against the selected catalog.
  const checkedMap = defineMap(map, { goods: Object.values(byId), pools: Object.values(pools) })
  // Include the actual accepted item ids. A change to compatibility must
  // invalidate an older browser even when the items and their art are unchanged.
  const addons = Object.values(parts).filter((p) => slots[p.slot].category === 'accessory')
  // Keep preview and room tables in the same compatibility fingerprint.
  const main = Object.values(parts).filter((p) => p.slot === 'weapon')
  check(main.length === Object.keys(balance.gameBases).length, 'base profile count')
  for (const p of main) {
    const entry = balance.gameBases[p.tier]
    check(entry && entry.capacity > 0 && entry.speed > 0 && entry.rpm > 0, 'invalid base profile ' + p.id)
  }
  const sidearms = Object.values(parts).filter((p) => p.slot === 'sidearm')
  check(sidearms.length === Object.keys(balance.sidearmBases).length, 'sidearm profile count')
  for (const p of sidearms) {
    const entry = balance.sidearmBases[p.tier]
    check(entry && entry.capacity > 0 && entry.speed > 0 && entry.rpm > 0, 'invalid sidearm profile ' + p.id)
  }
  for (const p of addons) {
    const row = balance.itemBonuses[p.slot]?.[p.tier - 1]
    check(
      row &&
        Object.keys(row).length &&
        Object.keys(row).every((key) => key === 'control' || Object.hasOwn(balance.gameBases[1], key)),
      'invalid bonus ' + p.id,
    )
    if (p.slot === 'device') check(!!balance.moduleBonuses[p.tier - 1], 'invalid active bonus ' + p.id)
  }
  const fits = library
    .filter((d) => d.slot === 'primary')
    .map((d) => {
      const layout = slotLayout(d)
      check(layout && new Set(layout.all).size === layout.all.length, 'missing or duplicate slots ' + d.id)
      const allowed = addons.filter((p) => supportsDesign(d, p.slot, p.tier))
      for (const k of layout.all) check(allowed.some((p) => p.slot === k), 'empty slot ' + d.id + '/' + k)
      return [d.id, allowed.map((p) => p.id)]
    })
  const cartridges = Object.values(parts)
    .filter(p => p.k === 'weapon' || p.k === 'sidearm')
    .map(p => {
      const ids = ammoFor({ [p.k]: p.t }, p.k)
      check(ids?.length, 'missing ammunition ' + p.id)
      for (const id of ids) ref(id, p.id)
      return [p.id, ids]
    })
  const contentVersion = fingerprint({
    cartridges, boxRounds,
    characters: roster,
    balance,
    defaultCharacter,
    equipment: { parts, library, defaultRack, slots, grades, fits },
    loot: { byId, prices, plans, displayItems, tradeGroups, tradeItems, draws },
    map: checkedMap,
  })
  return Object.freeze({
    contentVersion,
    mapId: map.id,
    mapVersion: map.version,
    characters: characters.length,
    designs: library.length,
    equipment: Object.keys(parts).length,
    items: Object.keys(byId).length,
    tradeItems: tradeItems.length,
    pools: Object.keys(pools).length,
    containers: map.containers.length,
    entries: map.entries.length,
    exits: map.exits.length,
  })
}

export const { contentVersion } = validateContent()
