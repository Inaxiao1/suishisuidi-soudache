import http from 'node:http'
import { once } from 'node:events'
import { timingSafeEqual } from 'node:crypto'
import { spillwayWorld } from './map.js'
import { provision } from './roster.js'
import { attachGateway } from './gateway.js'
import { settleCareer, rollTicket } from './career.js'

const message = (status, text) => Object.assign(new Error(text), { status })
const matchUuid = /^[a-f0-9-]{36}$/
const localOrigin = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/
const backoffMs = [150, 300, 600, 1200, 2500, 5000]
const deny = (socket) =>
  socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
function tokenMatches(req, expected) {
  const raw = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if (!raw || !expected) return false
  const a = Buffer.from(raw, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}
async function readJson(req, limit = 2 * 1024 * 1024) {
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

export async function openWorker({
  host = '127.0.0.1',
  port = 0,
  nodeId = 'worker',
  world = spillwayWorld(),
  nodeToken,
  masterUrl,
  allowedOrigins = [],
  maxMatches = 8,
  maxPlayers = 96,
}) {
  if (typeof nodeToken !== 'string' || nodeToken.length < 16) throw Error('节点密钥无效')
  if (typeof masterUrl !== 'string' || !/^https?:\/\//.test(masterUrl)) throw Error('主服地址无效')
  const baseMaster = masterUrl.replace(/\/+$/, '')
  const trustedOrigins = new Set(allowedOrigins.map((s) => s.trim()).filter(Boolean))
  const matches = new Map()
  const closingTasks = new Set()
  const allow = limiter()
  let closing = false

  const activePlayerCount = () => {
    let total = 0
    for (const m of matches.values()) total += m.players
    return total
  }
  function cleanupMatch(matchId) {
    const record = matches.get(matchId)
    if (!record) return false
    matches.delete(matchId)
    record.stop()
    const task = record.gateway.close()
    closingTasks.add(task)
    task.finally(() => closingTasks.delete(task))
    return true
  }
  async function postEvent(payload, timeoutMs = 4000) {
    const response = await fetch(baseMaster + '/internal/match-event', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + nodeToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new Error('master event status ' + response.status)
  }
  function createMatch(data) {
    if (closing) throw message(503, '节点正在关闭')
    const {
      matchId,
      seed,
      practice = false,
      arena = null,
      spread = true,
      entry = null,
      patrols = true,
      graceTicks,
      dropPercent = 0,
      squads,
      botTeams = 0,
      seats,
    } = data
    if (typeof matchId !== 'string' || !matchUuid.test(matchId)) throw message(400, '对局编号无效')
    if (matches.has(matchId)) return { ok: true, matchId }
    if (!Array.isArray(seats) || !seats.length) throw message(400, '席位列表无效')
    const botPlayers = botTeams * (arena ? 1 : (squads?.[0]?.members?.length ?? 0))
    const totalPlayers = seats.length + botPlayers
    if (matches.size >= maxMatches || activePlayerCount() + totalPlayers > maxPlayers)
      throw message(503, '节点容量已满')

    const profilesByAccount = new Map()
    const tickets = new Map()
    const upgradeTokens = new Map()
    const actorToToken = new Map()
    const accounts = []
    for (const s of seats) {
      if (
        !s ||
        typeof s.actor !== 'string' ||
        typeof s.account !== 'string' ||
        typeof s.ticket !== 'string' ||
        typeof s.upgradeToken !== 'string' ||
        !s.profile ||
        typeof s.profile !== 'object'
      )
        throw message(400, '席位数据无效')
      profilesByAccount.set(s.account, s.profile)
      tickets.set(s.ticket, s.actor)
      upgradeTokens.set(s.upgradeToken, s.actor)
      actorToToken.set(s.actor, s.upgradeToken)
      accounts.push(s.account)
    }

    const runIds = new Map()
    const settledAccounts = new Set()
    const pendingCheckpoints = new Map()
    let checkpointTimer = null
    let flushing = false
    let deployed = false
    let stopped = false
    let reliableChain = Promise.resolve()
    const presenceTimers = new Set()
    let gateway = null

    const sendPresence = (type, actor, attempt = 0) => {
      if (stopped) return
      const wantConnected = type === 'connected'
      if (gateway && gateway.isConnected(actor) !== wantConnected) return
      postEvent({ type, matchId, actor }, 2000).catch(() => {
        if (stopped || attempt >= 3) return
        if (gateway && gateway.isConnected(actor) !== wantConnected) return
        const wait = [250, 600, 1200][attempt] ?? 1200
        const t = setTimeout(() => {
          presenceTimers.delete(t)
          sendPresence(type, actor, attempt + 1)
        }, wait)
        t.unref?.()
        presenceTimers.add(t)
      })
    }
    const enqueueReliable = (payload) => {
      const task = reliableChain.then(async () => {
        for (let attempt = 0; attempt < 10 && !stopped; attempt++) {
          try {
            await postEvent(payload, 5000)
            return true
          } catch {
            if (stopped || attempt === 9) break
            const delay = backoffMs[Math.min(attempt, backoffMs.length - 1)]
            await new Promise((resolve) => setTimeout(resolve, delay))
          }
        }
        return false
      })
      reliableChain = task.then(() => undefined, () => undefined)
      return task
    }
    function scheduleCheckpoint() {
      if (stopped || !deployed || checkpointTimer || flushing || !pendingCheckpoints.size) return
      checkpointTimer = setTimeout(() => {
        checkpointTimer = null
        void flushCheckpoints()
      }, 250)
      checkpointTimer.unref?.()
    }
    async function flushCheckpoints() {
      if (stopped || !deployed || flushing || !pendingCheckpoints.size) return
      flushing = true
      try {
        while (!stopped && deployed && pendingCheckpoints.size) {
          const [account, profile] = pendingCheckpoints.entries().next().value
          pendingCheckpoints.delete(account)
          if (settledAccounts.has(account)) continue
          try {
            await postEvent({ type: 'checkpoint', matchId, account, profile }, 4000)
          } catch {
            // Coalesced checkpoint is best-effort; final result is retried reliably.
          }
        }
      } finally {
        flushing = false
        if (!stopped && deployed && pendingCheckpoints.size) scheduleCheckpoint()
      }
    }

    const remoteStore = {
      acquire: (account) => profilesByAccount.get(account),
      practiceCopy: (account) => profilesByAccount.get(account),
      commitAll(entries) {
        if (!entries.length) return true
        for (const [account, profile] of entries) {
          runIds.set(account, profile.pending?.runId ?? null)
        }
        void enqueueReliable({
          type: 'deploy',
          matchId,
          entries: entries.map(([account, profile]) => [account, structuredClone(profile)]),
        }).then((ok) => {
          if (ok && !stopped) {
            deployed = true
            if (pendingCheckpoints.size) scheduleCheckpoint()
          }
        })
        return true
      },
      commit(account, profile) {
        const runId = profile.pending?.runId ?? null
        const prevRunId = runIds.get(account) ?? null
        const final = !!prevRunId && !runId
        if (final) {
          runIds.delete(account)
          pendingCheckpoints.delete(account)
          settledAccounts.add(account)
          void enqueueReliable({
            type: 'result',
            matchId,
            account,
            profile: structuredClone(profile),
          })
        } else {
          runIds.set(account, runId)
          if (!settledAccounts.has(account)) {
            pendingCheckpoints.set(account, structuredClone(profile))
            scheduleCheckpoint()
          }
        }
        return true
      },
    }

    const room = provision(world, {
      roomId: matchId,
      seed,
      count: seats.length,
      accounts,
      store: remoteStore,
      practice,
      arena,
      spread,
      entry,
      patrols: arena ? false : patrols,
      graceTicks,
      squads,
      botTeams,
      onResult: settleCareer,
      onSearch: (seat, box) => rollTicket(seat, box, dropPercent),
      onArenaReward: arena
        ? (account, rewardCredits, win, summary) =>
            void enqueueReliable({
              type: 'arenaReward',
              matchId,
              account,
              rewardCredits,
              win,
              summary: summary
                ? { ranked: !!summary.ranked, rank: summary.rank ?? null, stats: summary.stats ?? null }
                : null,
            })
        : null,
    })
    gateway = attachGateway(room, tickets, {
      persistent: !practice,
      onConnected: (actor) => sendPresence('connected', actor),
      onDisconnected: (actor) => sendPresence('disconnected', actor),
      onStarted: () => {
        if (practice) void enqueueReliable({ type: 'started', matchId })
        else postEvent({ type: 'started', matchId }, 2000).catch(() => {})
      },
      onComplete: () => {
        void enqueueReliable({ type: 'complete', matchId }).finally(() => cleanupMatch(matchId))
      },
    })

    matches.set(matchId, {
      id: matchId,
      room,
      gateway,
      upgradeTokens,
      actorToToken,
      players: totalPlayers,
      stop() {
        stopped = true
        clearTimeout(checkpointTimer)
        checkpointTimer = null
        for (const t of presenceTimers) clearTimeout(t)
        presenceTimers.clear()
        pendingCheckpoints.clear()
      },
    })
    return { ok: true, matchId }
  }

  function originAllowed(origin) {
    if (trustedOrigins.size) return trustedOrigins.has(origin)
    return !origin || localOrigin.test(origin)
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    try {
      if (closing) throw message(503, '节点正在关闭')
      if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true, node: nodeId })
      if (!req.url.startsWith('/internal/')) throw message(404, '请求不存在')
      if (!tokenMatches(req, nodeToken)) throw message(403, '未授权访问')
      if (req.method === 'GET' && req.url === '/internal/health') {
        const startedMatchIds = []
        const loadingConnected = {}
        for (const [id, rec] of matches) {
          if (rec.room.tick !== 0) startedMatchIds.push(id)
          else {
            loadingConnected[id] = [...rec.actorToToken.keys()].filter((a) => rec.gateway.isConnected(a))
          }
        }
        return json(res, 200, {
          ok: true,
          id: nodeId,
          activeMatches: matches.size,
          activePlayers: activePlayerCount(),
          maxMatches,
          maxPlayers,
          matchIds: [...matches.keys()],
          startedMatchIds,
          loadingConnected,
        })
      }
      if (req.method === 'POST' && req.url === '/internal/matches') {
        const input = await readJson(req, 2 * 1024 * 1024)
        return json(res, 200, createMatch(input))
      }
      const dropMatch = req.method === 'POST' && req.url.match(/^\/internal\/matches\/([a-f0-9-]{36})\/drop$/)
      if (dropMatch) {
        const input = await readJson(req, 65536)
        const record = matches.get(dropMatch[1])
        if (!record) return json(res, 200, { ok: true, started: false, dropped: [] })
        const connected = [...record.actorToToken.keys()].filter((a) => record.gateway.isConnected(a))
        if (record.room.tick !== 0) {
          return json(res, 200, { ok: true, started: true, dropped: [], connected })
        }
        const actors = Array.isArray(input.actors) ? input.actors.filter((a) => typeof a === 'string') : []
        const onlyDisconnected = input.onlyDisconnected === true
        const cancelAll = input.cancelAll === true
        if (cancelAll && onlyDisconnected && actors.length && actors.every((a) => record.gateway.isConnected(a))) {
          return json(res, 200, { ok: true, started: false, dropped: [], connected })
        }
        const targets = cancelAll ? [...record.actorToToken.keys()] : actors
        const removed = []
        for (const actor of targets) {
          const token = record.actorToToken.get(actor)
          if (!token) continue
          if (!cancelAll && onlyDisconnected && record.gateway.isConnected(actor)) continue
          if (!record.room.withdraw(actor)) continue
          record.actorToToken.delete(actor)
          record.upgradeTokens.delete(token)
          record.players = Math.max(0, record.players - 1)
          removed.push(actor)
        }
        if (cancelAll || !record.upgradeTokens.size) {
          cleanupMatch(dropMatch[1])
        } else if (removed.length) {
          record.gateway.drop(removed)
        }
        const postStarted = record.room.tick !== 0
        const remainingConnected = [...record.actorToToken.keys()].filter((a) => record.gateway.isConnected(a))
        return json(res, 200, {
          ok: true,
          started: false,
          postStarted,
          dropped: removed,
          connected: remainingConnected,
        })
      }
      const startMatch = req.method === 'POST' && req.url.match(/^\/internal\/matches\/([a-f0-9-]{36})\/start$/)
      if (startMatch) {
        const record = matches.get(startMatch[1])
        if (record) {
          record.gateway.step()
          record.gateway.start()
        }
        return json(res, 200, { ok: true })
      }
      const deleteMatch = req.method === 'DELETE' && req.url.match(/^\/internal\/matches\/([a-f0-9-]{36})$/)
      if (deleteMatch) {
        cleanupMatch(deleteMatch[1])
        return json(res, 200, { ok: true })
      }
      throw message(404, '请求不存在')
    } catch (error) {
      if (res.headersSent || res.destroyed) return
      if (error.status === 413) res.setHeader('Connection', 'close')
      json(res, error.status || 500, { error: error.status ? error.message : '节点处理失败' })
    }
  })
  server.headersTimeout = 10000
  server.requestTimeout = 15000
  server.keepAliveTimeout = 10000
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    try {
      const m = req.url?.match(/^\/play\/([a-f0-9-]{36})$/)
      const ip = req.headers['x-real-ip'] || req.socket.remoteAddress
      if (closing || !m || !originAllowed(req.headers.origin) || !allow(ip)) return deny(socket)
      const record = matches.get(m[1])
      if (!record) return deny(socket)
      const token = req.headers['sec-websocket-protocol']?.match(
        /^spillway,\s*seat\.([A-Za-z0-9_-]{43})$/,
      )?.[1]
      const actor = token && record.upgradeTokens.get(token)
      if (!actor) return deny(socket)
      record.gateway.upgrade(req, socket, head, actor)
    } catch {
      deny(socket)
    }
  })

  const bind = host === 'localhost' ? '127.0.0.1' : host
  server.listen(port, bind)
  await once(server, 'listening')
  const actualPort = server.address().port
  return {
    origin: `http://${bind}:${actualPort}`,
    port: actualPort,
    active: () => matches.size,
    async close() {
      closing = true
      const stopped = new Promise((resolve) => server.close(resolve))
      for (const id of [...matches.keys()]) cleanupMatch(id)
      await Promise.allSettled([...closingTasks])
      server.closeAllConnections()
      await stopped
    },
  }
}
