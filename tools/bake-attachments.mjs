// Bake the same geometry used in the workshop under a neutral strip light.
// Output is embedded, so a busy inventory needs no WebGL pass or extra fetch.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { parts } from '../src/kitCatalog.js'

const items = Object.values(parts).filter((p) => p.category === 'accessory')
const source = `
import * as T from 'three'
import { drawPart } from './src/attachments/model.js'
import { finishes, finishRig } from './src/finish.js'
import { studioLight } from './src/catalogLighting.js'
import { batch } from './src/render.js'
window.bake = (items) => {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  const m = finishes(),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  camera.position.z = 3
  scene.environment = studioLight()
  scene.environmentIntensity = 0.59
  function light(x, y, z, power, tint) {
    const l = new T.DirectionalLight(tint, power)
    l.position.set(x, y, z)
    scene.add(l)
  }
  light(-1, 1.5, 1.15, 2.28, 0xfff4e7)
  light(1, 0.45, -0.86, 2.86, 0xc6d7e5)
  light(-0.75, 0.7, -1, 1.14, 0xf6f6fd)
  scene.add(new T.HemisphereLight(0xe7f6ff, 0xb3b3ac, 0.58))
  const out = document.createElement('canvas'),
    ctx = out.getContext('2d', { willReadFrequently: true })
  const res = {}
  for (const { id, k, t } of items) {
    const anchor = new T.Group(),
      root = new T.Group()
    anchor.add(root)
    scene.add(anchor)
    drawPart(root, m, k, t)
    batch(root)
    finishRig(root, { value: 0 }, false)
    const cap = k === 'muzzle' && t >= 3
    const short = k === 'optic' && [1, 2, 5].includes(t)
    const aspect =
      {
        stock: 1.35,
        barrel: 2.35,
        support: 1.93,
        magwell: 1.86,
        topRail: 2.1,
        mount: 2.0,
        mag: 1,
        frontGrip: 1,
        rearGrip: 1,
        device: 1.65,
        optic: short ? 1.4 : t === 6 ? 2.45 : 1.92,
        muzzle: cap ? 1.21 : 2.35,
      }[k] ?? 1.68
    out.height = 112
    out.width = Math.round(out.height * aspect)
    renderer.setSize(out.width * 3, out.height * 3, false)
    const turn =
      k === 'stock'
        ? -0.34
        : short
          ? 0.89
          : k === 'optic'
            ? 0.36
            : k === 'muzzle'
              ? 0.45
              : k === 'mag'
                ? 0.34
                : k === 'sideSight'
                  ? 0.8
                  : 0.45
    const roll = cap
      ? 0.78
      : k === 'barrel'
        ? 0.18
        : k === 'muzzle'
          ? 0.03
          : k.endsWith('Rail')
            ? 0.17
            : k === 'mag'
              ? -0.21
              : 0
    anchor.rotation.set(
      k === 'stock' ? 0.15 : 0.205,
      (k.startsWith('right') ? -1 : 1) * (Math.PI / 2 + turn),
      roll,
      'ZXY',
    )
    anchor.scale.setScalar(0.001)
    const bounds = new T.Box3().setFromObject(anchor, true)
    const size = bounds.getSize(new T.Vector3())
    anchor.position.copy(bounds.getCenter(new T.Vector3())).negate()
    const half = Math.max(size.x / aspect, size.y) * 0.535
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half })
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(renderer.domElement, 0, 0, out.width, out.height)
    const rgba = ctx.getImageData(0, 0, out.width, out.height).data
    let visible = 0,
      edge = 0
    for (let j = 0, i = 0; i < rgba.length; i += 4, j++)
      if (rgba[i + 3] > 127) {
        visible++
        if (
          j % out.width === 0 ||
          j % out.width === out.width - 1 ||
          j < out.width ||
          j >= out.width * (out.height - 1)
        )
          edge++
      }
    if (visible < 900 || edge || !Number.isFinite(half))
      throw Error(id + ' invalid ' + visible + ' edge ' + edge)
    res[id] = [out.width, out.height, out.toDataURL('image/webp', 0.938).split(',')[1]]
    anchor.removeFromParent()
    root.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
  }
  renderer.dispose()
  return res
}
`
const { outputFiles } = await build({
  stdin: { contents: source, resolveDir: resolve('.') },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
})
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true })
  const issues = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(msg.text())
  })
  await page.addScriptTag({ content: outputFiles[0].text })
  const rendered = await page.evaluate((rows) => window.bake(rows), items)
  assert.deepEqual(issues, [])
  assert.equal(Object.keys(rendered).length, items.length)
  assert.equal(new Set(Object.values(rendered).map((r) => r[2])).size, items.length)
  const rows = items.map(({ id }) => '  ' + id + ': ' + JSON.stringify(rendered[id]) + ',')
  const file =
    '// Generated by tools/bake-attachments.mjs. Width, height, transparent WebP.\nexport const attachmentRenders=Object.freeze({\n' +
    rows.join('\n') +
    '\n})\n'
  await writeFile('src/attachmentRenders.js', file)
  console.log('Baked', rows.length, 'parts,', file.length, 'bytes')
} finally {
  await browser.close()
}
