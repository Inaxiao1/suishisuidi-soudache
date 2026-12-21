import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { advanceTrigger } from '../src/action.js'
import { advanceMovement } from '../src/simulation/locomotion.js'
import { base, newPlayer } from '../src/rules.js'
import { STEP } from '../src/simulation/timing.js'
import { advanceCarry, sprintPose } from '../src/sprintPose.js'

test('持枪起跑和自然抬回连续过渡，扣动扳机时在首发前完成抬枪', () => {
  for (const slot of [0, 2, 3]) {
    const p = newPlayer(base(), { x: 0, z: 0 })
    p.slot = slot
    p.gear = { weapon: 2, sidearm: 1, secondary: 13 }
    let value = 0
    function step(intent) {
      advanceMovement(p, [], STEP, intent)
      value = advanceCarry(value, STEP, p, intent)
      return value
    }
    const run = { run: true, dz: 1 }
    for (let i = 0; i < 60; i++) {
      const last = value
      assert.ok(step(run) >= last && value - last < 0.08)
    }
    assert.equal(value, 1)
    for (let i = 0; i < 11; i++) {
      const last = value
      assert.ok(step({}) <= last && last - value < 0.1)
    }
    assert.equal(value, 0)
    for (let i = 0; i < 60; i++) step(run)
    let fired = false
    for (let i = 0; i < 12 && !fired; i++) {
      step({ firing: true })
      fired = advanceTrigger(p, STEP, true, !i)
    }
    assert.ok(fired)
    assert.equal(value, 0)
  }
})

test('持枪步幅左右一周有两个下沉点，枪口比机匣摆得远，关闭晃动后不摆', () => {
  const eye = new PerspectiveCamera(57, 16 / 9, 0.009, 3)
  const root = new Group()
  root.rotation.order = 'YXZ'
  const p = { slot: 0, bob: 0.7, swayX: 0, swayY: 0, land: 0, strafe: 0 }
  const front = [], rear = []
  for (let i = 0; i < 72; i++) {
    p.phase = Math.PI * i / 36
    sprintPose(root, p, 'rifle', 0.64, eye.aspect, 1)
    const point = (z) => new Vector3(0, 0.04, z).applyQuaternion(root.quaternion).add(root.position).project(eye)
    front.push(point(-0.61))
    rear.push(point(-0.025))
  }
  const span = (path) => Math.max(...path.map(v => v.x)) - Math.min(...path.map(v => v.x))
  assert.ok(span(front) > span(rear) * 1.5)
  const lows = front.filter((v, i) => v.y < front[(i + 71) % 72].y && v.y < front[(i + 1) % 72].y)
  assert.equal(lows.length, 2)
  assert.ok(lows[0].x < lows[1].x)
  p.bob = 0
  sprintPose(root, p, 'rifle', 0.64, eye.aspect, 1)
  const rest = root.position.clone(), angle = root.quaternion.clone()
  p.phase = 0.38
  sprintPose(root, p, 'rifle', 0.64, eye.aspect, 1)
  assert.ok(root.position.distanceTo(rest) < 1e-9 && root.quaternion.angleTo(angle) < 1e-6)
})

test('不同画幅下长枪、加长枪口和手枪在整轮摆动中留在画面内', () => {
  const root = new Group()
  root.rotation.order = 'YXZ'
  for (const aspect of [9 / 16, 4 / 3, 16 / 9, 21 / 9]) {
    const eye = new PerspectiveCamera(57, aspect, 0.009, 3)
    for (const [family, length] of [['sidearm', 0.12], ['smg', 0.45], ['rifle', 0.64], ['rifle', 0.82], ['sniper', 1.19]]) {
      const p = { slot: family === 'sidearm' ? 2 : 0, bob: 1, swayX: 0, swayY: 0, land: 0, strafe: 0 }
      for (let i = 0; i < 72; ++i) {
        p.phase = i * Math.PI / 36
        sprintPose(root, p, family, length, aspect, 1)
        const tip = new Vector3(0, 0, -length).applyQuaternion(root.quaternion).add(root.position).project(eye)
        assert.ok(Math.abs(tip.x) < 1 && Math.abs(tip.y) < 1, family + ' ' + aspect)
      }
    }
  }
})
