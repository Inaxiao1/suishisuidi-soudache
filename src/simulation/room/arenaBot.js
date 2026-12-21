import { inArenaBounds } from '../../content/arena.js'
import { ARENA_START_RP, botSkillFromRp } from '../../content/rank.js'
import { stream } from '../../dispatch.js'
import { distance } from '../geometry.js'
import { bearing, scanEvery, wrap } from './patrolMind.js'
import { createRaiderCombat } from './raiderCombat.js'
import { createRaiderMotion } from './raiderMotion.js'
import { createRaiderNavigation } from './raiderNavigation.js'

const turn = (from, to, maxStep = 0.54) => wrap(from + Math.max(-maxStep, Math.min(maxStep, wrap(to - from))))

function stop(p, yaw, crouch = false, pitch = 0, maxStep = 0.54) {
  return { type: 'move', dx: 0, dz: 0, yaw: turn(p.yaw, yaw, maxStep), pitch, run: false, crouch }
}

function approach(p, waypoint, tick, sprint, maxStep = 0.54) {
  const d = distance(p, waypoint)
  const heading = bearing(p, waypoint)
  const glance = 0.12 * Math.sin(tick / 41) + 0.08 * Math.sin(tick / 23)
  const yaw = turn(p.yaw, heading + glance, maxStep)
  const diff = wrap(heading - yaw)
  const pace = Math.abs(diff) > 1.3 ? 0 : Math.min(1, d * 0.97)
  return {
    type: 'move',
    yaw,
    pitch: 0.028 * Math.sin(tick / 35) - 0.03,
    dx: -Math.sin(diff) * pace,
    dz: Math.cos(diff) * pace,
    run: sprint && d > 2.2 && Math.abs(diff) < 0.5,
    crouch: false,
  }
}

export function createArenaBot(world, seed, zone, botRp = ARENA_START_RP) {
  let serial = 0
  const bots = []
  const skill = botSkillFromRp(botRp)
  const navTurn = 0.44 + skill.skill * 0.24
  return {
    skill,
    assign(seat) {
      const { p } = seat
      const index = serial++
      const random = stream(seed ^ Math.imul(index + 1, 0x62b7e53f))
      const inside = (x, z) => inArenaBounds(zone.bounds, x, z, p.y)
      const arenaWorld = { ...world, inside }
      let fight = createRaiderCombat(world.solids, stream(seed ^ Math.imul(index + 1, 0x3f84d5b5)), inside, skill)
      const motion = createRaiderMotion(arenaWorld, stream(seed ^ Math.imul(index + 1, 0x93c467e3)))
      const navigate = createRaiderNavigation(arenaWorld)
      const pt = zone.point
      const authored = Array.isArray(zone.waypoints) && zone.waypoints.length ? zone.waypoints : [pt]
      const lanes = [...authored, zone.spawns[0], zone.spawns[1]]
      let laneIndex = Math.floor(random() * authored.length)
      let switchAt = 0

      const reset = () => {
        fight = createRaiderCombat(
          world.solids,
          stream((seed + index * 97 + p.kills * 13) ^ 0x3f84d5b5),
          inside,
          skill,
        )
        switchAt = 0
        laneIndex = Math.floor(random() * authored.length)
      }
      bots.push({ reset })

      return function decide(state) {
        const { tick } = state
        if ((tick - 1) % scanEvery !== index % scanEvery || p.hp <= 0 || p.traversal) return null
        const arena = state.arena
        if (arena && arena.phase !== 'fight') {
          return stop(p, bearing(p, pt), false, 0.02, navTurn)
        }
        const combat = fight(p, state)
        if (combat) return motion(p, state, combat)
        if (p.heal || p.reload || p.switching) return stop(p, p.yaw, true, 0, navTurn)
        const pointActive = arena?.viewFor?.(seat)?.point?.active
        let goal = pointActive ? pt : lanes[laneIndex]
        if (!pointActive) {
          if (tick >= switchAt || distance(p, goal) < 3.2) {
            laneIndex = (laneIndex + 1 + Math.floor(random() * (lanes.length - 1))) % lanes.length
            goal = lanes[laneIndex]
            switchAt = tick + Math.round(130 - skill.skill * 35)
          }
        }
        if (pointActive && distance(p, pt) < Math.max(1.4, pt.radius * 0.65) && Math.abs(p.y - pt.y) < 1.8) {
          const scanYaw = p.yaw + (0.35 + skill.skill * 0.25) * Math.sin(tick / 16 + index)
          return { ...stop(p, scanYaw, random() < 0.35 + skill.skill * 0.25, 0, navTurn), aim: true }
        }
        const next = navigate(p, goal, pointActive ? 1.5 : 2.5)
        if (!next) {
          return approach(p, goal, tick, p.stamina > 20, navTurn)
        }
        return motion(p, state, approach(p, next, tick, p.stamina > 20, navTurn), goal, next)
      }
    },
    resetAll() {
      for (const b of bots) b.reset()
    },
  }
}
