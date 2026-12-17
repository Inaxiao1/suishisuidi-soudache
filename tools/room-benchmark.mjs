// Measures one process, including encoding snapshots, but no network or browser.
import { performance } from 'node:perf_hooks'
import { strict as assert } from 'node:assert'
import { loadProfile } from '../src/application/profile.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { command } from '../src/simulation/protocol.js'
import { PUBLICATION_TICKS, publicationBatch, publicationPhase } from '../server/view.js'
import { serializeFrame } from '../src/simulation/replication.js'
import { planSpawns } from '../server/placements.js'
const world = spillwayWorld()
const count = 48
const frames = TICK_HZ * 10
const warmup = TICK_HZ * 2
const f = (n) => Number(n.toFixed(3))
function run(clustered, patrols = false) {
  const id = clustered ? '集中' : patrols ? '分散含巡逻' : '分散'
  const room = createRoom({ id, world, seed: 40, capacity: count, patrols })
  const points = planSpawns(world, count, { spread: true })
  const actors = Array.from({ length: count }, (_, n) => ({
    peer: room.admit(
      'p' + n,
      loadProfile().profile,
      clustered ? 0 : points[n].entry,
      clustered ? undefined : points[n].spawn,
    ),
    phase: publicationPhase(n, count),
    seq: 0,
    last: null,
  }))
  let deltaBytes = 0,
    nearby = 0,
    measured = 0,
    samples = 0,
    fullBytes = 0,
    maxDelta = 0
  const times = [],
    batches = []
  for (let i = 0; i < warmup + frames; i++) {
    const start = performance.now()
    if (i % 6 === 0)
      for (const [n, a] of actors.entries()) {
        const state = a.peer.send(
          command(id, ++a.seq, 'move', {
            dx: 0,
            dz: 1,
            run: false,
            crouch: false,
            yaw: Math.sin(i / 90 + n) * 3,
          }),
        )
        assert.equal(state, 'queued')
      }
    room.step()
    const batch = publicationBatch()
    const pairs = []
    for (const a of actors) {
      if (room.tick % PUBLICATION_TICKS !== a.phase) continue
      const snap = a.peer.read(batch)
      assert.ok(!snap.finished)
      const { data } = serializeFrame(a.last, snap, batch.edits, true)
      const size = Buffer.byteLength(data)
      if (i >= warmup) {
        samples++
        deltaBytes += size
        maxDelta = Math.max(maxDelta, size)
        nearby += snap.players.length
        pairs.push(snap)
      }
      a.last = snap
    }
    if (i >= warmup) {
      const dt = performance.now() - start
      times.push(dt)
      if (pairs.length) batches.push(dt)
      // The hypothetical uncompressed baseline isn't part of server cost.
      for (const snapshot of pairs) fullBytes += Buffer.byteLength(JSON.stringify(snapshot))
      measured += dt
    }
  }
  times.sort((a, b) => a - b)
  batches.sort((a, b) => a - b)
  const percentile = (samples, p) => f(samples[Math.ceil(samples.length * p) - 1])
  return {
    distribution: id,
    players: count,
    ticks: frames,
    hz: TICK_HZ,
    publishHz: TICK_HZ / PUBLICATION_TICKS,
    nearby: f(nearby / samples),
    averageMs: f(measured / frames),
    p95Ms: percentile(times, 0.95),
    p99Ms: percentile(times, 0.99),
    sendP95Ms: percentile(batches, 0.95),
    maxMs: f(times.at(-1)),
    overBudget: times.filter((t) => t > 1000 / TICK_HZ).length,
    fullBytes: Math.round(fullBytes / samples),
    deltaBytes: Math.round(deltaBytes / samples),
    maxDelta,
    perClientKiBps: f(deltaBytes / count / (frames / TICK_HZ) / 1024),
  }
}
console.log(JSON.stringify([run(false), run(true), run(false, true)], null, 2))
