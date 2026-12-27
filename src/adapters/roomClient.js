import { contentVersion } from '../content/manifest.js'
import { PROTOCOL_VERSION, command, isCommand, MAX_QUEUE } from '../simulation/protocol.js'
import { ACTOR_MASK, applyWireFrame } from '../simulation/replication.js'

// Shared by the Node round-trip test, 3D client and local inspector.
// Keep the decoder baseline private even if presentation mutates its copy.
export function connectRoom(
  url,
  ticket,
  {
    onState = () => {},
    onClose = () => {},
    onReject = () => {},
    onVotes = () => {},
    Socket = WebSocket,
    handshakeMs = 8000,
    protocols,
  } = {},
) {
  return new Promise((resolve, reject) => {
    const socket = protocols ? new Socket(url, protocols) : new Socket(url)
    // An open TCP connection is not a usable seat until the first full frame.
    let timedOut = false
    const deadline = setTimeout(() => {
      timedOut = true
      reject(Error('room handshake timed out'))
      socket.close()
    }, handshakeMs)
    let hello = null,
      current = null,
      seq = 0,
      resync = false
    const send = (obj) => socket.send(JSON.stringify(obj))
    let probe = 0,
      sentAt = -Infinity,
      lastFrame = performance.now(),
      lastRtt = null,
      rtt = null,
      jitter = null
    const api = {
      get hello() {
        return hello
      },
      read: () => structuredClone(current),
      latency: () => ({ rtt, jitter, age: Math.max(0, performance.now() - lastFrame) }),
      again() {
        if (!current?.finished || !hello.again || socket.readyState !== 1) return false
        send({ type: 'again', room: hello.room })
        return true
      },
      send(type, fields) {
        if (
          !current ||
          current.finished ||
          resync ||
          socket.readyState !== 1 ||
          seq - current.ack >= MAX_QUEUE
        )
          return false
        const msg = command(hello.room, seq + 1, type, fields)
        if (!isCommand(msg)) return false
        send(msg)
        return ++seq
      },
      close() {
        socket.close()
      },
    }
    socket.onopen = () =>
      send({ type: 'join', version: PROTOCOL_VERSION, contentVersion, ticket, actorMask: ACTOR_MASK, arenaDelta: 1 })
    socket.onclose = (event) => {
      clearTimeout(deadline)
      if (!current) reject(Error('room handshake failed ' + event.code))
      onClose(event.code)
    }
    socket.onerror = () => {
      clearTimeout(deadline)
      reject(Error('room connection failed'))
    }
    socket.onmessage = (event) => {
      if (timedOut) return
      let packet
      try {
        packet = JSON.parse(event.data)
      } catch {
        socket.close(4002)
        return
      }
      if (packet.type === 'hello') {
        if (packet.version !== PROTOCOL_VERSION || packet.contentVersion !== contentVersion) {
          socket.close(4002)
          return
        }
        if (hello) {
          if (!current?.finished || !hello.again || packet.room === hello.room) return socket.close(4002)
          seq = 0
          current = null
          resync = false
        }
        hello = Object.freeze(packet)
        return
      }
      if (!hello) {
        socket.close(4002)
        return
      }
      if (packet.type === 'echo') {
        if (packet.id === probe && Number.isFinite(sentAt)) {
          const dt = performance.now() - sentAt
          if (lastRtt !== null) jitter = Math.round((jitter ?? 0) * 0.7 + Math.abs(dt - lastRtt) * 0.3)
          rtt = Math.round(rtt === null ? dt : rtt * 0.6 + dt * 0.4)
          lastRtt = dt
          probe++
        }
        return
      }
      if (packet.type === 'votes') {
        onVotes(packet)
        return
      }
      if (packet.type === 'rejected') {
        onReject(packet)
        if (!resync) {
          resync = true
          send({ type: 'resync' })
        }
        return
      }
      if (resync && packet.type !== 'full') return
      try {
        current = applyWireFrame(current, packet)
      } catch {
        if (packet.type === 'full') {
          socket.close(4002)
          return
        }
        resync = true
        send({ type: 'resync' })
        return
      }
      if (current.room !== hello.room || current.version !== PROTOCOL_VERSION) {
        socket.close(4002)
        return
      }
      if (resync || !seq) seq = current.received
      resync = false
      lastFrame = performance.now()
      if (current.tick > 0 && !current.finished && lastFrame - sentAt >= 1500 && socket.readyState === 1) {
        sentAt = lastFrame
        send({ type: 'probe', id: ++probe })
      }
      clearTimeout(deadline)
      onState(api.read(), packet.type)
      resolve(api)
    }
  })
}
