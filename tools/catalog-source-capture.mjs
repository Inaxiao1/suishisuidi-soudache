import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { original, hash } from './catalog/inputs.mjs'
import { library } from '../src/armory.js'
const out = resolve('output/online-test/model-revision/source')
const { outputFiles } = await build({
  entryPoints: ['tools/catalog/source-captures.js'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const errors = [],
    records = []
  await mkdir(out, { recursive: true })
  const page = await browser.newPage({ offline: true, viewport: { width: 1664, height: 832 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  await page.setContent(
    '<body style="margin:0;background:#071018"><canvas id="scene" style="display:block;width:100vw;height:100vh"></canvas></body>',
  )
  await page.addScriptTag({ content: outputFiles[0].text })
  assert.deepEqual(errors, [])
  for (const { id, slot } of library) {
    if (slot !== 'primary' && slot !== 'sidearm') continue
    const item = await original(id)
    const extents = await page.evaluate((content) => window.showAsset(content), item.glb)
    assert.ok(extents.every((x) => x > 0))
    await page.waitForTimeout(80)
    const image = await page.screenshot({ path: join(out, id + '.jpg'), type: 'jpeg', quality: 94 })
    assert.ok(image.length > 25000)
    records.push({ id, source: item.source, sha256: item.hash, image: hash(image) })
    assert.deepEqual(errors, [])
  }
  assert.equal(new Set(records.map((r) => r.image)).size, records.length)
  await writeFile(join(out, 'observations.json'), JSON.stringify(records, null, 2))
  console.log('Verified and rendered', records.length, 'original GLB assets')
} finally {
  await browser.close()
}
