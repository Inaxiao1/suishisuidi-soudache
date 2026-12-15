import test from 'node:test'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { setTimeout as delay } from 'node:timers/promises'
import { connectRoom } from '../src/adapters/roomClient.js'
import { openGateway } from '../server/gateway.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { once } from 'node:events'

async function integration(t, auto) {
  const room = createRoom({ id: 'wire', seed: 40, world: spillwayWorld() })
  const alice = loadProfile().profile,
    bob = loadProfile().profile
  room.admit('a', alice)
  room.admit('b', bob)
  const host = await openGateway(
    room,
    new Map([
      ['ticket-a', 'a'],
      ['ticket-b', 'b'],
    ]),
    { auto },
  )
  t.after(() => host.close())
  const events = []
  const opts = { Socket: WebSocket, onState: (s, type) => events.push([type, s.actor, s.tick]) }
  return { room, host, alice, bob, events, join: (ticket) => connectRoom(host.url, ticket, opts) }
}
async function until(check) {
  const end = Date.now() + 5000
  while (!check()) {
    if (Date.now() > end) throw Error('等待网络回执超时')
    await delay(8)
  }
}
test(
  '独立连接走真实 WebSocket，服务端推进时钟，旧连接被重连替代，退出只结算一次',
  { timeout: 12000 },
  async (t) => {
    const { host, room, alice, bob, events, join } = await integration(t, true)
    await assert.rejects(join('bad-ticket'), /handshake/)
    const bad = new WebSocket(host.url)
    await once(bad, 'open')
    bad.send(
      JSON.stringify({
        type: 'join',
        ticket: 'ticket-a',
        version: room.hello.version,
        contentVersion: 'wrong',
      }),
    )
    assert.equal((await once(bad, 'close'))[0], 1008)
    const [a, b] = await Promise.all([join('ticket-a'), join('ticket-b')])
    assert.equal(a.read().actor, 'a')
    assert.equal(b.read().actor, 'b')
    assert.equal(a.send('move', { x: 1000 }), false)
    const x = a.read().self.x
    assert.equal(a.send('move', { dx: 1, dz: 0, run: false, crouch: false, yaw: 0 }), 1)
    await until(() => a.read().ack === 1 && b.read().players[0].x > x)
    assert.ok(a.read().self.x > x)
    assert.equal(b.read().self.x, x)
    assert.ok(events.some(([type]) => type === 'delta'))
    const next = await join('ticket-a')
    assert.equal(next.read().ack, 1)
    assert.equal(next.send('abandon'), 2)
    assert.equal(b.send('abandon'), 1)
    await until(() => next.read().finished && b.read().finished)
    assert.equal(next.send('abandon'), false)
    assert.equal(next.read().received, next.read().ack)
    assert.equal(b.read().received, b.read().ack)
    assert.equal(alice.runs, 1)
    assert.equal(bob.runs, 1)
    assert.notEqual(next.read().result.runId, b.read().result.runId)
    assert.equal(next.read().result.win, false)
    next.close()
    b.close()
  },
)
