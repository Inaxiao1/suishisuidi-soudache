import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, MeshStandardMaterial, Vector3 } from 'three'
import { createHandRig, digits, wristSolver } from '../src/handRig.js'
import { gloveSkin, handSurface } from '../src/digits.js'

function chainPoints(chain) {
  const joints = chain.links.map(({ joint }) => joint.getWorldPosition(new Vector3()))
  joints.push(chain.tip.clone().applyMatrix4(chain.links[2].joint.matrixWorld))
  return joints
}

test('五指独立屈伸，握拳、放松、撑掌与抓握过渡时指节长度不变', () => {
  const hand = createHandRig()
  for (let k = 0; k <= 100; k++) {
    const t = k / 100
    for (const pose of [
      [0.44, 0, 0.36, t],
      [t * 1.2, 1 - t, t],
      [0, 0, 0, 0, 'wrap'],
      [0, 0, 0, 0, 'vertical'],
    ]) {
      hand.pose(...pose)
      hand.wrist.updateMatrixWorld(true)
      const fingers = hand.chains.map(chainPoints)
      for (const [i, chain] of fingers.entries()) {
        for (const [j, mm] of digits[i].lengths.entries())
          assert.ok(Math.abs(1000 * chain[j + 1].distanceTo(chain[j]) - mm) < 1e-6)
        if (i === 4) continue
        const [, middle, tip] = hand.chains[i].links
        assert.ok(middle.joint.rotation.z > 0 && middle.joint.rotation.z < 1.95)
        assert.ok(tip.joint.rotation.z > 0 && tip.joint.rotation.z < 0.7 * middle.joint.rotation.z)
        if (i > 0) {
          for (let j = 0; j <= 3; j++) assert.ok(chain[j].z > fingers[i - 1][j].z)
        }
      }
    }
  }
})

test('放松时四指逐渐蜷曲，握拳时拇指收在手指外侧，小指掌骨内收', () => {
  const hand = createHandRig()
  const tips = () => hand.chains.map((chain) => chainPoints(chain).at(-1))
  hand.pose(0.51)
  const relaxed = tips()
  for (let i = 1; i < 4; i++)
    assert.ok(hand.chains[i].links[1].joint.rotation.z > hand.chains[i - 1].links[1].joint.rotation.z)
  assert.ok(relaxed[4].distanceTo(relaxed[0]) > 0.05)
  const cup = hand.little.rotation.z
  hand.pose(0.44, 0, 0, 1)
  const closed = tips()
  assert.ok(hand.little.rotation.z > cup && hand.little.rotation.z > hand.ring.rotation.z)
  assert.ok(closed[4].z > closed[0].z && closed[4].y > closed[0].y)
  for (const finger of closed.slice(0, 4)) {
    assert.ok(finger.y > 0.012 && finger.y < 0.03)
    assert.ok(finger.x > 0.05 && finger.x < 0.079)
  }
  hand.pose(0.51)
  assert.deepEqual(tips(), relaxed)
})

test('拇指末节从指甲根部向指尖收窄，同一截面只略宽于食指', () => {
  const rig = createHandRig()
  const { position, skinIndex } = handSurface(rig).attributes
  // Compare the bind mesh at equal distances from the tip, independent
  // of the pose, viewing angle and the different phalanx lengths.
  function widthAt(finger, distance) {
    const chain = rig.chains[finger]
    const { joint, pad } = chain.links[2]
    const tip = chain.tip.clone().applyMatrix4(joint.matrixWorld)
    let min = Infinity, max = -Infinity
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== pad.userData.index) continue
      if (Math.abs((tip.x - position.getX(i)) * 1000 - distance) > 0.75) continue
      min = Math.min(min, position.getZ(i))
      max = Math.max(max, position.getZ(i))
    }
    assert.ok(max > min)
    return max - min
  }
  let previous = Infinity
  for (const distance of [16, 12, 8]) {
    const thumb = widthAt(4, distance)
    const index = widthAt(0, distance)
    assert.ok(thumb > index && thumb < 1.09 * index, '拇指与食指宽度比 ' + thumb / index)
    assert.ok(thumb < previous)
    previous = thumb
  }
})

test('手套蒙皮权重归一，左右手共用网格并独立变形，镜像不会翻转骨骼', () => {
  const material = new MeshStandardMaterial()
  const left = gloveSkin(new Group(), material)
  const mirror = new Group()
  mirror.scale.x = -1
  const right = gloveSkin(mirror, material)
  assert.equal(left.surface.geometry, right.surface.geometry)
  assert.notEqual(left.surface.skeleton, right.surface.skeleton)
  const { skinWeight, skinIndex } = handSurface(createHandRig()).attributes
  for (let i = 0; i < skinWeight.count; i++) {
    let total = 0
    for (let j = 0; j < 4; j++) {
      const weight = skinWeight.getComponent(i, j)
      assert.ok(weight >= 0 && weight <= 1)
      assert.ok(skinIndex.getComponent(i, j) < left.surface.skeleton.bones.length)
      total += weight
    }
    assert.ok(Math.abs(total - 1) < 1e-6)
  }
  right.flex(1)
  left.flex(0, 0, 0, 1)
  for (const { surface } of [left, right]) {
    surface.parent.updateMatrixWorld(true)
    surface.skeleton.update()
    const v = new Vector3()
    for (let i = 0; i < skinWeight.count; i += 11) {
      surface.getVertexPosition(i, v)
      assert.ok(v.length() < 0.205)
    }
  }
  assert.notEqual(
    left.wrist.getObjectByName('Little2').rotation.z,
    right.wrist.getObjectByName('Little2').rotation.z,
  )
})

test('双侧前臂与腕骨连续相接，翻腕时袖口朝手背，解算不改变掌心接触点', () => {
  for (const side of [-1, 1]) {
    const mirror = new Group(),
      hand = new Group(),
      glove = new Group(),
      cuff = new Group()
    const { wrist } = createHandRig()
    mirror.scale.x = -side
    mirror.add(hand)
    hand.add(glove)
    glove.add(wrist)
    const update = wristSolver(cuff, side)
    const center = new Vector3(0.085, 0.034, 0)
    for (let frame = 0; frame < 121; frame++) {
      const theta = (frame * Math.PI) / 60
      hand.position.set(-0.18 + 0.11 * Math.cos(theta), -0.12, -0.42)
      hand.rotation.set(2.2 * Math.sin(theta), 0.8 + 0.5 * Math.cos(theta), 0.6 * Math.sin(theta), 'YXZ')
      glove.rotation.set(0, 0.21, 0.1)
      glove.position.copy(center).negate().applyQuaternion(glove.quaternion)
      update(wrist, undefined, true)
      const point = center.clone().applyMatrix4(glove.matrixWorld)
      assert.ok(point.distanceTo(hand.getWorldPosition(new Vector3())) < 1e-7)
      assert.ok(cuff.position.distanceTo(wrist.getWorldPosition(new Vector3())) < 1e-7)
      const axis = new Vector3(0, 1, 0).applyQuaternion(cuff.quaternion)
      const dorsal = new Vector3(0, 0, 1).applyQuaternion(cuff.quaternion)
      const palm = new Vector3().setFromMatrixColumn(wrist.matrixWorld, 1)
      const sideAxis = new Vector3().setFromMatrixColumn(wrist.matrixWorld, 2)
      assert.ok(Math.abs(axis.dot(sideAxis)) < 0.39)
      assert.ok(Math.abs(axis.dot(palm)) < 0.62)
      assert.ok(dorsal.dot(palm) < -0.77)
    }
  }
})
