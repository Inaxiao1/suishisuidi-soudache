import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { createReloadPose } from '../src/reloadPose.js'
import { advanceReload, reloadLength, reloadMotion } from '../src/reload.js'

for (const dry of [false, true]) {
  test((dry ? '空仓' : '普通') + '换弹期间手部移动连续，提前打断不再触发碰撞音', () => {
    const body = new Group(),
      hand = new Group(),
      prop = new Group()
    body.add(prop, hand)
    const pose = createReloadPose(body, prop, { hand, flex() {}, move() {} })
    const p = { reload: 1, reloadEmpty: dry, reloadTime: reloadLength(dry) }
    const previous = new Vector3(),
      current = new Vector3(),
      v = new Float64Array(6)
    const events = []
    const cue = (id) => events.push(id)
    const rate = 600
    for (let i = 0; i < rate * p.reloadTime; i++) {
      reloadMotion(p, 1, v)
      pose({ ...p, jolt: v[4], nudge: v[5] }, 1, 0)
      hand.getWorldPosition(current)
      if (i > 0) assert.ok(current.distanceTo(previous) * rate < 6, '手部跳帧 ' + i / rate)
      previous.copy(current)
      advanceReload(p, 1 / rate, cue)
    }
    assert.equal(p.reload, 0)
    events.length = 0
    p.reload = 1
    advanceReload(p, 0.34, cue)
    assert.ok(events.length)
    p.reload = 0
    events.length = 0
    assert.equal(advanceReload(p, 1, cue), false)
    reloadMotion(p, 1, v)
    pose(p, 0, 0)
    assert.deepEqual(events, [])
    assert.ok(v.every((n) => n === 0))
    assert.ok(prop.visible)
    assert.ok(!body.children.at(-1).visible)
  })
}
