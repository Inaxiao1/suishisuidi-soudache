// Isolated geometry check: does a perfectly aimed rifle trace hit a standing
// operator at the director's firing distance? Forward is (-sin yaw, -cos yaw).
import { sightOrigin, createTrace, advanceTrace, dispersion, aimOffset } from '../../src/simulation/fieldEffects.js'
import { spillwayWorld } from '../../server/map.js'
import { raiderProfile } from '../../server/raiderProfile.js'
import { STEP } from '../../src/simulation/timing.js'
import { gameStats } from '../../src/simulation/gameStats.js'

const world = spillwayWorld()
const gear = raiderProfile(21, 1).gear
const me = { x: -120, y: 0, z: 157, height: 1.69, slot: 0, gear, moduleOn: false, shotKey: 'k', aim: 1, recoil: 0, lateral: 0, bloom: 0, focus: 0, aimClock: 0, vx: 0, vz: 0, pain: 0, hp: 100, roll: 0 }
for (const [label, foe] of [['ahead', { x: -101, y: 0, z: 158.5, height: 1.68, hp: 100 }], ['cross', { x: -108, y: 0, z: 168, height: 1.68, hp: 100 }]]) {
  const eye = { x: me.x, y: me.y + me.height, z: me.z }
  const target = { x: foe.x, y: foe.y + 1.15, z: foe.z }
  const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z
  const pose = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }
  const trace = createTrace(me, sightOrigin(me, world.solids, pose.yaw), pose, world.solids, 1, 120)
  let result = null
  for (let i = 0; i < 20 && !result; i++) result = advanceTrace(trace, [foe], STEP)
  console.log(label, 'yaw', pose.yaw.toFixed(4), 'dir', JSON.stringify(trace.dir), 'wall', trace.wall.toFixed(2), 'result', result?.to ? result.zone + ' @' + result.distance.toFixed(2) : JSON.stringify(result?.wall ?? null))
}
