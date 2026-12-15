import { bounds, relays } from './basin.js'
import { sites } from './valley.js'
import { distance } from './rules.js'

// Planning weights refer to the level design, not the live position or
// status of any character. Keep open ground and underground risks separate.
const spans = [
  [-12, -118, 51, 178],
  [30, -118, 34, 118],
  [-142, -7, 41, 121],
  [112, -22, 43, 122],
  [-1, -4, 54, 161],
  [0, -61, 26, 159],
  [-115, -64, 21, 83],
  [115, -64, 21, 88],
  [-66, -218, 38, 76],
  [6, 100, 39, 114],
  [111, 93, 39, 81],
  [-110, 107, 39, 102],
  [-252, -42, 25, 91],
  [-224, 16, 21, 62],
  [371, 480, 32, 94],
  ...sites.flatMap(([x, z, , , use], i) => [
    [x + (i % 2 ? 22 : -22), z - 26, 42, use === 'lab' || use === 'office' ? 119 : 95],
    [x + (i % 2 ? -16 : 16), z + 12, 49, 73],
  ]),
]
const vaults = [
  [0, -119, 34, 166],
  [-82, -42, 26, 87],
  [82, 36, 26, 84],
  [0, -82, 23, 110],
  [-24, 15, 29, 98],
  [0, 77, 21, 111],
]
const w = bounds.x * 2 + 1,
  n = w * (bounds.z * 2 + 1)
export function pressureMap(manifest) {
  const ground = manifest ? [...spans, [manifest.x, manifest.z, 71, 192]] : spans
  const field = new Uint8Array(n),
    tunnels = new Uint8Array(n)
  for (const [list, dest] of [
    [ground, field],
    [vaults, tunnels],
  ])
    for (const [x, z, r, p] of list) {
      const lo = Math.max(-bounds.z, z - r),
        hi = Math.min(bounds.z, z + r)
      for (let j = lo; j <= hi; j++) {
        const row = (j + bounds.z) * w + bounds.x
        for (let i = Math.max(-bounds.x, x - r); i <= Math.min(bounds.x, x + r); i++) {
          const fade = 1 - ((j - z) ** 2 + (i - x) ** 2) / (r * r)
          if (fade <= 0) continue
          const k = row + i
          dest[k] = Math.max(dest[k], Math.round(p * fade * fade))
        }
      }
    }
  return { ground, vaults, field, tunnels, n }
}

export function measure(start, points, heat) {
  let metres = 0,
    exposed = 0,
    weight = 0,
    prev = start
  for (const q of points) {
    const len = Math.hypot(q.x - prev.x, q.z - prev.z, q.y - (prev.y ?? prev.base ?? 0))
    const index = (Math.round(q.z) + bounds.z) * w + Math.round(q.x) + bounds.x
    const cost = heat ? (q.y < -1 ? heat.tunnels : heat.field)[index] : 0
    metres += len
    if (cost > 18) exposed += len
    weight += len * (1 + cost * 0.01)
    prev = q
  }
  return { metres, exposed, weight }
}
export function getPressure(raid) {
  if (!raid.pressure || raid.pressure.seed !== raid.manifest?.seed)
    raid.pressure = { ...pressureMap(raid.manifest), seed: raid.manifest?.seed }
  return raid.pressure
}
export function itinerary(raid) {
  const pins = raid.via ? [raid.via, ...(raid.queue || [])] : []
  const end = raid.selectedExit || raid.waypoint
  if (end) pins.push(end)
  return pins
}
export function setVia(raid, points) {
  // Sequence numbers refer to the remaining pins on the map. Keep the
  // object identities for the cached legs when we advance to the next box.
  for (const [i, pin] of points.entries())
    if (pin.freight) {
      pin.name = '货运 ' + (i + 1) + ' · ' + pin.label
    }
  raid.via = points[0] ?? null
  raid.queue = points.slice(1)
}
export function removeStop(raid, point) {
  if (point === raid.waypoint) {
    raid.waypoint = null
    return
  }
  if (!raid.via) return
  setVia(
    raid,
    [raid.via, ...(raid.queue || [])].filter((p) => p !== point),
  )
}
export function trace(raid, from, to, quiet) {
  return raid.nav.route(from, { ...to, y: to.y ?? to.base ?? 0 }, quiet ? getPressure(raid) : undefined)
}
export function continuation(raid, from, to, quiet) {
  const store = quiet ? (raid.bypass ??= new WeakMap()) : (raid.continuations ??= new WeakMap())
  if (!store.has(from)) store.set(from, new Map())
  const legs = store.get(from)
  if (!legs.has(to)) legs.set(to, trace(raid, from, to, quiet))
  return legs.get(to)
}

// A cabinet occupies a solid cell. Start the next leg where the player
// actually stood to interact with it, rather than inside the cabinet.
export function relayStops(raid) {
  if (!raid.nav) return relays
  return (raid.panelStops ??= relays.map((panel) => ({
    ...raid.nav.coords(raid.nav.nearest(panel)),
    name: panel.x < 0 ? '西线供电柜' : '东线供电柜',
  })))
}

// Pick a cabinet for the full trip including the exit leg. Hold that
// decision as the player moves around corners or changes stairs.
export function cabinetFor(raid, from, quiet) {
  if (!raid.nav) return distance(from, relays[0]) < distance(from, relays[1]) ? relays[0] : relays[1]
  const index = quiet ? 'detourRelay' : 'fastRelay'
  const result = raid[index]
  const e = raid.selectedExit
  const mobile = from === raid.p
  if (result && result.end === e && result.anchor === from && (!mobile || distance(result, from) < 42))
    return result.panel
  let choice = relays[0],
    lowest = Infinity
  for (const panel of relayStops(raid)) {
    const a = mobile ? trace(raid, from, panel, quiet) : continuation(raid, from, panel, quiet)
    const b = continuation(raid, panel, e, quiet)
    const heat = quiet ? getPressure(raid) : null
    const score = measure(from, a, heat).weight + measure(panel, b, heat).weight
    if (score < lowest) {
      choice = panel
      lowest = score
    }
  }
  raid[index] = { panel: choice, end: e, anchor: from, x: from.x, z: from.z }
  return choice
}
export function stops(raid, quiet) {
  const route = itinerary(raid)
  if (raid.selectedExit?.mode === 'power' && raid.power < 0) {
    const from = route.at(-2) ?? raid.p
    const panel = cabinetFor(raid, from, quiet)
    route.splice(route.length - 1, 0, panel)
  }
  return route
}
