import { ammoFor, boxRounds } from '../../content/ammunition.js'
import { resolveLanding } from './contest.js'
import { patrols } from '../../content/maps/patrols.js'
import { defaultCharacter, characters } from '../../content/characters.js'
import { escortLoops, stream } from '../../dispatch.js'
import { patrolDuty } from './patrolDuty.js'
import { createTrace, sightPitch } from '../fieldEffects.js'
import { reloadLength } from '../../reload.js'
import { gearId } from '../../kitCatalog.js'
import { identify } from '../../equipmentCopies.js'
import { fallenPack } from './inventory.js'
import { distance } from '../geometry.js'
import { sharedNavigation } from './raiderNavigation.js'
import { TICK_HZ } from '../timing.js'
import { scanEvery, wrap, bearing, sight, eyeLevel, callBackup, observe, resume, remember, lose } from './patrolMind.js'
import { advancePatrol, finishCrossing } from './patrolMotion.js'

// Guards use the room's projectile sweep. Cover, intervening bodies, travel
// time, hit regions and armor are resolved identically for every firearm.
function fire(g, p, range, state, solids) {
  const { tick } = state
  const { duty, rng } = g
  const moving = Math.min(1, Math.hypot(p.vx, p.vz) / 5)
  const error = (0.031 + 0.48 / Math.max(2, range)) * duty.error * (1 + 0.5 * moving)
  const origin = { x: g.x, y: g.y + eyeLevel(g), z: g.z }
  const pose = {
    yaw: g.yaw + (rng() * 2 - 1) * error,
    pitch: sightPitch(g.pitch + (rng() * 2 - 1) * error * 0.62),
  }
  const trace = createTrace(g, origin, pose, solids, ++g.shotsFired, state.radius)
  state.traces.push(trace)
  g.ammo--
  g.audible = trace.stats.sound
  g.actionTick = g.firedAt = tick
  callBackup(g, state, solids)
  g.burst = !g.burst && g.ammo && trace.stats.mode === '全自动' && rng() < duty.burst
  g.wait = Math.round((g.burst ? 0.18 : duty.pause * (0.82 + rng() * 0.58)) * TICK_HZ)
}

function recover(g, tick) {
  if (g.heal) {
    if (g.target || tick - g.hurtTick < 12) g.heal = 0
    else {
      g.heal = Math.max(0, g.heal - 1 / (2.25 * TICK_HZ))
      if (!g.heal) {
        g.bag.splice(g.medicine, 1)
        g.hp = Math.min(100, g.hp + 55)
      }
      return
    }
  }
  if (g.reload) {
    g.reload = Math.max(0, g.reload - 1 / (g.reloadTime * TICK_HZ))
    if (!g.reload) {
      const rounds = Math.min(g.magSize - g.ammo, g.reserve)
      g.ammo += rounds
      g.reserve -= rounds
    }
    return
  }
  if (!g.reserve && g.ammo < g.magSize * 0.3) {
    const ammo = g.bag.indexOf(ammoFor(g.gear)[g.ammoLevel - 1])
    if (ammo >= 0) {
      g.bag.splice(ammo, 1)
      g.reserve += boxRounds
    }
  }
  if (g.reserve && (!g.ammo || (!g.target && g.ammo < g.magSize * 0.3))) {
    g.reloadTime = reloadLength(!g.ammo)
    g.gearAt = tick
    g.reload = 1
  } else if (!g.target && g.hp < 55 && tick - g.hurtTick > 2 * TICK_HZ && !g.route[g.cursor]?.stair) {
    g.medicine = g.bag.findIndex(id => id === 'aid' || id === 'kit')
    if (g.medicine >= 0) {
      g.gearAt = tick
      g.heal = 1
      g.heading = g.yaw
    }
  }
}

export function makePatrols(state, solids, manifest) {
  state.traces ??= []
  const nav = sharedNavigation(solids)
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
      ...patrolDuty(points, index >= patrols.length, (manifest.seed ^ 0x6abae33) + Math.imul(index, 0x9e3779b1)),
      height: characters[defaultCharacter].height,
      standing: characters[defaultCharacter].height,
      ground: true,
      crouch: 0,
      standUntil: 0,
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
      aim: 1,
      kills: 0,
      botKills: 0,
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

  function advance(humans) {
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
        if (!humans.has(p) || range >= Math.min(g.duty.chase, state.radius) || !sight(g, p, solids)) lose(g, tick)
        else remember(g, p, tick)
      }
      recover(g, tick)
      if (g.target && !g.ammo && !g.reload) callBackup(g, state, solids)
      advancePatrol(g, nav, solids, state, g.target ? range : Infinity)
      if (!g.target) {
        g.wait = Math.round(g.duty.reaction * TICK_HZ)
        continue
      }
      g.wait--
      if (
        g.ammo && !g.reload && !g.heal && g.wait <= 0 &&
        Math.abs(wrap(bearing(g, p) - g.yaw)) < 0.16 &&
        Math.abs(Math.atan2(p.y + p.height * 0.65 - g.y - eyeLevel(g), Math.max(range, 0.1)) - g.pitch) < 0.13 &&
        tick - g.hurtTick > 4 &&
        sight(g, p, solids)
      ) {
        fire(g, p, range, state, solids)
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
        if (tier) g.gearUids[slot] = identify(gearId(slot, tier), {}).uid
      const box = fallenPack(g, solids)
      box.name = '巡逻背包'
      addDrop(box)
    }
  }
  return { advance, collect }
}
