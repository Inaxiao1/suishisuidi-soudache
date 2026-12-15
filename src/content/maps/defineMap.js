import { lootCatalog } from '../loot.js'

const activeLoot = { goods: Object.values(lootCatalog.byId), pools: Object.values(lootCatalog.pools) }

// Construct the compatibility tables once, before any scene or raid is created.
// Ordered container arrays are retained for deterministic loot and saved pins.
export function defineMap(input, loot = activeLoot) {
  const goodsIds = new Set(loot.goods.map((item) => item.id))
  const pools = new Set(loot.pools.map((pool) => pool.name))
  const {
    id,
    version,
    bounds,
    perimeter,
    entries,
    exits,
    buildings,
    containers,
    sites,
    routes,
    localLoot,
    shiftSchedule,
    deliveryPay,
    links,
    readers,
    quest,
    guaranteed,
  } = input
  function check(valid, message) {
    if (!valid) throw new Error(`Map ${id}: ${message}`)
  }
  function unique(rows, getId, kind) {
    const index = new Map()
    rows.forEach((row, i) => {
      const key = getId(row)
      check(typeof key === 'string' && key.trim(), `missing ${kind} id`)
      check(!index.has(key), `duplicate ${kind} ${key}`)
      index.set(key, i)
    })
    return index
  }
  function position(x, z, kind) {
    check(
      Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= bounds.x && Math.abs(z) <= bounds.z,
      `invalid ${kind} position ${x},${z}`,
    )
  }
  check(typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id), 'invalid map id')
  check(Number.isSafeInteger(version) && version > 0, 'invalid version')
  check(/^[a-f0-9]{64}$/.test(input.geometry?.sha256), 'invalid geometry digest')
  for (const k of ['boxes', 'steps'])
    check(Number.isSafeInteger(input.geometry[k]) && input.geometry[k] >= 0, 'invalid geometry count ' + k)
  check(
    [bounds?.x, bounds?.z].every((n) => Number.isFinite(n) && n > 0),
    'invalid bounds',
  )
  for (const key of ['links', 'sites', 'routes', 'guaranteed', 'services', 'relays', 'replaceQuest'])
    check(Array.isArray(input[key]), `missing ${key}`)
  check(routes.length > 0, 'missing freight routes')
  for (const key of ['readers', 'deliveryPay', 'quest', 'localLoot', 'shiftSchedule'])
    check(input[key] && typeof input[key] === 'object' && !Array.isArray(input[key]), `missing ${key}`)
  for (const [x, z] of input.services) position(x, z, 'service')
  for (const r of input.relays) {
    position(r.x, r.z, 'relay')
    check(Number.isFinite(r.y), 'invalid relay elevation')
  }
  for (const [use, ids] of Object.entries(localLoot)) {
    check(Array.isArray(ids) && ids.length, 'empty local loot ' + use)
    for (const item of ids) check(goodsIds.has(item), 'unknown local item ' + item)
  }
  for (const key of ['entries', 'exits', 'buildings', 'containers', 'perimeter'])
    check(Array.isArray(input[key]) && input[key].length, `missing ${key}`)
  check(perimeter.length >= 3, 'invalid perimeter')
  for (const [x, z] of perimeter) position(x, z, 'perimeter')
  unique(entries, (e) => e.name, 'entry')
  for (const entry of entries) {
    position(entry.x, entry.z, 'entry')
    check(Number.isFinite(entry.yaw) && Number.isFinite(entry.y ?? 0), 'invalid entry yaw or elevation')
  }
  const exitIds = unique(exits, (e) => e.id, 'exit')
  for (const e of exits) {
    position(e.x, e.z, 'exit')
    check(Number.isFinite(e.base ?? 0), 'invalid exit elevation')
    check(
      [undefined, 'shift', 'light', 'power', 'pass', 'ferry'].includes(e.mode),
      'unknown exit mode ' + e.id,
    )
    if (e.mode === 'shift') check(Object.hasOwn(shiftSchedule, e.id), 'missing shift weight ' + e.id)
  }
  for (const [key, weight] of Object.entries(shiftSchedule)) {
    check(exits[exitIds.get(key)]?.mode === 'shift', 'unknown shift exit ' + key)
    check(Number.isFinite(weight) && weight > 0, 'invalid shift weight ' + key)
  }
  const buildingIds = unique(buildings, (b) => b[4], 'building')
  for (const [x, z, w, d] of buildings) {
    position(x, z, 'building')
    check(
      [w, d].every((n) => Number.isFinite(n) && n > 0),
      'invalid building dimensions',
    )
  }
  for (const [a, b, axis] of links)
    check(
      buildingIds.has(a) && buildingIds.has(b) && a !== b && ['x', 'z'].includes(axis),
      `invalid building link ${a}-${b}`,
    )

  const containerIds = unique(containers, (c) => c.id, 'container')
  unique(containers, positionKey, 'socket')
  for (const c of containers) {
    position(c.x, c.z, 'container')
    check(Number.isFinite(c.base), `invalid container ${c.id}`)
    check(pools.has(c.name), `unknown loot pool ${c.name}`)
    if (c.bonus != null) check(goodsIds.has(c.bonus), `unknown bonus ${c.bonus}`)
  }
  for (const key of [...guaranteed, ...Object.values(quest), ...Object.values(readers)])
    check(containerIds.has(key), `unknown container ${key}`)
  for (const [item, key] of Object.entries(quest)) {
    check(goodsIds.has(item), `unknown quest item ${item}`)
    check(guaranteed.includes(key), `quest socket must be guaranteed: ${key}`)
    check(!containers[containerIds.get(key)].bonus, 'quest conflicts with bonus ' + key)
  }
  check(new Set(Object.values(quest)).size === Object.keys(quest).length, 'duplicate quest socket')
  for (const key of input.replaceQuest) check(Object.hasOwn(quest, key), 'unknown quest replacement ' + key)
  const siteIds = unique(sites, (s) => s[3], 'site')
  for (const site of Object.keys(readers)) check(siteIds.has(site), `unknown reader site ${site}`)
  const desks = sites.map(([x, z, , code, use]) => {
    position(x, z, 'site')
    check(Object.hasOwn(localLoot, use), 'unknown site use ' + use)
    check(buildingIds.has(code), `unknown site building ${code}`)
    check(containerIds.has(readers[code]), `missing reader for ${code}`)
    return containerIds.get(readers[code])
  })
  check(new Set(desks).size === desks.length, 'duplicate reader')
  unique(routes, (route) => route[0], 'route')
  const freight = routes.map(([code, name, goods, choices]) => {
    check(siteIds.has(code), `unknown route site ${code}`)
    check(
      Array.isArray(goods) &&
        goods.length === 3 &&
        (typeof choices === 'string' || Array.isArray(choices)) &&
        choices.length > 0,
      `invalid freight route ${code}`,
    )
    for (const item of goods) check(goodsIds.has(item), `unknown freight item ${item}`)
    for (const key of choices)
      check(exitIds.has(key) && Number.isFinite(deliveryPay[key]), `unknown delivery exit ${key}`)
    for (const open of Object.keys(shiftSchedule))
      check(
        [...choices].some((k) => k === open || !Object.hasOwn(shiftSchedule, k)),
        'no active delivery exit ' + code,
      )
    return [siteIds.get(code), name, goods, choices]
  })
  check(freight.length === sites.length, 'missing freight route')
  // Preserve short, legacy point tuples where available. The canonical records
  // remain authoritative if the editor relocates or reorders a container.
  const points = containers.map(({ x, z, name, base, bonus }, i) => {
    const point = input.points?.[i]
    return point &&
      point[0] === x &&
      point[1] === z &&
      point[2] === name &&
      (point[3] ?? 0) === base &&
      point[4] === bonus
      ? point
      : [x, z, name, base, bonus]
  })
  return { ...input, points, desks, freight }
}

// Older tools provide only coordinates. Match the full socket, including floor.
export const positionKey = ({ x, z, base = 0 }) => `${x}:${z}:${base}`
