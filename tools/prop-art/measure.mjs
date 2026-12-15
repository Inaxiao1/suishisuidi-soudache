// Local browser preparation and buffer benchmark. No page assets or network.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const bytes = await readFile('assets/gallery.bin')
const source = `
import {installGallery} from './src/galleryArchive.js'
import {exhibition,releaseModel,artMaterials} from './src/modelArt.js'
import {library} from './src/armory.js'
window.measure=data=>{
 const models=installGallery(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
 artMaterials()
 const ids=[...models.keys()]
 const result=[]
 const view=(id,pose,warm=false)=>{
   const t0=performance.now()
   const model=exhibition(library[id],false,undefined,pose)
   const dt=performance.now()-t0
   let bytes=0,calls=0,triangles=0
   model.root.traverse(o=>{
      if(!o.isMesh)return
      calls++
      triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      for(const a of Object.values(o.geometry.attributes))bytes+=a.array.byteLength
   })
   result.push({id,pose,warm,dt,calls,bytes,triangles})
   releaseModel(model.root)
 }
 for(let pass=0;pass<3;pass++)
  for(const id of ids){
    view(id,false)
    if(id<24)view(id,true)
    if(pass===2)view(id,false,true)
  }
 return result
}`
const bundle = await build({
  stdin: { contents: source, resolveDir: process.cwd() },
  platform: 'browser',
  write: false,
  bundle: true,
  minify: true,
})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const result = await page.evaluate((data) => window.measure(data), bytes.toString('base64'))
  const summary = {}
  for (const key of ['studio', 'actor', 'repeat']) {
    const rows = result.filter((r) => (key === 'repeat' ? r.warm : !r.warm && r.pose === (key === 'actor')))
    const times = rows.map((v) => v.dt).sort((a, b) => a - b)
    const avg = (k) => Math.round(rows.reduce((n, r) => n + r[k], 0) / rows.length)
    assert.ok(times.length > 0)
    summary[key] = {
      median: times[Math.floor(times.length / 2)],
      p95: times[Math.floor(times.length * 0.95)],
      bytes: avg('bytes'),
      calls: avg('calls'),
      triangles: avg('triangles'),
    }
  }
  const hasWebGL2 = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    return !!gl
  })
  console.log('WebGL 2', hasWebGL2, JSON.stringify(summary))
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({ summary, result }, null, 1))
} finally {
  await browser.close()
}
