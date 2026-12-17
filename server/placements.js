import { distance, floorAt, nearRect, clearLine } from '../src/simulation/geometry.js'
import { characters, defaultCharacter } from '../src/content/characters.js'
import { inReach } from '../src/simulation/interaction.js'
import { stream } from '../src/dispatch.js'

const formationRadius = 2.9

// Shuffle a local copy so squads can start at any authored entrance.
// Leave room for both formations outside the normal 120 m interest radius.
export function squadEntrances(entries, count, seed, preferred = []) {
  if (entries.length < count) throw RangeError('小队入场点不足')
  const draw = stream(seed ^ 0x31dd8a27)
  const pool = entries.map((_, i) => i)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1))
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }
  const selected = Array(count).fill(null)
  const spacing = 120 + 2 * formationRadius
  const fits = (i) => selected.every((j) => j == null || distance(entries[i], entries[j]) > spacing)
  // Reserve explicit choices first. A seeded draw breaks ties between squads
  // without making the first party in the queue win every contested entry.
  const priority = selected.map((_, i) => ({ i, draw: draw() })).sort((a, b) => a.draw - b.draw)
  for (const { i } of priority) {
    const entry = preferred[i]
    if (entry == null) continue
    if (!Number.isInteger(entry) || !entries[entry]) throw RangeError('出生点无效')
    if (!fits(entry)) continue
    selected[i] = entry
    pool.splice(pool.indexOf(entry), 1)
  }
  for (let i = 0; i < count; i++) {
    if (selected[i] != null) continue
    const at = pool.findIndex(fits)
    if (at < 0) throw RangeError('没有间距足够的出生点')
    selected[i] = pool.splice(at, 1)[0]
  }
  return selected
}

// For a local pair, place two people on opposite sides of one accessible
// socket. Squads share an entry and use the same collision checks per seat.
export function planSpawns(world, count, { spread = false, squadEntries, entry: start = null } = {}) {
  const { solids, map } = world
  if (!Number.isSafeInteger(count) || count < 1 || count > 48) throw RangeError('席位数量超出范围')
  if (start != null && (!Number.isInteger(start) || !map.entries[start])) throw RangeError('出生点无效')
  const height = characters[defaultCharacter].height
  const seats = []
  const place = (entry, x, z, yaw, pitch = 0.04, socket) => {
    if (!world.inside(x, z) || seats.some((s) => distance(s.spawn, { x, z }) < 1.2)) return false
    const origin = map.entries[entry]
    const y = floorAt({ x, z, y: origin.y ?? 0, ground: true }, solids)
    if (Math.abs(y - (origin.y ?? 0)) > 0.35) return false
    const spawn = { x, z, y, yaw, pitch }
    const nearby = solids.local?.(x, z) ?? solids
    if (nearby.some((b) => nearRect(x, z, 0.34, b) && b.y + b.h > y + 0.04 && b.y < y + height))
      return false
    if (socket && !inReach({ ...spawn, height }, socket, solids)) return false
    if (!clearLine({ ...origin, y: (origin.y ?? 0) + 1.2 }, { x, z, y: y + 1.2 }, solids)) return false
    seats.push({ entry, spawn })
    return true
  }
  if (start != null && !spread && count === 2 && !squadEntries) squadEntries = [start, start]
  if (!squadEntries && !spread && count === 2) {
    const box = map.containers.find((c) => c.id === 'yard.south-supply')
    if (box) {
      for (const side of [-1, 1]) place(0, box.x + side * 1.94, box.z + 0.82, side * 1.36, -0.105, box)
      if (seats.length === 2) return seats
      seats.length = 0
    }
  }
  for (let i = 0; i < count; i++) {
    const entry = squadEntries?.[i] ?? ((start ?? 0) + i) % map.entries.length,
      p = map.entries[entry]
    // Prefer two clear spots just ahead of the leader, on opposite sides
    // of the entry's view direction. Fall back to the same safe ring search.
    if (squadEntries && squadEntries[i - 1] === entry) {
      const side = squadEntries[i - 2] === entry ? -1 : 1
      const angle = (p.yaw ?? 0) + (side * Math.PI) / 8
      const x = p.x - formationRadius * Math.sin(angle)
      const z = p.z - formationRadius * Math.cos(angle)
      if (place(entry, x, z, p.yaw, p.pitch)) continue
    }
    if (place(entry, p.x, p.z, p.yaw, p.pitch)) continue
    for (let attempt = 0; attempt < 64; attempt++) {
      const angle = (attempt * Math.PI) / 8
      const radius = 1.8 + 1.5 * Math.floor(attempt / 16)
      if (place(entry, p.x + radius * Math.sin(angle), p.z + radius * Math.cos(angle), p.yaw, p.pitch)) break
    }
    if (seats.length !== i + 1) throw Error('无法找到独立入场点 ' + p.name)
  }
  return seats
}
