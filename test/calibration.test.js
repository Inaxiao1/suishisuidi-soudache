import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { dialPhase, dialAligned } from '../src/simulation/calibration.js'
import { encodeFrame, decodeFrame } from '../src/simulation/replication.js'

const world = spillwayWorld()
const fresh = () => loadProfile().profile
const create = () => createRoom({ id: 'control', world, seed: 40 })
const box = 'yard.control-safe'
const near = { x: 22, z: -25, yaw: 0, pitch: -0.45 }
const other = { x: 22, z: -29, yaw: Math.PI, pitch: -0.45 }
const send = (actor, seq, type, data) => actor.send(command('control', seq, type, data))
const advance = (room, n) => {
  for (let i = 0; i < n; i++) room.step()
}
const receipt = (actor) => actor.read().receipts.at(-1).code

test('保险箱由房间时钟逐列处理，两人看到同一进度，未解开前无物资或任务信息', () => {
  const r = create(),
    a = r.admit('a', fresh(), 0, near),
    b = r.admit('b', fresh(), 0, other),
    watcher = r.admit('c', fresh(), 0, near)
  assert.ok(!isCommand(command('control', 1, 'calibrate', { box, index: 0, success: true })))
  assert.ok(!isCommand(command('control', 1, 'calibrate', { box, index: 0, tick: 50 })))
  assert.ok(!isCommand(command('control', 1, 'calibrate', { box, index: 5 })))
  send(a, 1, 'open', { box })
  send(b, 1, 'open', { box })
  r.step()
  const init = a.read()
  assert.equal(init.self.calibration.locks, 0)
  assert.equal(init.self.calibration.startTick, 1)
  assert.equal(init.self.calibration.id, box)
  assert.ok(init.self.calibration.symbols.every((s) => s.length === 7))
  assert.deepEqual(init.self.calibration, b.read().self.calibration)
  assert.equal(watcher.read().self.calibration, null)
  assert.equal(init.search, null)
  assert.equal(init.self.searches, 0)
  init.self.calibration.symbols[0] = 'forged'
  assert.notEqual(a.read().self.calibration.symbols[0], 'forged')
  send(a, 2, 'calibrate', { box, index: 0 })
  send(b, 2, 'take', { box, index: 0, revision: 0 })
  r.step()
  assert.equal(receipt(a), 'miss')
  assert.equal(receipt(b), 'locked')
  assert.equal(a.read().self.calibration.locks, 0)
  let prev = a.read()
  for (let index = 0; index < 5; index++) {
    const dial = prev.self.calibration
    assert.equal(dial.locks, index)
    let when = r.tick + 1
    while (!dialAligned(dialPhase(dial, index, when))) when++
    advance(r, when - r.tick - 1)
    assert.equal(a.read().search, null)
    assert.equal(a.read().self.searches, 0)
    for (const actor of [a, b]) send(actor, 3 + index, 'calibrate', { box, index })
    r.step()
    assert.deepEqual([receipt(a), receipt(b)].sort(), ['ok', 'stale'])
    const next = a.read()
    assert.deepEqual(decodeFrame(prev, JSON.parse(JSON.stringify(encodeFrame(prev, next)))), next)
    assert.deepEqual(next.self.calibration, b.read().self.calibration)
    prev = next
  }
  assert.equal(prev.self.calibration, null)
  assert.equal(prev.search.id, box)
  assert.deepEqual(prev.search.items, [])
  assert.equal(prev.self.searches, 1)
  assert.equal(b.read().self.searches, 1)
  assert.equal(watcher.read().search, null)
  advance(r, 500)
  assert.ok(a.read().search.items.includes('core'))
  send(a, 8, 'close')
  r.step()
  send(a, 9, 'open', { box })
  r.step()
  assert.equal(a.read().self.calibration, null)
  assert.equal(a.read().self.searches, 1)
  assert.deepEqual(a.read().search, b.read().search)
})

test('离开交互范围或重连后必须重新与目标箱位交互，进度归属于该局该箱位', () => {
  const r = create()
  let a = r.admit('a', fresh(), 0, near)
  send(a, 1, 'open', { box })
  r.step()
  const original = a.read().self.calibration
  send(a, 2, 'calibrate', { box: 'yard.west-safe', index: 0 })
  r.step()
  assert.equal(receipt(a), 'out-of-range')
  a = r.connect('a')
  assert.equal(a.read().self.calibration, null)
  send(a, 3, 'open', { box })
  r.step()
  assert.deepEqual(a.read().self.calibration, original)
  send(a, 4, 'move', { dx: 0, dz: -1, yaw: 0, crouch: false, run: false })
  advance(r, 35)
  assert.equal(a.read().self.calibration, null)
  send(a, 5, 'calibrate', { box, index: 0 })
  r.step()
  assert.equal(receipt(a), 'out-of-range')
})
