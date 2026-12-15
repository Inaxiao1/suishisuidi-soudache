import { build } from 'esbuild'
import { offlineFilename } from '../src/branding.js'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { contentVersion } from '../src/content/manifest.js'

const { outputFiles } = await build({
  entryPoints: ['src/game.js'],
  define: { __SPILLWAY_OFFLINE__: 'true' },
  bundle: true,
  format: 'iife',
  minify: true,
  charset: 'utf8',
  write: false,
  legalComments: 'inline',
  target: ['chrome113', 'safari17', 'firefox120'],
})
const assets = {}
for (const file of await readdir('assets')) {
  if (['hangar.png', 'falcon.png'].includes(file)) continue
  if (!/\.(jpg|hdr|glb|bin|png)$/.test(file)) continue
  assets[file] = (await readFile('assets/' + file)).toString('base64')
}
const css = (
  await Promise.all(
    ['ui', 'operations', 'outpost', 'exchange', 'loadouts', 'armory', 'kit', 'fitting','trialRange','attributes','attachmentIndex'].map((n) =>
      readFile('src/' + n + '.css', 'utf8'),
    ),
  )
).join('\n')
const html = await readFile('index.html', 'utf8')
const license = await readFile('node_modules/three/LICENSE', 'utf8')
const decoderLicense = await readFile('tools/meshoptimizer.LICENSE.txt', 'utf8')
const script = outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const packed = html
  .replace('<link rel="stylesheet" href="src/online/panels.css">', '')
  .replace('<div id="online-panel" hidden></div>', '')
  .replace('<head>', '<head>\n<meta name="spillway-content" content="' + contentVersion + '">')
  .replace(
    /<link rel="stylesheet" href="src\/(operations|outpost|exchange|loadouts|armory|kit|fitting|trialRange|attributes|attachmentIndex)\.css">/g,
    '',
  )
  .replace('<link rel="stylesheet" href="src/ui.css">', () => '<style>' + css + '</style>')
  .replace(/<script type="importmap">.*?<\/script>/s, '')
  .replace(
    '<script type="module" src="src/game.js"></script>',
    () => `
<!-- Three.js
${license}
Meshoptimizer decoder
${decoderLicense}
Operator base meshes from Grab3D (CC0). See CREDITS.md.
Environment assets © Poly Haven artists (CC0). See CREDITS.md. -->
<script id="data" type="application/json">${JSON.stringify(assets)}</script>
<script>
{
 const data=document.getElementById('data')
 const archive=JSON.parse(data.textContent)
 data.remove()
 const urls=window.spillwayAssets={}
 for(const file in archive){
   const binary=atob(archive[file])
   const bytes=new Uint8Array(binary.length)
   for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
   const type=file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.glb')?'model/gltf-binary':'application/octet-stream'
   urls[file]=URL.createObjectURL(new Blob([bytes],{type}))
 }
}
${script}
</script>`,
  )
await writeFile(offlineFilename, packed)
console.log(offlineFilename + ' · ' + (Buffer.byteLength(packed) / 1048576).toFixed(1) + ' MiB')
