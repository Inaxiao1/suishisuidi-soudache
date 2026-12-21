import { exitStatus } from '../../basin.js'
import { personalCapacity, slots, worth } from '../../cargo.js'
import { characterOf } from '../../content/characters.js'
import { searchPoint } from '../../content/maps/furnishing.js'
import { stream } from '../../dispatch.js'
import { clearLine, distance } from '../geometry.js'
import { inReach } from '../interaction.js'
import { TICK_HZ } from '../timing.js'
import { bearing, scanEvery, wrap } from './patrolMind.js'
import { availableExit, exitPost, guardMate, squadPlan, travelSeconds } from './raiderPlan.js'
import { chooseLoot, recover } from './raiderLoot.js'
import { createRaiderMotion, spaceApproach } from './raiderMotion.js'
import { createRaiderCombat } from './raiderCombat.js'
import { createRaiderNavigation, stepToCase } from './raiderNavigation.js'

const turn = (from, to) => wrap(from + Math.max(-0.54, Math.min(0.54, wrap(to - from))))
function stop(p, yaw, crouch = false, pitch = 0) {
  return { type: 'move', dx: 0, dz: 0, yaw: turn(p.yaw, yaw), pitch, run: false, crouch }
}

function approach(p, waypoint, tick, sprint) {
  const d = distance(p, waypoint)
  const heading = bearing(p, waypoint)
  // Look around without steering off the route. Slow down for corners.
  const glance = 0.13 * Math.sin(tick / 47) + 0.09 * Math.sin(tick / 29)
  const yaw = turn(p.yaw, heading + glance)
  const diff = wrap(heading - yaw)
  const pace = Math.abs(diff) > 1.3 ? 0 : Math.min(1, d * 0.97)
  return {
    type: 'move', yaw, pitch: 0.034 * Math.sin(tick / 39) - 0.047,
    dx: -Math.sin(diff) * pace, dz: Math.cos(diff) * pace,
    run: sprint && d > 1.7 && Math.abs(diff) < 0.48, crouch: false,
  }
}

export function createRaiders(world, seed, boxes) {
  const navigate = createRaiderNavigation(world)
  const plans = new Map()
  let serial = 0
  return function assign(seat, objective) {
    const { p } = seat
    const index = serial++
    const random = stream(seed ^ Math.imul(index + 1, 0x57ee29bd))
    const fight = createRaiderCombat(world.solids, stream(seed ^ Math.imul(index + 1, 0x7abb1fd1)), world.inside)
    const motion = createRaiderMotion(world, stream(seed ^ Math.imul(index + 1, 0xbb67ae89)))
    if (!plans.has(p.squadId)) plans.set(p.squadId, squadPlan(world.map, p, seed, plans.size, objective))
    const plan = plans.get(p.squadId)
    const visited = new Set(), skipped = new Set(), blocked = new Map()
    const caution = 0.6 + random() * 0.2
    let leaving = false, goal, pending, pause = 0, look = 0, tired = false
    let interest = 0, progress = 0, anchor = p, checkExit = 0, positioning = 0
    let capacity = personalCapacity(p), leg = 0, scout = false, nextSearch = 0
    let lastKill = 0, searches = 0, needSince = 0, quietUntil = 0, settled = false
    const delay = (base, spread) => Math.round((base + random() * spread) * TICK_HZ)

    function release() {
      if (goal && plan.claims.get(goal) === seat) plan.claims.delete(goal)
      goal = null
      seat.post = null
      settled = false
      positioning = 0
      skipped.clear()
    }
    function nextBox(state) {
      const { tick } = state
      while (plan.route[leg + 1]?.tick <= tick) leg++
      const hub = searches < plan.nearby && tick < 32 * TICK_HZ ? null : plan.route[leg]?.hub
      const needMeds = !p.meds && !p.bag.includes('aid') && !p.bag.includes('kit') && p.hp < 75
      const needAmmo = p.reserve < 25
      const roaming = tick < nextSearch && !needMeds && !needAmmo
      const pass = p.bag.includes('pass') || p.secured.includes('pass')
      const distanceToHub = hub && distance(p, hub)
      let best = Infinity, choice
      function consider(box) {
        const owner = plan.claims.get(box)
        if ((blocked.get(box) ?? 0) > tick || (owner && owner !== seat && !owner.report)) return
        const d = distance(p, box)
        const check = roaming && !box.dynamic
        if (check && d < 10) return
        if (!check && visited.has(box)) return
        if (!check && box.name === '保险箱' && !box.unlocked) return
        if (!check && box.name === '机密箱' && !pass && !box.opened) return
        if (!check && d < 16 && box.opened && !box.contents.length) return
        const supplies = (needMeds && box.name === '医疗箱') || (needAmmo && box.name === '补给箱')
        const value = box.dynamic ? 12 : supplies ? 68 : box.shipment ? 22 : box.room ? 14 : 0
        // Prefer this floor, but a short stairway beats a long detour.
        const route = hub && !box.dynamic ? distance(box, hub) *
          (needMeds || needAmmo ? 0.18 : distanceToHub < 48 ? 0.72 : 1.7) : 0
        const floor = 4.8 * Math.abs((box.base ?? 0) - p.y)
        const cost = d + route + floor + random() * Math.min(28, d * 0.55) - value
        if (cost < best) {
          best = cost
          choice = box
        }
      }
      for (const box of boxes) consider(box)
      // Do not sense a pack in another room, or chase every downed guard.
      const radius = needAmmo || needMeds ? 15 : 7
      for (const box of state.crates.around(p, radius)) {
        if (!box.dynamic || visited.has(box) || Math.abs(p.y - box.base) > 1.3) continue
        if (!needAmmo && !needMeds && box.name === '巡逻背包' && p.reserve > 55 && p.hp > 70) continue
        if (Math.abs(wrap(bearing(p, box) - p.yaw)) > 1.35 && distance(p, box) > 2.5) continue
        if (clearLine({ x: p.x, y: p.y + p.height, z: p.z },
          { x: box.x, y: box.base + 0.26, z: box.z }, world.solids)) consider(box)
      }
      scout = !!choice && roaming && !choice.dynamic
      if (choice) plan.claims.set(choice, seat)
      return choice
    }
    function finishBox(tick) {
      if (!scout) {
        visited.add(goal)
        // Once equipped, clear adjoining rooms and check approaches between
        // searches. A full or valuable pack makes the next search more selective.
        if (!goal.dynamic && seat.searched.has(goal.id)) {
          searches++
          const full = slots(p.bag) >= capacity * 0.72 || worth(p.bag) > 115000
          if (searches >= plan.nearby) nextSearch = tick + (full ? delay(47, 34) : delay(22, 24))
        }
      }
      blocked.set(goal, tick + 55 * TICK_HZ)
      release()
      pause = tick + (scout ? delay(3, 8) : delay(0.65, 2))
      look = wrap(p.yaw + (random() - 0.5) * (scout ? 4.4 : 2.2))
      return seat.focus ? { type: 'close' } : stop(p, look, true)
    }
    function search(tick) {
      if (scout || goal.calibration || (goal.opened && !goal.contents.length)) return finishBox(tick)
      // A counter or desk can block the latch at crouching eye height.
      const latch = searchPoint(goal)
      const low = latch.y < p.y + 1.17 && inReach(
        { x: p.x, y: p.y, z: p.z, height: p.height - 0.58 * (1 - p.crouch) }, goal, world.solids)
      const pitch = Math.atan2(latch.y - p.y - p.height, Math.max(0.3, distance(p, latch)))
      const inspect = () => stop(p, bearing(p, latch), low,
        Math.max(-0.86, Math.min(0.25, pitch)) + 0.039 * Math.sin(tick / 27))
      if (!seat.focus) {
        if (!goal.opened && goal.name === '机密箱' && !p.bag.includes('pass') && !p.secured.includes('pass'))
          return finishBox(tick)
        if (Math.abs(wrap(bearing(p, latch) - p.yaw)) > 0.32) return inspect()
        if (!positioning) positioning = tick + TICK_HZ
        const step = tick < positioning ? stepToCase(p, goal, world) : 0
        if (step) {
          const input = inspect()
          // One decision spans several physical steps. Approach at a walk
          // and start crouching before opening low containers.
          const speed = low ? characterOf(p).crouch : characterOf(p).walk
          input.dz = Math.min(1, step * TICK_HZ / (scanEvery * speed))
          return input
        }
        if ((low && p.crouch < 0.5) || Math.hypot(p.vx, p.vz) > 0.35) return inspect()
        interest = tick + delay(0.3, 0.4)
        return { type: 'open', box: goal.id }
      }
      // Keep holding crouch between inventory actions, including slow reveals.
      if (tick < interest) return inspect()
      const action = chooseLoot(seat, goal, skipped, capacity)
      if (action) {
        pending = goal.contents[action.index ?? action.src.index]
        interest = tick + delay(0.38, 0.45)
        return action
      }
      if (goal.revealed < goal.contents.length) return inspect()
      return finishBox(tick)
    }
    function departure(state) {
      if (plan.departing) return true
      if (state.tick < checkExit) return false
      checkExit = state.tick + 2 * TICK_HZ
      const gate = availableExit(world.map, p, state, plan, blocked, seat.squad)
      if (!gate) return false
      const travel = travelSeconds(p, gate)
      const critical = (p.hp < 42 && !p.meds) || (!p.reserve && !p.ammo && !p.otherAmmo)
      if (!critical) needSince = 0
      else if (!needSince) needSince = state.tick
      if (state.tick / TICK_HZ + travel < plan.until && p.clock > travel * 1.5) {
        // Try a supply room first. A single exhausted member does not
        // force every healthy squadmate out of the raid ahead of schedule.
        return critical && state.tick - needSince > (p.hp < 27 ? 28 : 80) * TICK_HZ
      }
      plan.departing = true
      plan.exit = gate
      return true
    }

    // Stagger route planning and perception. Between decisions the room
    // integrates the last ordinary movement input at the full simulation rate.
    return function decide(state) {
      const { tick } = state
      if ((tick - 1) % scanEvery !== index % scanEvery || p.hp <= 0 || p.traversal) return null
      if (pending) {
        if (seat.outcome === 'ok') capacity = personalCapacity(p)
        else if (seat.outcome !== 'stale') skipped.add(pending)
        pending = null
      }
      if (!leaving && p.kills > lastKill) {
        lastKill = p.kills
        // A nearby fallen pack is worth checking once the area is clear.
        if (!seat.focus && !goal?.dynamic) release()
      }
      const combat = fight(p, state)
      if (combat) {
        seat.post = null
        progress = tick
        pause = 0
        // Avoid immediately sprinting into the next room after hearing
        // footsteps or exchanging fire. Check the approach at walking pace.
        quietUntil = tick + (p.hp < 55 ? 7 : 3) * TICK_HZ
        if (seat.focus) return { type: 'close' }
        // Call for help at the sender's own position. The recipient must
        // still see or hear the contact before aiming or firing.
        if (seat.squad?.length > 1 && (combat.type === 'fire' ||
            (p.hurtTick && tick - p.hurtTick <= scanEvery))) {
          plan.signal = { id: p.id, x: p.x, y: p.y, z: p.z, until: tick + 5 * TICK_HZ }
        }
        return motion(p, state, combat)
      }
      // Crossing another live gate starts the same timer as a player.
      // Walk through it unless this is our stop or we cannot risk the detour.
      if (leaving && p.escape > 0) {
        if (!goal || (p.atExit !== goal.id && (!plan.departing || p.clock <= travelSeconds(p, goal))))
          return stop(p, p.yaw, true)
        if (p.atExit === goal.id) {
          const post = seat.post ??= exitPost(seat, goal, world)
          if (!post) return stop(p, p.yaw, true)
          if (distance(p, post) > 0.16) return { ...approach(p, post, tick, false), crouch: true }
          const yaw = post.yaw + 0.16 * Math.sin(tick / 39 + index)
          return { ...stop(p, yaw, true, -0.03), aim: Math.abs(wrap(yaw - p.yaw)) < 0.32 }
        }
      }
      if (p.heal || p.reload || p.switching) return stop(p, p.yaw, true)
      const supply = recover(seat, caution)
      if (supply) return supply
      if (!leaving && departure(state)) {
        leaving = true
        pause = 0
        release()
        if (seat.focus) return { type: 'close' }
      }
      const call = plan.signal
      if (!leaving && call && call.id !== p.id && tick < call.until && distance(p, call) < 45) {
        if (seat.focus) return { type: 'close' }
        progress = tick
        if (distance(p, call) < 6 && Math.abs(p.y - call.y) < 1.5)
          return stop(p, bearing(p, call) + 0.7 * Math.sin(tick / 32), true)
        const point = navigate(p, call, 3)
        if (point) return approach(p, point, tick, p.stamina > 18)
      }
      if (!leaving) {
        const angle = guardMate(seat, plan, tick, world.solids)
        if (angle !== undefined) {
          progress = tick
          pause = 0
          return { ...stop(p, angle, false, -0.03), aim: true }
        }
      }
      if (pause > tick) return stop(p, look + Math.sin(tick / 54) * 0.4, true)
      if (!goal) {
        goal = leaving ? availableExit(world.map, p, state, plan, blocked) : nextBox(state)
        anchor = { x: p.x, z: p.z }
        progress = tick
        if (!goal) {
          pause = tick + TICK_HZ
          look = p.yaw
          return stop(p, look, true)
        }
      }
      const reachable = !leaving && inReach(p, goal, world.solids)
      if (!leaving) {
        if (reachable && (settled || seat.focus || scout || distance(p, goal) < 1.38)) return search(tick)
      } else if (exitStatus(goal, p, state.power)) {
        release()
        return stop(p, p.yaw)
      }
      if (distance(p, anchor) > 2) {
        anchor = { x: p.x, z: p.z }
        progress = tick
      }
      // If the last few steps stall, resume normal pathfinding to the gate.
      if (leaving && seat.squad?.length > 1 && distance(p, goal) < 5 &&
          Math.abs(p.y - (goal.base ?? 0)) < 0.4 && tick - progress < 2 * TICK_HZ) {
        const post = seat.post ??= exitPost(seat, goal, world)
        if (post) return approach(p, post, tick, false)
      } else seat.post = null
      // Move up to the latch instead of stopping at the outer interaction
      // radius. Retain a legal longer reach across a counter or desk.
      const next = navigate(p, goal, leaving ? 1.8 : 1.38)
      if (reachable && (!next || distance(p, next) < 0.18 || tick - progress > 2 * TICK_HZ)) {
        settled = true
        return search(tick)
      }
      if (!next || tick - progress > TICK_HZ * 5) {
        blocked.set(goal, tick + (leaving ? 12 : 65) * TICK_HZ)
        release()
        return stop(p, p.yaw)
      }
      if (p.stamina < 12) tired = true
      if (p.stamina > 43) tired = false
      const cautious = !leaving && (tick < quietUntil || (goal.room && (p.hp < 55 || !p.armor)))
      const sprint = !tired && distance(p, goal) > (leaving ? 4 : scout ? 26 : cautious ? 17 : 9)
      const detour = spaceApproach(seat, next, world)
      if (detour) return approach(p, detour, tick, sprint)
      const input = approach(p, next, tick, sprint && (!next.stair || leaving))
      return motion(p, state, input, goal, next)
    }
  }
}
