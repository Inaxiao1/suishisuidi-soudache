// Existing terrain consumers share the map plan. Exit checks depend on run state.
import { restriction } from './dispatch.js'
export {
  bounds, inner, level, depth, canal, bridges, roadsX, roadsZ, lines,
  courtyardShafts, shafts, relays, entries, outlets, blocks, links, districts,
  sector, extraPoints, patrolRoutes,
} from './content/maps/spillway.js'

export function exitStatus(e, p, power) {
  if (e.mode === 'pass' && ![...p.bag, ...p.secured].includes('pass')) return '需携门卡'
  if (e.mode === 'power' && power !== 0) return power < 0 ? '需接通电源' : Math.ceil(power) + ' 秒后就绪'
  return restriction(e, p)
}
export function canExit(e, p, power) {
  return (
    Math.abs((e.base || 0) - p.y) < 1.15 && Math.hypot(p.x - e.x, p.z - e.z) < 2.95 && !exitStatus(e, p, power)
  )
}
