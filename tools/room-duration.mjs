// Accelerated 20-minute simulation. All 48 clients stay in motion around
// their assigned entry until timeout. Includes AOI and encoding, not network I/O.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { createRoom } from '../server/room.js'
import { planSpawns } from '../server/placements.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { TICK_HZ, RAID_SECONDS } from '../src/simulation/timing.js'
import { command } from '../src/simulation/protocol.js'
import { PUBLICATION_TICKS, publicationBatch, publicationPhase } from '../server/view.js'
import { serializeFrame } from '../src/simulation/replication.js'
const world = spillwayWorld()
const id = 'duration'
const room = createRoom({ id, world, seed: 40 })
const actors = planSpawns(world, 48, { spread: true }).map(({ entry, spawn }, i) => {
  const profile = loadProfile().profile
  const peer = room.admit('agent-' + i, profile, entry, spawn)
  return { profile, peer, previous: peer.read(), seq: 0, phase: publicationPhase(i, 48) }
})
const total = TICK_HZ * RAID_SECONDS,
  times = new Float64Array(total)
let bytes = 0,
  frames = 0,
  commands = 0
const start = performance.now()
for (let i = 0; i < total; i++) {
  const t = performance.now()
  if (i % 6 === 0)
    for (const [n, a] of actors.entries()) {
      const phase = (i / TICK_HZ) * 1.8 + n
      const yaw = Math.atan2(Math.sin(phase), Math.cos(phase))
      const status = a.peer.send(
        command(id, ++a.seq, 'move', { dx: 0, dz: 1, yaw, run: false, crouch: false }),
      )
      assert.equal(status, 'queued')
      commands++
    }
  room.step()
  const batch = publicationBatch()
  for (const a of actors) {
    if (room.tick % PUBLICATION_TICKS !== a.phase && room.tick !== total) continue
    const current = a.peer.read(batch)
    const packet = serializeFrame(a.previous, current, batch.edits, true)
    bytes += Buffer.byteLength(packet.data)
    frames++
    a.previous = current
  }
  times[i] = performance.now() - t
}
const seconds = (performance.now() - start) / 1000
for (const { profile, previous, seq } of actors) {
  assert.equal(previous.finished, true)
  assert.equal(previous.result.reason, 'timeout')
  assert.equal(previous.ack, seq)
  assert.equal(profile.runs, 1)
  assert.equal(profile.pending, undefined)
}
assert.equal(room.active, 0)
times.sort()
const percentile = (n) => +times[Math.ceil(n * total) - 1].toFixed(3)
console.log(
  JSON.stringify({
    players: actors.length,
    simulatedSeconds: RAID_SECONDS,
    wallSeconds: +seconds.toFixed(2),
    ticks: room.tick,
    commands,
    frames,
    bytes,
    settled: actors.length,
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    maxMs: percentile(1),
    overBudget: times.filter((t) => t > 1000 / TICK_HZ).length,
  }),
)
