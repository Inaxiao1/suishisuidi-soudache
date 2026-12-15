// Build a private editorial viewer. Only project imagery and the owner's four video stills
// are embedded. Third-party preview cards point to their credited public source pages.
import { readFile, writeFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { library } from '../../src/armory.js'
import { renders, iconHash } from '../../src/galleryIcons.js'
import { unpackGallery } from '../../src/galleryArchive.js'
import { compareBaseMeshes } from './mesh-review.mjs'
import { critiques, scenes } from './critique.mjs'

const here = import.meta.dirname
const root = resolve(here, '../..')
const media = join(root, 'output/online-test/game-look')
const dest = join(root, '三款游戏武器美术对照.html')
const read = (path) => readFile(path, 'utf8')
const json = async (path) => JSON.parse(await read(path))
const sum = (bytes) => createHash('sha256').update(bytes).digest('hex')
const refs = await json(join(here, 'references.json'))
const rows = []
const seen = await json(join(media, 'onscreen/observations.json'))
const binary = await readFile(join(root, 'assets/gallery.bin'))
assert.equal(iconHash, sum(binary), 'icon cache and released artwork differ')
const meshes = unpackGallery(binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength))
const aligned = await json(join(media, 'aligned/capture.json'))
assert.equal(aligned.hash, iconHash)
async function image(path, expected) {
  const data = await readFile(path)
  if (expected) assert.equal(sum(data), expected)
  const png = data.readUInt32BE(0) === 0x89504e47
  assert.ok(png || data.readUInt16BE(0) === 0xffd8)
  assert.ok(data.length > (expected ? 3500 : 12000))
  return 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + data.toString('base64')
}
function credit(card, publisher) {
  const url = new URL(card.url)
  const link = new URL(card.link)
  assert.equal(url.protocol, 'https:')
  assert.equal(link.protocol, 'https:')
  assert.ok(
    [
      'playerhub.df.qq.com',
      'senseos.gg',
      'www.gamesatlas.com',
      'interfaceingame.com',
      'blog.activision.com',
    ].includes(url.hostname),
  )
  assert.ok(
    ['sjz.u79.cn', 'senseos.gg', 'www.gamesatlas.com', 'interfaceingame.com', 'blog.activision.com'].includes(
      link.hostname,
    ),
  )
  assert.ok(card.width >= 480 && card.height >= 240)
  return { ...card, publisher: card.publisher || publisher }
}
const short = (n) =>
  n.replace(/(突击步枪|战斗步枪|冲锋枪|狙击步枪|射手步枪|轻机枪|通用机枪|双管霰弹枪|霰弹枪)$/, '')
for (const { id, group, code, subtitle, slot } of library) {
  if (!['primary', 'sidearm'].includes(slot)) continue
  const source = refs.refs[id]
  assert.equal(source.code, code)
  const snap = seen.find((r) => r.current === id)
  assert.equal(snap.id, id)
  assert.ok(snap.heading.startsWith(code))
  const [focus, headline, notes, next] = critiques[id]
  assert.ok([focus, headline, notes, next].every(Boolean))
  const df = credit(source.df, '三角洲中文图鉴')
  const mw = credit(source.mw, 'Games Atlas')
  df.same = short(df.name) === code
  mw.same = mw.name === code
  const count = Number(df.same) + Number(mw.same)
  const tris = meshes.get(id).layers.reduce((a, l) => a + l.indices.length / 3, 0)
  assert.ok(tris > 0 && renders[id])
  rows.push({
    id,
    group,
    code,
    subtitle,
    order: rows.length + 1,
    count,
    focus,
    headline,
    notes,
    next,
    df,
    mw,
    tris,
    icon: 'data:image/webp;base64,' + renders[id],
    aligned: await image(join(media, 'aligned/' + id + '.jpg'), aligned.frames[id]),
    shot: await image(join(media, 'onscreen/neutral-' + id + '.jpg')),
  })
}
assert.equal(rows.length, 28)
assert.equal(new Set(rows.map((r) => r.headline)).size, 28)
assert.deepEqual(
  [
    rows.filter((r) => r.df.same).length,
    rows.filter((r) => r.mw.same).length,
    rows.filter((r) => r.count === 2).length,
  ],
  [16, 8, 7],
)
const frameDetails = await json(join(media, 'footage/sources.json'))
const footage = []
for (const x of scenes) {
  const time = Number(x.clock.split(':')[0]) * 60 + Number(x.clock.split(':')[1])
  assert.equal(time, Number(x.source.split('-').at(-1)))
  const captured = frameDetails[x.source]
  assert.equal(captured.file, x.clip)
  assert.ok(Math.abs(captured.time - time) < 0.05)
  const still = join(media, 'footage', x.source + '.png')
  const f = await readFile(still)
  assert.equal(captured.sha256, sum(f))
  assert.equal(captured.width, f.readUInt32BE(16))
  assert.equal(captured.height, f.readUInt32BE(20))
  const df = {
    name: x.clip,
    clock: x.clock,
    url: await image(still),
    width: f.readUInt32BE(16),
    height: f.readUInt32BE(20),
    publisher: '用户提供的录像',
  }
  const mw = { ...credit(refs.scenes[x.mw]), name: x.mwName }
  const shot = await image(join(media, 'scenes/' + x.key + '.jpg'))
  footage.push({ ...x, df, mw, shot })
}
const triangles = rows.map((r) => r.tris).sort((a, b) => a - b)
const stats = {
  min: triangles.at(0),
  max: triangles.at(-1),
  median: (triangles[13] + triangles[14]) / 2,
  hash: sum(binary),
}
const audit = compareBaseMeshes(meshes)
assert.equal(audit.comparisons, 378)
assert.equal(audit.counts[0], audit.counts[1])
audit.views = []
for (const id of audit.ids) {
  const card = { id }
  for (const key of ['clay', 'color']) {
    const name = key + '-' + id
    assert.ok(aligned.pair[name])
    card[key] = await image(join(media, 'aligned/' + name + '.jpg'), aligned.pair[name])
  }
  audit.views.push(card)
}
const content = { audit, sources: refs.sources, rows, footage, stats, archive: binary.toString('base64') }
const [pack, css, html, license] = await Promise.all([
  build({
    write: false,
    bundle: true,
    minify: true,
    charset: 'utf8',
    legalComments: 'inline',
    target: ['chrome112', 'firefox120', 'safari17'],
    format: 'iife',
    platform: 'browser',
    entryPoints: [join(here, 'page.js')],
  }),
  read(join(here, 'page.css')),
  read(join(here, 'page.html')),
  read(join(root, 'node_modules/three/LICENSE')),
])
const result = html
  .replace('/*STYLE*/', () => css)
  .replace('/*DATA*/', () => JSON.stringify(content).replaceAll('<', '\\u003c'))
  .replace(
    '/*APP*/',
    () => '/*! ' + license + ' */\n' + pack.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'),
  )
await writeFile(dest, result)
console.log(
  rows.length,
  'items',
  footage.length,
  'scenes',
  Math.round((await stat(dest)).size / 10485.76) / 100 + ' MiB',
  stats,
)
