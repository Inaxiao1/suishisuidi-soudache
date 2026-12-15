import { patrols } from '../src/content/maps/patrols.js'
import { defaultCharacter, characters } from '../src/content/characters.js'
import { escortLoops, stream } from '../src/dispatch.js'
import { roll } from '../src/cargo.js'
import { navigation, move, floorAt, distance, clearLine } from '../src/simulation/geometry.js'
import { STEP, TICK_HZ } from '../src/simulation/timing.js'

// Static navigation is expensive and its synchronous route queries share a
// scratch buffer. Actors, per-route progress, targets and RNG stay room-local.
const grids = new WeakMap()
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const bearing = (g, p) => Math.atan2(g.x - p.x, g.z - p.z)
const sight = (g, p, boxes) =>
  clearLine({ x: g.x, z: g.z, y: g.y + 1.46 }, { x: p.x, z: p.z, y: p.y + p.height }, boxes)
const scanEvery = 6

function observe(g, humans, state, boxes) {
  let nearest = Math.min(125, state.radius)
  let target = null
  g.awake = false
  for (const p of humans) {
    const d = distance(g, p)
    if (d >= nearest || (p.y < -4.8 && g.y >= 0 && d > 25)) continue
    g.awake = true
    if (d >= (g.alert ? 36 : 23 - p.crouch * 5)) continue
    if (!g.alert && d >= (p.sprint > 0.5 ? 15 : 7) && Math.abs(wrap(bearing(g, p) - g.yaw)) >= 1.17) continue
    if (!sight(g, p, boxes)) continue
    nearest = d
    target = p
  }
  g.target = target
}

function advancePatrol(g, nav, boxes, tick, target) {
  const goal = g.alert && g.seen ? g.seen : g.way[g.index]
  if (distance(g, goal) < 0.67 && Math.abs(g.y - goal.y) < 1) {
    if (!g.alert) g.index = (g.index + 1) % g.way.length
    else if (!target) g.alert = 0
    g.reroute = tick + 1
    return
  }
  if (tick >= g.reroute && !g.route[g.cursor]?.stair) {
    g.route = nav.route(g, goal)
    g.cursor = 0
    g.reroute = tick + Math.ceil(TICK_HZ * (g.alert ? 0.6 : 2.65))
  }
  while (g.route[g.cursor] && distance(g, g.route[g.cursor]) < 0.16) g.cursor++
  const next = g.route[g.cursor]
  if (!next) return
  const angle = bearing(g, next)
  if (!target) g.yaw = wrap(g.yaw + wrap(angle - g.yaw) * STEP * 6)
  const speed = g.alert ? 2.59 : 1.38
  const x = g.x,
    z = g.z
  move(g, -Math.sin(angle) * speed * STEP, -Math.cos(angle) * speed * STEP, boxes, 0.32)
  g.y = floorAt(g, boxes)
  g.vx = (g.x - x) / STEP
  g.vz = (g.z - z) / STEP
}

export function makePatrols(state, solids, manifest) {
  if (!grids.has(solids)) grids.set(solids, navigation(solids))
  const nav = grids.get(solids)
  const routes = [...patrols, ...escortLoops(manifest)]
  const bots = new Set()
  for (const [index, points] of routes.entries()) {
    const way = points.map(([x, z, y = 0]) => nav.coords(nav.nearest({ x, z, y })))
    const rng = stream((manifest.seed ^ 0x2e914ef) + Math.imul(index, 0x9e3779b1))
    const g = {
      ...way[0],
      id: 'npc:' + index,
      bot: true,
      characterId: defaultCharacter,
      gear: {},
      height: characters[defaultCharacter].height,
      ground: true,
      vx: 0,
      vz: 0,
      yaw: (rng() * 2 - 1) * Math.PI,
      pitch: 0,
      hp: 100,
      armor: 0,
      kills: 0,
      hits: 0,
      slot: 0,
      way,
      index: 1,
      route: [],
      cursor: 0,
      reroute: index % scanEvery,
      phase: index % scanEvery,
      rng,
      lootSeed: (manifest.seed ^ 0x6abae33) + Math.imul(index, 0x9e3779b1),
      alert: 0,
      wait: TICK_HZ,
      awake: false,
      target: null,
      hurtTick: 0,
    }
    bots.add(g)
    state.actors.update(g)
  }

  function advance(humans, contacts) {
    const { tick } = state
    for (const g of bots) {
      g.vx = g.vz = 0
      if (g.hurtTick === tick - 1 && g.hurtTick) g.alert = 5.5 * TICK_HZ
      if (tick % scanEvery === g.phase) observe(g, humans, state, solids)
      if (!g.awake) continue
      const p = g.target && humans.has(g.target) ? g.target : null
      const range = p ? distance(g, p) : Infinity
      if (p) {
        if (!g.alert) g.reroute = tick
        g.alert = 5.5 * TICK_HZ
        g.seen = { x: p.x, y: p.y, z: p.z }
        const diff = wrap(bearing(g, p) - g.yaw)
        g.yaw = wrap(g.yaw + diff * STEP * 9)
        g.pitch = Math.atan2(p.y + p.height - g.y - 1.46, Math.max(range, 0.1))
        g.wait--
        if (
          g.wait <= 0 &&
          Math.abs(diff) < 0.16 &&
          tick - g.hurtTick > 4 &&
          range < Math.min(36, state.radius) &&
          sight(g, p, solids)
        ) {
          g.wait = Math.round((0.71 + g.rng() * 0.65) * TICK_HZ)
          g.actionTick = g.firedAt = tick
          if (g.rng() < 0.86 - range * 0.015 - 0.17 * p.sprint)
            contacts.push({ from: g, to: p, precise: false, points: 11 + Math.round(g.rng() * 7) })
        }
      } else {
        g.alert = Math.max(0, g.alert - 1)
        g.pitch = 0
        g.wait = Math.max(g.wait, 0.58 * TICK_HZ)
      }
      if (!p || range > 15) {
        advancePatrol(g, nav, solids, tick, p)
        state.actors.update(g)
      }
    }
  }
  function collect(addDrop) {
    for (const g of bots) {
      if (g.hp > 0) continue
      state.actors.remove(g)
      bots.delete(g)
      addDrop({
        x: g.x,
        z: g.z,
        base: g.y,
        dynamic: true,
        name: '巡逻背包',
        contents: roll('巡逻背包', stream(g.lootSeed)),
        opened: false,
        revision: 0,
        revealed: 0,
        scan: 0,
      })
    }
  }
  return { advance, collect }
}
