import { resolveLanding } from './contest.js'
import { patrols } from '../src/content/maps/patrols.js'
import { defaultCharacter, characters } from '../src/content/characters.js'
import { escortLoops, stream } from '../src/dispatch.js'
import { roll } from '../src/cargo.js'
import { compatible, gearId, parts } from '../src/kitCatalog.js'
import { identify } from '../src/equipmentCopies.js'
import { fallenPack } from './inventory.js'
import { navigation, distance } from '../src/simulation/geometry.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { scanEvery, wrap, bearing, sight, observe, resume, remember, lose } from './patrolMind.js'
import { advancePatrol, finishCrossing } from './patrolMotion.js'

// A patrol's visible rifle is a physical drop. Reuse a rolled long gun
// when present. A basic issue rifle fills only an otherwise empty slot.
function patrolKit(seed) {
  const random = stream(seed)
  const bag = roll('巡逻背包', random)
  const i = bag.findIndex(id => parts[id]?.k === 'weapon')
  const weapon = i < 0 ? 1 : parts[bag.splice(i, 1)[0]].t
  const gear = { weapon }
  const slot = ['mag', 'optic'][Math.floor(random() * 2)]
  if (compatible(weapon, slot, 1)) gear[slot] = 1
  return { gear, bag }
}

// Static navigation is expensive and its synchronous route queries share a
// scratch buffer. Actors, per-route progress, targets and RNG stay room-local.
const grids = new WeakMap()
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
      ...patrolKit((manifest.seed ^ 0x6abae33) + Math.imul(index, 0x9e3779b1)),
      height: characters[defaultCharacter].height,
      ground: true,
      crouch: 0,
      traversal: null,
      crossing: null,
      stamina: characters[defaultCharacter].maxStamina,
      bob: 0,
      vy: 0,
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
      decide: stream((manifest.seed ^ 0x90b4d76) + Math.imul(index, 0x9e3779b1)),
      mode: 'patrol',
      since: 0,
      until: 0,
      listen: 0,
      pause: 0,
      dodge: 0,
      stalled: 0,
      sprint: 0,
      seen: null,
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
      if (!g.ground) {
        const previousY = g.y
        finishCrossing(g, solids, state)
        resolveLanding(g, tick, previousY)
        continue
      }
      if (g.until && g.until <= tick) resume(g, tick)
      const scan = tick % scanEvery === g.phase
      if (scan) observe(g, humans, state, solids)
      if (!g.awake) {
        g.vx = g.vz = g.sprint = 0
        continue
      }
      const p = g.target
      const range = p ? distance(g, p) : Infinity
      if (p && !scan) {
        if (!humans.has(p) || range >= Math.min(36, state.radius) || !sight(g, p, solids)) lose(g, tick)
        else remember(g, p, tick)
      }
      advancePatrol(g, nav, solids, state, g.target ? range : Infinity)
      if (!g.target) {
        g.wait = Math.max(g.wait, Math.round(0.58 * TICK_HZ))
        continue
      }
      g.wait--
      if (
        g.wait <= 0 &&
        Math.abs(wrap(bearing(g, p) - g.yaw)) < 0.16 &&
        tick - g.hurtTick > 4 &&
        sight(g, p, solids)
      ) {
        g.wait = Math.round((0.71 + g.rng() * 0.65) * TICK_HZ)
        g.actionTick = g.firedAt = tick
        if (g.rng() < 0.86 - range * 0.015 - 0.17 * p.sprint)
          contacts.push({ from: g, to: p, precise: false, points: 11 + Math.round(g.rng() * 7) })
      }
    }
  }
  function collect(addDrop) {
    for (const g of bots) {
      if (g.hp > 0) continue
      state.actors.remove(g)
      bots.delete(g)
      g.layout = { bag: g.bag.map(id => identify(id, { source: 'raid' })) }
      g.gearUids = {}
      for (const [slot, tier] of Object.entries(g.gear))
        g.gearUids[slot] = identify(gearId(slot, tier), {}).uid
      const box = fallenPack(g, solids)
      box.name = '巡逻背包'
      addDrop(box)
    }
  }
  return { advance, collect }
}
