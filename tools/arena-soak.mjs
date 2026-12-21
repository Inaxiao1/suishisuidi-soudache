// Two independent, disposable Toy accounts on a real lobby and a separate
// worker. Drive legal client commands on the production map and clock.
import { openWeb } from '../server/web.js'
import { openWorker } from '../server/worker.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'

const origin = 'http://127.0.0.1:15649'
const dataDir = mkdtempSync(join(tmpdir(), 'arena-soak-'))
const nodeToken = randomUUID()
const hold = createServer()
await once(hold.listen(0, '127.0.0.1'), 'listening')
const port = hold.address().port
await new Promise(resolve => hold.close(resolve))
const w = { id: 'arena', publicWs: 'ws://127.0.0.1:' + port, internalUrl: 'http://127.0.0.1:' + port + '/internal', maxMatches: 2, maxPlayers: 12 }
const master = await openWeb({ dataDir, nodeToken, workers: [w], profileAuth: true, toy: { id: '12345678', secret: randomUUID(), origins: [origin] } })
const worker = await openWorker({ port, nodeToken, masterUrl: master.origin, allowedOrigins: [origin], nodeId: w.id })
const players = [], sockets = []
async function call(i, op, data = {}) {
  const headers = { Origin: origin, 'Content-Type': 'application/json' }
  if (i != null) Object.assign(headers, { Authorization: 'Bearer ' + players[i].bearer, 'X-Player': players[i].user.id })
  const r = await fetch(master.origin + '/api/' + op, { method: 'POST', headers, body: JSON.stringify(data) })
  const result = await r.json()
  assert.equal(r.status, 200, op + ' ' + (result.error || ''))
  return result
}
class Socket extends WebSocket {
  constructor(url, protocols) { super(url, protocols, { origin, handshakeTimeout: 3500 }) }
}
async function connect(i, matchId, remote) {
  const seat = await call(i, 'seat', { matchId })
  assert.equal(!!seat.wsUrl, remote)
  sockets[i] = await connectRoom(seat.wsUrl || master.origin.replace('http:', 'ws:') + '/play/' + matchId,
    seat.ticket, { Socket, protocols: ['spillway', remote ? 'seat.' + seat.wsToken : 'toy.' + players[i].bearer] })
}
async function waitFor(check, timeout = 5000) {
  const start = Date.now()
  while (!(await check())) {
    assert.ok(Date.now() - start < timeout, 'timeout: ' + check.toString())
    await delay(100)
  }
}
try {
  await master.workers.refresh()
  for (const name of ['北山', '远海', '留守']) players.push(await call(null, 'toy', { profileId: 'local-' + name, nickname: name, cloud: null }))
  const party = { mode: 'duel', capacity: 1, multiNode: true }
  const queued = await call(0, 'create', { ...party, launch: 'queue' })
  assert.equal((await call(0, 'leave', { stamp: queued.room.stamp })).room, null)
  const busy = await call(2, 'create', { ...party, launch: 'start' })
  await call(0, 'social', { kind: 'add', target: players[1].user.id })
  await call(1, 'social', { kind: 'accept', target: players[0].user.id })
  await call(0, 'create', { ...party, capacity: 2, arenaZone: 'b1' })
  await call(0, 'invite', { target: players[1].user.id })
  const { invitation } = (await call(1, 'state')).hub
  assert.equal(invitation.duel, true)
  const { room } = await call(1, 'respond', { id: invitation.id, accept: true })
  for (const i of [0, 1]) await call(i, 'ready', { stamp: room.stamp, ready: true, multiNode: true })
  const match = (await call(0, 'start', { stamp: room.stamp })).room.matchId
  for (const i of [0, 1]) await connect(i, match, true)
  console.log('queue cancel, invitation, ready, worker WS OK')
  let round = 0, route, rejoined = false, ended = 0
  const start = Date.now()
  while (Date.now() - start < 135000) {
    await delay(68)
    const rows = sockets.map(s => s.read())
    if (rows.some(s => s.finished)) break
    const a = rows[0].arena
    if (a.round !== round) {
      round = a.round
      route = [0, 0]
      console.log('round', round, a.loadoutName, rows[0].self.x, a.myScore, a.enemyScore)
      assert.equal(rows[0].self.hp, 100)
      assert.equal(rows[0].self.x, round % 2 ? -28 : 28)
    }
    if (a.phase !== 'fight') continue
    if (round === 2 && !rejoined) {
      sockets[1].close()
      await delay(350)
      await connect(1, match, true)
      assert.equal(sockets[1].read().arena.round, round)
      rejoined = true
      console.log('worker reconnect OK')
    }
    const winner = (round - 1) % 2
    for (const i of [0, 1]) {
      const { x, z, ammo } = rows[i].self
      const side = i === winner ? -1 : 1
      const [tx, tz] = [[14 * side, -119], [14 * side, -110], [2 * side, -110]][route[i]] ?? [x, z]
      if (Math.hypot(x - tx, z - tz) < 0.64 && route[i] < 3) route[i]++
      if (route[i] < 3) sockets[i].send('move', { dx: 0, dz: 1, run: true, crouch: false, yaw: Math.atan2(x - tx, z - tz) })
      else {
        const target = rows[1 - i].self
        const pose = { yaw: Math.atan2(x - target.x, z - target.z), pitch: -0.08 }
        sockets[i].send('move', { dx: 0, dz: 0, run: false, crouch: false, aim: true, ...pose })
        if (i === winner && route[1 - i] === 3) sockets[i].send(ammo ? 'fire' : 'reload', ammo ? pose : {})
      }
    }
    if (a.phaseTimer < 67) throw Error(JSON.stringify(rows.map(s => [s.self.x, s.self.z, s.self.hp, s.self.ammo, route])))
  }
  await waitFor(() => sockets.every(s => s.read().finished))
  assert.ok(rejoined)
  for (const [i, s] of sockets.entries()) {
    const { result } = s.read()
    assert.deepEqual([result.win, result.arena.rounds, result.arena.myScore], [!i, 5, 3 - i])
    assert.equal(result.arena.rank, null)
    assert.ok(result.arena.stats.hits > 0)
    await waitFor(async () => (await call(i, 'state')).room?.phase === 'lobby')
    const state = await call(i, 'state')
    assert.equal(state.profile.credits, players[i].profile.credits + (i ? 500 : 1500))
    for (const k of ['gear', 'condition', 'gearUids', 'prepared', 'stash', 'secured', 'runs', 'arena'])
      assert.deepEqual(state.profile[k], players[i].profile[k], k)
    await call(i, 'leave', { stamp: state.room.stamp })
    ended++
  }
  assert.equal(ended, 2)
  console.log('worker BO5 3:2, rewards, RP and extraction inventory OK')
  await call(2, 'leave', { matchId: busy.room.matchId })
  for (const i of [0, 1]) await call(i, 'create', { ...party, launch: 'queue' })
  let ranked
  await waitFor(async () => (ranked = (await call(0, 'state')).room.matchId))
  for (const i of [0, 1]) await connect(i, ranked, false)
  await waitFor(() => sockets.every(s => s.read().arena.phase === 'fight'), 8000)
  sockets[1].send('abandon')
  await waitFor(() => sockets.every(s => s.read().finished))
  for (const [i, s] of sockets.entries()) {
    const { result } = s.read()
    for (let n = 0; n < 2; n++) {
      const state = await call(i, 'state')
      assert.equal(state.profile.arena.games, 1)
      assert.equal(state.profile.arena.rp, result.arena.rank.afterRp)
      assert.equal(state.profile.credits, players[i].profile.credits + (i ? 500 : 9500))
      assert.deepEqual(state.profile.stash, players[i].profile.stash)
    }
  }
  console.log('master ranked, forfeit, RP once OK')
} finally {
  for (const s of sockets) s.close()
  await master.close()
  await worker.close()
  rmSync(dataDir, { recursive: true, force: true })
}
