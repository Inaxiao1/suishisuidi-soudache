import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera } from 'three'
import { deviceProfile, memoryPressure, minimalAssets } from '../src/device.js'
import { HIGH_QUALITY, LOW_QUALITY, MINIMAL_QUALITY, adaptiveResolution, recoveryQuality, renderBudget } from '../src/graphics.js'
import { batchCells } from '../src/staticScene.js'
import { cameraPreferences, preferences, saveCamera, savePreference } from '../src/online/preferences.js'

test('画质预算保持原高画质参数，低画质最多渲染 720p，手机横竖屏保持一致', () => {
  const budget = (w, h, dpr = 1, quality = LOW_QUALITY) => renderBudget(quality, w, h, dpr, 8, 8192)
  assert.deepEqual(budget(1920, 1080, 1, HIGH_QUALITY), { low: false, ratio: 1, samples: 4, shadowSize: 4096 })
  assert.deepEqual(budget(1920, 1080), { low: true, ratio: 2 / 3, samples: 0, shadowSize: 1024 })
  for (const [w, h, dpr] of [[844, 390, 3], [1280, 720, 1], [2560, 1440, 2], [3440, 1440, 1]]) {
    const { ratio } = budget(w, h, dpr)
    assert.equal(ratio, budget(h, w, dpr).ratio)
    assert.ok(Math.floor(w * ratio) * Math.floor(h * ratio) <= 1280 * 720)
    assert.ok(ratio < budget(w, h, dpr, HIGH_QUALITY).ratio)
  }
  assert.equal(budget(844, 390, 3).ratio, 1)
  assert.equal(budget(844, 390, 3, 0).ratio, 1.65)
  assert.equal(renderBudget(HIGH_QUALITY, 844, 390, 1, 2, 2048).shadowSize, 2048)
})

test('极简档只缩小三维缓冲，不开多重采样或阴影，横竖屏预算一致', () => {
  for (const [w, h, dpr, compact] of [[844, 390, 3, true], [1280, 720, 2, true], [1440, 810, 1, false], [3840, 2160, 2, false]]) {
    const budget = (q, width = w, height = h) => renderBudget(q, width, height, dpr, 8, 8192, { compact })
    const min = budget(MINIMAL_QUALITY)
    assert.deepEqual(min, budget(MINIMAL_QUALITY, h, w))
    assert.ok(min.low && min.ratio > 0 && min.ratio < budget(LOW_QUALITY).ratio)
    assert.ok(Math.floor(w * min.ratio) * Math.floor(h * min.ratio) <= (compact ? 720 * 405 : 960 * 540))
    assert.equal(min.samples, 0)
    assert.equal(min.shadowSize, 0)
  }
  assert.equal(recoveryQuality(MINIMAL_QUALITY), MINIMAL_QUALITY)
  assert.equal(recoveryQuality(LOW_QUALITY), LOW_QUALITY)
  assert.equal(recoveryQuality(HIGH_QUALITY), LOW_QUALITY)
})

test('启动加载贴图前读取对应的画质，切换操作方式与异常存储不会误选精简资源', () => {
  const storage = { getItem: (key) => JSON.stringify({ quality: key.endsWith('.touch') ? 50 : 25 }) }
  assert.equal(minimalAssets('desktop', 'auto', storage), true)
  assert.equal(minimalAssets('desktop', 'mobile', storage), false)
  assert.equal(minimalAssets('mobile', 'desktop', storage), true)
  assert.equal(minimalAssets('desktop', 'auto', { getItem: () => '{' }), false)
  assert.equal(minimalAssets('desktop', 'auto', { getItem: () => '{"quality":"25"}' }), false)
  assert.equal(minimalAssets('desktop', 'auto', null), false)
})

test('graphics profile covers Android, iPad, low-memory desktop, and high-memory desktop', () => {
  const android = deviceProfile({ userAgent: 'Mozilla/5.0 Android 14 Mobile', maxTouchPoints: 5, deviceMemory: 2, hardwareConcurrency: 8 }, true)
  assert.deepEqual({ kind: android.kind, tier: android.tier, compact: android.compact }, { kind: 'mobile', tier: 'low', compact: true })
  const ipad = deviceProfile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Mobile', platform: 'MacIntel', maxTouchPoints: 5, hardwareConcurrency: 8 }, true)
  assert.deepEqual({ kind: ipad.kind, tier: ipad.tier, compact: ipad.compact }, { kind: 'mobile', tier: 'low', compact: true })
  const lowDesktop = deviceProfile({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0, deviceMemory: 2, hardwareConcurrency: 4 }, false)
  assert.deepEqual({ kind: lowDesktop.kind, tier: lowDesktop.tier, compact: lowDesktop.compact }, { kind: 'desktop', tier: 'low', compact: true })
  const highDesktop = deviceProfile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 0, deviceMemory: 16, hardwareConcurrency: 12 }, false)
  assert.deepEqual({ kind: highDesktop.kind, tier: highDesktop.tier, compact: highDesktop.compact }, { kind: 'desktop', tier: 'high', compact: false })
  const heapLimited = deviceProfile(
    { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0, hardwareConcurrency: 8 },
    false,
    { memory: { jsHeapSizeLimit: 512 * 1024 ** 2 } },
  )
  assert.equal(heapLimited.tier, 'low')
  assert.equal(heapLimited.loadConcurrency, 2)
  assert.equal(memoryPressure({ memory: { usedJSHeapSize: 460, jsHeapSizeLimit: 512 } }), 0.8984375)
  assert.equal(memoryPressure({}), 0)
  assert.equal(renderBudget(HIGH_QUALITY, 1920, 1080, 2, 8, 8192, lowDesktop).samples, 2)
  assert.equal(renderBudget(HIGH_QUALITY, 1920, 1080, 2, 8, 8192, lowDesktop).shadowSize, 2048)
  assert.ok(renderBudget(LOW_QUALITY, 1920, 1080, 2, 8, 8192, android).ratio <= 0.95)
  const mediumDesktop = deviceProfile({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0, deviceMemory: 4, hardwareConcurrency: 8 }, false)
  assert.equal(mediumDesktop.tier, 'medium')
  assert.equal(mediumDesktop.compact, true)
  assert.equal(mediumDesktop.activeDistance, 160)
  assert.equal(renderBudget(HIGH_QUALITY, 2560, 1440, 2, 8, 8192, mediumDesktop).shadowSize, 2048)
  assert.equal(renderBudget(HIGH_QUALITY, 1920, 1080, 2, 8, 8192, highDesktop).samples, 4)
})

test('旧设置和非法画质回退到高画质，单枪精校和灵敏度修改保留画质，重置生效', (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
      removeItem: (k) => values.delete(k),
    },
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  })
  for (const quality of [undefined, 0, 20, '50', null]) {
    values.set('spillway17.display.v1', JSON.stringify({ sens: 47, quality }))
    assert.equal(preferences().quality, HIGH_QUALITY)
  }
  savePreference('quality', LOW_QUALITY)
  assert.equal(preferences().sens, 47)
  savePreference('volume', 40)
  saveCamera(1, 'fov', 85)
  assert.equal(cameraPreferences(1).quality, LOW_QUALITY)
  savePreference('quality', MINIMAL_QUALITY)
  assert.equal(savePreference('volume', 45).quality, MINIMAL_QUALITY)
  assert.equal(cameraPreferences(1).quality, MINIMAL_QUALITY)
  assert.equal(savePreference().quality, HIGH_QUALITY)
  assert.equal(cameraPreferences(1).fov, 85)
})

test('城市合批保留图层和视锥裁剪，更新离屏投影，静止时不重复上传矩阵', () => {
  const shape = new BoxGeometry()
  const material = new MeshBasicMaterial()
  function cell(x, z) {
    const o = new InstancedMesh(shape, material, 1)
    o.setMatrixAt(0, new Matrix4().makeTranslation(x, 0, z))
    o.computeBoundingSphere()
    o.castShadow = true
    return o
  }
  const a = cell(1, -10), b = cell(2, -10), c = cell(3, 10), trim = cell(4, -10)
  trim.layers.set(1)
  const camera = new PerspectiveCamera(75, 1, 0.1, 100)
  const target = new Group()
  const submit = batchCells([a, b, c, trim], target)
  const [mesh, extra] = target.children
  const positions = () => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[16 * i + 12])
  submit(camera)
  assert.equal(target.children.length, 2)
  assert.equal(extra.layers.mask, trim.layers.mask)
  assert.deepEqual(positions(), [1, 2])
  const version = mesh.instanceMatrix.version
  submit(camera)
  assert.equal(mesh.instanceMatrix.version, version)
  a.visible = false
  submit(camera, { intersectsSphere: () => true })
  assert.deepEqual(positions(), [2, 3])
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  submit(camera)
  assert.deepEqual(positions(), [3])
  assert.equal(extra.visible, false)
  c.visible = false
  submit(camera)
  assert.equal(mesh.visible, false)
  const slow = new Group()
  const submitSlow = batchCells([b, c], slow, 3)
  c.visible = true
  submitSlow(camera)
  assert.equal(slow.children[0].instanceMatrix.array[14], 10)
  camera.rotation.y = 0
  camera.updateMatrixWorld()
  submitSlow(camera)
  assert.equal(slow.children[0].instanceMatrix.array[14], -10)
  assert.equal(mesh.count, 0)
})

test('高画质忽略单帧尖峰与后台间隔，持续掉帧才降档，稳定后逐级恢复', () => {
  const scale = adaptiveResolution()
  const changes = []
  function play(count, dt) {
    for (let i = 0; i < count; i++) {
      const next = scale.sample(dt)
      if (next) changes.push(next)
    }
  }
  play(30, 1 / 60)
  play(1, 0.12)
  play(90, 1 / 60)
  play(2, 2)
  assert.deepEqual(changes, [])
  play(450, 1 / 30)
  assert.deepEqual(changes, [0.91, 0.82, 0.76])
  play(8 * 60, 1 / 60)
  assert.equal(changes.length, 3)
  play(36 * 60, 1 / 60)
  assert.deepEqual(changes.slice(3), [0.82, 0.91, 1])
  play(60, 1 / 30)
  scale.reset()
  play(60, 1 / 30)
  assert.deepEqual(changes.slice(-2), [0.91, 0.91])
})
