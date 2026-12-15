// Every left-hand image is a render of the actual source file. Every
// right-hand image is captured in the packaged game. No photo matching.
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { library } from '../src/armory.js'
import { renders, iconHash } from '../src/galleryIcons.js'
import { original, hash } from './catalog/inputs.mjs'
const dir = resolve('output/online-test/model-revision')
const dest = resolve('武器建模改版对照.html')
const read = async (path) => readFile(path, 'utf8')
const jpg = async (file, proof) => {
  const data = await readFile(join(dir, file))
  assert.ok(data.length > 12000 && data.readUInt16BE(0) === 0xffd8)
  if (proof) assert.equal(hash(data), proof)
  return 'data:image/jpeg;base64,' + data.toString('base64')
}
const [script, css, template, license] = await Promise.all([
  build({
    write: false,
    bundle: true,
    minify: true,
    charset: 'utf8',
    legalComments: 'inline',
    target: ['chrome113', 'safari17', 'firefox120'],
    platform: 'browser',
    format: 'iife',
    entryPoints: ['tools/catalog/view.js'],
  }),
  read('tools/catalog/view.css'),
  read('tools/catalog/view.html'),
  read('node_modules/three/LICENSE'),
])
const before = JSON.parse(await read(join(dir, 'source', 'observations.json')))
const after = JSON.parse(await read(join(dir, 'current', 'observations.json')))
const rows = []
for (const { id, code, subtitle, label, group, index, slot } of library) {
  if (!['primary', 'sidearm'].includes(slot)) continue
  const raw = await original(id)
  const source = before.find((row) => row.id === id)
  assert.equal(source.sha256, raw.hash)
  assert.equal(source.source, raw.source)
  assert.ok(after.find((it) => it.current === id)?.heading.includes(code))
  const [oldImage, newImage, game] = await Promise.all([
    jpg('source/' + id + '.jpg', source.image),
    jpg('current/neutral-' + id + '.jpg'),
    jpg('current/item-' + id + '.jpg'),
  ])
  rows.push({
    id,
    code,
    subtitle,
    label,
    group,
    index,
    ...raw,
    icon: renders[id],
    before: oldImage,
    after: newImage,
    game,
  })
}
const binary = await readFile('assets/gallery.bin')
assert.equal(hash(binary), iconHash)
const payload = JSON.stringify({ rows, archive: binary.toString('base64') }).replaceAll('<', '\\u003c')
const page = template
  .replace('/*STYLE*/', () => css)
  .replace('/*DATA*/', () => payload)
  .replace('/*APP*/', () => '/*! ' + license + ' */\n' + script.outputFiles[0].text)
await writeFile(dest, page)
console.log('Source and game pairs', rows.length, '·', (Buffer.byteLength(page) / 1048576).toFixed(2), 'MiB')
