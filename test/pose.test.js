import test from 'node:test'
import assert from 'node:assert/strict'
import { Bone, Vector3 as V, Quaternion as Q } from 'three'
import { center, chain, plant, gesture } from '../src/pose.js'

function skeleton() {
  const root = new Bone(),
    upper = new Bone(),
    mid = new Bone(),
    end = new Bone()
  root.add(upper)
  upper.add(mid)
  mid.add(end)
  root.position.set(0.1, 0.96, -0.03)
  upper.position.set(0.08, -0.09, 0)
  mid.position.set(0.04, -0.36, 0.05)
  end.position.set(0.03, -0.37, -0.08)
  return { root, upper, mid, end }
}

test('both arm chains follow a moving target with no change in segment lengths', () => {
  for (const side of [-1, 1]) {
    const { root, upper, mid, end } = skeleton()
    const a = center(mid).distanceTo(center(upper)),
      b = center(mid).distanceTo(center(end))
    const { solve } = chain(upper, mid, end, new V(side * 0.57, -1, -0.49))
    for (let i = 0; i < 300; i++) {
      const t = i / 60
      root.rotation.set(0.2 * Math.sin(t), 0.3 * Math.cos(t), 0.2)
      const target = new V(0.08 + 0.24 * side, 0.78 + gesture(t).lift * 0.05, 0.33 + 0.05 * Math.sin(t))
      solve(target)
      assert.ok(center(end).distanceTo(target) < 1e-6)
      assert.ok(Math.abs(center(mid).distanceTo(center(upper)) - a) < 1e-6)
      assert.ok(Math.abs(center(mid).distanceTo(center(end)) - b) < 1e-6)
    }
  }
})

test('pelvis motion leaves feet planted and soles level for the complete idle gesture', () => {
  const { root, upper, mid, end } = skeleton()
  const pos = center(end),
    rotation = end.getWorldQuaternion(new Q())
  const update = plant(upper, mid, end, 1)
  for (let i = 0; i < 420; i++) {
    const t = i / 60
    root.position.set(
      0.1 + 0.016 * Math.sin(t),
      0.957 - 0.008 * gesture(t).lean,
      -0.03 + 0.008 * gesture(t).lean,
    )
    root.rotation.set(0, 0.06 * Math.sin(t), 0.026 * Math.sin(t))
    update()
    assert.ok(center(end).distanceTo(pos) < 1e-6)
    assert.ok(end.getWorldQuaternion(new Q()).angleTo(rotation) < 1e-6)
  }
})

test('unreachable and pole-aligned targets keep joint rotations finite', () => {
  const { upper, mid, end } = skeleton()
  const { solve, reach } = chain(upper, mid, end, new V(0, -1, 0))
  for (const x of [0, -0.4, -2, 4]) {
    solve(center(upper).add(new V(0, x, 0)))
    assert.ok(center(upper).distanceTo(center(end)) <= reach)
    assert.ok(mid.quaternion.toArray().every(Number.isFinite))
  }
})

test('idle action returns to the breathing pose', () => {
  const rest = gesture(-1)
  assert.equal(
    Object.values(rest).reduce((a, b) => a + b),
    0,
  )
  assert.equal(gesture(1.5).lift, 1)
  assert.equal(gesture(3.2).glance, 1)
  assert.deepEqual(gesture(4.22), rest)
})
