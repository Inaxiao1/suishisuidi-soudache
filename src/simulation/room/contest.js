import { canReload, fillMagazine } from '../ammo.js'
// Headless game actions. No command carries a target, a result or an elapsed
// time. All actors finish moving before same-tick contacts are evaluated.
import { advanceTrigger, pulse, sample, SWING_SECONDS } from '../../action.js'
import { advanceReload, reloadLength } from '../../reload.js'
import { wearCost } from '../../kit.js'
import { sightOrigin, createTrace, advanceTrace, losses } from '../fieldEffects.js'
import { advanceSwitch, startSwitch } from '../weaponSlots.js'
import { STEP } from '../timing.js'

export function initActions(p) {
  Object.assign(p, {
    slideDir: { x: 0, z: 0 },
    shotsFired: 0,
    hits: 0,
    gunShots: 0,
    gunHits: 0,
    headshots: 0,
    damageDealt: 0,
    botKills: 0,
    hurtTick: 0,
    hurtAngle: 0,
    hitTick: 0,
    actionTick: 0,
    firedAt: 0,
    searching: false,
    request: null,
  })
}

export function cancelInput(p) {
  p.fireBuffer = 0
  p.request = null
  p.searching = false
}

export function actionLabel(p, tick) {
  if (p.heal) return 'heal'
  if (p.reload) return 'reload'
  if (p.switching) return 'switch'
  if (p.searching) return 'search'
  return p.firedAt && tick - p.firedAt < 6 ? 'fire' : 'idle'
}

function reload(p) {
  p.reloadEmpty = p.ammo === 0
  p.reloadTime = reloadLength(p.reloadEmpty)
  p.reload = 1
}

export function requestAction(p, msg, tick) {
  switch (msg.type) {
    case 'slide': {
      const speed = Math.hypot(p.vx, p.vz)
      if (!p.ground || p.slide || p.sprint <= 0.63 || p.stamina <= 17 || speed < 0.01) return 'denied'
      p.slide = 0.71
      p.stamina -= 17
      p.slideDir = { x: p.vx / speed, z: p.vz / speed }
      return 'ok'
    }
    case 'reload':
      if (p.reload || p.heal || p.switching || !canReload(p))
        return 'denied'
      reload(p)
      break
    case 'heal':
      if (p.hp >= p.maxHp || !p.meds || p.heal || p.reload || p.switching) return 'denied'
      p.heal = 1
      break
    case 'switch':
      if (!startSwitch(p, msg.slot)) return 'denied'
      break
    case 'fire':
      if (p.reload || p.heal || p.switching || p.swing || p.request) return 'denied'
      p.yaw = msg.yaw
      p.pitch = msg.pitch
      if (p.slot === 1 || p.ammo) {
        // One buffered click may wait for the shared simulation cadence.
        // An input burst cannot accumulate extra future attacks.
        p.request = { yaw: msg.yaw, pitch: msg.pitch }
        return 'ok'
      }
      if (!canReload(p)) return 'empty'
      reload(p)
      break
    default:
      return 'denied'
  }
  cancelInput(p)
  p.actionTick = tick
  return 'ok'
}

const silent = () => {}
export function advanceActions(p) {
  p.pain = Math.max(0, (p.pain || 0) - STEP)
  p.swing = Math.max(0, p.swing - STEP / SWING_SECONDS)
  advanceSwitch(p, STEP)
  if (advanceReload(p, STEP, silent)) return fillMagazine(p)
  if (p.heal) {
    p.heal = Math.max(0, p.heal - STEP / 2.25)
    if (p.heal < 1e-9) {
      p.heal = 0
      p.meds--
      p.hp = Math.min(p.maxHp, p.hp + 55)
    }
  }
}

// Commands contain only the view pose. The room owns the cadence, gear,
// source, sample number, contacts and lifetime of every in-flight event.
export function advanceContact(p, state, solids) {
  const pose = p.request
  const trigger = advanceTrigger(p, STEP, false, !!pose && !p.fireBuffer)
  if (!p.fireBuffer) p.request = null
  if (!trigger || !pose) return
  const now = state.tick * STEP
  sample(p, now)
  p.actionTick = p.firedAt = state.tick
  p.shotsFired++
  if (p.slot !== 1) p.gunShots = (p.gunShots || 0) + 1
  const trace = createTrace(
    p,
    sightOrigin(p, solids, pose.yaw),
    pose,
    solids,
    p.shotsFired,
    state.radius,
  )
  state.traces.push(trace)
  p.audible = trace.stats?.sound ?? 5
  if (p.slot === 1) {
    p.swing = 1
    p.wait = 0.55
  } else {
    p.ammo--
    pulse(p, now, p.shotsFired)
    sample(p, now)
  }
}
export function sweepContacts(state, active, contacts) {
  if (!state.traces.length) return
  const pending = []
  for (const trace of state.traces) {
    if (trace.from.bot ? trace.from.hp <= 0 : !active.some((seat) => seat.p === trace.from)) continue
    const hit = advanceTrace(trace, state.actors.around(trace.origin, trace.limit))
    if (!hit) pending.push(trace)
    else if (hit.to && !(hit.from.bot && hit.to.bot)) contacts.push(hit)
  }
  state.traces = pending
}

// Measure the uninterrupted descent from its apex to the collision floor.
// Snapping to the floor on the last tick must not add a tick of damage.
export function resolveLanding(p, tick, previousY) {
  if (p.traversal || p.vy > 0) {
    p.fallStart = undefined
    return
  }
  if (!p.ground) {
    p.fallStart = Math.max(previousY, p.fallStart ?? previousY)
    return
  }
  const height = (p.fallStart ?? p.y) - p.y
  p.fallStart = undefined
  if (height <= 3 || p.hp <= 0) return
  const loss = Math.min(p.hp, Math.ceil((height - 3) * 12))
  p.hp -= loss
  p.pain = 0.45
  p.fallTick = p.hurtTick = tick
  p.fallLoss = loss
  if (!p.hp) cancelInput(p)
}

export function resolveContact(
  { from, to, precise, points = from.slot === 1 ? 75 : precise ? 56 : 36, armorPoints, ammoLevel },
  tick,
) {
  if (to.hp <= 0 || (from.squadId && from.squadId === to.squadId)) return
  const { healthLoss, armorLoss } = losses(to.hp, to.armor, points, armorPoints, ammoLevel)
  to.armor -= armorLoss
  wearCost(to, armorLoss)
  to.hp -= healthLoss
  to.pain = 0.45
  to.hurtTick = tick
  const angle = Math.atan2(from.x - to.x, to.z - from.z) + to.yaw
  to.hurtAngle = Math.atan2(Math.sin(angle), Math.cos(angle))
  from.hits++
  from.damageDealt = (from.damageDealt || 0) + Math.round(healthLoss + armorLoss)
  if (from.slot !== 1) {
    from.gunHits = (from.gunHits || 0) + 1
    if (precise) from.headshots = (from.headshots || 0) + 1
  }
  from.hitTick = tick
  from.precise = precise
  from.eliminated = to.hp === 0
  if (from.eliminated) from.kills++
  if (from.eliminated && (to.bot || to.raider)) from.botKills++
}
