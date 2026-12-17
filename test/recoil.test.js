import test from 'node:test'
import assert from 'node:assert/strict'
import { actionState, advanceTrigger, cadence, pulse, sample } from '../src/action.js'
import { createGestureSampler } from '../src/gesture.js'
import { dispersion, gameDirection } from '../src/simulation/fieldEffects.js'
import { gameStats } from '../src/simulation/gameStats.js'
import { shotKey } from '../src/simulation/recoil.js'
import { STEP } from '../src/simulation/timing.js'
import { initActions, advanceContact } from '../server/contest.js'

const actor = (gear, aim = 1, slot = 0) => ({
  ...actionState(gear), gear, aim, slot, wait: 0, pitch: 0, yaw: 0,
  shotKey: shotKey('test-room', 'one'),
})
function spray(p, count) {
  const beat = cadence(p.gear, false, p.slot)
  const points = []
  for (let n = 1; n <= count; n++) {
    const t = 1 + beat * (n - 1)
    p.wait = 0
    pulse(p, t, n)
    sample(p, t + 0.045)
    points.push([p.lateral, p.recoil])
  }
  return points
}

test('开镜长点射的横移方向、分段上抬与释放后的恢复', () => {
  const m4 = actor({ weapon: 1 })
  const path = spray(m4, 30)
  const ak = spray(actor({ weapon: 2 }), 30)
  const smg = spray(actor({ weapon: 5 }), 25)
  for (const series of [path, ak, smg]) {
    for (let i = 1; i < series.length; i++) assert.ok(series[i][1] > series[i - 1][1])
  }
  assert.ok(path[4][0] < 0 && path[19][0] > 0 && path[29][0] < path[19][0])
  assert.ok(ak[29][0] < -0.05)
  // At 588 px high with the default iron sight: compare displacement bands,
  // not a single recording's exact random kick or its cadence.
  for (const [points, lo, hi] of [[path, 140, 173], [ak, 162, 202], [smg, 70, 99]]) {
    const shift = 581 * Math.tan(points.at(-1)[1])
    assert.ok(shift > lo && shift < hi, String(shift))
  }
  const peak = m4.recoil
  sample(m4, m4.lastShot + 0.35)
  assert.ok(m4.recoil > peak * 0.22 && m4.recoil < peak * 0.55)
  sample(m4, m4.lastShot + 0.65)
  assert.ok(m4.recoil < peak * 0.11)
  sample(m4, m4.lastShot + 0.9)
  assert.deepEqual([m4.lateral, m4.recoil, m4.shots.length], [0, 0, 0])
  const tap = actor({ weapon: 1 })
  spray(tap, 1)
  sample(tap, tap.lastShot + 0.32)
  assert.ok(tap.recoil < 0.0004)
})

test('分别应用水平与垂直控制，副枪和主枪共用同一套轨迹', () => {
  const [x, y] = spray(actor({ weapon: 1 }), 20).at(-1)
  const [vx, vy] = spray(actor({ weapon: 1, muzzle: 3 }), 20).at(-1)
  const [hx, hy] = spray(actor({ weapon: 1, muzzle: 4 }), 20).at(-1)
  assert.ok(vy < y && vx > x && hx < x && hy > y)
  assert.deepEqual(spray(actor({ secondary: 1 }, 1, 3), 20).at(-1), [x, y])
  const focused = actor({ weapon: 1 })
  focused.focus = 1
  const [fx, fy] = spray(focused, 20).at(-1)
  assert.ok(fx < x && fy < y)
})

test('腰射连续扩散，移动与镭射改变散布，开镜后不再叠加腰射误差', () => {
  const p = actor({ weapon: 1, device: 1 }, 0)
  const idle = dispersion(p)
  p.vx = 2.5
  assert.ok(dispersion(p) > idle)
  p.vx = 0
  p.moduleOn = true
  assert.ok(dispersion(p) < idle)
  p.moduleOn = false
  spray(p, 7)
  assert.equal(dispersion(p), gameStats(p.gear).maxSpread)
  sample(p, p.lastShot + 0.075)
  assert.equal(dispersion(p), gameStats(p.gear).maxSpread)
  sample(p, p.lastShot + 0.23)
  const mid = dispersion(p)
  assert.ok(mid > idle && mid < gameStats(p.gear).maxSpread)
  p.aim = 0.5
  assert.equal(dispersion(p), mid * 0.5)
  p.aim = 1
  assert.equal(dispersion(p), 0)
  assert.deepEqual(gameDirection(p, p, 89), gameDirection(p, p, 90))
  p.aim = 0
  sample(p, p.lastShot + 0.5)
  assert.equal(dispersion(p), idle)
})

test('腰射在视线切面均匀取样，陡坡不挤成一条线，换局和换人改变序列', () => {
  const p = actor({ weapon: 1 }, 0)
  const a = gameDirection(p, p, 1)
  assert.deepEqual(a, gameDirection(p, p, 1))
  for (const key of [shotKey('other', 'one'), shotKey('test-room', 'two')])
    assert.notDeepEqual(a, gameDirection({ ...p, shotKey: key }, p, 1))
  const radius = Math.tan(dispersion(p) * Math.PI / 180)
  for (const pitch of [0, 1.47, -1.47]) {
    p.pitch = pitch
    let mx = 0, my = 0, r2 = 0
    for (let n = 1; n <= 2048; n++) {
      const { x, y, z } = gameDirection(p, p, n)
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-12)
      const depth = y * Math.sin(pitch) - z * Math.cos(pitch)
      const u = x / depth / radius, v = (y * Math.cos(pitch) + z * Math.sin(pitch)) / depth / radius
      assert.ok(u * u + v * v <= 1.000001)
      mx += u
      my += v
      r2 += u * u + v * v
    }
    assert.ok(Math.abs(mx / 2048) < 0.04 && Math.abs(my / 2048) < 0.04)
    assert.ok(Math.abs(r2 / 2048 - 0.5) < 0.04)
  }
  p.aim = 1
  p.pitch = 1.49
  spray(p, 30)
  assert.ok(gameDirection(p, p, 31).z < 0)
})

test('逐发核对房间判定与客户端预测，渲染插值不修改模拟状态', () => {
  for (const aim of [0, 1]) {
    const local = actor({ weapon: 1 }, aim)
    const room = structuredClone(local)
    initActions(room)
    Object.assign(room, { x: 0, y: 0, z: 0, height: 1.68, ammo: 30 })
    const state = { tick: 0, traces: [], radius: 120 }
    const solids = Object.assign([], { terrain: { valley: false } })
    const view = createGestureSampler()
    let n = 0
    for (state.tick = 1; state.tick < 150 && n < 30; state.tick++) {
      const t = state.tick * STEP
      sample(local, t)
      const fire = advanceTrigger(local, STEP, true, false)
      if (fire) room.request = { yaw: 0, pitch: 0 }
      advanceContact(room, state, solids)
      if (fire) {
        assert.deepEqual(state.traces[n].dir, gameDirection(local, local, n + 1))
        pulse(local, t, ++n)
        sample(local, t)
      }
      const before = structuredClone(local)
      view(local, t, STEP * 0.75, 0, 1)
      assert.deepEqual(local, before)
    }
    assert.equal(n, 30)
  }
})

test('固定射击节奏下的整匣连射时长符合各自靶场录音，松手前不提前回正', () => {
  // The catalog and the room share one clock. In particular a 100 ms
  // interval must not start restoring the sight between two shots.
  for (const [weapon, ms] of [[1, 74], [2, 100], [3, 68.2], [4, 88.2], [5, 73.2]]) {
    const p = actor({ weapon })
    const count = gameStats(p.gear).capacity
    let n = 0, first = 0
    for (let tick = 1; tick <= 240 && n < count; tick++) {
      const t = tick * STEP
      sample(p, t)
      if (!advanceTrigger(p, STEP, true, false)) continue
      if (n) {
        const previous = p.shots.at(-1)
        assert.ok(Math.abs(p.recoil - previous.endY) < 0.001)
      } else first = t
      pulse(p, t, ++n)
    }
    assert.equal(n, count)
    assert.ok(Math.abs((p.lastShot - first) * 1000 - (count - 1) * ms) < 2)
  }
})
