import { exitStatus } from '../basin.js'
import { EXIT_SECONDS } from './timing.js'

// One rule for a local run and all members of a room. A loss wins a tie.
export function advanceExtraction(p, exits, power, dt) {
  const nearby = exits.find(
    (e) => Math.abs((e.base || 0) - p.y) < 1.15 && Math.hypot(p.x - e.x, p.z - e.z) < 2.95,
  )
  const blocked = nearby ? exitStatus(nearby, p, power) : ''
  let tone = false
  if (nearby && !blocked) {
    if (p.atExit !== nearby.id) p.escape = 0
    p.atExit = nearby.id
    const before = p.escape
    p.escape += dt
    if (Math.abs(p.escape - Math.round(p.escape)) < 1e-9) p.escape = Math.round(p.escape)
    tone = Math.floor(before) !== Math.floor(p.escape)
  } else {
    p.escape = 0
    p.atExit = null
  }
  const lost = p.hp <= 0 || p.clock <= 0
  const win = !lost && p.escape >= EXIT_SECONDS
  if (win) p.departed = nearby.id
  return { blocked, tone, win, finished: lost || win }
}
