import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { loadAssets } from '../src/render.js'
import { createPeers } from '../src/online/peers.js'
import { center } from '../src/pose.js'
import { wristPoint } from '../src/grasp.js'

const file = (path) => readFileSync(new URL('../' + path, import.meta.url))

// Parse both real armatures with their vertex weights. Texture decoding and
// decorative canvas strokes can be omitted in a CPU-only scene graph test.
async function rigs(t) {
  const context = new Proxy(
    {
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
  const initial = center(bot.getObjectByName('PeerDisplay'))
  steady([
    { ...member, crouch: 1 },
    { ...guard, action: 'fire' },
  ])
  assert.ok(eyes(player) < 1.4)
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
  draw([member])
  assert.equal(distant.parent, null)
  assert.equal(scene.children.length, 1)
  draw([member, guard])
  assert.equal(scene.children.length, 2)
  peers.clear()
  assert.equal(scene.children.length, 0)
})
