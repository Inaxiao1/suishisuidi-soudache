import test from 'node:test'
import assert from 'node:assert/strict'
import { advancePose, advanceTrigger, cadence, pulse, sample, BEAT } from '../src/action.js'
import { loadProfile } from '../src/application/profile.js'
import { primaryOrder } from '../src/kitCatalog.js'
import { createPrediction } from '../src/online/prediction.js'
import { advanceMovement } from '../src/simulation/locomotion.js'
import { gameStats } from '../src/simulation/gameStats.js'
import { newPlayer } from '../src/simulation/player.js'
import { STEP } from '../src/simulation/timing.js'

function actor(gear = {}) {
  const q = loadProfile().profile
  Object.assign(q.gear, gear)
  return newPlayer(q, { x: 0, z: 0 })
}
const near = (actual, expected, epsilon = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`)
const statsOf = (p) => gameStats(p.gear, p.moduleOn)

test('全部主装备的模拟节拍与显示值相符，30、60、144 Hz 下无累计漂移', () => {
  for (const weapon of primaryOrder) {
    const beat = cadence({ weapon })
    assert.equal(Math.round(60 / beat), gameStats({ weapon }).rpm)
    for (const rate of [30, 60, 144]) {
      const p = actor({ weapon })
      const starts = []
      const dt = 1 / rate
      for (let frame = 1; frame < rate * 10 && starts.length < 8; frame++) {
        if (advanceTrigger(p, dt, true, false)) {
          pulse(p, frame * dt)
          starts.push(p.lastShot)
        }
        sample(p, frame * dt)
      }
      assert.equal(starts.length, 8)
      starts.forEach((time, i) => near(time - starts[0], beat * i))
    }
  }
  assert.equal(cadence({ weapon: 1 }), BEAT)
  assert.notEqual(cadence({ weapon: 1, magwell: 2 }), BEAT)
  assert.equal(cadence(), BEAT)
})

test('冷却完毕后才收到的单次输入按当前时步播放，不提前一帧', () => {
  const p = actor()
  pulse(p, 0)
  const quiet = Math.ceil(BEAT / STEP)
  for (let i = 0; i < quiet; i++) assert.equal(advanceTrigger(p, STEP, false, false), false)
  const now = (quiet + 1) * STEP
  assert.ok(advanceTrigger(p, STEP, false, true))
  pulse(p, now)
  near(p.lastShot, now)
  near(p.wait, BEAT)
})

test('瞄准进度、瞄准移动与模块状态共享详细属性，切换仅改变后续动作', () => {
  const p = actor({ device: 2 })
  const initial = statsOf(p)
  const active = gameStats(p.gear, true)
  assert.ok(initial.hasModule && active.adsMs < initial.adsMs)
  assert.ok(active.walkSpeed > initial.walkSpeed)
  advancePose(p, initial.adsMs / 2000, true, false)
  near(p.aim, 0.5)
  p.moduleOn = true
  advancePose(p, active.adsMs / 2000, true, false)
  assert.equal(p.aim, 1)
  for (let i = 0; i < 90; i++) advanceMovement(p, [], STEP, { canAim: true, dx: 1 })
  near(p.vx, active.walkSpeed)
  p.moduleOn = false
  for (let i = 0; i < 90; i++) advanceMovement(p, [], STEP, { canAim: true, dx: 1 })
  near(p.vx, initial.walkSpeed)
  // Attribute changes have no effect on the independent recovery timeline.
  advancePose(p, 0.087, false, false)
  near(p.aim, 0.5)
  p.moduleOn = true
  advancePose(p, 0.087, false, false)
  near(p.aim, 0)
})

test('从全速奔跑退出时只兑现一次缓冲输入，时长与属性误差不超过一个时步', () => {
  for (const weapon of primaryOrder) {
    const p = actor({ weapon })
    p.sprint = 1
    const triggers = []
    for (let i = 1; i <= 20; i++) {
      advanceMovement(p, [], STEP, { firing: i === 1 })
      if (advanceTrigger(p, STEP, false, i === 1)) triggers.push(i)
    }
    assert.deepEqual(triggers, [Math.ceil(statsOf(p).sprintMs / (STEP * 1000))])
  }
})

test('屏息在瞄准完成后开始消耗，计时与步长分割无关，松开过渡结束后才恢复', () => {
  for (const hz of [30, 60, 144]) {
    const p = actor({ weapon: 5 })
    const stat = statsOf(p)
    for (let i = 0; i < hz; i++) advancePose(p, 1 / hz, true, false, true)
    near(p.aimClock, 1)
    near(p.focus, 1)
    near(p.focusLeft, stat.holdSeconds - (1 - stat.adsMs / 1000))
    const before = p.focusLeft
    advancePose(p, 0.065, true, false, false)
    near(p.focus, 0.5)
    near(p.focusLeft, before)
    advancePose(p, 0.1, true, false, false)
    assert.equal(p.focus, 0)
    near(p.focusLeft, before + 0.035 * 0.8)
  }
})

test('屏息耗尽后需松键才能重启，切出再切回与重开瞄准均不能绕过', () => {
  const p = actor()
  const stat = statsOf(p)
  advancePose(p, stat.adsMs / 1000, true, false, true)
  assert.equal(p.focusLeft, stat.holdSeconds)
  advancePose(p, stat.holdSeconds - 0.065, true, false, true)
  near(p.focus, 0.5)
  advancePose(p, 0.065, true, false, true)
  assert.equal(p.focus, 0)
  assert.equal(p.focusLeft, 0)
  assert.ok(p.focusLocked)
  p.slot = 1
  advancePose(p, 1, false, false, true)
  p.slot = 0
  advancePose(p, 1, true, false, true)
  assert.ok(p.focusLocked)
  assert.equal(p.focus, 0)
  assert.ok(p.focusLeft > 0 && p.focusLeft < stat.holdSeconds)
  advancePose(p, STEP, true, false, false)
  advancePose(p, STEP, true, false, true)
  assert.ok(!p.focusLocked && p.focus > 0)
  for (const key of ['reload', 'heal', 'switching', 'slide']) {
    p[key] = 1
    advancePose(p, STEP, true, false, true)
    assert.equal(p.focus, 0)
    p[key] = 0
    advancePose(p, STEP, true, false, true)
    assert.ok(p.focus > 0)
  }
})

test('装备切换按比例继承剩余时长，角色没有主装备时不生成屏息效果', () => {
  const p = actor({ device: 3 })
  advancePose(p, 1, true, false, true)
  const fraction = p.focusLeft / p.focusMax
  p.moduleOn = true
  advancePose(p, 0, true, false, true)
  near(p.focusMax, statsOf(p).holdSeconds)
  near(p.focusLeft / p.focusMax, fraction)
  p.gear.weapon = 0
  advancePose(p, 0, true, false, true)
  assert.equal(p.focus, 0)
  p.gear.weapon = 9
  advancePose(p, 0, true, false, true)
  near(p.focusMax, statsOf(p).holdSeconds)
  near(p.focusLeft / p.focusMax, fraction)
  const empty = actor({ weapon: 0 })
  advancePose(empty, 1, true, false, true)
  assert.equal(empty.focusMax, 0)
  assert.equal(empty.focus, 0)
})

test('虚拟镜头两轴、横滚和屏息倍率分别取值，旧动作尾帧不随更换装备跳变', () => {
  const base = actor()
  base.aim = 1
  pulse(base, 0)
  sample(base, 0.04)
  for (const weapon of primaryOrder) {
    for (const focus of [0, 0.5, 1]) {
      const p = actor({ weapon })
      const stats = statsOf(p)
      const mod = 1 - focus * (1 - stats.holdControl)
      p.aim = 1
      p.focus = focus
      pulse(p, 0)
      p.gear.weapon = 1
      p.focus = 0
      sample(p, 0.04)
      for (const key of ['recoil', 'kick', 'lift']) near(p[key], base[key] * stats.kickV * mod)
      for (const key of ['lateral', 'twist']) near(p[key], base[key] * stats.kickH * mod)
      near(p.shake, base.shake * stats.shake)
      assert.equal(p.wait, cadence({ weapon }))
      sample(p, 0.9)
      assert.equal(p.shots.length, 0)
      assert.ok([p.kick, p.twist, p.shake, p.lift, p.recoil, p.lateral].every((v) => v === 0))
    }
  }
})

test('瞄准时钟属于模拟步，换装备和切镜头均不重置，60 秒处循环', () => {
  const p = actor()
  p.aimClock = 59.99
  advancePose(p, 0.02, true, false)
  near(p.aimClock, 0.01)
  p.gear.weapon = 16
  advanceMovement(p, [], STEP, { canAim: false })
  near(p.aimClock, 0.01 + STEP)
})

test('联机快照回放只扣除剩余模拟步中的屏息用量，重连可恢复耗尽锁', () => {
  const p = actor({ weapon: 2 })
  near(p.focusLeft, statsOf(p).holdSeconds)
  const dir = { x: 0, z: 0 }
  const prediction = createPrediction(p, [], dir)
  const held = { canAim: true, hold: true }
  const source = { ...p, slideDir: { ...dir } }
  advanceMovement(source, [], 0.5, held)
  prediction.accept({ self: source, tick: 30, ack: 0 }, true)
  for (let i = 0; i < 6; i++) {
    advanceMovement(p, [], STEP, held)
    prediction.record(held)
  }
  const midway = { ...source }
  for (let i = 0; i < 3; i++) advanceMovement(midway, [], STEP, held)
  const before = p.focusLeft
  p.focusLeft = 0
  prediction.accept({ self: midway, tick: 33, ack: 1 })
  near(p.focusLeft, before)
  near(p.aimClock, 0.6)
  const tired = { ...source, focus: 0, focusLeft: 1, focusLocked: true }
  prediction.accept({ self: tired, tick: 500, ack: 2 }, true)
  advanceMovement(p, [], STEP, held)
  assert.equal(p.focus, 0)
  assert.ok(p.focusLocked && p.focusLeft > 1)
})
