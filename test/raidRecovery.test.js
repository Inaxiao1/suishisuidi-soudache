import test from 'node:test'
import assert from 'node:assert/strict'
import { watchGraphics, interruptLoot } from '../src/online/raidRecovery.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { adaptiveResolution } from '../src/graphics.js'
import { sight, soundRange } from '../src/simulation/room/patrolMind.js'

test('搜刮期间新命中打断背包、开箱请求和解锁，旧伤、坠落及其他页面不打断', () => {
  const prev = { hurtTick: 22 },
    next = { hurtTick: 24 }
  for (const page of ['bag', 'decode']) assert.equal(interruptLoot(prev, next, page), true)
  assert.equal(interruptLoot(prev, next, 'play', { seq: 3 }), true)
  for (const page of ['play', 'pause', 'settings']) assert.equal(interruptLoot(prev, next, page), false)
  assert.equal(interruptLoot(prev, prev, 'bag'), false)
  assert.equal(interruptLoot(null, next, 'bag'), false)
  assert.equal(interruptLoot(prev, { ...next, fallLoss: 8 }, 'bag'), false)
})

test('图形中断时暂停一次，恢复后继续，正常离开页面销毁画布不触发', () => {
  const canvas = new EventTarget()
  canvas.dataset = {}
  const events = []
  const lost = watchGraphics(canvas, { suspend: () => events.push('stop'), restore: () => events.push('ok') })
  const lose = () => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
  assert.equal(lose(), false)
  lose()
  assert.ok(lost())
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.ok(!lost())
  canvas.dataset.retiring = '1'
  lose()
  assert.deepEqual(events, ['stop', 'ok'])
})

test('握手成功却一直收不到首帧时释放连接，让客户端可以重试', async () => {
  let closed = 0
  class Socket {
    close() {
      closed++
    }
  }
  await assert.rejects(connectRoom('', '', { Socket, handshakeMs: 5 }), /timed out/)
  assert.equal(closed, 1)
})

test('持续高堆占用或低至 5 FPS 时降分辨率，短暂尖峰不触发', () => {
  for (const [dt, pressure] of [
    [1 / 60, 0.95],
    [0.2, 0],
  ]) {
    const scale = adaptiveResolution()
    assert.equal(scale.sample(dt, pressure), undefined)
    const changes = []
    for (let n = 0; n * dt < 2; n++) {
      const value = scale.sample(dt, pressure)
      if (value) changes.push(value)
    }
    assert.deepEqual(changes, [0.91])
  }
})

test('巡逻视线不能只凭头顶一点或正上方楼层锁定，蹲姿摸箱声更近', () => {
  const g = { x: 0, z: 0, y: 0, pitch: 0 }
  const p = { x: 0, z: -4, y: 0, height: 1.7, searching: true, actionTick: 9 }
  const wall = { left: -2, right: 2, top: -2.1, bottom: -1.9, y: 0, h: 1.53 }
  assert.ok(sight(g, p, []))
  assert.ok(!sight(g, p, [wall]))
  assert.ok(!sight(g, { ...p, z: -0.3, y: 4 }, []))
  assert.equal(soundRange(p, 10, 12, 30), 6.5)
  assert.equal(soundRange({ ...p, crouch: 1 }, 10, 12, 30), 2.5)
  assert.equal(soundRange({ ...p, firedAt: 9 }, 10, 12, 30), 24)
})

test('静态合批保留索引和三角面顺序，混合几何仍可合并', async () => {
  const { Group, BoxGeometry, Mesh, MeshBasicMaterial } = await import('three')
  const { batch } = await import('../src/render.js')
  const material = new MeshBasicMaterial()
  for (const mixed of [false, true]) {
    const root = new Group()
    const a = new BoxGeometry(),
      b = new BoxGeometry()
    const second = new Mesh(mixed ? b.toNonIndexed() : b, material)
    second.position.x = 5
    root.add(new Mesh(a, material), second)
    batch(root)
    assert.equal(root.children.length, 1)
    const geo = root.children[0].geometry
    assert.equal(geo.attributes.position.count, mixed ? 72 : 48)
    const flat = geo.index ? geo.toNonIndexed() : geo
    assert.deepEqual(
      [...flat.attributes.position.array],
      [
        ...a.toNonIndexed().attributes.position.array,
        ...b.translate(5, 0, 0).toNonIndexed().attributes.position.array,
      ],
    )
  }
})
