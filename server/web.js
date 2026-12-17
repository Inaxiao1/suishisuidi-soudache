import http from 'node:http'
import https from 'node:https'
import { once } from 'node:events'
import { join } from 'node:path'
import { openIdentity } from './identity.js'
import { openLobby } from './onlineLobby.js'
import { spillwayWorld } from './map.js'
import { createStatic } from './webStatic.js'

const message = (status, text) => Object.assign(new Error(text), { status })
const paths = new Set([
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
function limiter() {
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
    return ++entry.n <= 500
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
  dataDir,
  world = spillwayWorld(),
  loadMs,
  maxMatches,
  maxPlayers,
  assetKiB,
}) {
  const proxy = !!publicOrigin && !tls
  if (publicOrigin && (new URL(publicOrigin).origin !== publicOrigin || !publicOrigin.startsWith('https://')))
    throw Error('请指定完整 HTTPS 来源，末尾不带 /')
  if (proxy && host !== '127.0.0.1') throw Error('使用外层 HTTPS 反向代理时仅允许监听 127.0.0.1')
  if (!privateV4.test(host) && (!tls || !publicOrigin)) throw Error('外部监听需要 HTTPS 和公开来源配置')
  if (publicOrigin && !registrationKey) throw Error('公网服务需指定内测注册邀请码')
  const files = publicDir && createStatic(publicDir, assetKiB)
  const identity = openIdentity(join(dataDir, 'accounts.sqlite'), { secure: !!tls || proxy, registrationKey })
  let lobby
  try {
    lobby = openLobby({
      world,
      profileFile: join(dataDir, 'players.sqlite'),
      loadMs,
      maxMatches,
      maxPlayers,
    })
  } catch (error) {
    identity.close()
    throw error
  }
  const allow = limiter()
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
  function api(req, res, op, data) {
    const extra = { registrationRequired: !!registrationKey }
    const guest = { ...extra, user: null, room: null, profile: null, revision: 0 }
    if (op === 'logout') {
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
    const user = identity.read(req)
    if (!user) {
      if (op === 'state') return guest
      throw message(401, '请先登录')
    }
    if (op !== 'state' && op !== 'seat' && req.headers['x-player'] !== user.id)
      throw message(409, '登录账号已变化，请刷新页面')
    if (
      (['entry', 'ready', 'start', 'queue', 'dequeue'].includes(op) || (op === 'leave' && !data.matchId)) &&
      typeof data.stamp !== 'string'
    )
      throw message(409, '房间状态已变化，请刷新页面')
    return { ...extra, ...lobby.action(user, op, data) }
  }
  async function handle(req, res) {
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    try {
      if (closing || !allowed(req)) throw message(403, '访问地址不匹配')
      if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true })
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (files?.(req, res)) return
        throw message(404, '未找到页面')
      }
      const op = req.url.match(/^\/api\/([a-z]+)$/)?.[1]
      if (req.method !== 'POST' || !paths.has(op)) throw message(404, '请求不存在')
      if (!sameSite(req)) throw message(403, '请从游戏页面发起请求')
      if (!allow(source(req))) throw message(429, '操作过于频繁，请稍后重试')
      // A full packing change may include both the old and new contents of all four grids.
      const input = await body(req, op === 'kit' ? 16384 : 4096)
      if (closing) throw message(503, '服务正在关闭')
      json(res, 200, api(req, res, op, input))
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
      if (closing || !match || !sameSite(req) || !allow(source(req))) return deny(socket)
      const user = identity.read(req)
      if (!user) return deny(socket)
      lobby.upgrade(user, match[1], req, socket, head)
    } catch {
      deny(socket)
    }
  })
  try {
    server.listen(port, host)
    await once(server, 'listening')
  } catch (error) {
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
    reloadTLS: (options) => server.setSecureContext(options),
    async close() {
      closing = true
      clearInterval(timer)
      const stopped = new Promise((resolve) => server.close(resolve))
      identity.close()
      await lobby.close()
      server.closeAllConnections()
      await stopped
    },
  }
}
