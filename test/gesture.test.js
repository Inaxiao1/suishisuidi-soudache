import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Group, Vector3, PerspectiveCamera } from 'three'
import { gestureShutter } from '../src/gestureShutter.js'
import { advanceInspection, inspect, INSPECTION, SWING_SECONDS } from '../src/action.js'
import { createFrameClock, STEP } from '../src/simulation/timing.js'
import { createGestureSampler, inspectionSound } from '../src/gesture.js'
import { advanceReload, reloadLength, reloadMotion, contactResonance } from '../src/reload.js'
import { createReloadPose } from '../src/reloadPose.js'
import { base, newPlayer } from '../src/rules.js'

const spawn = () => newPlayer(base())
const close = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`)
const values = (q) => [
  q.viewTime,
  q.phase,
  q.inspectWeight,
  q.inspectTurn,
  q.reload,
  ...q.head,
  ...Object.values(q.shoulder || {}),
]
const still = (q) => assert.ok(q.head.slice(0, 4).every((n) => n === 0))

test('近战挥动在帧间连续采样，镜头强度可关闭，不改变玩家朝向和计时', () => {
  const p = Object.assign(spawn(), { slot: 1, swing: 0.5 })
  const saved = structuredClone(p)
  const sample = createGestureSampler()
  const q = sample(p, 0, STEP / 2, 0, 1)
  close(q.swing, 0.5 - STEP / 2 / SWING_SECONDS)
  assert.ok(Math.abs(q.head[2]) > 0.01)
  still(sample(p, 0, STEP / 2, 0, 0))
  assert.deepEqual(p, saved)
  p.swing = STEP / 4 / SWING_SECONDS
  const end = sample(p, 0, STEP / 2, 0, 1)
  close(end.swing, 0)
  still(end)
})

test('持刀跑动的镜头跟随步相，左右落脚交替，停步无残留', () => {
  const p = Object.assign(spawn(), { slot: 1, bob: 1, sprint: 1, phase: 0 })
  const sample = createGestureSampler()
  const a = sample(p, 0, 0, 0, 1).head[2]
  p.phase = Math.PI
  const b = sample(p, 0, 0, 0, 1).head[2]
  assert.ok(a * b < 0)
  close(a + b, 0)
  still(sample(p, 0, 0, 0, 0))
  p.bob = 0
  still(sample(p, 0, 0, 0, 1))
})

test('检视的停留段有呼吸、重心和步态，镜头可关闭，姿态不影响角色数据', () => {
  const p = spawn(),
    frame = createGestureSampler()
  inspect(p)
  advanceInspection(p, 0.8)
  const saved = structuredClone(p)
  const a = frame(p, 0.8, 0, 0, 0.7)
  const from = { ...a.shoulder },
    gaze = [...a.head]
  const b = frame(p, 1.64, 0, 0, 0.7)
  assert.ok(Math.hypot(from.x - b.shoulder.x, from.y - b.shoulder.y) > 0.004)
  assert.ok(gaze.slice(0, 3).some((n, i) => Math.abs(b.head[i] - n) > 0.001))
  assert.deepEqual(p, saved)
  const fixed = frame(p, 1.64, 0, 0, 0)
  still(fixed)
  for (const key of ['x', 'y', 'z', 'pitch', 'yaw', 'roll']) close(fixed.shoulder[key], 0)
  assert.equal(fixed.inspectWeight, 1)
  p.bob = 0.56
  const x = frame(p, 0.8, 0, 0, 0.7).shoulder.x
  p.phase = Math.PI
  const back = frame(p, 0.8, 0, 0, 0.7).shoulder.x
  assert.ok(x - back > 0.007)
})

test('固定与浮动帧间隔下，检视和两种换弹都按真实显示时间采样，补帧不会触发声音', () => {
  for (const gesture of ['inspect', 'a', 'b'])
    for (const hz of [[24], [60], [90], [120], [144], [240], [29, 110, 84, 56, 144, 37]]) {
      const p = spawn(),
        clock = createFrameClock()
      const sample = createGestureSampler(),
        reference = createGestureSampler()
      const manual = gesture === 'inspect'
      if (manual) inspect(p)
      else
        Object.assign(p, {
          reload: 1,
          reloadEmpty: gesture === 'b',
          reloadTime: reloadLength(gesture === 'b'),
        })
      const start = { ...p },
        sounds = []
      const emit = (id) => sounds.push(id)
      let real = 0,
        sim = 0
      const stride = 7.1
      p.bob = 0.52
      start.bob = p.bob
      for (let i = 0; real < (manual ? 4.8 : 2.5); i++) {
        const dt = 1 / hz[i % hz.length]
        real += dt
        clock.advance(dt, (tick) => {
          sim += tick
          p.phase += stride * tick
          const before = p.inspecting
          advanceInspection(p, tick)
          inspectionSound(before, p, emit)
          advanceReload(p, tick, emit)
        })
        assert.ok(clock.remainder >= 0 && clock.remainder < STEP)
        const snapshot = values(sample(p, sim, clock.remainder, stride, 0.7))
        const direct = { ...start, phase: start.phase + stride * real }
        advanceInspection(direct, real)
        advanceReload(direct, real, () => {})
        const expected = values(reference(direct, real, 0, 0, 0.7))
        assert.equal(snapshot.length, expected.length)
        snapshot.forEach((n, j) => close(n, expected[j]))
        assert.deepEqual(values(sample(p, sim, clock.remainder, stride, 0.7)), snapshot)
      }
      assert.equal(sounds.length, manual ? 6 : gesture === 'a' ? 10 : 13)
      clock.reset()
      assert.equal(clock.remainder, 0)
      still(sample(p, sim, 0, 0, 0.7))
    }
})

test('检视中断保留当时的腕部角度并淡出，取消后没有后续衣料音', () => {
  for (const at of [0.14, 1.14, 2.46, 3.91, 4.36]) {
    const p = spawn(),
      sample = createGestureSampler()
    const events = []
    inspect(p)
    advanceInspection(p, at)
    const turn = p.inspectTurn
    let last = p.inspectWeight
    for (let i = 0; i < 14; i++) {
      const before = p.inspecting
      advanceInspection(p, 0.01, true)
      inspectionSound(before, p, (...args) => events.push(args))
      const q = sample(p, at + i * 0.01, 0, 0, 1)
      if (q.inspectWeight > 0) assert.equal(q.inspectTurn, turn)
      assert.ok(q.inspectWeight <= last + 1e-8)
      last = q.inspectWeight
    }
    assert.equal(p.inspectAge, 0)
    assert.equal(last, 0)
    assert.deepEqual(events, [])
    still(sample(p, at + 0.25, 0, 0, 1))
  }
})

test('手部先到重拍，视线随后到达，关闭镜头晃动仍保留手部力度', () => {
  for (const [dry, peak] of [
    [false, 1.229],
    [true, 1.343],
    [true, 1.731],
  ]) {
    const length = reloadLength(dry)
    let top = 0,
      handTop = 0,
      nod = 0,
      arm = 0
    for (let j = -55; j <= 130; j++) {
      const t = peak + j / 1000
      const p = { reload: 1 - t / length, reloadEmpty: dry, reloadTime: length }
      const v = reloadMotion(p, 1, new Float64Array(6))
      const off = reloadMotion(p, 0, new Float64Array(6))
      assert.ok(off.slice(0, 4).every((x) => x === 0))
      assert.equal(v[4], off[4])
      if (Math.abs(v[0]) > top) {
        top = Math.abs(v[0])
        nod = j
      }
      if (Math.abs(v[4]) > handTop) {
        handTop = Math.abs(v[4])
        arm = j
      }
    }
    assert.ok(arm >= 0 && arm < 10)
    assert.ok(nod - arm > 22 && nod - arm < 59)
    assert.ok(top < 0.04 && handTop > 0.8)
  }
})

test('提前切换从当前姿态收回，重进训练场清掉上一局手部和镜头的过渡', () => {
  const p = spawn(),
    sample = createGestureSampler()
  Object.assign(p, { reload: 1, reloadTime: reloadLength(false), reloadEmpty: false })
  advanceReload(p, 1.228, () => {})
  const before = values(sample(p, 1.228, 0, 0, 0.7))
  p.reload = 0
  p.switching = 1
  const v = sample(p, 1.228, 0, 0, 0.7)
  assert.deepEqual(values(v), before)
  assert.equal(p.reload, 0)
  p.switching = 0.8
  const next = sample(p, 1.296, 0, 0, 0.7)
  assert.ok(next.reloadBlend > 0 && next.reloadBlend < 1)
  const reset = spawn()
  reset.switching = 0.95
  const away = sample(reset, 0, 0, 0, 0.7)
  assert.equal(away.reload, 0)
  still(away)
})

test('两次停留及翻面时辅助腕部位置连续，收回后恢复初始指姿', () => {
  const root = new Group(),
    prop = new Group(),
    hand = new Group()
  root.add(prop, hand)
  let flex
  const apply = createReloadPose(root, prop, {
    hand,
    flex(...args) {
      flex = args
    },
    move() {},
  })
  const sample = createGestureSampler()
  const p = spawn()
  const prev = new Vector3(),
    now = new Vector3()
  inspect(p)
  let opened = 0
  for (let k = 0; k <= (INSPECTION + 0.1) * 240; k++) {
    if (k) advanceInspection(p, 1 / 240)
    const q = sample(p, k / 240, 0, 0, 0.7)
    root.position.set(0.141, -0.177, -0.571)
    root.rotation.set(0.068, 0.125, -0.036, 'YXZ')
    apply(q, 0, q.inspectWeight)
    hand.getWorldPosition(now)
    if (k) assert.ok(now.distanceTo(prev) * 240 < 5, '手腕跳帧 ' + k)
    prev.copy(now)
    assert.ok(flex.every((x) => x >= 0 && x <= 1))
    opened = Math.max(opened, flex[0])
  }
  assert.ok(opened > 0.75)
  assert.deepEqual(flex, [0, 0, 0])
})

test('重拍只在已解码的原声音频中增加短暂低频，留出峰值余量', async () => {
  const raw = await readFile(new URL('../assets/contacts.bin', import.meta.url))
  const data = new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2)
  for (let id = 0; id < 14; id++) {
    const values = Float32Array.from(data.subarray(id * 3840, (id + 1) * 3840), (n) => n / 32768)
    const original = values.slice()
    contactResonance(values, 24000, id)
    assert.deepEqual(values.slice(0, 285), original.slice(0, 285))
    assert.ok(values.every((n) => Math.abs(n) < 1))
    if ([4, 11, 12].includes(id)) {
      let power = 0
      for (let j = 0; j < values.length; j++) power += (values[j] - original[j]) ** 2
      assert.ok(power > 2)
    }
    if (id === 8) assert.deepEqual(values, original)
  }
})

test('前景运动模糊按上一显示帧分别追踪两只手，暂停、重入和关闭晃动后没有拖影', () => {
  const eye = new PerspectiveCamera(57, 16 / 9, 0.009, 3)
  const rig = new Group(),
    root = new Group(),
    wrist = new Group()
  rig.add(root)
  root.add(wrist)
  const shutter = gestureShutter(eye),
    u = shutter.uniforms
  const show = (time, scale = 1) => {
    shutter.track(root, wrist, time, scale)
    rig.updateMatrixWorld()
    shutter.present()
  }
  root.position.set(0.145, -0.11, -0.65)
  wrist.position.set(-0.12, 0.01, -0.17)
  show(1)
  close(u.shutter.value, 0)
  const held = new Vector3(0.1, 0.044, -0.15),
    free = new Vector3(-0.04, 0.005, 0.07)
  const lastArm = held.clone().applyMatrix4(root.matrixWorld)
  const lastPalm = free.clone().applyMatrix4(wrist.matrixWorld)
  wrist.rotation.set(0.12, 0.49, 0.3)
  wrist.position.x -= 0.21
  root.position.x += 0.06
  shutter.track(root, wrist, 1.01, 1)
  root.rotation.set(0.35, 0.12, 0.66)
  show(1.02)
  close(u.shutter.value, 0.34)
  const prev = held.clone().applyMatrix4(root.matrixWorld).applyMatrix4(u.armHistory.value)
  close(prev.distanceTo(lastArm), 0)
  const second = free.clone().applyMatrix4(wrist.matrixWorld).applyMatrix4(u.palmHistory.value)
  close(second.distanceTo(lastPalm), 0)
  show(1.02)
  close(u.shutter.value, 0)
  show(2)
  close(u.shutter.value, 0)
  show(2.02, 0)
  close(u.shutter.value, 0)
  show(2.04)
  close(u.shutter.value, 0)
  show(2.06)
  assert.ok(u.shutter.value > 0)
  shutter.reset()
  close(u.shutter.value, 0)
})

test('两把长枪按当前槽位选换弹音轨，步枪入匣的手部重拍在镜头回弹之前', () => {
  const gear = { weapon: 2, secondary: 13 }
  function metal(slot, dry, layout) {
    const p = { slot, gear: layout, reload: 1, reloadTime: reloadLength(dry), reloadEmpty: dry }
    const hits = []
    for (let ms = 1; p.reload && ms < 2400; ms++) {
      advanceReload(p, 0.001, (id) => {
        if (typeof id === 'number') hits.push([id, ms])
      })
    }
    assert.equal(p.reload, 0)
    return hits
  }
  const rifle = metal(0, false, gear)
  assert.deepEqual(rifle, [[0, 609], [1, 776], [2, 1029], [3, 1102], [4, 1232], [5, 1925]])
  assert.deepEqual(metal(3, false, { weapon: 13, secondary: 2 }), rifle)
  assert.equal(metal(3, false, gear)[0][1], 166)
  assert.deepEqual(metal(0, true, gear), metal(3, true, gear))
  const reloadTime = reloadLength(false)
  function at(t, scale = 1) {
    const p = { slot: 0, gear, reloadTime, reload: 1 - t / reloadTime }
    return reloadMotion(p, scale, new Float64Array(6))
  }
  const seat = at(1.276)
  const nod = at(1.309)
  assert.ok(seat[4] < -1 && Math.abs(nod[4]) < Math.abs(seat[4]))
  assert.ok(nod[0] < seat[0] - 0.01 && nod[0] < at(1.38)[0])
  assert.ok(at(1.309, 0).slice(0, 4).every((n) => n === 0))
  assert.equal(at(1.276, 0)[4], seat[4])
  assert.ok(at(reloadTime).every((n) => n === 0))
})

test('步枪换弹的横摆与镜头跟随分开采样，晃动设置不改变手部路径', () => {
  for (const reloadEmpty of [false, true]) {
    const reloadTime = reloadLength(reloadEmpty)
    const weapon = { gear: { weapon: 2 }, slot: 0, reloadEmpty, reloadTime }
    const sample = (age, scale = 0.7) =>
      reloadMotion({ ...weapon, reload: 1 - age / reloadTime }, scale, new Float64Array(6))
    for (let i = 0; i < reloadTime * 120; i++) {
      const t = i / 120
      const off = sample(t, 0), on = sample(t, 1), normal = sample(t)
      for (let j = 0; j < 4; j++) {
        close(off[j], 0)
        close(normal[j], on[j] * 0.7)
      }
      close(off[4], on[4])
      close(off[5], on[5])
      assert.ok(Math.abs(on[2]) < 0.055)
      if (t >= 1.95) {
        assert.ok(Math.hypot(on[0], on[1], on[2]) < 0.01, '枪身归位时镜头二次回弹')
        assert.ok(Math.abs(on[5]) < 0.2, '收尾时横向冲击过大')
      }
    }
    if (!reloadEmpty) {
      const pull = sample(0.798), follow = sample(0.836), align = sample(1.093)
      assert.ok(pull[5] > 0.5 && align[5] < -0.2)
      assert.ok(follow[1] > pull[1] && follow[1] - align[1] > 0.045)
      assert.ok(follow[2] < 0 && align[2] > 0)
    }
  }
})
