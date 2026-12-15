import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshot } from '../server/view.js'
import { encodeFrame, decodeFrame } from '../src/simulation/replication.js'

const wire = (v) => JSON.parse(JSON.stringify(v))
function state(tick = 1) {
  const p = {
    id: 'me',
    characterId: 'falcon',
    x: 0,
    y: 1,
    z: 2,
    yaw: 0,
    crouch: 0,
    vx: 0,
    vz: 0,
    hp: 95,
    armor: 32,
    stamina: 80,
    clock: 1200 - tick,
    escape: 0,
    gear: { pack: 1 },
    condition: { helmet: 75 },
    bag: ['wire'],
    secured: [],
    layout: { bag: [{ x: 0, y: 0, zone: 'pack' }], secured: [] },
  }
  const room = {
    id: 'valley',
    tick,
    radius: 120,
    actors: { around: () => [p, ...Array.from({ length: 47 }, (_, i) => ({ ...p, id: 'player-' + i }))] },
    crates: {
      around: () => Array.from({ length: 128 }, (_, i) => ({ id: 'box-' + i, opened: false, revision: 0 })),
    },
  }
  return snapshot(
    {
      p,
      ack: 2,
      received: 2,
      receipts: [
        { seq: 1, code: 'ok' },
        { seq: 2, code: 'ok' },
      ],
      inventory: 0,
    },
    room,
  )
}

function roundtrip(before, after) {
  const copy = structuredClone([before, after])
  const packet = encodeFrame(before, after)
  const incoming = wire(packet)
  const decoded = decodeFrame(before, incoming)
  assert.deepEqual(decoded, after)
  assert.deepEqual(incoming, packet)
  assert.deepEqual([before, after], copy)
  return packet
}

test('首次、换房、换角色及结算发送独立完整帧', () => {
  const a = state()
  assert.equal(roundtrip(null, a).type, 'full')
  const complete = {
    version: a.version,
    room: a.room,
    actor: a.actor,
    tick: 2,
    finished: true,
    ack: 3,
    received: 3,
    receipts: [],
    result: { found: ['wire'], win: true, value: 960 },
  }
  for (const next of [complete, { ...state(2), room: 'other' }, { ...state(2), actor: 'other' }]) {
    assert.equal(roundtrip(a, next).type, 'full')
  }
  const full = encodeFrame(null, a)
  const restored = decodeFrame(null, full)
  restored.self.layout.bag[0].x = 3
  assert.equal(full.state.self.layout.bag[0].x, 0)
  full.state.players.length = 0
  assert.equal(a.players.length, 47)
})

test('48 人场景静止帧只发变化时间，不重复容器、周边角色、物资或回执', () => {
  const a = state(),
    b = state(3)
  const delta = roundtrip(a, b)
  assert.equal(delta.type, 'delta')
  assert.equal(delta.base, a.tick)
  assert.deepEqual(delta.self, { remaining: 1197 })
  for (const key of ['players', 'containers', 'receipts', 'search']) assert.ok(!(key in delta))
  assert.ok(JSON.stringify(delta).length < JSON.stringify(b).length / 20)
})

test('进出范围、重排和单行状态更新后按服务端顺序还原，不重复下发未变行', () => {
  const a = state(),
    b = state(2)
  b.players.splice(1, 2)
  b.players.unshift({ ...b.players.pop(), x: 8 })
  b.containers.shift()
  b.containers[1].revision++
  b.containers.push({ id: 'new', opened: true, revision: 1 })
  const delta = roundtrip(a, b)
  assert.deepEqual(delta.players.patch, [{ id: b.players[0].id, x: 8 }])
  assert.equal(delta.containers.set.length, 1)
  assert.deepEqual(delta.containers.patch, [{ id: b.containers[1].id, revision: 1 }])
  assert.throws(
    () => decodeFrame(a, { ...delta, players: { patch: [{ id: 'missing', x: 0 }] } }),
    /row baseline/,
  )
  const c = { ...state(3), players: [], containers: [] }
  roundtrip(b, c)
  roundtrip(c, state(4))
})

test('背包与耐久、搜索状态和回执滚动窗口通过连续增量恢复', () => {
  const a = state(),
    b = state(2)
  b.received = b.ack = 3
  b.receipts.shift()
  b.receipts.push({ seq: 3, code: 'ok' })
  b.search = { id: 'box-1', revision: 4, total: 3, items: ['wire'] }
  b.self.layout.bag[0].x = 2
  b.self.inventory++
  b.self.condition.helmet = 0
  const packet = roundtrip(a, b)
  assert.equal(packet.receipts.add.length, 1)
  assert.ok(!('bag' in packet.self))
  const decoded = decodeFrame(a, packet)
  decoded.self.bag.push('aid')
  decoded.self.layout.bag[0].x = 7
  assert.equal(a.self.bag.length, 1)
  assert.equal(packet.self.layout.bag[0].x, 2)
  const c = state(3)
  c.receipts = []
  c.self.bag = []
  c.self.layout.bag = []
  roundtrip(b, c)
})

test('缺失、跨房、跨角色、跳帧、重复与乱序基准均拒绝，全量可重建同步', () => {
  const a = state(),
    b = state(2),
    c = state(3)
  const delta = wire(encodeFrame(b, c))
  for (const wrong of [
    null,
    a,
    c,
    { ...b, actor: 'not-me' },
    { ...b, room: 'other' },
    { ...b, version: b.version + 1 },
  ]) {
    assert.throws(() => decodeFrame(wrong, delta), /baseline/)
  }
  assert.throws(() => decodeFrame(b, { ...delta, tick: 1 }), /out-of-order/)
  assert.throws(() => decodeFrame(c, encodeFrame(null, a)), /out-of-order/)
  assert.deepEqual(decodeFrame(c, encodeFrame(null, c)), c)
  const resync = decodeFrame(a, wire(encodeFrame(null, b)))
  assert.deepEqual(decodeFrame(resync, delta), c)
})
