import { openBehavior } from './behavior.js'
import { bindDatabases } from './assets/pair.js'
import { createToy } from './toy.js'
import { programs } from './career.js'
import http from 'node:http'
import https from 'node:https'
import { once } from 'node:events'
import { join } from 'node:path'
import { openIdentity } from './identity.js'
import { openLobby } from './onlineLobby.js'
import { spillwayWorld } from './map.js'
import { createStatic } from './webStatic.js'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

const message = (status, text) => Object.assign(new Error(text), { status })
const paths = new Set([
  'toy',
  'behavior',
  'preview',
  'cloud',
  'reward',
  'rank',
  'social',
  'invite',
  'respond',
  'register',
  'login',
  'logout',
  'state',
  'market',
  'favorite',
  'supply',
  'trade',
  'create',
  'join',
  'entry',
  'arenaZone',
  'ready',
  'leave',
  'start',
  'queue',
  'dequeue',
  'seat',
  'kit',
  'inventory',
  'detach',
  'workshop',
  'template',
  'claim',
  'sell',
])
const privateV4 = /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/
const deny = (socket) =>
  socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
async function body(req, limit = 4096) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    throw message(415, '请求类型不支持')
  if (Number(req.headers['content-length']) > limit) throw message(413, '请求过长')
  const parts = []
  let bytes = 0
  for await (const part of req) {
    bytes += part.length
    if (bytes > limit) throw message(413, '请求过长')
    parts.push(part)
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString('utf8'))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {}
  throw message(400, '请求内容无效')
}
function limiter(limit = 500) {
  const entries = new Map()
  return (ip) => {
    const time = Date.now()
    let entry = entries.get(ip)
    if (!entry || time >= entry.until) {
      if (entries.size > 8192) {
        for (const [key, item] of entries) if (time >= item.until) entries.delete(key)
        if (entries.size > 8192) return false
      }
      entry = { until: time + 10000, n: 0 }
      entries.set(ip, entry)
    }
    return ++entry.n <= limit
  }
}

// The only public routes are the packaged game, a minimal health check,
// the account/lobby API and an authenticated upgrade on this same origin.
export async function openWeb({
  host = '127.0.0.1',
  port = 0,
  publicOrigin,
  registrationKey = '',
  tls,
  publicDir,
  fixtureAccounts = false,
  dataDir,
  world = spillwayWorld(),
  loadMs,
  readyWaitMs,
  maxMatches,
  maxPlayers,
  queueMs,
  botWaitMs,
  workers = [],
  nodeToken = '',
  workerPollMs,
  assetKiB,
  toy,
  programFile,
  previewAuth = false,
  profileAuth = false,
}) {
  const bridge = toy && createToy(toy)
  const config = programs(programFile)
  config()
  const proxy = !!publicOrigin && !tls
  // Keep the hostname as the browser origin (cookies ignore port numbers),
  // but always bind a localhost playtest to the numeric loopback interface.
  const bind = host === 'localhost' ? '127.0.0.1' : host
  if (publicOrigin && (new URL(publicOrigin).origin !== publicOrigin || !publicOrigin.startsWith('https://')))
    throw Error('请指定完整 HTTPS 来源，末尾不带 /')
  if (proxy && host !== '127.0.0.1') throw Error('使用外层 HTTPS 反向代理时仅允许监听 127.0.0.1')
  if (!privateV4.test(bind) && (!tls || !publicOrigin)) throw Error('外部监听需要 HTTPS 和公开来源配置')
  if (publicOrigin && !registrationKey) throw Error('公网服务需指定内测注册邀请码')
  const files = publicDir && createStatic(publicDir, assetKiB, fixtureAccounts)
  bindDatabases(dataDir, bridge?.identityKey)
  const identity = openIdentity(join(dataDir, 'accounts.sqlite'), { secure: !!tls || proxy, registrationKey })
  let lobby
  try {
    lobby = openLobby({
      world,
      programs: config,
      profileFile: join(dataDir, 'players.sqlite'),
      loadMs,
      readyWaitMs,
      maxMatches,
      maxPlayers,
      queueMs,
      botWaitMs,
      workers,
      nodeToken,
      workerPollMs,
    })
  } catch (error) {
    identity.close()
    throw error
  }
  const behavior = bridge && openBehavior(join(dataDir, 'behavior.sqlite'))
  const allowBehavior = limiter(60)
  const allow = limiter()
  // Preview Toy hosts sometimes do not expose a Toy ID even though they load
  // the game correctly.  This isolated session store lets that preview use
  // the real lobby and WebSocket stack without accepting a forged Bilibili
  // identity.  It is deliberately disabled by default and never participates
  // in cloud storage or formal accounts.
  const previewSessions = new Map()
  const previewLifetime = 2 * 60 * 60 * 1000
  const maxPreviewSessions = 500
  function previewLogin(req, nickname) {
    if (!previewAuth || !bridge?.accept(req.headers.origin)) throw message(403, '预览联机未开放')
    const now = Date.now()
    for (const [key, session] of previewSessions) {
      if (session.expires <= now) previewSessions.delete(key)
    }
    while (previewSessions.size >= maxPreviewSessions) {
      previewSessions.delete(previewSessions.keys().next().value)
    }
    const token = randomBytes(32).toString('base64url')
    const user = {
      id: 'preview-' + randomUUID(),
      name: typeof nickname === 'string' && nickname.trim() ? nickname.trim().slice(0, 16) : '预览干员',
      toy: true,
      preview: true,
    }
    previewSessions.set(token, { user, expires: now + previewLifetime })
    return { user, bearer: token }
  }
  function readPreview(req) {
    if (!previewAuth || !bridge?.accept(req.headers.origin)) return null
    const raw = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
    if (!raw) return null
    const session = previewSessions.get(raw)
    if (!session || session.expires <= Date.now()) {
      previewSessions.delete(raw)
      return null
    }
    session.expires = Date.now() + previewLifetime
    return session.user
  }
  let origin,
    authority,
    closing = false
  const source = (req) => (proxy && req.headers['x-real-ip']) || req.socket.remoteAddress
  const allowed = (req) =>
    req.headers.host === authority && (!!publicOrigin || privateV4.test(req.socket.remoteAddress))
  function sameSite(req) {
    return (
      allowed(req) &&
      req.headers.origin === origin &&
      (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
    )
  }
  async function api(req, res, op, data, fromToy) {
    const extra = { registrationRequired: !!registrationKey }
    const guest = { ...extra, user: null, room: null, profile: null, revision: 0 }
    if (op === 'behavior') {
      if (!fromToy) throw message(403, '来源无效')
      const user = req.headers.authorization ? identity.readToy(req.headers.authorization) : null
      if (req.headers.authorization && (!user || user.id !== req.headers['x-player'])) return { ok: false }
      behavior?.record(data, user)
      return { ok: true }
    }
    if (op === 'toy') {
      if (!fromToy) throw message(403, '请从已授权的 Toy 进入')
      const verified =
        typeof data.token === 'string' && data.token
          ? await bridge.authenticate(data.token)
          : profileAuth && typeof data.profileId === 'string' && data.profileId
            ? bridge.authenticateProfile(data.profileId)
            : await bridge.authenticate(data.token)
      if (closing) throw message(503, '服务正在关闭')
      const login = identity.enterToy(verified, data.nickname, source(req))
      const cloud = lobby.restoreToy(login.user, data.cloud, bridge.unpack)
      return { ...lobby.action(login.user, 'state'), ...cloud, bearer: login.bearer }
    }
    if (op === 'preview') {
      const login = previewLogin(req, data.nickname)
      lobby.restore(login.user, () => null)
      return { ...lobby.action(login.user, 'state'), bearer: login.bearer }
    }
    if (fromToy && (op === 'login' || op === 'register')) throw message(403, '请使用 Toy 登录')
    if (op === 'logout') {
      if (fromToy) {
        const raw = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
        if (raw) previewSessions.delete(raw)
        identity.logoutToy(req.headers.authorization)
        return guest
      }
      res.setHeader('Set-Cookie', identity.logout(req))
      return guest
    }
    if (op === 'login' || op === 'register') {
      const login =
        op === 'register'
          ? identity.register(data.name, data.registrationKey, source(req))
          : identity.login(data.key, source(req))
      res.setHeader('Set-Cookie', login.cookie)
      // Always deliver a new recovery key even if the independent profile
      // store is momentarily unavailable during the first lobby read.
      try {
        return { ...extra, ...lobby.action(login.user, 'state'), key: login.key }
      } catch (error) {
        if (!login.key) throw error
        return { ...guest, user: login.user, key: login.key }
      }
    }
    const user = fromToy
      ? (readPreview(req) || identity.readToy(req.headers.authorization))
      : identity.read(req)
    if (!user) {
      if (!fromToy && op === 'state') return guest
      throw message(401, '请先登录')
    }
    if (op !== 'state' && op !== 'seat' && req.headers['x-player'] !== user.id)
      throw message(409, '登录账号已变化，请刷新页面')
    if (
      (['entry', 'arenaZone', 'ready', 'start', 'queue', 'dequeue'].includes(op) || (op === 'leave' && !data.matchId)) &&
      typeof data.stamp !== 'string'
    )
      throw message(409, '房间状态已变化，请刷新页面')
    if (op === 'cloud') {
      if (!user.toy || user.preview) throw message(403, '请使用 Toy 登录')
      if (lobby.cloudPending(user.id)) throw message(409, '云档尚未核对，已暂停写入')
      const { profile, revision, hub } = lobby.describe(lobby.action(user, 'state'))
      if (!profile) throw message(409, '行动结束后同步')
      const contacts = lobby.backupContacts(user.id)
      return { stamp: revision + ':' + hub.rev, blob: bridge.pack(user, { profile, revision, contacts }) }
    }
    if (op === 'seat') await lobby.prepareSeat(user, data.matchId)
    if (op === 'leave') await lobby.prepareLeave(user, data)
    return { ...extra, ...lobby.action(user, op, data) }
  }
  function tokenMatches(req) {
    const raw = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
    if (!raw || !nodeToken) return false
    const a = Buffer.from(raw, 'utf8')
    const b = Buffer.from(nodeToken, 'utf8')
    return a.length === b.length && timingSafeEqual(a, b)
  }
  async function handle(req, res) {
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    try {
      if (closing || !allowed(req)) throw message(403, '访问地址不匹配')
      if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true })
      if (req.method === 'POST' && req.url === '/internal/match-event') {
        if (!nodeToken) throw message(404, '请求不存在')
        if (!tokenMatches(req)) throw message(403, '未授权访问')
        const input = await body(req, 2 * 1024 * 1024)
        return json(res, 200, lobby.handleWorkerEvent(input))
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (files?.(req, res)) return
        throw message(404, '未找到页面')
      }
      const op = req.url.match(/^\/api\/([a-zA-Z]+)$/)?.[1]
      const fromToy = !!bridge?.accept(req.headers.origin)
      if (fromToy && paths.has(op)) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
        res.setHeader('Vary', 'Origin')
        res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-Player')
        res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
        res.setHeader('Access-Control-Max-Age', '600')
        if (req.method === 'OPTIONS') {
          res.writeHead(204)
          res.end()
          return
        }
      }
      if (req.method !== 'POST' || !paths.has(op)) throw message(404, '请求不存在')
      if (!fromToy && !sameSite(req)) throw message(403, '请从游戏页面发起请求')
      if (!(op === 'behavior' ? allowBehavior : allow)(source(req))) throw message(429, '操作过于频繁，请稍后重试')
      // A full packing change may include both the old and new contents of all four grids.
      const input = await body(req, op === 'toy' ? 128000 : op === 'kit' || op === 'reward' ? 16384 : 4096)
      if (closing) throw message(503, '服务正在关闭')
      json(res, 200, lobby.describe(await api(req, res, op, input, fromToy)))
    } catch (error) {
      if (res.headersSent || res.destroyed) return
      if (error.status === 413) res.setHeader('Connection', 'close')
      json(res, error.status || 503, { error: error.status ? error.message : '档案暂时不可用，请稍后重试' })
    }
  }
  const server = tls ? https.createServer(tls, handle) : http.createServer(handle)
  server.headersTimeout = 10000
  server.requestTimeout = 15000
  server.keepAliveTimeout = 10000
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    try {
      const match = req.url.match(/^\/play\/([a-f0-9-]{36})$/)
      const fromToy = bridge?.accept(req.headers.origin)
      if (closing || !match || !allowed(req) || (!fromToy && !sameSite(req)) || !allow(source(req)))
        return deny(socket)
      const token = req.headers['sec-websocket-protocol']?.match(
        /^spillway,\s*toy\.([A-Za-z0-9_-]{43})$/,
      )?.[1]
      const user = fromToy
        ? (readPreview({ headers: { origin: req.headers.origin, authorization: token ? 'Bearer ' + token : '' } }) ||
            identity.readToy('Bearer ' + token))
        : identity.read(req)
      if (!user) return deny(socket)
      lobby.upgrade(user, match[1], req, socket, head)
    } catch {
      deny(socket)
    }
  })
  try {
    server.listen(port, bind)
    await once(server, 'listening')
  } catch (error) {
    behavior?.close()
    identity.close()
    await lobby.close()
    throw error
  }
  origin =
    publicOrigin || new URL((tls ? 'https' : 'http') + '://' + host + ':' + server.address().port).origin
  authority = new URL(origin).host
  const timer = setInterval(lobby.sweep, 1000)
  timer.unref()
  return {
    origin,
    port: server.address().port,
    active: lobby.active,
    drain: lobby.drain,
    workers: lobby.workers,
    reloadTLS: (options) => server.setSecureContext(options),
    async close() {
      closing = true
      clearInterval(timer)
      const stopped = new Promise((resolve) => server.close(resolve))
      behavior?.close()
      identity.close()
      await lobby.close()
      server.closeAllConnections()
      await stopped
    },
  }
}
