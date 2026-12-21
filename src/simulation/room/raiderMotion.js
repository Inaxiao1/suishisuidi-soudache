import { clearLine, distance, floorAt, move } from '../geometry.js'
import { findTraversal } from '../traversal.js'
import { TICK_HZ } from '../timing.js'
import { bearing, wrap } from './patrolMind.js'
import { passable } from './raiderNavigation.js'

// Bend the next few steps around a visible teammate. In a narrow passage
// leave the navigation target alone and let the person ahead go first.
export function spaceApproach(seat, next, world) {
  const { p, squad } = seat
  if (!squad || squad.length < 2 || next.stair || !p.ground || p.slide) return
  const length = distance(p, next)
  if (length < 1.45) return
  const x = (next.x - p.x) / length, z = (next.z - p.z) / length
  let front = 2.3, side, headOn
  for (const mate of squad) {
    const q = mate.p
    if (q === p || mate.report || q.hp <= 0 || Math.abs(q.y - p.y) > 0.65) continue
    const dx = q.x - p.x, dz = q.z - p.z
    const along = dx * x + dz * z, across = x * dz - z * dx
    if (along < -0.1 || along > front || Math.abs(across) > 1.05) continue
    if (!clearLine({ x: p.x, y: p.y + 0.9, z: p.z }, { x: q.x, y: q.y + 0.9, z: q.z }, world.solids)) continue
    front = along
    headOn = Math.abs(across) < 0.18
    side = Math.abs(across) > 0.06 ? -Math.sign(across) : p.id < q.id ? -1 : 1
  }
  if (!side) return
  const ahead = Math.min(length, 1.6)
  const point = { x: p.x + x * ahead - z * side, z: p.z + z * ahead + x * side, y: p.y }
  if (passable(p, point, world)) return point
  if (headOn) {
    point.x += 2 * z * side
    point.z -= 2 * x * side
    if (passable(p, point, world)) return point
  }
  if (front > 0.1) {
    const pace = Math.min(1, Math.max(0.02, front - 0.85))
    return { x: p.x + x * pace, z: p.z + z * pace }
  }
}

function clearRun(p, world, length, jumping) {
  const speed = Math.hypot(p.vx, p.vz)
  const n = Math.ceil(length / 0.32)
  const dx = p.vx / speed * length / n, dz = p.vz / speed * length / n
  const probe = { x: p.x, z: p.z, y: p.y, ground: true }
  for (let i = 0; i < n; i++) {
    // Keep a full standing envelope beyond a slide. A jump also needs
    // headroom through the entire arc and a stable landing surface.
    const overhead = jumping ? 1.08 * Math.sin(Math.PI * (i + 1) / n) : 0
    if (move(probe, dx, dz, world.solids, 0.34, 1.7 + overhead) < length / n - 0.005 ||
        !world.inside(probe.x, probe.z)) return false
    const y = floorAt(probe, world.solids)
    if (Math.abs(y - p.y) > 0.22) return false
    probe.y = y
  }
  return true
}

function shortcut(p, goal, world, actors) {
  const ledge = findTraversal(p, world.solids)
  if (!ledge?.vault) return false
  // The player controller checks the sill. Also reserve a clear landing
  // and run-out, so a high window or another operator stops this shortcut.
  for (const extra of [0, 0.55]) {
    const end = {
      x: p.x + ledge.dx * (ledge.length + extra),
      z: p.z + ledge.dz * (ledge.length + extra), y: ledge.top,
    }
    if (!world.inside(end.x, end.z) || Math.abs(floorAt(end, world.solids) - p.y) > 0.26 ||
        distance(end, goal) >= distance(p, goal) ||
        actors.around(end, 0.8).some(q => q !== p && Math.abs(q.y - p.y) < 1.5)) return false
  }
  return true
}

// A manoeuvre replaces a normal command, never the position. The room still
// checks the sprint, stamina, traversal, slide and recovery gates on receipt.
export function createRaiderMotion(world, random) {
  let until = 0
  return (p, state, moveInput, goal, next) => {
    const { tick } = state
    if (moveInput.type !== 'move' || tick < until || !p.ground || p.traversal ||
        p.crouch > 0.32 || p.stamina < 32 || p.slide || p.reload || p.heal || p.switching || p.escape) return moveInput
    const range = goal ? distance(p, goal) : Infinity
    if (goal && range > 3 && Math.abs(wrap(bearing(p, goal) - p.yaw)) < 0.7 &&
        shortcut(p, goal, world, state.actors)) {
      until = tick + TICK_HZ * 2
      return { type: 'jump' }
    }
    if (p.sprint < 0.76 || Math.hypot(p.vx, p.vz) < 4.8 || next?.stair) return moveInput
    const contact = !goal
    const hurt = p.hurtTick > 0 && p.hurtTick !== p.fallTick && tick - p.hurtTick < TICK_HZ * 0.42
    const corner = next && distance(p, next) < 6 && Math.abs(wrap(bearing(p, next) - p.yaw)) > 0.43
    const entering = range > 6 && range < 11
    if (!contact && !corner && !entering && !hurt) return moveInput
    // One decision per approach. Do not keep rolling every frame on the
    // same corner or chain jumps in a firefight.
    until = tick + TICK_HZ * 3
    if (random() > (hurt ? 0.87 : contact ? 0.64 : corner ? 0.32 : 0.24)) return moveInput
    const jumping = !entering && random() < (contact ? 0.3 : 0.42)
    if ((jumping && findTraversal(p, world.solids)) || !clearRun(p, world, jumping ? 4.9 : 5.4, jumping))
      return moveInput
    until = tick + TICK_HZ * (12 + 12 * random())
    return { type: jumping ? 'jump' : 'slide' }
  }
}
