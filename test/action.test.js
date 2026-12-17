import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceTrigger, advancePose, pulse, sample, inspect, INSPECTION } from '../src/action.js'
import { reloadLength, advanceReload, reloadMotion } from '../src/reload.js'
import { base, newPlayer } from '../src/rules.js'

const spawn = () => newPlayer(base())
function runBurst(fps, aimed = false) {
  const p = spawn()
  const hits = []
  let now = 0,
    frame = 0
  for (; now < 3 && hits.length < 30; frame++) {
    const dt = 1 / fps[frame % fps.length]
    const steps = Math.ceil(dt * 60)
    for (let i = 0; i < steps; i++) {
      const step = dt / steps
      now += step
      p.aim = Number(aimed)
      if (advanceTrigger(p, step, true, false)) {
        pulse(p, now)
        hits.push(p.lastShot)
      }
      sample(p, now)
    }
  }
  return { p, hits, now }
}

for (const fps of [[30], [60], [90], [144], [36, 90, 21, 144, 60]]) {
  test('连发节奏保持 74 ms，刷新率 ' + fps.join('/') + ' Hz', () => {
    const { hits } = runBurst(fps)
    assert.equal(hits.length, 30)
    for (let i = 1; i < hits.length; i++) assert.ok(Math.abs(hits[i] - hits[0] - i * 0.074) < 1e-8)
  })
}
test('连续输入后松开会回正，开镜后的画面抬升更小', () => {
  const { p, now } = runBurst([60])
  const scoped = runBurst([60], true).p
  assert.ok(p.recoil > scoped.recoil && scoped.recoil > 0)
  assert.ok(p.shots.length <= 12)
  sample(p, now + 1)
  for (const key of ['kick', 'twist', 'lift', 'shake', 'lateral', 'recoil', 'flash']) assert.equal(p[key], 0)
  assert.equal(p.shots.length, 0)
})
test('两帧间的短按只生效一次，冷却期间的输入能排队', () => {
  const p = spawn()
  assert.ok(advanceTrigger(p, 0.01, false, true))
  pulse(p, 0.01)
  for (let i = 1; i <= 7; i++) assert.ok(!advanceTrigger(p, 0.01, false, i === 2))
  assert.ok(advanceTrigger(p, 0.01, false, false))
  pulse(p, 0.09)
  for (let i = 0; i < 20; i++) assert.ok(!advanceTrigger(p, 0.01, false, false))
})
test('检视会翻面，点击可顺畅退出并保留当次输入', () => {
  const p = spawn()
  assert.ok(inspect(p))
  advancePose(p, 2.8, false, false)
  assert.equal(p.inspectWeight, 1)
  assert.equal(p.inspectTurn, 1)
  let fired = 0
  for (let i = 0; i < 30; i++) {
    advancePose(p, 0.01, false, !i)
    if (advanceTrigger(p, 0.01, false, !i)) fired++
  }
  assert.equal(fired, 1)
  assert.equal(p.inspectWeight, 0)
  assert.ok(inspect(p))
  advancePose(p, INSPECTION, false, false)
  assert.equal(p.inspectWeight, 0)
})
test('瞄准可打断检视，反向过渡无跳帧', () => {
  const p = spawn()
  inspect(p)
  advancePose(p, 1, false, false)
  advancePose(p, 0.101, true, false)
  assert.equal(p.inspecting, 0)
  assert.equal(p.aim, 0.5)
  advancePose(p, 0.005, false, false)
  assert.ok(p.aim < 0.5 && p.aim > 0.4)
  advancePose(p, 0.15, true, false)
  assert.equal(p.aim, 1)
  advancePose(p, 0.174, false, false)
  assert.equal(p.aim, 0)
})
test('动作互斥，空仓和非空仓换弹采用独立时长', () => {
  assert.equal(reloadLength(false), 2.09)
  assert.equal(reloadLength(true), 2.25)
  for (const key of ['reload', 'switching', 'heal']) {
    const p = spawn()
    p[key] = 1
    assert.ok(!inspect(p))
    assert.ok(!advanceTrigger(p, 0.016, true, true))
    assert.equal(p.fireBuffer, 0)
  }
})

for (const empty of [false, true]) {
  test((empty ? '空仓' : '普通') + '换弹的声画时序与刷新率无关，结束后镜头归零', () => {
    const expected = empty ? [6, 7, 8, 9, 10, 11, 12, 13] : [0, 1, 2, 3, 4, 5]
    for (const rate of [24, 60, 144]) {
      const p = spawn(),
        contacts = [],
        out = new Float64Array(6)
      Object.assign(p, { reload: 1, reloadTime: reloadLength(empty), reloadEmpty: empty })
      let peak = 0,
        done = 0
      for (let j = 0; j < rate * 3; j++) {
        done += Number(
          advanceReload(p, 1 / rate, (id) => {
            if (typeof id === 'number') contacts.push(id)
          }),
        )
        reloadMotion(p, 0, out)
        assert.ok(out.slice(0, 4).every((n) => n === 0))
        reloadMotion(p, 1, out)
        peak = Math.max(peak, Math.abs(out[0]))
      }
      assert.equal(done, 1)
      assert.deepEqual(contacts, expected)
      assert.ok(peak > 0.02 && peak < 0.055)
      assert.ok(out.every((n) => n === 0))
    }
  })
}

test('近战检视可重复和中断，切换、翻越与挥动不会同时开始检视', () => {
  const p = spawn()
  p.slot = 1
  assert.ok(inspect(p))
  advancePose(p, 1, false, false)
  assert.equal(p.inspectWeight, 1)
  advancePose(p, .2, false, true)
  assert.equal(p.inspectWeight, 0)
  for (const key of ['swing', 'traversal', 'switching']) {
    p[key] = 1
    assert.ok(!inspect(p))
    p[key] = 0
  }
  assert.ok(inspect(p))
  advancePose(p, INSPECTION, false, false)
  assert.equal(p.inspectWeight, 0)
})
