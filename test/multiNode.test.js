import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { openWeb } from '../server/web.js'
import { openWorker } from '../server/worker.js'
import { openLobby } from '../server/onlineLobby.js'
import { spillwayWorld } from '../server/map.js'
import { connectRoom } from '../src/adapters/roomClient.js'

const world = spillwayWorld()

async function freePort() {
  const server = net.createServer()
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function until(check, label = '等待多节点同步超时', timeoutMs = 8000) {
  const end = Date.now() + timeoutMs
  while (!check()) {
    assert.ok(Date.now() < end, label)
    await delay(15)
  }
}

async function makeMaster(t, { workerSpec, nodeToken, maxMatches = 2, maxPlayers = 24, loadMs, readyWaitMs = 400 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-mn-'))
  const dataDir = join(dir, 'data')
  const registrationKey = randomUUID()
  const master = await openWeb({
    dataDir,
    registrationKey,
    world,
    maxMatches,
    maxPlayers,
    loadMs,
    readyWaitMs,
    nodeToken,
    workers: workerSpec ? [workerSpec] : [],
    workerPollMs: 60000,
  })
  t.after(async () => {
    await master.close()
    rmSync(dir, { recursive: true, force: true })
  })
  async function call(session, op, body = {}, expectedStatus = 200) {
    const headers = { Origin: master.origin, 'Content-Type': 'application/json' }
    if (session.cookie) headers.Cookie = session.cookie
    if (session.id) headers['X-Player'] = session.id
    const res = await fetch(master.origin + '/api/' + op, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
    const cookie = res.headers.get('set-cookie')?.split(';')[0]
    if (cookie) session.cookie = cookie
    const data = await res.json()
    assert.equal(res.status, expectedStatus, `${op} -> ${res.status}: ${JSON.stringify(data)}`)
    if (data.user?.id) session.id = data.user.id
    return data
  }
  async function register(name, multiNode = true) {
    const s = {}
    const state = await call(s, 'register', { name, registrationKey, ...(multiNode ? { multiNode: true } : null) })
    s.state = state
    return s
  }
  return { master, call, register }
}

test('多节点：新客户端调度至 Worker 并完成 WS 对战/校验/结算，旧客户端仍留主服本地', async (t) => {
  const nodeToken = randomBytes(24).toString('base64url')
  const workerPort = await freePort()
  const workerSpec = {
    id: 'wenzhou',
    publicWs: `ws://127.0.0.1:${workerPort}`,
    internalUrl: `http://127.0.0.1:${workerPort}/internal`,
    maxMatches: 2,
    maxPlayers: 24,
  }
  const { master, call, register } = await makeMaster(t, { workerSpec, nodeToken })
  const worker = await openWorker({
    host: '127.0.0.1',
    port: workerPort,
    nodeId: 'wenzhou',
    world,
    nodeToken,
    masterUrl: master.origin,
    allowedOrigins: ['https://www.bilibilitoy.com'],
    maxMatches: 2,
    maxPlayers: 24,
  })
  t.after(() => worker.close())
  await master.workers.refresh()
  assert.equal(master.workers.list()[0].healthy, true)

  // Match #1 (tie-breaker prefers local master)
  const localUser = await register('主服玩家1', true)
  const localCreated = await call(localUser, 'create', {
    mode: 'squad',
    capacity: 1,
    revision: localUser.state.revision,
    launch: 'start',
    multiNode: true,
  })
  const localSeat = await call(localUser, 'seat', { matchId: localCreated.room.matchId })
  assert.equal(localSeat.wsUrl, undefined)

  // Match #2 (old client without multiNode stays pinned to local master)
  const oldUser = await register('旧版客户端', false)
  const oldCreated = await call(oldUser, 'create', {
    mode: 'squad',
    capacity: 1,
    revision: oldUser.state.revision,
    launch: 'start',
  })
  const oldSeat = await call(oldUser, 'seat', { matchId: oldCreated.room.matchId })
  assert.equal(oldSeat.wsUrl, undefined)

  // Leave old match so local has 1/2 (ratio 0.5) while worker has 0/2 (ratio 0)
  await call(oldUser, 'leave', { matchId: oldCreated.room.matchId })

  // Match #3 (multiNode client gets scheduled onto worker)
  const remoteUser = await register('温州玩家1', true)
  const remoteCreated = await call(remoteUser, 'create', {
    mode: 'squad',
    capacity: 1,
    revision: remoteUser.state.revision,
    launch: 'start',
    multiNode: true,
  })
  const remoteSeat = await call(remoteUser, 'seat', { matchId: remoteCreated.room.matchId })
  assert.equal(remoteSeat.wsUrl, `ws://127.0.0.1:${workerPort}/play/${remoteCreated.room.matchId}`)
  assert.equal(typeof remoteSeat.wsToken, 'string')
  assert.equal(remoteSeat.wsToken.length, 43)
  assert.equal(worker.active(), 1)

  // Wrong origin and wrong token must be rejected
  await assert.rejects(
    () =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(remoteSeat.wsUrl, ['spillway', 'seat.' + remoteSeat.wsToken], {
          origin: 'https://evil.invalid',
        })
        ws.once('open', () => { ws.close(); resolve() })
        ws.once('error', reject)
      }),
  )
  await assert.rejects(
    () =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(remoteSeat.wsUrl, ['spillway', 'seat.' + 'a'.repeat(43)], {
          origin: 'https://www.bilibilitoy.com',
        })
        ws.once('open', () => { ws.close(); resolve() })
        ws.once('error', reject)
      }),
  )

  class ToySocket extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols, { origin: 'https://www.bilibilitoy.com' })
    }
  }
  // Valid WS connects directly to worker and settles result back to master SQLite
  const peer = await connectRoom(remoteSeat.wsUrl, remoteSeat.ticket, {
    Socket: ToySocket,
    protocols: ['spillway', 'seat.' + remoteSeat.wsToken],
  })
  t.after(() => peer.close())
  await until(() => peer.read()?.tick >= 1, '等待 Worker 推送开局帧')

  let masterState = null
  for (let i = 0; i < 60; i++) {
    masterState = await call(remoteUser, 'state', { multiNode: true })
    if (masterState.room?.phase === 'playing') break
    await delay(25)
  }
  assert.equal(masterState.room?.phase, 'playing')

  peer.send('abandon')
  let settled = null
  for (let i = 0; i < 100; i++) {
    settled = await call(remoteUser, 'state', { multiNode: true })
    if (settled.room === null && settled.profile?.runs === 1) break
    await delay(25)
  }
  assert.equal(settled.room, null)
  assert.equal(settled.profile.runs, 1)
  assert.equal(settled.profile.pending, undefined)
  // Lease released: player can sell/edit stash immediately
  await call(remoteUser, 'sell', { revision: settled.revision, index: 0 })

  // Also test remote worker 2-player loading dropout and partial timeout
  const pA = await register('温州队长', true)
  const pB = await register('温州队员', true)
  const party = await call(pA, 'create', { mode: 'squad', capacity: 2, multiNode: true })
  await call(pB, 'join', { code: party.room.code, multiNode: true })
  const stA = await call(pA, 'state', { multiNode: true })
  const stB = await call(pB, 'state', { multiNode: true })
  await call(pA, 'ready', { ready: true, revision: stA.revision, stamp: stA.room.stamp, multiNode: true })
  const stB2 = await call(pB, 'state', { multiNode: true })
  await call(pB, 'ready', { ready: true, revision: stB2.revision, stamp: stB2.room.stamp, multiNode: true })
  const stA2 = await call(pA, 'state', { multiNode: true })
  const started = await call(pA, 'start', { stamp: stA2.room.stamp, multiNode: true })
  const seatA = await call(pA, 'seat', { matchId: started.room.matchId })
  assert.ok(seatA.wsUrl?.startsWith(`ws://127.0.0.1:${workerPort}/play/`))
  const peerA = await connectRoom(seatA.wsUrl, seatA.ticket, {
    Socket: ToySocket,
    protocols: ['spillway', 'seat.' + seatA.wsToken],
  })
  t.after(() => peerA.close())
  await until(() => peerA.read()?.tick === 0, '等待 A 连接 Worker 载入阶段')
  // Partial readyWaitMs timeout drops B and auto-starts A
  await until(() => peerA.read()?.tick >= 1, '等待 Worker 在超时剔除 B 后自动开局', 5000)
  const afterB = await call(pB, 'state', { multiNode: true })
  assert.equal(afterB.profile.runs, 0)
  assert.equal(afterB.room.settled, true)
  peerA.send('abandon')
  let doneA = null
  for (let i = 0; i < 100; i++) {
    doneA = await call(pA, 'state', { multiNode: true })
    if (doneA.room?.phase === 'lobby' && doneA.profile?.runs === 1) break
    await delay(25)
  }
  assert.equal(doneA.profile.runs, 1)
  assert.equal(doneA.room.phase, 'lobby')
  await call(localUser, 'leave', { matchId: localCreated.room.matchId })
})

test('多节点：Worker 派发失败时无感回退至主服本地', async (t) => {
  const nodeToken = randomBytes(24).toString('base64url')
  const fake = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/internal/health') {
      res.writeHead(200)
      res.end(JSON.stringify({ ok: true, id: 'broken', activeMatches: 0, activePlayers: 0, maxMatches: 2, maxPlayers: 24, matchIds: [] }))
      return
    }
    res.writeHead(503)
    res.end(JSON.stringify({ error: 'down' }))
  })
  await once(fake.listen(0, '127.0.0.1'), 'listening')
  t.after(() => new Promise((resolve) => fake.close(resolve)))
  const fakePort = fake.address().port
  const { master, call, register } = await makeMaster(t, {
    nodeToken,
    workerSpec: {
      id: 'broken',
      publicWs: `ws://127.0.0.1:${fakePort}`,
      internalUrl: `http://127.0.0.1:${fakePort}/internal`,
      maxMatches: 2,
      maxPlayers: 24,
    },
  })
  await master.workers.refresh()

  // Occupy local slot 1/2 so match #2 attempts the broken worker and falls back locally
  const u1 = await register('占位玩家', true)
  const c1 = await call(u1, 'create', { mode: 'squad', capacity: 1, revision: u1.state.revision, launch: 'start', multiNode: true })
  const u2 = await register('回退玩家', true)
  const c2 = await call(u2, 'create', { mode: 'squad', capacity: 1, revision: u2.state.revision, launch: 'start', multiNode: true })
  const seat2 = await call(u2, 'seat', { matchId: c2.room.matchId })
  assert.equal(seat2.wsUrl, undefined)
  assert.equal(seat2.matchId, c2.room.matchId)
  await call(u1, 'leave', { matchId: c1.room.matchId })
  await call(u2, 'leave', { matchId: c2.room.matchId })
})

test('多节点：Worker 失联或重启丢失对局时主服自动释放租约并恢复中断档案', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-mn-crash-'))
  let clock = 1000
  let healthOk = true
  let matchIds = []
  const nodeToken = randomBytes(24).toString('base64url')
  const fake = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/internal/health') {
      if (!healthOk) {
        res.writeHead(503)
        res.end('{}')
        return
      }
      res.writeHead(200)
      res.end(JSON.stringify({ ok: true, id: 'w1', activeMatches: matchIds.length, activePlayers: 0, maxMatches: 2, maxPlayers: 24, matchIds }))
      return
    }
    if (req.method === 'POST' && req.url === '/internal/matches') {
      req.on('data', () => {})
      req.on('end', () => {
        res.writeHead(200)
        res.end(JSON.stringify({ ok: true }))
      })
      return
    }
    res.writeHead(200)
    res.end(JSON.stringify({ ok: true }))
  })
  await once(fake.listen(0, '127.0.0.1'), 'listening')
  const fakePort = fake.address().port
  const lobby = openLobby({
    world,
    profileFile: join(dir, 'store.sqlite'),
    now: () => clock,
    maxMatches: 2,
    maxPlayers: 24,
    nodeToken,
    workerPollMs: 60000,
    workers: [{
      id: 'w1',
      publicWs: `ws://127.0.0.1:${fakePort}`,
      internalUrl: `http://127.0.0.1:${fakePort}/internal`,
      maxMatches: 2,
      maxPlayers: 24,
    }],
  })
  t.after(async () => {
    await lobby.close()
    await new Promise((resolve) => fake.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  })
  await lobby.workers.refresh()
  const u1 = { id: 'u1', name: '甲' }
  const u2 = { id: 'u2', name: '乙' }
  lobby.action(u1, 'create', { mode: 'squad', capacity: 1, revision: lobby.action(u1, 'state').revision, launch: 'start', multiNode: true })
  const r2 = lobby.action(u2, 'create', { mode: 'squad', capacity: 1, revision: lobby.action(u2, 'state').revision, launch: 'start', multiNode: true })
  const matchId = r2.room.matchId
  await lobby.prepareSeat(u2, matchId)
  // Simulate worker crash & restart with empty matchIds
  healthOk = false
  await lobby.workers.refresh()
  clock += 31000
  lobby.sweep()
  const recovered = lobby.action(u2, 'state', { multiNode: true })
  assert.equal(recovered.room.phase, 'lobby')
  assert.equal(recovered.room.notice, '战场节点离线，装备已保留')
  assert.equal(recovered.profile.runs, 0)
  lobby.action(u2, 'leave')
  // Verify healthy-but-missing matchId recovery too
  healthOk = true
  matchIds = []
  await lobby.workers.refresh()
  const r3 = lobby.action(u2, 'create', { mode: 'squad', capacity: 1, revision: lobby.action(u2, 'state').revision, launch: 'start', multiNode: true })
  await lobby.prepareSeat(u2, r3.room.matchId)
  clock += 11000
  lobby.sweep()
  assert.equal(lobby.action(u2, 'state', { multiNode: true }).room.phase, 'lobby')
})

test('多节点：已开局但 deploy 延迟窗口内退场不会误删重连令牌或破坏整局 deploy 持久化', async (t) => {
  const nodeToken = randomBytes(24).toString('base64url')
  const workerPort = await freePort()
  const workerSpec = {
    id: 'wenzhou-race',
    publicWs: `ws://127.0.0.1:${workerPort}`,
    internalUrl: `http://127.0.0.1:${workerPort}/internal`,
    maxMatches: 2,
    maxPlayers: 24,
  }
  const { master, call, register } = await makeMaster(t, { workerSpec, nodeToken, readyWaitMs: 60000 })

  // Proxy master /internal/match-event so we can hold started/deploy in flight
  let holdDeploy = true
  const heldEvents = []
  let failDeployOnce = true
  const seenTypes = []
  const proxy = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', async () => {
      const raw = Buffer.concat(chunks)
      let parsed = null
      try { parsed = JSON.parse(raw.toString('utf8')) } catch {}
      if (parsed?.type) seenTypes.push(parsed.type)
      if (parsed?.type === 'started' && holdDeploy) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end('{"ok":true}')
        return
      }
      if (parsed?.type === 'deploy' && holdDeploy) {
        if (failDeployOnce) {
          failDeployOnce = false
          res.writeHead(503, { 'Content-Type': 'application/json' })
          res.end('{"error":"transient"}')
          return
        }
        await new Promise((resolve) => heldEvents.push(resolve))
      }
      const upstream = await fetch(master.origin + req.url, {
        method: req.method,
        headers: {
          Authorization: req.headers.authorization || '',
          'Content-Type': req.headers['content-type'] || 'application/json',
        },
        body: raw,
      })
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' })
      res.end(await upstream.text())
    })
  })
  await once(proxy.listen(0, '127.0.0.1'), 'listening')
  t.after(() => new Promise((resolve) => proxy.close(resolve)))
  const proxyOrigin = `http://127.0.0.1:${proxy.address().port}`

  const worker = await openWorker({
    host: '127.0.0.1',
    port: workerPort,
    nodeId: 'wenzhou-race',
    world,
    nodeToken,
    masterUrl: proxyOrigin,
    allowedOrigins: ['https://www.bilibilitoy.com'],
    maxMatches: 2,
    maxPlayers: 24,
  })
  t.after(() => worker.close())
  await master.workers.refresh()

  // Occupy local 1/2 so the 2-player raid schedules on worker
  const filler = await register('主服占位', true)
  const fillerCreated = await call(filler, 'create', {
    mode: 'squad',
    capacity: 1,
    revision: filler.state.revision,
    launch: 'start',
    multiNode: true,
  })

  const pA = await register('竞态甲', true)
  const pB = await register('竞态乙', true)
  const party = await call(pA, 'create', { mode: 'squad', capacity: 2, multiNode: true })
  await call(pB, 'join', { code: party.room.code, multiNode: true })
  const stA = await call(pA, 'state', { multiNode: true })
  const stB = await call(pB, 'state', { multiNode: true })
  await call(pA, 'ready', { ready: true, revision: stA.revision, stamp: stA.room.stamp, multiNode: true })
  const stB2 = await call(pB, 'state', { multiNode: true })
  await call(pB, 'ready', { ready: true, revision: stB2.revision, stamp: stB2.room.stamp, multiNode: true })
  const stA2 = await call(pA, 'state', { multiNode: true })
  const started = await call(pA, 'start', { stamp: stA2.room.stamp, multiNode: true })
  const seatA = await call(pA, 'seat', { matchId: started.room.matchId })
  const seatB = await call(pB, 'seat', { matchId: started.room.matchId })
  assert.ok(seatA.wsUrl && seatB.wsUrl)

  class ToySocket extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols, { origin: 'https://www.bilibilitoy.com' })
    }
  }
  const peerA = await connectRoom(seatA.wsUrl, seatA.ticket, {
    Socket: ToySocket,
    protocols: ['spillway', 'seat.' + seatA.wsToken],
  })
  const peerB = await connectRoom(seatB.wsUrl, seatB.ticket, {
    Socket: ToySocket,
    protocols: ['spillway', 'seat.' + seatB.wsToken],
  })
  t.after(() => { peerA.close(); peerB.close() })

  // Worker has already started (tick >= 1) while deploy is held in flight on WAN
  await until(() => peerA.read()?.tick >= 1 && peerB.read()?.tick >= 1, '等待双人开局帧')
  await until(() => heldEvents.length >= 1, '等待 deploy 进入转发队列')
  // Master still thinks match is loading; leaving now must be rejected (409) without breaking deploy or wsToken
  const beforeLeave = await call(pB, 'state', { multiNode: true })
  assert.equal(beforeLeave.room.phase, 'loading')
  await call(pB, 'leave', { matchId: started.room.matchId }, 409)
  const afterLeaveAttempt = await call(pB, 'state', { multiNode: true })
  assert.equal(afterLeaveAttempt.room.phase, 'playing')

  // Release held deploy; both players must commit and pB can still reconnect with its original wsToken
  holdDeploy = false
  while (heldEvents.length) heldEvents.shift()()

  peerB.close()
  const peerB2 = await connectRoom(seatB.wsUrl, seatB.ticket, {
    Socket: ToySocket,
    protocols: ['spillway', 'seat.' + seatB.wsToken],
  })
  t.after(() => peerB2.close())
  await until(() => peerB2.read()?.tick >= 1, '等待 pB 使用原令牌重连成功')

  // Verify no checkpoint was sent prior to deploy
  const firstDeployIdx = seenTypes.indexOf('deploy')
  const firstCkptIdx = seenTypes.indexOf('checkpoint')
  assert.ok(firstDeployIdx >= 0)
  assert.ok(firstCkptIdx === -1 || firstCkptIdx > firstDeployIdx)

  peerA.send('abandon')
  peerB2.send('abandon')
  let doneA = null, doneB = null
  for (let i = 0; i < 120; i++) {
    doneA = await call(pA, 'state', { multiNode: true })
    doneB = await call(pB, 'state', { multiNode: true })
    if (doneA.profile?.runs === 1 && doneB.profile?.runs === 1) break
    await delay(25)
  }
  assert.equal(doneA.profile.runs, 1)
  assert.equal(doneB.profile.runs, 1)
  await call(filler, 'leave', { matchId: fillerCreated.room.matchId })
})

test('多节点：connected 回调丢失时，候场超时只剔除真正未连入者，不误踢已连入玩家', async (t) => {
  const nodeToken = randomBytes(24).toString('base64url')
  const workerPort = await freePort()
  const workerSpec = {
    id: 'wenzhou-drop-conn',
    publicWs: `ws://127.0.0.1:${workerPort}`,
    internalUrl: `http://127.0.0.1:${workerPort}/internal`,
    maxMatches: 2,
    maxPlayers: 24,
  }
  const { master, call, register } = await makeMaster(t, { workerSpec, nodeToken, loadMs: 350, readyWaitMs: 350 })

  // Drop every 'connected' callback to master so master thinks connected() === 0
  const proxy = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', async () => {
      const raw = Buffer.concat(chunks)
      let parsed = null
      try { parsed = JSON.parse(raw.toString('utf8')) } catch {}
      if (parsed?.type === 'connected') {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        res.end('{"error":"dropped"}')
        return
      }
      const upstream = await fetch(master.origin + req.url, {
        method: req.method,
        headers: {
          Authorization: req.headers.authorization || '',
          'Content-Type': req.headers['content-type'] || 'application/json',
        },
        body: raw,
      })
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' })
      res.end(await upstream.text())
    })
  })
  await once(proxy.listen(0, '127.0.0.1'), 'listening')
  t.after(() => new Promise((resolve) => proxy.close(resolve)))

  const worker = await openWorker({
    host: '127.0.0.1',
    port: workerPort,
    nodeId: 'wenzhou-drop-conn',
    world,
    nodeToken,
    masterUrl: `http://127.0.0.1:${proxy.address().port}`,
    allowedOrigins: ['https://www.bilibilitoy.com'],
    maxMatches: 2,
    maxPlayers: 24,
  })
  t.after(() => worker.close())
  await master.workers.refresh()

  const filler = await register('主服占位2', true)
  const fillerCreated = await call(filler, 'create', {
    mode: 'squad',
    capacity: 1,
    revision: filler.state.revision,
    launch: 'start',
    multiNode: true,
  })

  const pA = await register('活人甲', true)
  const pB = await register('缺席乙', true)
  const party = await call(pA, 'create', { mode: 'squad', capacity: 2, multiNode: true })
  await call(pB, 'join', { code: party.room.code, multiNode: true })
  const stA = await call(pA, 'state', { multiNode: true })
  const stB = await call(pB, 'state', { multiNode: true })
  await call(pA, 'ready', { ready: true, revision: stA.revision, stamp: stA.room.stamp, multiNode: true })
  const stB2 = await call(pB, 'state', { multiNode: true })
  await call(pB, 'ready', { ready: true, revision: stB2.revision, stamp: stB2.room.stamp, multiNode: true })
  const stA2 = await call(pA, 'state', { multiNode: true })
  const started = await call(pA, 'start', { stamp: stA2.room.stamp, multiNode: true })
  const seatA = await call(pA, 'seat', { matchId: started.room.matchId })
  assert.ok(seatA.wsUrl)

  class ToySocket extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols, { origin: 'https://www.bilibilitoy.com' })
    }
  }
  const peerA = await connectRoom(seatA.wsUrl, seatA.ticket, {
    Socket: ToySocket,
    protocols: ['spillway', 'seat.' + seatA.wsToken],
  })
  t.after(() => peerA.close())
  await until(() => peerA.read()?.tick === 0, '等待活人甲连入 Worker')
  // Do NOT refresh /internal/health: master still thinks connected === 0 and both seats are absent!
  assert.equal((await call(pA, 'state', { multiNode: true })).room.connected, 0)
  // On loadMs expiry, master sends onlyDisconnected drop for both seats; worker keeps live pA and drops only pB
  await until(() => peerA.read()?.tick >= 1, '等待仅剔除缺席乙后活人甲自动开局', 6000)

  const stateB = await call(pB, 'state', { multiNode: true })
  assert.equal(stateB.profile.runs, 0)
  assert.equal(stateB.room.settled, true)

  peerA.send('abandon')
  let doneA = null
  for (let i = 0; i < 100; i++) {
    doneA = await call(pA, 'state', { multiNode: true })
    if (doneA.profile?.runs === 1 && doneA.room?.phase === 'lobby') break
    await delay(25)
  }
  assert.equal(doneA.profile.runs, 1)
})

test('多节点：早于 deploy 到达的 checkpoint 会被主服忽略，不会覆盖或提前写入 runId', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-mn-order-'))
  const nodeToken = randomBytes(24).toString('base64url')
  const fake = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/internal/health') {
      res.writeHead(200)
      res.end(JSON.stringify({ ok: true, id: 'w1', activeMatches: 0, activePlayers: 0, maxMatches: 2, maxPlayers: 24, matchIds: [] }))
      return
    }
    req.on('data', () => {})
    req.on('end', () => {
      res.writeHead(200)
      res.end(JSON.stringify({ ok: true }))
    })
  })
  await once(fake.listen(0, '127.0.0.1'), 'listening')
  const lobby = openLobby({
    world,
    profileFile: join(dir, 'store.sqlite'),
    maxMatches: 2,
    maxPlayers: 24,
    nodeToken,
    workerPollMs: 60000,
    workers: [{
      id: 'w1',
      publicWs: `ws://127.0.0.1:${fake.address().port}`,
      internalUrl: `http://127.0.0.1:${fake.address().port}/internal`,
      maxMatches: 2,
      maxPlayers: 24,
    }],
  })
  t.after(async () => {
    await lobby.close()
    await new Promise((resolve) => fake.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  })
  await lobby.workers.refresh()
  const u1 = { id: 'u1', name: '本地占座' }
  const u2 = { id: 'u2', name: '乱序验证' }
  lobby.action(u1, 'create', { mode: 'squad', capacity: 1, revision: lobby.action(u1, 'state').revision, launch: 'start', multiNode: true })
  const baseProfile = lobby.action(u2, 'state').profile
  const r2 = lobby.action(u2, 'create', { mode: 'squad', capacity: 1, revision: lobby.action(u2, 'state').revision, launch: 'start', multiNode: true })
  const matchId = r2.room.matchId
  await lobby.prepareSeat(u2, matchId)

  const runId = JSON.stringify([matchId, 'player-1']) + '/1'
  const deployProfile = structuredClone(baseProfile)
  deployProfile.gear = { ...deployProfile.gear, weapon: 0, sidearm: 0, helmet: 0, vest: 0, rig: 0, pack: 0 }
  deployProfile.gearUids = {}
  deployProfile.condition = {}
  deployProfile.pending = { runId, mapId: 'spillway', mapVersion: 1, secured: [], layout: { secured: [] }, kills: 0, gear: {} }

  const earlyCheckpoint = structuredClone(deployProfile)
  earlyCheckpoint.pending.kills = 2

  // Early checkpoint before deploy must be ignored; phase stays loading
  lobby.handleWorkerEvent({ type: 'checkpoint', matchId, account: u2.id, profile: earlyCheckpoint })
  assert.equal(lobby.action(u2, 'state', { multiNode: true }).room.phase, 'loading')

  // Deploy then succeeds and transitions to playing
  lobby.handleWorkerEvent({ type: 'deploy', matchId, entries: [[u2.id, deployProfile]] })
  assert.equal(lobby.action(u2, 'state', { multiNode: true }).room.phase, 'playing')

  // Subsequent checkpoint after deploy succeeds cleanly
  lobby.handleWorkerEvent({ type: 'checkpoint', matchId, account: u2.id, profile: earlyCheckpoint })
  const finished = structuredClone(baseProfile)
  finished.runs = 1
  finished.kills = 2
  lobby.handleWorkerEvent({ type: 'result', matchId, account: u2.id, profile: finished })
  lobby.handleWorkerEvent({ type: 'complete', matchId })
  const finalState = lobby.action(u2, 'state', { multiNode: true })
  assert.equal(finalState.profile.runs, 1)
  assert.equal(finalState.profile.kills, 2)
})
