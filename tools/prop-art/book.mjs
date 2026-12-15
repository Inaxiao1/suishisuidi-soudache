// A private editorial comparison outside the game build. Only in-project
// renders and the owner's four supplied video frames are included locally.
// Third-party previews stay with the publisher and load on request.
import assert from 'node:assert/strict'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { library } from '../../src/armory.js'
import { renders, iconHash } from '../../src/galleryIcons.js'
import { critiques, scenes } from '../visual-review/critique.mjs'
import { changes, contexts } from './notes.mjs'
import { openArchive, review } from './audit.mjs'

const dir = import.meta.dirname,
  root = resolve(dir, '../..')
const work = join(root, 'output/online-test/art-refresh')
const before = join(work, 'previous'),
  after = join(work, 'current')
const history = join(root, 'output/online-test/game-look')
const file = join(root, '武器库美术升级对照.html')
const read = (path) => readFile(path, 'utf8')
const json = async (path) => JSON.parse(await read(path))
const hash = (blob) => createHash('sha256').update(blob).digest('hex')
const raw = await Promise.all([
  readFile(join(before, 'gallery.bin')),
  readFile(join(root, 'assets/gallery.bin')),
])
const charts = raw.map((b) => review(openArchive(b)))
assert.equal(hash(raw[0]), '7d5467efa7901b1f3638ea5e5b34ddf064c2a323a6ea1ef94cc87a083940aa3d')
assert.equal(hash(raw[1]), iconHash)
const refs = await json(join(dir, '../visual-review/references.json'))
const footage = await json(join(history, 'footage/sources.json'))
const versions = [before, after]
const capture = [join(history, 'onscreen'), join(after, 'onscreen')]
const stills = await Promise.all(capture.map((path) => json(join(path, 'observations.json'))))
const players = await Promise.all(versions.map((path) => json(join(path, 'player/observations.json'))))
for (const [i, p] of players.entries()) {
  assert.deepEqual(
    p.seen,
    library.filter((d) => d.slot === 'primary').map((d) => d.id),
  )
  assert.deepEqual(p.errors, [])
  assert.equal(p.width, 1280)
  assert.equal(p.height, 720)
  assert.equal(charts[i].pairs.length, 378)
}
const art = []
async function picture(path, expected) {
  const data = await readFile(path)
  if (expected) assert.equal(hash(data), expected)
  const png = data.readUInt32BE(0) === 0x89504e47
  assert.ok(png || data.readUInt16BE(0) === 0xffd8, path)
  assert.ok(data.length > 10000, path)
  return art.push('data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + data.toString('base64')) - 1
}
function source(card, publisher) {
  for (const link of [card.url, card.link]) {
    const url = new URL(link)
    assert.equal(url.protocol, 'https:')
    assert.ok(
      [
        'playerhub.df.qq.com',
        'www.gamesatlas.com',
        'senseos.gg',
        'interfaceingame.com',
        'blog.activision.com',
        'sjz.u79.cn',
      ].includes(url.hostname),
    )
  }
  return { ...card, publisher: card.publisher || publisher }
}
const short = (n) =>
  n.replace(/(突击步枪|战斗步枪|冲锋枪|狙击步枪|射手步枪|轻机枪|通用机枪|双管霰弹枪|霰弹枪)$/, '')
const items = []
for (const { id, title, code, subtitle, label, slot } of library) {
  if (!['primary', 'sidearm'].includes(slot)) continue
  assert.equal(refs.refs[id].code, code)
  assert.ok(changes[id] && renders[id])
  for (const observed of stills) {
    const record = observed.find((s) => s.current === id)
    assert.ok(record?.heading.startsWith(code))
    assert.equal(record.id, id)
  }
  const [focus, was] = critiques[id]
  const df = source(refs.refs[id].df, '三角洲中文图鉴')
  const mw = source(refs.refs[id].mw, 'Games Atlas')
  df.same = short(df.name) === code
  mw.same = mw.name === code
  const desk = await Promise.all(capture.map((folder) => picture(join(folder, 'neutral-' + id + '.jpg'))))
  const aligned = await picture(join(capture[1], 'aligned-' + id + '.jpg'))
  const hands =
    slot === 'primary'
      ? await Promise.all(versions.map((folder) => picture(join(folder, 'player', 'inspect-' + id + '.jpg'))))
      : null
  const tris = charts.map((chart) => chart.stats.find((s) => s.id === id).tri)
  items.push({
    n: items.length + 1,
    id,
    title,
    code,
    subtitle,
    label,
    desk,
    aligned,
    hands,
    tris,
    focus,
    was,
    now: changes[id],
    df,
    mw,
    icon: 'data:image/webp;base64,' + renders[id],
  })
}
assert.equal(items.length, 28)
const examples = []
for (const s of scenes) {
  const frame = footage[s.source]
  assert.equal(frame.file, s.clip)
  const shots = await Promise.all(versions.map((folder) => picture(join(folder, 'scenes', s.key + '.jpg'))))
  const df = {
    url: await picture(join(history, 'footage', s.source + '.png'), frame.sha256),
    name: s.clip,
    clock: s.clock,
    publisher: '用户提供的录像',
  }
  const mw = { ...source(refs.scenes[s.mw]), name: s.mwName }
  examples.push({ key: s.key, label: s.name, df, mw, shots, was: s.headline, now: contexts[s.key] })
}
for (const [key, label] of Object.entries({
  studio: '全屏检视',
  'studio-detail': '局部放大',
  'online-studio': '联机检视',
  'online-narrow': '窄屏检视',
})) {
  const shot = await picture(join(after, key.startsWith('online') ? 'online' : 'scenes', key + '.jpg'))
  examples.push({ key, label, shots: [shot], now: contexts[key] })
}
const bins = raw.map((buf) => buf.toString('base64'))
const facts = await Promise.all(
  [join(before, '断流行动.html'), join(root, '随时随地搜打撤.html')].map(async (path, i) => ({
    bytes: (await stat(path)).size,
    archive: raw[i].byteLength,
    hash: hash(raw[i]),
  })),
)
const [html, css, code, license] = await Promise.all([
  read(join(dir, 'book.html')),
  read(join(dir, 'book.css')),
  build({
    entryPoints: [join(dir, 'reader.js')],
    write: false,
    bundle: true,
    minify: true,
    legalComments: 'inline',
    target: ['chrome109', 'safari16', 'firefox110'],
    format: 'iife',
    charset: 'utf8',
  }),
  read(join(root, 'node_modules/three/LICENSE')),
])
const jsonData = JSON.stringify({ items, examples, charts, facts, art, bins }).replaceAll('<', '\\u003c')
const result = html
  .replace('/*SKIN*/', () => css)
  .replace('/*LOGIC*/', () => code.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  .replace('/*DATA*/', () => jsonData)
  .replace('<!--LICENSE-->', () => '<!--\n' + license + '\n-->')
assert.ok(!result.includes('/*DATA*/'))
await writeFile(file, result)
console.log(
  'Built',
  file,
  'screens',
  art.length,
  'local frames,',
  (Buffer.byteLength(result) / 1048576).toFixed(2),
  'MiB',
)
