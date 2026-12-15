// Real loopback connections and the production decoder. No browser, AI,
// rendering or disk database. Use a finite match so that dropped snapshots,
// stalled clocks and duplicate settlement cause a failing exit status.
import { randomUUID } from 'node:crypto'
import { WebSocket } from 'ws'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { openGateway } from '../server/gateway.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { loadProfile } from '../src/application/profile.js'
import { TICK_HZ } from '../src/simulation/timing.js'

// Exercise the unmodified client decoder over ordered WebSockets. Delay both
// directions independently, while preserving TCP order even for bunched sends.
const delayTest = process.argv.includes('--jitter')
class DelayedSocket {
  constructor(url) {
    this.socket = new WebSocket(url)
    this.socket.onopen = (e) => this.onopen(e)
    this.socket.onmessage = (e) => this.queue('in', () => this.onmessage(e))
    this.socket.onerror = (e) => this.onerror(e)
    this.socket.onclose = (e) => this.onclose(e)
  }
  queue(key, deliver) {
    const channel = (this[key] ??= { n: 0, until: 0, jobs: [] })
    const now = performance.now()
    channel.until = Math.max(channel.until, now + 40 + ((channel.n++ * 37) % 61))
    channel.jobs.push({ due: channel.until, deliver })
    const flush = () => {
      while (channel.jobs.length && channel.jobs[0].due <= performance.now()) {
        const job = channel.jobs.shift()
        if (this.readyState === 1) job.deliver()
      }
      if (channel.jobs.length) setTimeout(flush, Math.max(1, channel.jobs[0].due - performance.now()))
    }
    if (channel.jobs.length === 1) flush()
  }
  get readyState() {
    return this.socket.readyState
  }
  send(data) {
    this.queue('out', () => this.socket.send(data))
  }
  close(code) {
    this.socket.close(code)
  }
}
const count = 48,
  seconds = 6,
  world = spillwayWorld()
const room = createRoom({
  world,
  id: randomUUID(),
  seed: 40,
  capacity: count,
  durationTicks: TICK_HZ * seconds,
})
const tickets = new Map()
const seats = Array.from({ length: count }, (_, i) => {
  const ticket = randomUUID(),
    profile = loadProfile().profile
  const id = 'guest' + i
  tickets.set(ticket, id)
  room.admit(id, profile, i % world.map.entries.length)
  return { ticket, profile, full: 0, delta: 0, sent: 0, last: null }
})
const host = await openGateway(room, tickets, { auto: false })
let interval
const errors = []
try {
  await Promise.all(
    seats.map(async (s) => {
      s.client = await connectRoom(host.url, s.ticket, {
        Socket: delayTest ? DelayedSocket : WebSocket,
        onState(state, kind) {
          s[kind]++
          s.last = state
        },
        onReject: (e) => errors.push(e.code),
      })
    }),
  )
  const start = performance.now()
  function input() {
    const tick = room.tick
    if (tick >= seconds * TICK_HZ - 15) return
    seats.forEach((s, i) => {
      if (
        s.client.send('move', { dx: 0, dz: 1, yaw: Math.sin(i + tick / 60) * 2, run: false, crouch: false })
      )
        s.sent++
    })
  }
  input()
  host.start()
  interval = setInterval(input, 100)
  while (!seats.every((s) => s.last.finished)) {
    assert.ok(performance.now() - start < 15000, 'socket delivery timed out')
    await wait(16)
  }
  const elapsedMs = Math.round(performance.now() - start)
  assert.deepEqual(errors, [])
  assert.equal(room.active, 0)
  for (const s of seats) {
    assert.equal(s.last.ack, s.sent)
    assert.equal(s.last.tick, seconds * TICK_HZ)
    assert.ok(s.sent > 0 && s.delta > 0)
    assert.equal(s.profile.runs, 1)
    assert.equal(s.profile.pending, undefined)
  }
  const total = (k) => seats.reduce((n, s) => n + s[k], 0)
  console.log(
    JSON.stringify({
      clients: count,
      simulatedOneWayDelayMs: delayTest ? [40, 100] : [0, 0],
      elapsedMs,
      ticks: room.tick,
      commands: total('sent'),
      full: total('full'),
      deltas: total('delta'),
      rejected: errors.length,
      settled: seats.length,
    }),
  )
} finally {
  clearInterval(interval)
  for (const s of seats) s.client?.close()
  await host.close()
}
