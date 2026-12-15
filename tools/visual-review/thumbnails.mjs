// Render contact sheet views with our game's actual meshes in a local,
// offline Three.js context. No third-party captures enter the renderer.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { unpackGallery } from '../../src/galleryArchive.js'
import { compareBaseMeshes } from './mesh-review.mjs'
import { library } from '../../src/armory.js'
const here = import.meta.dirname
const root = resolve(here, '../..')
const out = resolve(root, 'output/online-test/game-look/aligned')
await mkdir(out, { recursive: true })
const signed = (b) => createHash('sha256').update(b).digest('hex')
const bundle = await build({
  stdin: {
    contents: `import{ makeTable }from './turntable.js'
 const canvas=document.querySelector('canvas')
 window.preview=archive=>{
 const table=makeTable(canvas,archive,()=>{},()=>{ throw Error("WebGL context lost") })
 table.show(true)
 window.material=()=>table.flat()
 return id=>table.select(id)
 }`,
    resolveDir: here,
    loader: 'js',
  },
  write: false,
  platform: 'browser',
  bundle: true,
  minify: true,
})
const art = await readFile(join(root, 'assets/gallery.bin'))
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 560, height: 315 },
    deviceScaleFactor: 1,
  })
  await p.setContent(
    '<style>body{margin:0;background:radial-gradient(ellipse at 50% 43%,#53656a 0%,#37474e 49%,#202c32)}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  )
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  await p.evaluate((archive) => {
    window.draw = window.preview(archive)
  }, art.toString('base64'))
  const audit = compareBaseMeshes(
    unpackGallery(art.buffer.slice(art.byteOffset, art.byteOffset + art.byteLength)),
  )
  const proof = { hash: signed(art), frames: {}, pair: {} }
  for (const r of library.filter((x) => ['primary', 'sidearm'].includes(x.slot))) {
    await p.evaluate((id) => window.draw(id), r.id)
    await p.waitForFunction((id) => document.querySelector('canvas').dataset.drawn === String(id), r.id, {
      timeout: 14000,
    })
    const shot = await p.screenshot({ path: join(out, r.id + '.jpg'), quality: 94, type: 'jpeg' })
    proof.frames[r.id] = signed(shot)
    if (audit.ids.includes(r.id)) {
      // Use the same camera and rendering code as the interactive review.
      await p.setViewportSize({ width: 1024, height: 576 })
      await p.waitForTimeout(150)
      const take = async (kind) => {
        const key = kind + '-' + r.id
        const raw = await p.screenshot({ path: join(out, key + '.jpg'), quality: 96, type: 'jpeg' })
        proof.pair[key] = signed(raw)
      }
      await take('color')
      await p.evaluate(() => window.material())
      await p.waitForTimeout(135)
      await take('clay')
      await p.evaluate(() => window.material())
      await p.setViewportSize({ width: 560, height: 315 })
      await p.waitForTimeout(120)
    }
  }
  if (new Set(Object.values(proof.frames)).size !== 28) throw Error('Unexpected repeated frame')
  await writeFile(join(out, 'capture.json'), JSON.stringify(proof, null, 2))
  console.log('Aligned views', Object.keys(proof.frames).length)
} finally {
  await browser.close()
}
