import { reliefDelay } from './relief.js'
import { SPRINT_GATE } from '../../action.js'
import { sightOrigin, sightPitch } from '../fieldEffects.js'
import { clearLine, distance } from '../geometry.js'
import { INPUT_TTL } from '../protocol.js'
import { equipped, loadedRounds } from '../weaponSlots.js'
import { STEP, TICK_HZ } from '../timing.js'
import { bearing, scanEvery, sidestep, soundRange, wrap } from './patrolMind.js'
import { passable } from './raiderNavigation.js'

const friend = (p, other) => p.squadId && p.squadId === other.squadId
const turn = (angle, limit) => Math.max(-limit, Math.min(limit, angle))

// A teammate crossing the line of sight should interrupt a burst, not absorb it.
function crossing(p, eye, point, actors) {
  const x = point.x - eye.x, z = point.z - eye.z
  for (const other of actors) {
    if (other === p || !friend(p, other) || other.hp <= 0) continue
    const t = ((other.x - eye.x) * x + (other.z - eye.z) * z) / (x * x + z * z)
    if (!(t > 0 && t < 1)) continue
    const y = eye.y + (point.y - eye.y) * t
    if (y >= other.y && y < other.y + other.height + 0.2 &&
        Math.hypot(other.x - eye.x - x * t, other.z - eye.z - z * t) < 0.5) return true
  }
  return false
}

// Evaluate a small fan around the current feet. A crouched head must be
// hidden from the last seen direction, with room to actually step there.
// No nav-grid search per combat scan and no knowledge of hidden enemies.
export function findCover(p, seen, world) {
  const angle = bearing(p, seen), c = Math.cos(angle), s = Math.sin(angle)
  const origin = { x: seen.x, y: seen.y + 0.42, z: seen.z }
  const head = p.y + p.height + 0.58 * p.crouch - 0.45
  for (const r of [0, 1.25, 2.25, 3.35]) {
    for (const a of [1, -1, 0.72, -0.72, 0]) {
      const back = r * Math.sqrt(1 - a * a)
      const x = p.x + c * a * r + s * back, z = p.z - s * a * r + c * back
      if (!world.inside(x, z) || clearLine(origin, { x, z, y: head }, world.solids, true) ||
          clearLine(origin, { x, z, y: p.y + 0.6 }, world.solids, true)) {
        if (!r) break
        continue
      }
      const point = { x, y: p.y, z }
      if (!r || passable(p, point, world)) return point
    }
  }
}

// One private memory per runner. Only the current scan may produce a shot.
// Return ordinary player commands, leaving cooldown, spread, damage, ammunition,
// recovery and interaction cancellation to the same room as human players.
export function createRaiderCombat(solids, random, inside = () => true, skill = null) {
  const world = { solids, inside }
  const range = skill ? skill.range : 36 + random() * 14
  const reaction = skill ? skill.reactionMin + random() * skill.reactionSpan : 0.32 + random() * 0.25
  const inaccuracy = skill ? skill.inaccuracyMin + random() * skill.inaccuracySpan : 0.88 + random() * 0.4
  const lag = skill ? skill.lagMin + random() * skill.lagSpan : 0.4 + random() * 0.4
  const turnYaw = skill ? skill.turnYaw : 0.37
  const turnPitch = skill ? skill.turnPitch : 0.23
  const headAimChance = skill ? skill.headAimChance : 0
  const burstMin = skill ? skill.burstMin : 2
  const burstSpan = skill ? skill.burstSpan : 3
  const burstPauseMin = skill ? skill.burstPauseMin : 0.33
  const burstPauseSpan = skill ? skill.burstPauseSpan : 0.48
  const listenMax = skill ? skill.listenRange : 28
  const coverHpRatio = skill ? skill.coverHpRatio : 0.8
  const healHpRatio = skill ? skill.healHpRatio : 0.62
  const dodgeMin = skill ? skill.dodgeIntervalMin : 0.65
  const dodgeSpan = skill ? skill.dodgeIntervalSpan : 0.78
  let seen, target, until = 0, disengage = 0, avoidUntil = 0
  let lastId, lastSight = -Infinity, lastPoint
  let ready = 0, burst = 0, dodge = 0, side = 0, listen = 0, lastMove = 0
  let cover, checkCover = 0, retreatUntil = 0
  let aimHead = false
  return (p, state) => {
    if (p.hp <= 0 || p.traversal) return null
    const { tick } = state
    const hurt = p.hurtTick && p.hurtTick !== p.fallTick && tick - p.hurtTick <= scanEvery
    if (seen && (tick >= until || tick >= disengage)) {
      if (tick >= disengage) avoidUntil = tick + TICK_HZ * 6
      seen = target = null
      cover = null
    }
    const radius = tick < avoidUntil && !hurt ? 10 : range + 6
    const actors = state.actors.around(p, Math.min(state.radius ?? radius, radius))
    const eye = sightOrigin(p, solids)
    let enemy, noise, point, score = Infinity, loudest = 0
    for (const q of actors) {
      if (p === q || q.hp <= 0 || friend(p, q)) continue
      const d = distance(p, q), dy = Math.abs(q.y - p.y)
      const shot = q.firedAt && tick - q.firedAt <= scanEvery
      // A noise can turn us toward an opening. It cannot confirm a target.
      if (!seen && tick >= listen && d < listenMax) {
        const radius = soundRange(q, tick, 10, listenMax)
        const gap = d + dy * 3
        if (radius - gap > loudest) {
          const clear = clearLine(eye, { x: q.x, y: q.y + 0.85, z: q.z }, solids)
          const weight = radius * (clear ? 1 : 0.49) - gap
          if (weight > loudest) {
            loudest = weight
            const cell = clear ? 3 : 5
            noise = { x: Math.round(q.x / cell) * cell, z: Math.round(q.z / cell) * cell, y: p.y + 1 }
          }
        }
      }
      const prior = target === q.id
      const arc = Math.abs(wrap(bearing(p, q) - p.yaw))
      // A distant, unaware sentry is not worth exposing the squad. Respond
      // to a shot or a close threat, even on the way out with little ammo.
      if (q.bot && !prior && !shot && !hurt) {
        const facing = Math.abs(wrap(bearing(q, p) - q.yaw)) < 0.95
        const danger = q.mode === 'track' || facing
        const avoid = p.hp < 50 || p.reserve < 30
        if (d > (danger ? 25 : avoid ? 10 : 16)) continue
      }
      const cost = d + arc * 5 - (prior ? 5 : 0)
      if (cost >= score || arc > (prior ? 1.48 : 1.04) || d > range + (prior ? 6 : -6 * q.crouch)) continue
      const aimHeight = aimHead ? 0.86 : 0.66
      const torso = { x: q.x, y: q.y + q.height * aimHeight, z: q.z }
      if (Math.abs(Math.atan2(torso.y - eye.y, d) - p.pitch) > 0.85) continue
      if (!clearLine(eye, torso, solids, true)) {
        // The torso can be hidden behind a desk or window sill.
        torso.y = q.y + q.height * (aimHead ? 0.66 : 0.87)
        if (!clearLine(eye, torso, solids, true)) continue
      }
      score = cost
      point = torso
      enemy = q
    }
    // The reticle trails a moving opponent. Never extrapolate using a hidden
    // actor's velocity or predicted destination.
    const prior = enemy && target === enemy.id ? seen : null
    if (enemy) {
      if (target !== enemy.id) {
        // A guard briefly passing behind a door frame is still expected at
        // that opening. Preserve the initial delay and any pause between
        // bursts. Only a new visual sample may confirm the same contact.
        const returning = enemy.id === lastId && tick - lastSight < TICK_HZ * 0.78 &&
          distance(point, lastPoint) < 3 && Math.abs(point.y - lastPoint.y) < 1
        ready = returning ? Math.max(ready, tick + TICK_HZ * Math.min(0.16, reaction * 0.6))
          : tick + TICK_HZ * (reaction + score * 0.004 + reliefDelay(enemy))
        burst = 0
        aimHead = headAimChance > 0 && random() < headAimChance
        if (!returning) dodge = 0
      }
      target = enemy.id
      lastId = target
      lastSight = tick
      lastPoint = point
      until = tick + TICK_HZ * (1.4 + reaction)
    } else {
      target = null
      if (hurt) {
        const direction = p.yaw - p.hurtAngle
        point = { x: p.x - 7 * Math.sin(direction), y: p.y + 1, z: p.z - 7 * Math.cos(direction) }
      } else if (!seen && noise) {
        point = noise
        listen = tick + 3 * TICK_HZ
      }
      if (point) until = tick + TICK_HZ * 1.1
    }
    if (!point && !seen) return null
    if (!seen) disengage = tick + TICK_HZ * (6 + random() * 4)
    if (point) seen = point
    const d = distance(eye, seen)
    const heading = wrap(bearing(eye, seen) - p.yaw)
    const slope = Math.atan2(seen.y - eye.y, d) - p.pitch
    const yaw = wrap(p.yaw + turn(heading, turnYaw))
    const pitch = sightPitch(p.pitch + turn(slope, turnPitch))
    const occupied = p.heal || p.reload || p.switching || p.request
    if (p.escape || p.slide || !p.ground || tick >= retreatUntil) cover = null
    if (enemy && !cover && !p.escape && !p.slide && p.ground && d > 1.8 && tick >= checkCover &&
        (p.reload || p.heal || (hurt && p.hp < p.maxHp * coverHpRatio))) {
      cover = findCover(p, seen, world)
      checkCover = tick + TICK_HZ
      retreatUntil = tick + 1.65 * TICK_HZ
    }
    const hiding = cover && distance(p, cover) < 0.28
    // Do not start a long action in the first gap between peeks. Behind
    // actual cover or during an extraction we can commit to first aid.
    const safe = !enemy && (hiding || p.escape ||
      (!cover && !hurt && tick - lastSight > TICK_HZ * (d < 8 ? 1.2 : 0.65)))
    if (!occupied) {
      if (safe && p.meds > 0 && p.hp < p.maxHp * healHpRatio) return { type: 'heal' }
      if (p.slot === 1 || (!p.ammo && (d < 10 || !p.reserve))) {
        for (const [slot, key] of [[0, 'weapon'], [3, 'secondary'], [2, 'sidearm']])
          if (slot !== p.slot && equipped(p.gear, slot) && loadedRounds(p, key)) return { type: 'switch', slot }
        // No loaded backup. Only draw the blade within a few steps of contact.
        if (!p.reserve && p.slot !== 1 && enemy && d < 3.5) return { type: 'switch', slot: 1 }
        if (!p.reserve && d >= 3.5) return null
      }
      if (p.slot !== 1 && p.reserve && (!p.ammo || (safe && p.ammo < p.magSize * 0.3)))
        return { type: 'reload' }
    }

    const melee = p.slot === 1
    // A fire command does not renew the movement input. Keep the aim button
    // held across longer bursts by periodically sending another move.
    if (enemy && !occupied && tick >= ready && tick - lastMove < INPUT_TTL &&
        !p.swing && !p.slide && p.wait <= STEP &&
        p.sprint <= SPRINT_GATE && (melee ? d < 2 : p.ammo && (d < 5 || p.aim > 0.7)) &&
        Math.abs(heading) < 0.1 && Math.abs(slope) < 0.12 && !crossing(p, eye, point, actors)) {
      if (!burst) {
        burst = melee ? 1 : burstMin + Math.floor(burstSpan * random())
        aimHead = headAimChance > 0 && random() < headAimChance
      }
      burst--
      if (!burst) ready = tick + TICK_HZ * (burstPauseMin + random() * burstPauseSpan)
      const moving = prior ? Math.min(1, distance(point, prior) / 0.56) : 0
      const error = (0.018 + 0.29 / Math.max(3, d)) * inaccuracy * (1 + 0.48 * moving + (p.pain ? 0.55 : 0))
      const trail = prior ? turn(wrap(bearing(eye, prior) - yaw), 0.14) * lag : 0
      return {
        type: 'fire',
        yaw: wrap(yaw + trail + (random() * 2 - 1) * error),
        pitch: sightPitch(pitch + (random() * 2 - 1) * error * 0.47),
      }
    }
    if (hurt || tick >= dodge) {
      const preferred = side ? -side : random() < 0.5 ? 1 : -1
      side = sidestep(p, seen, solids, preferred)
      dodge = tick + TICK_HZ * (dodgeMin + random() * dodgeSpan)
    }
    if (cover) {
      const diff = wrap(bearing(p, cover) - yaw)
      const pace = hiding ? 0 : Math.min(1, distance(p, cover) * 2)
      lastMove = tick
      return {
        type: 'move', yaw, pitch, run: false, crouch: hiding,
        dx: -Math.sin(diff) * pace, dz: Math.cos(diff) * pace,
        aim: !occupied && !!enemy && d > 3,
      }
    }
    const backing = occupied || (!melee && d < 4)
    const hold = p.escape || (occupied && !enemy)
    const closing = Math.abs(heading) < 0.6 && (melee ? d > 1.6 :
      !enemy && d > 5 && p.hp > 65 && !p.pain && !hurt)
    lastMove = tick
    return {
      type: 'move', yaw, pitch, run: false,
      dx: hold || melee ? 0 : side * (backing || hurt ? 0.88 : 0.43),
      dz: hold ? 0 : backing ? -0.42 : closing ? 0.54 : 0,
      crouch: !!p.escape || !!occupied,
      aim: !melee && !occupied && d > 3,
    }
  }
}
