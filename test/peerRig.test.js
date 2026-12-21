import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { loadAssets } from '../src/render.js'
import { createPeers } from '../src/online/peers.js'
import { createPeerRig } from '../src/online/peerRig.js'
import { createGait } from '../src/online/peerMotion.js'
import { characterOf } from '../src/content/characters.js'
import { caseLift, furnishing, lipHeight } from '../src/content/maps/furnishing.js'
import { spillwayWorld } from '../server/map.js'
import { center } from '../src/pose.js'
import { wristPoint } from '../src/grasp.js'
import { operator } from '../src/operator.js'
import { textiles } from '../src/wardrobe.js'
import { MeshBVH } from 'three-mesh-bvh'

const file = (path) => readFileSync(new URL('../' + path, import.meta.url))

// Parse both real armatures with their vertex weights. Texture decoding and
// decorative canvas strokes can be omitted in a CPU-only scene graph test.
async function rigs(t) {
  const context = new Proxy(
    {
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: () => ({ width: 30 }),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  )
  function globalStub(key, value) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, key, prior)
      else delete globalThis[key]
    })
  }
  globalStub('document', { createElement: () => ({ getContext: () => context }) })
  globalStub('self', globalThis)
  globalStub('ProgressEvent', class {})
  for (const Loader of [T.TextureLoader, HDRLoader])
    t.mock.method(Loader.prototype, 'loadAsync', async () => new T.Texture())
  t.mock.method(T.FileLoader.prototype, 'loadAsync', async (path) => new Uint8Array(file(path)).buffer)
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (path) {
    if (!path.endsWith('-rig.glb')) return { scene: new T.Group() }
    const input = file(path)
    const size = input.readUInt32LE(12)
    const json = JSON.parse(input.subarray(20, size + 20))
    delete json.images
    delete json.textures
    json.materials = [{}]
    json.buffers[0].uri =
      'data:application/octet-stream;base64,' + input.subarray(size + 28).toString('base64')
    return this.parseAsync(json, '')
  })
  await loadAssets(() => {}, false)
  t.mock.method(globalThis, 'fetch', async (path) => ({
    arrayBuffer: () => new Uint8Array(file(path)).buffer,
  }))
}

function hands(root, right, left) {
  for (const [key, resting] of [['Right', right], ['Left', left]]) {
    assert.equal(root.getObjectByName(key + 'Grip').visible, !resting)
    assert.equal(root.getObjectByName(key + 'Free').visible, resting)
  }
}

test('大厅旋转、持枪、配装、卸枪后双手在腕部保持镜像，拇指向前且位于食指内侧', async (t) => {
  await rigs(t)
  const scene = new T.Scene()
  const actor = operator(scene, 0, textiles(), { root: new T.Group() }, 'falcon-rig')
  const root = actor.pivot
  function pose(time, angle, armed, fitting = false) {
    actor.prop.visible = armed
    actor.update(time, angle, { fitting, levels: [0], hasAid: false, hasPlate: false })
    scene.updateMatrixWorld(true)
    hands(root, !armed, fitting || !armed)
  }
  const point = (name) => root.worldToLocal(center(root.getObjectByName(name)))
  function offset(side, joint) {
    const p = point(side + 'Free' + joint).sub(point(side + 'Hand'))
    if (side === 'Right') p.x *= -1
    return p
  }
  for (const time of [0, 0.7, 2.1, 4.2, 6.4]) {
    pose(time, -time, true)
    pose(time, time, true, true)
    pose(time, time, false)
    for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
      for (let j = 1; j <= 3; j++) {
        const joint = finger + j
        const delta = offset('Right', joint).distanceTo(offset('Left', joint))
        assert.ok(delta < 0.008, joint + ' 左右偏差 ' + delta)
      }
    }
    for (const side of ['Right', 'Left']) {
      const thumb = offset(side, 'Thumb3')
      const index = offset(side, 'Index2')
      assert.ok(thumb.y < -0.055 && thumb.y > index.y)
      assert.ok(thumb.z > index.z && thumb.x < index.x)
    }
  }
})

// Compare deformed render vertices in one frame, including mirrored hands.
// The prop may contain several indexed and unindexed material groups.
function shape(root) {
  const points = []
  const v = new T.Vector3()
  root.traverseVisible((node) => {
    if (!node.isMesh) return
    const { index, attributes } = node.geometry
    for (let i = 0, n = index?.count ?? attributes.position.count; i < n; i++) {
      node.getVertexPosition(index ? index.getX(i) : i, v).applyMatrix4(node.matrixWorld)
      points.push(v.x, v.y, v.z)
    }
  })
  assert.ok(points.length > 0)
  const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
  return new MeshBVH(geo)
}

test('联机四种手枪的支撑手、握把和持枪手互不穿模', async (t) => {
  await rigs(t)
  const scene = new T.Scene()
  const peers = createPeers(scene)
  t.after(() => peers.clear())
  const overlap = { intersectsTriangles: (a, b) => a.intersectsTriangle(b) }
  for (let sidearm = 1; sidearm <= 4; sidearm++) {
    const p = {
      id: 'viewer', x: 0, y: 0, z: -2, yaw: Math.PI, pitch: 0, ground: true,
      crouch: 0, sprint: 0, moving: false, slot: 2, appearance: { sidearm, weapon: 1 },
    }
    for (let i = 0; i < 6; i++) {
      const tick = 24 * sidearm + i * 4
      const now = tick * 1000 / 60
      peers.push({ players: [p], actor: 'self', self: { x: 0, y: 0, z: 0 }, tick }, now)
      peers.frame(now)
    }
    scene.updateMatrixWorld(true)
    const root = scene.getObjectByName('peer-viewer')
    hands(root, false, true)
    const right = shape(root.getObjectByName('RightGrip'))
    const left = shape(root.getObjectByName('LeftFree'))
    const gun = shape(root.getObjectByName('PeerDisplay'))
    const identity = new T.Matrix4()
    assert.ok(!right.bvhcast(left, identity, overlap), '手套相交 ' + sidearm)
    assert.ok(!right.bvhcast(gun, identity, overlap), '右手与枪身相交 ' + sidearm)
    assert.ok(!left.bvhcast(gun, identity, overlap), '左手与枪身相交 ' + sidearm)
    // Also reject floating gloves. Short circuit on the first close pair.
    left.geometry.boundsTree = left
    gun.geometry.boundsTree = gun
    assert.ok(right.closestPointToGeometry(left.geometry, identity, {}, {}, 0.002, 0.002))
    assert.ok(right.closestPointToGeometry(gun.geometry, identity, {}, {}, 0.004, 0.004))
  }
})

test('两套实物骨架能独立移动、换装、切换远景，巡逻员退出同步范围后移除', async (t) => {
  await rigs(t)
  const scene = new T.Scene(),
    peers = createPeers(scene)
  const actor = {
    id: 'member',
    x: 0,
    y: 0,
    z: -2,
    yaw: Math.PI,
    crouch: 0,
    sprint: 0,
    pitch: 0,
    slot: 0,
    ground: true,
    moving: false,
  }
  const member = { ...actor, appearance: { helmet: 4, vest: 4, rig: 1, pack: 1, weapon: 1, sidearm: 1 } }
  const guard = {
    ...actor,
    id: 'npc:1',
    x: 4,
    z: 0,
    yaw: 0.5 * Math.PI,
    appearance: { weapon: 0 },
    bot: true,
    action: 'idle',
  }
  let tick = 0
  function draw(players) {
    const now = (1000 * tick) / 60
    peers.push({ players, actor: 'self', self: { x: 0, y: 0, z: 0 }, tick }, now)
    peers.frame(now)
    scene.updateMatrixWorld(true)
    tick += 4
  }
  const steady = (players) => {
    for (let i = 0; i < 6; i++) draw(players)
  }
  steady([member, guard])
  const player = scene.getObjectByName('peer-member'),
    bot = scene.getObjectByName('peer-npc:1')
  assert.ok(player && bot)
  hands(player, false, false)
  hands(bot, false, false)
  assert.notEqual(player.getObjectByName('Head'), bot.getObjectByName('Head'))
  const eyes = (p) => center(p.getObjectByName('head_end')).y
  for (const p of [player, bot]) {
    assert.ok(eyes(p) > 1.72 && eyes(p) < 1.9)
    const display = p.getObjectByName('PeerDisplay')
    assert.ok(display.visible)
    for (const side of [-1, 1]) {
      const palm = p.getObjectByName(side > 0 ? 'LeftHand' : 'RightHand')
      const grip = display.localToWorld(wristPoint(side).divideScalar(display.scale.x))
      assert.ok(center(palm).distanceTo(grip) < 0.001)
    }
  }
  const drawn = { ...member, slot: 1, appearance: { ...member.appearance, melee: 33 } }
  steady([drawn, guard])
  const actorView = scene.getObjectByName('peer-member')
  hands(actorView, true, true)
  const carried = actorView.getObjectByName('PeerMelee-33')
  assert.equal(carried.parent.name, 'RightPalm')
  // The local cutting edge points along the closed fingers. The grip
  // runs from the little finger to the thumb on the mirrored right hand.
  const blade = new T.Vector3(0, 0, -1).transformDirection(carried.matrix)
  const edge = new T.Vector3(0, -1, 0).transformDirection(carried.matrix)
  assert.ok(blade.z > 0.99 && edge.x > 0.85)
  assert.ok(carried.visible && !actorView.getObjectByName('PeerDisplay').visible)
  assert.ok(center(carried).distanceTo(center(carried.parent)) < .1)
  steady([{ ...drawn, climbPhase: .35, grip: { x: 0, y: 1.2, z: .4 } }, guard])
  assert.equal(carried.visible, false)
  hands(actorView, true, true)
  for (const side of ['Left', 'Right']) {
    const palm = actorView.getObjectByName(side + 'FreeGlove')
    const normal = new T.Vector3(0, 1, 0).transformDirection(palm.matrixWorld)
    assert.ok(normal.y < -0.9)
  }
  steady([{ ...drawn, appearance: { ...drawn.appearance, melee: 35 } }, guard])
  assert.ok(scene.getObjectByName('peer-member').getObjectByName('PeerMelee-35').visible)
  steady([member, guard])
  const initial = center(bot.getObjectByName('PeerDisplay'))
  steady([
    { ...member, crouch: 1 },
    { ...guard, action: 'fire' },
  ])
  assert.ok(eyes(scene.getObjectByName('peer-member')) < 1.4)
  assert.ok(eyes(bot) > 1.7)
  assert.ok(initial.distanceTo(center(bot.getObjectByName('PeerDisplay'))) > 0.01)
  assert.equal(guard.appearance.weapon, 0)
  await new Promise((resolve) => setImmediate(resolve))
  steady([
    { ...member, appearance: { weapon: 0 } },
    { ...guard, x: 70 },
  ])
  assert.equal(scene.getObjectByName('peer-member').getObjectByName('PeerDisplay').visible, false)
  const distant = scene.getObjectByName('peer-npc:1')
  let faces = 0
  distant.traverseVisible((o) => {
    if (o.isMesh) faces += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
  })
  assert.ok(faces > 3000 && faces < 40000)
  assert.equal(bot.parent, null)
  const far = { ...drawn, z: -70 }
  steady([far, { ...guard, x: 70 }])
  const remote = scene.getObjectByName('peer-member')
  hands(remote, true, true)
  const proxy = remote.getObjectByName('RightFree').children[0]
  assert.ok(proxy.isMesh && !proxy.isSkinnedMesh)
  const closed = proxy.geometry
  steady([{ ...far, slot: 0 }, { ...guard, x: 70 }])
  hands(remote, false, false)
  steady([{ ...far, climbPhase: 0.35, grip: { x: 0, y: 1.2, z: -69.6 } }, { ...guard, x: 70 }])
  hands(remote, true, true)
  assert.notEqual(proxy.geometry, closed)
  draw([member])
  assert.equal(distant.parent, null)
  assert.equal(scene.children.length, 1)
  draw([member, guard])
  assert.equal(scene.children.length, 2)
  peers.clear()
  assert.equal(scene.children.length, 0)
})

test('守卫换远近模型仍按实际装备显示帽子、护目镜、护肩和背包，不把隐藏腰包烘进骨架', async (t) => {
  await rigs(t)
  const rig = createPeerRig(characterOf(), true)
  const outfits = [
    [{ weapon: 1 }, ['peak']],
    [{ weapon: 2, helmet: 1, vest: 2 }, ['helmet', 'vest']],
    [{ weapon: 4, helmet: 3, vest: 4, rig: 2, pack: 2 }, ['helmet', 'vest', 'goggles', 'pads', 'pack']],
  ]
  const peers = []
  t.after(() => {
    for (const { peer } of peers) peer.dispose()
    rig.dispose()
  })
  for (const lod of [2, 0, 1]) {
    for (const [gear, visible] of outfits) {
      const peer = rig.make(gear, lod === 0)
      const p = { appearance: gear, bot: true, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: 0,
        slot: 0, ground: true, sprint: 0, action: 'idle', tick: 60 }
      peer.update(p, createGait()(p, 1000), 1, lod)
      peers.push({ peer, visible, lod })
    }
  }
  for (const { peer: { root }, visible, lod } of peers) {
    for (const key of ['peak', 'helmet', 'goggles', 'vest', 'pads', 'pack']) {
      const anchor = root.getObjectByName('Guard-' + key)
      const meshes = []
      anchor.traverseVisible(o => { if (o.isMesh) meshes.push(o) })
      assert.equal(meshes.length > 0, visible.includes(key), key + ' at LOD ' + lod)
    }
    if (lod) {
      for (const joint of ['Hips', 'Spine'])
        assert.equal(root.getObjectByName(joint).children.some(o => o.isMesh), false)
    }
    hands(root, false, false)
  }
})

test('两套骨架的支撑脚在匀速巡逻时贴地，腾空后接触阴影消失', async (t) => {
  await rigs(t)
  const scene = new T.Scene(), peers = createPeers(scene)
  const previous = new Map()
  const soles = new Map()
  const slips = new Map()
  for (let tick = 0; tick < 166; tick++) {
    const now = tick * 1000 / 60
    const players = [true, false].map((bot) => ({
      id: bot ? 'guard' : 'player',
      bot, x: 1.38 * tick / 60 - 2, y: tick >= 160 ? 0.24 : 0, z: bot ? -3 : -5,
      yaw: -Math.PI / 2, pitch: 0, crouch: 0, sprint: 0, slot: 0, moving: true, ground: tick < 160,
      appearance: { weapon: 1 },
    }))
    peers.push({ tick, players, self: { x: 0, y: 0, z: 0 }, actor: 'viewer' }, now)
    peers.frame(now + 100)
    for (const { id } of players) {
      const root = scene.getObjectByName('peer-' + id)
      const feet = ['LeftFoot', 'RightFoot'].map(k => center(root.getObjectByName(k)))
      // The ankle joints have different rest heights on the two armatures.
      if (!tick) {
        soles.set(id, feet.map((foot) => foot.y + 0.02))
        slips.set(id, [])
      }
      const before = previous.get(id)
      const contact = soles.get(id)
      if (tick > 30 && tick < 158) {
        const drift = feet.map((foot, j) => foot.y < contact[j] && before[j].y < contact[j]
          ? Math.hypot(foot.x - before[j].x, foot.z - before[j].z) : Infinity)
        if (drift.some(Number.isFinite)) slips.get(id).push(Math.min(...drift))
      }
      if (tick === 90 || tick === 165)
        assert.equal(root.getObjectByName('GroundContact').visible, tick === 90)
      previous.set(id, feet)
    }
  }
  for (const [id, samples] of slips) {
    assert.ok(samples.length > 110, id + ' 接地帧 ' + samples.length)
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length
    assert.ok(mean < 0.0025, id + ' 支撑脚滑动 ' + mean)
  }
  peers.clear()
})

test('巡逻兵和补位干员举枪跟随目标，枪口火光和双腕随后坐同步回正', async t => {
  await rigs(t)
  for (const [range, patrol] of [[3, true], [22, true], [3, false], [22, false]]) {
    const scene = new T.Scene(), peers = createPeers(scene)
    const bot = { id: 'guard', bot: patrol, raider: !patrol, appearance: { weapon: 1 }, x: 0, y: 0, z: -range,
      yaw: Math.PI, pitch: 0, ground: true, moving: false, crouch: 0, sprint: 0, slot: 0 }
    let tick = 0
    function draw(actionTick = 0, action = 'idle') {
      tick += 4
      const now = tick * 1000 / 60
      peers.push({tick, players:[{...bot, actionTick, action}], actor:'self', self:{x:0,y:0,z:0}}, now)
      peers.frame(now)
      scene.updateMatrixWorld(true)
      return scene.getObjectByName(patrol ? 'PatrolMuzzle' : 'OperatorMuzzle')
    }
    for (let i = 0; i < 5; i++) draw()
    bot.attentive = true
    for (let i = 0; i < 18; i++) draw()
    const tip = draw(), aim = center(tip)
    const gun = scene.getObjectByName('PeerDisplay')
    assert.ok(aim.z > center(gun).z + .23)
    const shot = tick + 4
    for (let i = 0; i < 4 && !tip.visible; i++) draw(shot, 'fire')
    assert.ok(tip.visible)
    assert.ok(center(tip).y > aim.y + .01)
    for (const side of [-1, 1]) {
      const wrist = gun.localToWorld(wristPoint(side).divideScalar(gun.scale.x))
      const hand = scene.getObjectByName(side > 0 ? 'LeftHand' : 'RightHand')
      assert.ok(center(hand).distanceTo(wrist) < .005, '握持脱离 ' + side + ' ' + center(hand).distanceTo(wrist))
    }
    for (let i = 0; i < 10; i++) draw(shot)
    assert.ok(!tip.visible && center(tip).distanceTo(aim) < .025)
    for (const pitch of [0.28, -0.28]) {
      bot.pitch = pitch
      for (let i = 0; i < 6; i++) draw(shot)
      const direction = center(tip).sub(center(gun)).normalize()
      assert.ok(Math.abs(direction.y - Math.sin(pitch)) < 0.04)
    }
    peers.clear()
  }
})

test('按实际开口高度搜落地箱和台面工具箱，左手越过箱沿、枪口留在柜外', async t => {
  await rigs(t)
  const world = spillwayWorld()
  const scene = new T.Scene(), peers = createPeers(scene, null, world.solids)
  t.after(() => peers.clear())
  // Two recorded approaches, including an oblique approach to the high desk.
  for (const [id, x, z, yaw, pitch, weapon] of [
    ['yard.south-supply', -3.022, 26.928, 0.04, -0.896, 7],
    ['yard.east-tools', -9.389, 16.516, -0.309, -0.324, 1],
  ]) {
    const box = world.map.containers.find(c => c.id === id)
    const spec = furnishing(box)
    const lip = caseLift(box) + lipHeight(spec)
    const edge = box.z + spec.footprint[1] / 2
    const p = { id: 'looter', raider: true, x, y: 0, z, yaw, pitch, crouch: 1,
      appearance: { weapon }, slot: 0, ground: true, sprint: 0, moving: false }
    let reached = false
    for (let tick = 0; tick < 96; tick += 3) {
      const now = tick * 1000 / 60
      const action = tick < 18 ? 'idle' : 'search'
      peers.push({ tick, actor: 'self', self: { x: x + 2, y: 0, z }, players: [{ ...p, action }] }, now)
      peers.frame(now + 100)
      if (tick < 24) continue
      scene.updateMatrixWorld(true)
      const tip = center(scene.getObjectByName('LeftFreeIndex3'))
      const wrist = center(scene.getObjectByName('LeftHand'))
      if (tip.z < edge - 0.035) {
        reached = true
        assert.ok(wrist.y > lip, id + ' 手腕穿过前壁')
      }
      assert.ok(center(scene.getObjectByName('OperatorMuzzle')).z > edge, id + ' 枪口伸进柜面')
    }
    assert.ok(reached, id + ' 未探进箱口')
    peers.clear()
  }
})

test('两套骨架搜箱时探手、治疗时收回胸前，右腕留在枪上，结束后双手复位', async t => {
  await rigs(t)
  const overlap = { intersectsTriangles: (a, b) => a.intersectsTriangle(b) }
  const identity = new T.Matrix4()
  for (const bot of [false, true]) {
    const scene = new T.Scene(), peers = createPeers(scene)
    t.after(() => peers.clear())
    const p = { id: 'a', bot, raider: !bot, appearance: { weapon: 1, vest: 2, rig: 1 },
      x: 0, y: 0, z: -3, yaw: Math.PI, pitch: -0.24, slot: 0, ground: true,
      moving: false, crouch: 1, sprint: 0 }
    let tick = 0
    const pose = action => {
      for (let i = 0; i < 14; i++) {
        tick += 4
        const now = 1000 * tick / 60
        peers.push({ tick, actor: 'self', self: { x: 0, y: 0, z: 0 }, players: [{ ...p, action }] }, now)
        peers.frame(now)
      }
      scene.updateMatrixWorld(true)
      const gun = scene.getObjectByName('PeerDisplay')
      const wrist = side => gun.localToWorld(wristPoint(side).divideScalar(gun.scale.x))
      const left = center(scene.getObjectByName('LeftHand'))
      hands(scene, false, action !== 'idle')
      assert.ok(center(scene.getObjectByName('RightHand')).distanceTo(wrist(-1)) < 0.006)
      if (action === 'idle') assert.ok(left.distanceTo(wrist(1)) < 0.006)
      else {
        const free = shape(scene.getObjectByName('LeftFree'))
        assert.ok(!free.bvhcast(shape(gun), identity, overlap), '左手与枪相交 ' + action)
        assert.ok(!free.bvhcast(shape(scene.getObjectByName('RightGrip')), identity, overlap), '双手相交')
      }
      return left
    }
    pose('idle')
    const search = pose('search')
    const heal = pose('heal')
    assert.ok(search.z > heal.z + 0.12)
    pose('idle')
  }
})

test('peers.reset 保留骨架驱动缓存，实墙五射线剔除遮挡远景且不误藏近点、玻璃后或开火目标', async (t) => {
  await rigs(t)
  const solids = [
    { left: -4, right: 4, top: -12.5, bottom: -11.5, y: 0, h: 4 },
    { left: 6, right: 14, top: -12.5, bottom: -11.5, y: 0, h: 4, pane: true },
  ]
  const camera = new T.PerspectiveCamera(70, 16 / 9, 0.1, 200)
  camera.position.set(0, 1.6, 0)
  camera.lookAt(0, 1.6, -20)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()

  const scene = new T.Scene()
  const peers = createPeers(scene, camera, solids)
  t.after(() => peers.clear())

  const base = { y: 0, yaw: 0, pitch: 0, crouch: 0, sprint: 0, slot: 0, ground: true, moving: false, appearance: { weapon: 1 } }
  const players = [
    { ...base, id: 'npc:occluded', bot: true, x: 0, z: -20 },
    { ...base, id: 'npc:firing', bot: true, x: 0.5, z: -20, action: 'fire' },
    { ...base, id: 'npc:close', bot: true, x: 0, z: -11 },
    { ...base, id: 'npc:pane', bot: true, x: 10, z: -20 },
    { ...base, id: 'npc:clear', bot: true, x: -10, z: -20 },
  ]
  peers.push({ tick: 1, actor: 'self', self: { x: 0, y: 0, z: 0 }, players }, 1000)
  const rows = peers.frame(1000)
  const vis = Object.fromEntries(rows.map((r) => [r.id, r.visible]))
  assert.deepEqual(vis, {
    'npc:occluded': false,
    'npc:firing': true,
    'npc:close': true,
    'npc:pane': true,
    'npc:clear': true,
  })
  assert.equal(scene.getObjectByName('peer-npc:occluded'), undefined)
  assert.ok(scene.getObjectByName('peer-npc:clear'))

  // Reuse the same cached driver across peers.reset(), rebuild after peers.clear().
  const proxyMat = (name) => {
    let found
    scene.getObjectByName(name)?.traverse((o) => {
      if (!found && o.isMesh && !o.isSkinnedMesh && o.material?.vertexColors) found = o.material
    })
    return found
  }
  const matBefore = proxyMat('peer-npc:clear')
  assert.ok(matBefore)
  peers.reset()
  assert.equal(scene.children.length, 0)
  peers.push({ tick: 2, actor: 'self', self: { x: 0, y: 0, z: 0 }, players: [{ ...base, id: 'npc:clear', bot: true, x: -10, z: -20 }] }, 2000)
  peers.frame(2000)
  assert.equal(proxyMat('peer-npc:clear'), matBefore)

  peers.clear()
  assert.equal(scene.children.length, 0)
  peers.push({ tick: 3, actor: 'self', self: { x: 0, y: 0, z: 0 }, players: [{ ...base, id: 'npc:clear', bot: true, x: -10, z: -20 }] }, 3000)
  peers.frame(3000)
  assert.notEqual(proxyMat('peer-npc:clear'), matBefore)
})
