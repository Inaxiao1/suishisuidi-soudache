import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { SWING_SECONDS } from '../src/action.js'
import { createGait, createTimeline } from '../src/online/peerMotion.js'
import { readPeerDetail, outline } from '../src/online/peerDetail.js'

const actor = {
  id: 'peer',
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  crouch: 0,
  sprint: 0,
  ground: true,
  moving: true,
}
const packet = (tick, p) => ({
  tick,
  actor: 'self',
  players: [
    { ...actor, ...p },
    { ...actor, id: 'self' },
  ],
})
const close = (a, b, e = 0.0001) => assert.ok(Math.abs(a - b) < e, a + ' and ' + b + ' not close')

test('重复快照不重播第三人称挥动，动作事件结束后仍能自然收势，切换装备会中断', () => {
  const sample = createGait()
  const p = { ...actor, slot: 1, moving: false, action: 'fire', actionTick: 30 }
  const duration = SWING_SECONDS * 1000
  close(sample(p, 0).sweep, 0)
  assert.ok(sample({ ...p }, duration * 0.3).extend > 0.7)
  const idle = { ...p, action: 'idle' }
  const mid = sample(idle, duration * 0.51)
  assert.ok(mid.turnBody > 0.9 && mid.sweep > 0.9 && mid.retreat > 0.8)
  close(mid.kick, 0)
  assert.ok(sample(idle, duration * 0.78).sweep > 0)
  const done = sample(idle, duration)
  for (const key of ['turnBody', 'sweep', 'extend', 'raise', 'roll', 'retreat']) close(done[key], 0)
  sample({ ...p, actionTick: 61 }, duration + 20)
  assert.ok(sample(idle, duration + 150).extend > 0.7)
  close(sample({ ...idle, slot: 0 }, duration + 180).extend, 0)
})

test('按服务器时步插值，越过正负 π 选择短弧，过滤自己和乱序快照', () => {
  const bank = createTimeline()
  bank.push(packet(0, { yaw: Math.PI - 0.1 }), 0)
  bank.push(packet(4, { yaw: -Math.PI + 0.1, x: 0.4, crouch: 0.5, pitch: 0.3 }), 1000 / 15)
  bank.push(packet(1, { x: -10 }), 88)
  const rows = bank.sample(100 + 1000 / 30)
  assert.equal(rows.length, 1)
  close(rows[0].x, 0.2)
  close(rows[0].yaw, Math.PI)
  close(rows[0].pitch, 0.15)
  close(rows[0].crouch, 0.25)
})

test('掉帧后外推有上限，离开范围、跨区和结算时旧轨迹立即失效', () => {
  const bank = createTimeline()
  bank.push(packet(0), 0)
  bank.push(packet(4, { x: 0.4, action: 'fire' }), 1000 / 15)
  const [stale] = bank.sample(550)
  assert.ok(stale.x > 0.4 && stale.x < 1)
  assert.equal(stale.moving, false)
  assert.equal(stale.action, 'idle')
  close(bank.sample(1200)[0].x, stale.x)
  bank.push(packet(72, { x: 92 }), 1200)
  close(bank.sample(1200)[0].x, 92)
  bank.push({ tick: 76, players: [] }, 1200 + 1000 / 15)
  assert.equal(bank.sample(1300).length, 0)
  bank.push(packet(80, { x: 102 }), 1200 + 2000 / 15)
  close(bank.sample(1380)[0].x, 102)
  bank.push({ finished: true }, 1400)
  assert.equal(bank.sample(1401).length, 0)
})

test('行走相位跟随距离，横向动作由角色朝向决定，落地冲击只触发一次', () => {
  const walk = createGait(),
    strafe = createGait()
  let a, b
  for (let i = 0; i <= 60; i++) {
    a = walk({ ...actor, z: -i / 15 }, (1000 * i) / 60)
    if (i % 2 === 0) b = strafe({ ...actor, x: -i / 15 }, (1000 * i) / 60)
  }
  close(a.gait, b.gait)
  close(a.forward, 1)
  close(b.lateral, 1)
  walk({ ...actor, ground: false }, 1050)
  const land = walk(actor, 1070)
  assert.ok(land.land > 0.7)
  assert.ok(walk(actor, 1170).land < land.land)
})

test('远景索引对应角色顶点，三档复用相同蒙皮属性，旧资产会被拒绝', async () => {
  const glb = await readFile(new URL('../assets/falcon-rig.glb', import.meta.url))
  const src = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
  const primitive = src.meshes[0].primitives[0]
  const buffer = new Uint8Array(await readFile(new URL('../assets/falcon-peer.bin', import.meta.url))).buffer
  const count = src.accessors[primitive.attributes.POSITION].count
  const g = {
    attributes: { position: { count }, skinWeight: {} },
    index: { count: src.accessors[primitive.indices].count },
  }
  const [mid, far] = await readPeerDetail(g, buffer)
  assert.ok(mid.index.count < g.index.count * 0.12 && far.index.count < mid.index.count * 0.25)
  for (const geo of [mid, far]) {
    assert.equal(geo.attributes.skinWeight, g.attributes.skinWeight)
    assert.ok(geo.index.array.every((n) => n >= 0 && n < count))
  }
  await assert.rejects(readPeerDetail({ ...g, index: { count: 12 } }, buffer), /Incompatible/)
})

test('远景衣物在挂点局部空间合并，随关节整体移动', () => {
  const root = new T.Group()
  root.position.set(90, -3, 70)
  root.rotation.y = -2
  const panel = new T.Mesh(new T.BoxGeometry(0.1, 0.2, 0.14), new T.MeshBasicMaterial({ color: 0x5a635d }))
  panel.position.y = 0.17
  root.add(panel)
  root.updateMatrixWorld(true)
  const proxy = outline([panel], root, panel.material)
  proxy.geometry.computeBoundingBox()
  close(proxy.geometry.boundingBox.min.y, 0.07)
  close(proxy.geometry.boundingBox.max.y, 0.27)
  assert.equal(proxy.geometry.index.count, 36)
})

test('远端状态包抖动时加长缓冲，网络稳定后恢复，移动不会因调整而倒退', () => {
  const bank = createTimeline()
  let x = -1
  for (let i = 0; i < 150; i++) {
    const now = (i * 1000) / 15 + (i < 30 && i % 2 ? 50 : 0)
    bank.push(packet(i * 4, { x: i * 0.2 }), now)
    const [next] = bank.sample(now)
    assert.ok(next.x >= x)
    x = next.x
    if (i === 28) assert.ok(bank.bufferMs() >= 140 && bank.bufferMs() <= 165)
  }
  close(bank.bufferMs(), 100)
})

test('旋转跨越角度边界时采用短弧，急停、滑铲和受击各自衰减', () => {
  const gait = createGait()
  gait({ ...actor, yaw: Math.PI - 0.01 }, 0)
  const turn = gait({ ...actor, yaw: -Math.PI + 0.01 }, 16)
  assert.ok(turn.turn > 0 && turn.turn < 0.1)
  for (let i = 2; i <= 20; i++) gait({ ...actor, z: -0.1 * i }, i * 16)
  const slide = gait({ ...actor, z: -2.1, crouch: 1, slide: 0.52, hurtTick: 21 }, 336)
  assert.ok(slide.surge < 0 && slide.slide > 0.1 && slide.flinch > 0.5)
  const rest = gait({ ...actor, z: -2.1, moving: false, hurtTick: 21 }, 511)
  assert.ok(rest.flinch < 0.1 && rest.slide < 0.1)
  assert.notEqual(rest.feet, createGait()(actor, 0).feet)
})

test('补位干员和玩家搜箱、换弹和急救时不会误播枪口火光', () => {
  for (const raider of [true, false]) {
    const pose = createGait()
    let tick = 0
    for (const action of ['idle', 'reload', 'search', 'heal', 'switch', 'fire']) {
      tick += 6
      const state = pose({ ...actor, raider, moving: false, tick, actionTick: tick, action }, tick * 1000 / 60)
      assert.equal(state.flash, Number(action === 'fire'))
    }
  }
})

test('巡逻兵开火按射击时刻触发一次，掉帧能补播，旧快照不重复闪光', () => {
  const pose = createGait()
  const sample = (now, tick, actionTick, action = 'idle') =>
    pose({ ...actor, bot: true, attentive: true, moving: false, tick, actionTick, action }, now)
  assert.equal(sample(0, 90, 40).flash, 0)
  assert.equal(sample(100, 96, 95, 'fire').flash, 1)
  assert.ok(sample(130, 96, 95, 'fire').kick > 0.9)
  assert.equal(sample(182, 100, 95, 'fire').flash, 0)
  assert.equal(sample(400, 114, 95).kick, 0)
  assert.equal(sample(900, 144, 137).flash, 1)
  assert.equal(sample(1300, 168, 137).kick, 0)
})
