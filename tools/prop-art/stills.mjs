// Capture artwork with the actual game shader. No page or web image is fetched.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
const base = resolve(import.meta.dirname, '../..'),
  out = resolve(process.argv[2] || 'output/online-test/art-refresh/stills')
const where = process.env.ART_BIN || join(base, 'assets/gallery.bin')
const bytes = await readFile(where)
const which = process.argv.slice(3)
const angles = which.length ? which : ['side', 'angled']
const width = Number(process.env.WIDTH) || 1260,
  height = Math.round(width * 0.5)
const src = `
 import * as T from 'three'
 import {installGallery} from './src/galleryArchive.js'
 import {exhibition,centerModel,releaseModel} from './src/modelArt.js'
 import {library} from './src/armory.js'
 import {studioLight} from './src/catalogLighting.js'
 import {exhibitionLights} from './tools/catalog/source.js'
 const r=new T.WebGLRenderer({canvas:document.querySelector('canvas'),alpha:true,antialias:true,preserveDrawingBuffer:true})
 r.setSize(innerWidth,innerHeight,false)
 r.shadowMap.enabled=true
 r.shadowMap.type=T.PCFSoftShadowMap
 r.toneMapping=T.ACESFilmicToneMapping
 r.toneMappingExposure=1.03
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(22,innerWidth/innerHeight,.01,60)
 camera.position.z=7
 const pivot=new T.Group()
 scene.add(pivot)
 exhibitionLights(scene,studioLight)
 const white=new T.MeshStandardMaterial({color:0x9E9E9E,roughness:.8})
 const outfits=${JSON.stringify(JSON.parse(process.env.STUDIO_OUTFITS || '{}'))}
 let model,cur=-1
 window.init=data=>[...installGallery(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer).keys()]
 window.draw=(id,view)=>{
 const start=performance.now()
 const posed=view==='pose'||view==='wear'||view==='twin'
 if(cur!==id+'-'+posed){
  if(model)releaseModel(model.root)
  cur=id+'-'+posed
  model=centerModel(exhibition(library[id],false,outfits[id],posed))
  pivot.add(model.root)
 }
 model.paint(view==='prism'?{finish:'prism'}:null)
 const build=performance.now()-start
 const a={side:[0,0,0],angled:[-.36,.205,-.083],turn:[.71,.245,.02],clay:[0,0,0],reverse:[Math.PI,0,0],rear:[2.69,.29,-.04],pose:[-.19,.16,-.07],wear:[0,0,0],twin:[2.72,.19,-.04],prism:[.2,.23,-.06],oblique:[1.23,.33,.02],top:[.18,1.35,0],detail:[.28,.2,.02,2.2]}[view]
 if(!a)throw Error(view)
 scene.overrideMaterial=view==='clay'?white:null
 const e=model.extent
 const size=Math.min(.921*innerWidth/e.z,.837*innerHeight/(e.y+Math.abs(a[2])*e.z))
 const y=2*camera.position.z*Math.tan(T.MathUtils.degToRad(camera.fov*.5))
 pivot.rotation.set(-a[1],-Math.PI/2+a[0],a[2],'ZXY')
 pivot.scale.setScalar(size*y/innerHeight*(a[3]||1))
 r.render(scene,camera)
 return {id,view,build,triangles:r.info.render.triangles,calls:r.info.render.calls,memory:r.info.memory.geometries,programs:r.info.programs.length}
 }
`
const pack = await build({
  stdin: { contents: src, resolveDir: base, loader: 'js' },
  write: false,
  bundle: true,
  minify: true,
  platform: 'browser',
})
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true, viewport: { width, height } })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.stack.slice(0, 450))
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(0, 1100))
      errors.push(m.text().slice(0, 160))
    }
  })
  await page.setContent(
    '<body style="margin:0;background:radial-gradient(ellipse at 47% 42%,#566267 0%,#3d4950 46%,#1a242b 96%)"><canvas style="display:block;width:100vw;height:100vh"></canvas>',
  )
  await page.addScriptTag({ content: pack.outputFiles[0].text })
  const ids = await page.evaluate((b) => window.init(b), bytes.toString('base64'))
  const records = []
  for (const id of ids) {
    if (process.env.INCLUDE && !process.env.INCLUDE.split(',').map(Number).includes(id)) continue
    for (const angle of angles) {
      const rec = await page.evaluate(([i, mode]) => window.draw(i, mode), [id, angle])
      records.push(rec)
      await page.screenshot({ path: join(out, angle + '-' + id + '.jpg'), quality: 96, type: 'jpeg' })
      assert.deepEqual(errors, [])
    }
  }
  await writeFile(join(out, 'perf.json'), JSON.stringify(records, null, 1))
  console.log(
    'Captures',
    records.length,
    'preparation ms max',
    Math.max(...records.map((x) => x.build)).toFixed(1),
  )
} finally {
  await browser.close()
}
