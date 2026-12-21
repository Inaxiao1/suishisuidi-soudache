import { clearLine, distance } from '../simulation/geometry.js'
import { TICK_HZ } from '../simulation/timing.js'
import { strideLength } from './peerMotion.js'

// Public animation state only. A new sighting or reconnect does not replay
// the action that was in progress before the listener entered the area.
const cues = { search: 'open', heal: 'heal', reload: 'equip', switch: 'rustle' }
export function createPeerSounds(raid) {
  const { sound, world, p } = raid
  const tracks = new Map()
  function sample({ players, tick }) {
    for (const other of players) {
      const d = Math.hypot(p.x - other.x, p.y - other.y, p.z - other.z)
      if (d > Math.max(66, other.audible ?? 0)) continue
      const prev = tracks.get(other.id)
      if (prev?.tick === tick) continue
      const row = { actor: other, tick, phase: 0 }
      tracks.set(other.id, row)
      if (!prev || tick < prev.tick || tick - prev.tick > 0.5 * TICK_HZ) continue
      const last = prev.actor
      const pan = ((other.x - p.x) * Math.cos(p.yaw) - (other.z - p.z) * Math.sin(p.yaw)) / Math.max(1, d)
      if (other.action === 'fire' && other.actionTick !== last.actionTick &&
          d <= (other.audible ?? (other.slot === 1 ? 5 : 47)))
        sound.effect(other.slot === 1 ? 'slash' : 'incoming', pan, 0.68 / (1 + d * 0.09))
      if (d >= 16) continue
      const sliding = other.slide > 0
      const landed = other.ground && last.ground === false
      const cue = sliding && !last.slide ? 'slide'
        : other.climbPhase && !last.climbPhase ? 'rustle'
          : d < 8 && other.action !== last.action ? cues[other.action] : null
      if (!sliding && !landed && other.ground && other.moving && !other.climbPhase) {
        const gap = distance(other, last)
        const speed = gap * TICK_HZ / (tick - prev.tick)
        if (gap < 2 && speed < 9) row.phase = prev.phase + 2 * gap / strideLength(speed, other.crouch)
      }
      if (!cue && !landed && row.phase < 1) continue
      const clear = clearLine({ x: p.x, y: p.y + p.height, z: p.z },
        { x: other.x, y: other.y + 0.85, z: other.z }, world.solids)
      const gain = (clear ? 1 : 0.32) / (1 + d * 0.13)
      if (cue) sound.effect(cue, pan, gain * (cue === 'slide' ? 0.67 : 0.5))
      if (landed || row.phase >= 1) {
        row.phase %= 1
        const level = landed ? 0.92 : other.crouch > 0.5 ? 0.22 : other.sprint > 0.5 ? 0.82 : 0.54
        raid.footstep(other, pan, level * gain, landed)
      }
    }
    for (const [id, row] of tracks) if (row.tick !== tick) tracks.delete(id)
  }
  return { sample, clear: () => tracks.clear() }
}
