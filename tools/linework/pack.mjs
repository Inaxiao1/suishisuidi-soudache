// Local art proof. Bundle the two releases of our own renderer separately
// so changes to the material code do not get applied to the older mesh.
import { build } from 'esbuild'
import { mkdtemp, readFile, rm, writeFile, mkdir, rename } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { resolve, join } from 'node:path'
import { unpackGallery } from '../../src/galleryArchive.js'
import { library } from '../../src/armory.js'
import { silhouette } from '../prop-art/profile.js'
import { iconHash } from '../../src/galleryIcons.js'
import { media, output, chapters } from './chapters.mjs'
const quick = process.argv.includes('--working')
const root = resolve('output/online-test/linework')
const old = join(root, 'before')
const target = quick ? join(root, 'working.html') : resolve('造型实机对照.html')
const q = async (path) => readFile(resolve(path), 'utf8')
const bytes = async (path) => readFile(resolve(path))
const hash = (d) => createHash('sha256').update(d).digest('hex')
await mkdir(root, { recursive: true })
const archivePair = await Promise.all([bytes(join(old, 'gallery.bin')), bytes('assets/gallery.bin')])
const data = archivePair.map((x) => unpackGallery(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength)))
const list = []
const refs = JSON.parse(await q('tools/visual-review/references.json')).refs
const digest = archivePair.map(hash)
if (iconHash !== digest[1]) throw Error('Rebake gallery icons before packaging')
const recordings = {}
if (!quick) {
  const clips = JSON.parse(await q(join(root, 'film.json')))
  const sources = [hash(await bytes(join(old, '断流行动.html'))), hash(await bytes('随时随地搜打撤.html'))]
  for (const [i, edition] of ['before', 'after'].entries()) {
    const verified = clips.clips.filter(
      (c) => c.version === edition && c.sha256 === sources[i] && c.peakError < 26,
    )
    if (!chapters.every((p) => verified.some((c) => c.id === p.id && c.duration === p.duration)))
      throw Error('Mismatched game recording ' + edition)
  }
  for (const [id, file] of Object.entries(media)) {
    const path = join(output, file)
    if (hash(await bytes(path)) !== clips.media[file]) throw Error('Unexpected video ' + path)
    recordings[id] = './' + path
  }
}
if (digest[0] !== '2521dea2dd1cb5af4bbc2e61b988ff45808819487231b864da56de9e4d8c5630')
  throw Error('The older gallery has changed')
const capture = async (name, id) => {
  return Promise.all(
    ['before', 'after'].map(async (release) => {
      const src = join(root, release, name, String(id) + '.jpg')
      return 'data:image/jpeg;base64,' + (await bytes(src)).toString('base64')
    }),
  )
}
for (const [id] of data[1]) {
  const { title, code, subtitle, slot, label } = library[id]
  const scores = data.map((set) => {
    const item = set.get(id)
    return {
      area: silhouette(item, 1024).n,
      depth: item.depth,
      triangles: item.layers.reduce((n, m) => n + m.indices.length, 0) / 3,
    }
  })
  const ref = refs[id]?.mw
  const link = ref?.link?.startsWith('https://www.gamesatlas.com/cod-modern-warfare/') ? ref.link : null
  const screens = {}
  if (!quick) {
    for (const scene of [
      'aligned',
      'neutral',
      'prism',
      ...(slot === 'primary' ? ['inspect', 'player', 'bench'] : []),
    ]) {
      const folder = ['inspect', 'player', 'bench'].includes(scene) ? 'first' : 'gallery'
      screens[scene] = await capture(folder, scene + '-' + id)
    }
  }
  list.push({ id, title, code, subtitle, label, scores, screens, link, matching: ref?.name === code })
}
if (list.length !== 28) throw Error('Expected all collection studies')
const temp = await mkdtemp(join(root, 'renderer-'))
let script
try {
  execFileSync('tar', ['-xzf', join(old, 'sources.tgz'), '-C', temp, 'src'])
  const result = await build({
    entryPoints: ['tools/linework/viewer.js'],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2021',
    write: false,
    alias: { 'previous-art': join(temp, 'src') },
  })
  script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
} finally {
  await rm(temp, { recursive: true, force: true })
}
const css = await q('tools/linework/stage.css')
const page = await q('tools/linework/stage.html')
const payload = JSON.stringify({
  list,
  quick,
  recordings,
  starts: chapters.map((_, i) => chapters.slice(0, i).reduce((s, c) => s + c.duration, 0) / 1000),
  digest,
  archives: archivePair.map((b) => b.toString('base64')),
}).replace(/</g, '\\u003c')
const buffer = Buffer.from(
  page
    .replace('/*STYLE*/', () => css)
    .replace('/*PAYLOAD*/', () => payload)
    .replace('/*SCRIPT*/', () => script),
)
const pending = target + '.' + randomUUID() + '.tmp'
try {
  await writeFile(pending, buffer)
  await rename(pending, target)
} finally {
  await rm(pending, { force: true })
}
console.log(quick ? 'Working' : 'Ready', list.length, 'pictures', buffer.length, 'bytes', hash(buffer))
if (!quick)
  await writeFile(
    join(root, 'release.json'),
    JSON.stringify({ target: hash(buffer), digest, list: list.map(({ screens, ...item }) => item) }, null, 2),
  )
