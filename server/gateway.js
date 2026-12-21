import { WebSocket, WebSocketServer } from 'ws'
import { once } from 'node:events'
import { PUBLICATION_TICKS, publicationBatch, publicationPhase } from './view.js'
import { ACTOR_MASK, serializeFrame } from '../src/simulation/replication.js'
import { TICK_HZ } from '../src/simulation/timing.js'

const options = { maxPayload: 2048, perMessageDeflate: false, closeTimeout: 2000 }

function roster(tickets) {
  if (!(tickets instanceof Map) || !tickets.size) throw Error('missing tickets')
  const actors = new Set(tickets.values())
  if (actors.size !== tickets.size) throw Error('duplicate seat')
  for (const [ticket, actor] of tickets) {
    if (typeof ticket !== 'string' || !ticket || typeof actor !== 'string' || !actor)
      throw Error('invalid ticket or seat')
  }
  return new Map(tickets)
}

// Local development keeps a standalone, loopback-only WebSocket port.
export async function openGateway(
  room,
  tickets,
  { port = 0, auto = true, nextRoom, persistent = false } = {},
) {
  const seats = roster(tickets)
  const server = new WebSocketServer({ ...options, host: '127.0.0.1', port })
  await once(server, 'listening')
  const gateway = bindRoom(server, room, seats, { auto, nextRoom, persistent })
  server.on('connection', (socket, request) => {
    const origin = request.headers.origin
    if (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
      socket.on('error', () => socket.terminate())
      return socket.close(1008, 'local only')
    }
    gateway.accept(socket)
  })
  return { url: 'ws://127.0.0.1:' + server.address().port, ...gateway.controls }
}

// The HTTP(S) router authenticates the request, checks its origin and selects
// the room and actor before upgrade. The join packet must match that identity.
export function attachGateway(
  room,
  tickets,
  { persistent = true, auto = true, onStarted, onComplete, onConnected, onDisconnected, nextRoom } = {},
) {
  const seats = roster(tickets)
  const actors = new Set(seats.values())
  const server = new WebSocketServer({ ...options, noServer: true })
  const { accept, controls } = bindRoom(server, room, seats, {
    actors,
    auto,
    persistent,
    onStarted,
    onComplete,
    onConnected,
    onDisconnected,
    nextRoom,
  })
  return {
    ...controls,
    upgrade(request, socket, head, actor) {
      if (!actors.has(actor) || server.clients.size >= seats.size * 3 + 4) {
        socket.on('error', () => socket.destroy())
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
        return
      }
      server.handleUpgrade(request, socket, head, (ws) => accept(ws, actor))
    },
  }
}

function bindRoom(
  server,
  room,
  tickets,
  { actors = new Set(tickets.values()), auto, nextRoom, persistent, onStarted, onComplete, onConnected, onDisconnected },
) {
  const clients = new Map()
  // Stable seat assignment, including reconnects, keeps the per-client
  // cadence at 15 Hz without queuing an entire large room on the same tick.
  const phases = new Map([...tickets.values()].map((actor, i) => [actor, publicationPhase(i, tickets.size)]))
  let timer = null,
    startedAt = 0,
    started = false,
    complete = false,
    closing = null
  const heartbeat = setInterval(() => {
    for (const client of clients.values()) {
      if (client.socket.readyState !== WebSocket.OPEN) continue
      if (!client.alive) client.socket.terminate()
      else {
        client.alive = false
        client.socket.ping()
      }
    }
  }, 5000)
  heartbeat.unref()

  function isConnected(actor) {
    return clients.get(actor)?.socket.readyState === WebSocket.OPEN
  }
  function connected() {
    let n = 0
    for (const actor of clients.keys()) if (isConnected(actor)) n++
    return n
  }
  function publish(client, reset = false, batch) {
    const { socket, peer } = client
    if (socket.readyState !== WebSocket.OPEN) return
    if (!reset && client.previous?.finished) return
    // Avoid even building an unsendable view. A terminal receipt cannot
    // wait for a later tick and must bypass this backpressure check.
    if (socket.bufferedAmount > 256 * 1024 && !room.settled(client.actor)) {
      client.previous = null
      return
    }
    const current = peer.read(batch)
    if (!current) return
    // Published v131310 cannot decode arena deltas. Keep its HUD and controls
    // live during rollout, without charging new clients for periodic full frames.
    if (current.arena && !client.arenaDelta) {
      const prior = client.previous?.arena
      reset ||= current.arena.round !== prior?.round || current.arena.phase !== prior?.phase ||
        Math.ceil(current.arena.phaseTimer) !== Math.ceil(prior?.phaseTimer) ||
        current.arena.point.active !== prior?.point.active ||
        Math.floor(current.arena.point.progress * 20) !== Math.floor(prior?.point.progress * 20)
    }
    const packet = serializeFrame(reset ? null : client.previous, current, batch?.edits, client.compact)
    socket.send(packet.data)
    client.previous = current
    if (packet.full) {
      clearTimeout(client.resync)
      client.resync = null
      client.nextFull = performance.now() + 250
    }
  }
  function resync(client) {
    // Coalesce requests while guaranteeing the decoder eventually receives
    // a fresh baseline, even when the room is waiting or has already ended.
    if (client.resync) return
    const wait = client.nextFull - performance.now()
    if (wait <= 0) return publish(client, true)
    client.resync = setTimeout(() => {
      client.resync = null
      if (clients.get(client.actor) === client) publish(client, true)
    }, wait)
  }
  function stopTimer() {
    clearInterval(timer)
    timer = null
  }
  function step() {
    if (closing || complete) return
    // Losing one seat before the first step must not deploy the group.
    // Once deployed the room keeps ticking, even if every socket disappears.
    if (!started && connected() !== tickets.size) return stopTimer()
    room.step()
    if (!started) {
      started = true
      onStarted?.()
    }
    const finished = room.active === 0
    let batch
    for (const client of clients.values()) {
      if (client.previous?.finished) continue
      if (!finished && room.tick % PUBLICATION_TICKS !== client.phase && !room.settled(client.actor)) continue
      publish(client, false, (batch ??= publicationBatch()))
    }
    if (finished) {
      complete = true
      stopTimer()
      onComplete?.()
    }
  }
  function start() {
    if (closing || timer || complete || !room.active || (!started && connected() !== tickets.size)) return
    startedAt = performance.now() - (1000 * room.tick) / TICK_HZ
    timer = setInterval(() => {
      const target = Math.floor(((performance.now() - startedAt) * TICK_HZ) / 1000)
      // Catch up in bounded bursts without changing the simulation delta.
      for (let i = 0; i < 8 && timer && room.tick < target && room.active; i++) step()
    }, 4)
  }
  function introduce(client) {
    const packet = { type: 'hello', ...client.peer.hello, count: tickets.size, persistent, again: !!nextRoom }
    client.socket.send(JSON.stringify(packet))
    publish(client, true)
  }
  function votes() {
    const members = [...clients.values()]
    const ready = members.filter((c) => c.again).length
    for (const c of members)
      if (c.again && c.socket.readyState === WebSocket.OPEN)
        c.socket.send(JSON.stringify({ type: 'votes', ready, count: tickets.size }))
    if (!nextRoom || ready !== tickets.size || room.active || connected() !== tickets.size) return
    // Transfer the connected roster only after every seat explicitly opted
    // in. Reset each decoder baseline before starting the new clock.
    room = nextRoom()
    started = complete = false
    for (const c of members) {
      c.peer.close()
      c.peer = room.connect(c.actor)
      c.again = false
      c.previous = null
      introduce(c)
    }
    if (auto) start()
  }
  function accept(socket, assigned) {
    socket.on('error', () => socket.terminate())
    if (closing) return socket.terminate()
    let client,
      messages = 0,
      windowEnd = performance.now() + 1000
    const deadline = setTimeout(() => socket.terminate(), 5000)
    socket.on('pong', () => {
      if (client) client.alive = true
    })
    socket.on('close', () => {
      clearTimeout(deadline)
      clearTimeout(client?.resync)
      if (client && clients.get(client.actor) === client) {
        clients.delete(client.actor)
        client.peer.close()
        onDisconnected?.(client.actor)
        if (!closing && client.again) votes()
      }
    })
    socket.on('message', (bytes, binary) => {
      if (closing || socket.readyState !== WebSocket.OPEN) return
      if (binary) return socket.close(1003)
      const now = performance.now()
      if (now >= windowEnd) {
        messages = 0
        windowEnd = now + 1000
      }
      if (++messages > 180) return socket.close(1008, 'message rate')
      let msg
      try {
        msg = JSON.parse(bytes.toString())
      } catch {
        return socket.close(1007)
      }
      if (!client) {
        const actor = tickets.get(msg?.ticket)
        if (
          !actor ||
          (assigned !== undefined && assigned !== actor) ||
          msg.type !== 'join' ||
          msg.version !== room.hello.version ||
          msg.contentVersion !== room.hello.contentVersion
        )
          return socket.close(1008, 'incompatible')
        clearTimeout(deadline)
        const old = clients.get(actor)
        const peer = room.connect(actor)
        client = {
          socket,
          peer,
          actor,
          phase: phases.get(actor),
          arenaDelta: msg.arenaDelta === 1,
          compact: msg.actorMask === ACTOR_MASK,
          previous: null,
          alive: true,
          nextFull: 0,
          resync: null,
        }
        clients.set(actor, client)
        old?.socket.close(4001, 'replaced')
        introduce(client)
        onConnected?.(actor)
        if (old?.again) votes()
        if (auto && connected() === tickets.size) start()
        return
      }
      if (clients.get(client.actor) !== client) return
      if (msg?.type === 'probe') {
        // Transport timing never enters the game command stream.
        if (
          Number.isSafeInteger(msg.id) &&
          msg.id > 0 &&
          now >= (client.nextProbe ?? 0) &&
          socket.bufferedAmount < 65536
        ) {
          client.nextProbe = now + 600
          socket.send(JSON.stringify({ type: 'echo', id: msg.id }))
        }
        return
      }
      if (msg?.type === 'again') {
        if (nextRoom && !client.again && msg.room === room.hello.room && client.previous?.finished) {
          client.again = true
          votes()
        }
        return
      }
      if (msg?.type === 'resync') return resync(client)
      const code = client.peer.send(msg)
      if (code !== 'queued' && socket.bufferedAmount <= 256 * 1024) {
        const seq = Number.isSafeInteger(msg?.seq) ? msg.seq : undefined
        socket.send(JSON.stringify({ type: 'rejected', code, seq }))
      }
    })
  }
  function drop(target) {
    if (closing || complete || started) return false
    const list = typeof target === 'string' ? [target] : [...target]
    let changed = false
    for (const actor of list) {
      if (!actors.delete(actor)) continue
      changed = true
      phases.delete(actor)
      for (const [ticket, owner] of tickets) {
        if (owner === actor) {
          tickets.delete(ticket)
          break
        }
      }
      const client = clients.get(actor)
      if (client) {
        clearTimeout(client.resync)
        clients.delete(actor)
        client.peer.close()
        if (client.socket.readyState === WebSocket.OPEN || client.socket.readyState === WebSocket.CONNECTING) {
          client.socket.close(1001, 'seat withdrawn')
        }
      }
    }
    if (!changed) return false
    if (!tickets.size) return true
    if (auto && connected() === tickets.size) {
      step()
      start()
    } else {
      for (const client of clients.values()) publish(client, true)
    }
    return true
  }
  function close() {
    if (closing) return closing
    stopTimer()
    clearInterval(heartbeat)
    // Close gracefully so pending final frames arrive before the close event.
    // The WebSocket close timeout bounds this wait for unresponsive peers.
    closing = new Promise((resolve) => server.close(resolve))
    for (const socket of server.clients) socket.close(1001, 'room closed')
    return closing
  }
  return { accept, controls: { step, start, drop, close, connected, isConnected } }
}
