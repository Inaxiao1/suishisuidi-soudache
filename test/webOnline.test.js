import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { gzipSync } from 'node:zlib'
import { WebSocket } from 'ws'
import { openWeb } from '../server/web.js'
import { connectRoom } from '../src/adapters/roomClient.js'

const settings = { capacity: 2, spread: false, patrols: false }
const otherOrigin = 'https://unrelated.invalid'

async function until(check) {
  const end = Date.now() + 6000
  while (!check()) {
    assert.ok(Date.now() < end, '等待线上对局同步超时')
    await delay(10)
  }
}

// Exercise exactly the HTTP and WebSocket interfaces that a browser uses.
// No user profiles, installed game assets or external servers are involved.
async function service(t, { staticFiles = false, publicOrigin } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-web-'))
  const dataDir = join(dir, 'private')
  const registrationKey = randomUUID()
  let publicDir, web
  t.after(async () => {
    await web?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  if (staticFiles) {
    publicDir = join(dir, 'public')
    mkdirSync(join(publicDir, 'assets'), { recursive: true })
    writeFileSync(join(publicDir, 'index.html'), '<title>test</title>')
    writeFileSync(join(publicDir, 'game-abc123.js'), 'export const sample = 42')
    writeFileSync(join(publicDir, 'game-abc123.js.gz'), gzipSync('export const sample = 42'))
    writeFileSync(join(publicDir, 'assets', 'falcon.bin'), 'test')
    writeFileSync(join(publicDir, 'notes.js'), 'not part of the game')
    writeFileSync(join(publicDir, 'assets', 'notes.json'), 'not a public asset')
  }
  async function start() {
    web = await openWeb({ dataDir, publicDir, registrationKey, publicOrigin })
  }
  await start()
  async function call(session, op, body = {}, status = 200, extraHeaders = {}) {
    const headers = { Origin: web.origin, 'Content-Type': 'application/json' }
    if (session) {
      headers.Cookie = session.cookie
      headers['X-Player'] = session.user.id
    }
    const res = await fetch(web.origin + '/api/' + op, {
      method: 'POST',
      headers: { ...headers, ...extraHeaders },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    assert.equal(res.status, status, op)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const result = await res.json()
    if (status !== 200) {
      assert.equal(typeof result.error, 'string')
      assert.equal(result.profile, undefined)
      return
    }
    if (op === 'register' || op === 'login') {
      const sessionCookie = res.headers.get('set-cookie')
      assert.match(sessionCookie, /HttpOnly/i)
      assert.match(sessionCookie, /SameSite=Strict/i)
      result.cookie = sessionCookie.split(';')[0]
    }
    return result
  }
  const register = (name) => call(null, 'register', { name, registrationKey })
  async function begin(a, b) {
    const {
      room: { code },
    } = await call(a, 'create', settings)
    const {
      room: { stamp },
    } = await call(b, 'join', { code })
    await call(a, 'ready', { ready: true, stamp })
    await call(b, 'ready', { ready: true, stamp })
    await call(b, 'start', { stamp }, 403)
    const {
      room: { matchId },
    } = await call(a, 'start', { stamp })
    const first = await call(a, 'seat', { matchId })
    const second = await call(b, 'seat', { matchId })
    assert.notEqual(first.ticket, second.ticket)
    assert.notEqual(first.seat, second.seat)
    return { first, second, matchId, code }
  }
  function play(session, { matchId, ticket }, origin = web.origin) {
    const headers = { Origin: origin }
    if (session) headers.Cookie = session.cookie
    class Socket extends WebSocket {
      constructor(url) {
        super(url, { headers, handshakeTimeout: 3000 })
      }
    }
    return connectRoom(web.origin.replace(/^http/, 'ws') + '/play/' + matchId, ticket, { Socket })
  }
  return {
    call,
    register,
    begin,
    play,
    port: web.port,
    registrationKey,
    get: (path, init) => fetch(web.origin + path, init),
    async restart() {
      await web.close()
      web = null
      await start()
    },
  }
}

test('双人从注册到同服行动与逐人结算，回到原房后换会话及重启服务仍保留仓库', async (t) => {
  const { register, call, begin, play, restart } = await service(t)
  const a = await register('江岸')
  const b = await register('山岚')
  const sold = await call(a, 'sell', { revision: a.revision, index: 0 })
  assert.equal(sold.profile.stash.length, a.profile.stash.length - 1)
  assert.deepEqual((await call(b, 'state')).profile.stash, b.profile.stash)
  const { first, second, matchId, code } = await begin(a, b)
  const p = await play(a, first)
  assert.equal(p.read().tick, 0)
  assert.equal((await call(a, 'state')).room.connected, 1)
  const q = await play(b, second)
  await until(() => p.read().tick > 0 && q.read().tick > 0)
  assert.equal(p.read().room, matchId)
  assert.equal(q.read().room, matchId)
  assert.equal(p.read().actor, first.seat)
  assert.equal(q.read().actor, second.seat)
  assert.equal(p.hello.persistent, true)
  assert.equal((await call(a, 'state')).profile, null)
  assert.equal(p.send('abandon'), 1)
  await until(() => p.read().finished)
  assert.equal(p.read().result.reason, 'abandoned')
  const early = await call(a, 'state')
  assert.equal(early.room.phase, 'playing')
  assert.equal(early.room.settled, true)
  assert.equal(early.profile.runs, 1)
  assert.equal((await call(b, 'state')).profile, null)
  await call(a, 'seat', { matchId }, 403)
  assert.equal(q.send('abandon'), 1)
  await until(() => q.read().finished)
  assert.equal(q.read().result.reason, 'abandoned')
  const final = await call(a, 'state')
  const partner = await call(b, 'state')
  for (const snapshot of [final, partner]) {
    assert.equal(snapshot.room.phase, 'lobby')
    assert.equal(snapshot.room.code, code)
    assert.equal(snapshot.room.matchId, null)
    assert.deepEqual(
      snapshot.room.members.map((m) => m.ready),
      [false, false],
    )
    assert.equal(snapshot.profile.runs, 1)
    assert.equal(snapshot.profile.wins, 0)
    assert.equal(snapshot.profile.pending, undefined)
    assert.equal(snapshot.profile.gear.weapon, 0)
  }
  assert.deepEqual(final.profile.stash, sold.profile.stash)
  assert.deepEqual(partner.profile.stash, b.profile.stash)
  await call(a, 'logout')
  assert.equal((await call(a, 'state')).user, null)
  const next = await call(null, 'login', { key: a.key })
  assert.notEqual(next.cookie, a.cookie)
  assert.equal(next.key, undefined)
  assert.equal(next.user.id, a.user.id)
  assert.equal(next.room.code, code)
  assert.deepEqual(next.profile, final.profile)
  await restart()
  const reloaded = await call(null, 'login', { key: a.key })
  assert.equal(reloaded.room, null)
  assert.deepEqual(reloaded.profile, final.profile)
  assert.equal(reloaded.revision, final.revision)
})

test('对局入口共同验证来源、登录会话、房间归属和个人票据', async (t) => {
  const { register, call, begin, play } = await service(t)
  const a = await register('东峡')
  const b = await register('西峡')
  const c = await register('旅人')
  const { first, second, matchId } = await begin(a, b)
  await call(c, 'seat', { matchId }, 403)
  await assert.rejects(play(null, first), /connection failed/)
  await assert.rejects(play(c, first), /connection failed/)
  await assert.rejects(play(a, first, otherOrigin), /connection failed/)
  await assert.rejects(play(a, { ...first, matchId: randomUUID() }), /connection failed/)
  await assert.rejects(play(a, second), /handshake failed 1008/)
  assert.equal((await call(a, 'state')).room.connected, 0)
  const p = await play(a, first)
  assert.equal(p.read().actor, first.seat)
  await call(b, 'leave', { matchId })
  assert.equal((await call(a, 'state')).profile.runs, 0)
  await assert.rejects(play(a, first), /connection failed/)
})

test('来源、账号切换、注册邀请码、请求类型与体积受限，错误操作不修改档案', async (t) => {
  const { register, call } = await service(t)
  assert.equal((await call(null, 'state')).registrationRequired, true)
  await call(null, 'register', { name: '游客' }, 403)
  await call(null, 'create', settings, 401)
  await call(null, 'state', '{', 400)
  await call(null, 'state', [], 400)
  await call(null, 'state', { text: 'x'.repeat(4096) }, 413)
  await call(null, 'state', {}, 415, { 'Content-Type': 'text/plain' })
  const a = await register('北港')
  const b = await register('南港')
  const sale = { revision: a.revision, index: 0 }
  await call(a, 'sell', sale, 403, { Origin: otherOrigin })
  await call(a, 'sell', sale, 403, { 'Sec-Fetch-Site': 'cross-site' })
  await call(a, 'sell', sale, 409, { 'X-Player': b.user.id })
  await call(a, 'sell', sale, 409, { 'X-Player': '' })
  assert.deepEqual((await call(a, 'state')).profile, a.profile)
  assert.deepEqual((await call(b, 'state')).profile, b.profile)
})

test('仅发布打包入口和准许的资源，静态响应支持缓存协商与压缩', async (t) => {
  const { get } = await service(t, { staticFiles: true })
  assert.deepEqual(await (await get('/health')).json(), { ok: true })
  const page = await get('/?invite=ABC123')
  assert.equal(page.headers.get('cache-control'), 'no-store')
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(await page.text(), '<title>test</title>')
  const script = await get('/game-abc123.js', { headers: { 'Accept-Encoding': 'gzip' } })
  assert.equal(script.headers.get('content-encoding'), 'gzip')
  assert.equal(await script.text(), 'export const sample = 42')
  const asset = await get('/assets/falcon.bin')
  assert.equal(await asset.text(), 'test')
  const version = asset.headers.get('etag').slice(3, -1)
  assert.match(version, /^[0-9a-f]{16}$/)
  for (const suffix of ['?v=' + version, '?v=outdated', '']) {
    const response = await get('/assets/falcon.bin' + suffix)
    assert.equal(response.headers.get('cache-control').includes('immutable'), suffix === '?v=' + version)
    assert.equal(await response.text(), 'test')
  }
  const cached = await get('/assets/falcon.bin', { headers: { 'If-None-Match': asset.headers.get('etag') } })
  assert.equal(cached.status, 304)
  for (const path of [
    '/api/state',
    '/notes.js',
    '/assets/notes.json',
    '/accounts.sqlite',
    '/players.sqlite',
    '/server/web.js',
    '/game-abc123.js.gz',
  ]) {
    const response = await get(path)
    assert.equal(response.status, 404, path)
    await response.body.cancel()
  }
})

test('模拟 TLS 终止代理转发，本机后端只接受配置的 HTTPS 来源并设置安全会话', async (t) => {
  const host = 'game.invalid'
  const publicOrigin = 'https://' + host
  const { port, registrationKey } = await service(t, { publicOrigin })
  // The origin and authority are HTTP headers only. Connect to the ephemeral
  // loopback port just as a reverse proxy on the same machine would.
  function forward(authority, origin) {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/register',
          method: 'POST',
          headers: { Host: authority, Origin: origin, 'Content-Type': 'application/json' },
        },
        (res) => {
          res.on('error', reject)
          res.on('end', () => resolve(res))
          res.resume()
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify({ name: '峡谷', registrationKey }))
    })
  }
  assert.equal((await forward('other.invalid', publicOrigin)).statusCode, 403)
  assert.equal((await forward(host, 'http://' + host)).statusCode, 403)
  const res = await forward(host, publicOrigin)
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['set-cookie'][0], /^__Host-/)
  assert.match(res.headers['set-cookie'][0], /; Secure\b/)
})

test('房间变更后旧页面不能误开单人局，载入页的登录身份可以取消候场', async (t) => {
  const { register, call, begin, play } = await service(t)
  const a = await register('岸桥')
  const b = await register('林地')
  const { first, matchId } = await begin(a, b)
  const p = await play(a, first)
  assert.equal(p.read().tick, 0)
  assert.equal(first.user.id, a.user.id)
  await call(a, 'leave', { matchId })
  const lobby = (await call(b, 'state')).room
  assert.equal(lobby.host, b.user.id)
  assert.equal(lobby.phase, 'lobby')
  assert.equal((await call(a, 'state')).profile.runs, 0)
  const team = (await call(a, 'join', { code: lobby.code })).room
  await call(b, 'ready', { stamp: team.stamp, ready: true })
  await call(a, 'leave', { stamp: team.stamp })
  for (const op of ['start', 'ready', 'leave']) await call(b, op, { stamp: team.stamp, ready: true }, 409)
  assert.equal((await call(b, 'state')).room.phase, 'lobby')
})
