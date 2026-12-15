import { build } from 'esbuild'
import { gameName } from '../src/branding.js'
import { readFile, writeFile, readdir, mkdir, copyFile, cp, rm, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { currentMap } from '../src/content/maps/index.js'

const out = 'output/online'
const pub = join(out, 'public')
await mkdir(pub, { recursive: true })
const assets = {},
  sizes = {},
  assetHashes = {}
for (const file of (await readdir('assets')).sort()) {
  if (!/^[a-zA-Z0-9_-]+\.(jpg|glb|hdr|bin|png)$/.test(file) || ['hangar.png', 'falcon.png'].includes(file))
    continue
  const raw = await readFile(join('assets', file))
  sizes[file] = raw.length
  assetHashes[file] = createHash('sha256').update(raw).digest('hex')
  assets[file] = '/assets/' + file + '?v=' + assetHashes[file].slice(0, 16)
}
const browser = await build({
  entryPoints: ['src/online/main.js'],
  bundle: true,
  format: 'esm',
  banner: {
    js:
      'globalThis.spillwayAssets=' +
      JSON.stringify(assets) +
      ';globalThis.spillwayAssetSizes=' +
      JSON.stringify(sizes) +
      ';',
  },
  minify: true,
  charset: 'utf8',
  legalComments: 'inline',
  target: ['chrome113', 'safari17', 'firefox120'],
  write: false,
})
async function fileOf(text, ext) {
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 16)
  const name = 'game-' + hash + '.' + ext
  await writeFile(join(pub, name), text)
  await writeFile(join(pub, name + '.gz'), gzipSync(text, { level: 9 }))
  return name
}
const template = await readFile('index.html', 'utf8')
const styles = [...template.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((a) => a[1])
styles.push('src/online/lobby.css', 'src/online/market.css')
const css = (await Promise.all(styles.map((path) => readFile(path, 'utf8'))))
  .join('\n')
  .replace(/\/assets\/([a-zA-Z0-9_.-]+)/g, (url, name) => assets[name] || url)
const js = await fileOf(browser.outputFiles[0].contents, 'js')
const sheet = await fileOf(css, 'css')
const html = template
  .replace(/<link rel="stylesheet".*?>\n/g, '')
  .replace(/<script type="importmap">.*?<\/script>/s, '<link rel="stylesheet" href="/' + sheet + '">')
  .replace('src="src/game.js"', 'src="/' + js + '"')
  .replace('<title>' + gameName + '</title>', '<title>' + gameName + ' · 多人在线</title>')
  .replace('正在装载水电站', '正在接入多人行动')
await mkdir(join(pub, 'assets'), { recursive: true })
for (const file of Object.keys(assets)) {
  await copyFile(join('assets', file), join(pub, 'assets', file))
}
await mkdir(join(out, 'maps'), { recursive: true })
const geometry = currentMap.id + '.v' + currentMap.version + '.json.gz'
await copyFile(join('server/maps', geometry), join(out, 'maps', geometry))
await build({
  entryPoints: ['tools/online-host.mjs'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: join(out, 'app.mjs'),
  target: 'node24',
  charset: 'utf8',
  banner: {
    js: "import { createRequire as __nodeRequire } from 'node:module';const require=__nodeRequire(import.meta.url);",
  },
  external: ['bufferutil', 'utf-8-validate'],
})
// A separate CLI keeps all local operator commands out of the HTTP surface.
await build({
  entryPoints: ['tools/market-admin.mjs'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: join(out, 'market.mjs'),
  target: 'node24',
  charset: 'utf8',
})
const notices = ['licenses/CREDITS.md']
await mkdir(join(out, 'licenses'), { recursive: true })
for (const name of ['ws', 'three', 'three-mesh-bvh', 'meshoptimizer']) {
  const base = 'node_modules/' + name
  const license = (await readdir(base)).find((n) => /^license(\.|$)/i.test(n))
  if (license) {
    const notice = 'licenses/' + name + '.txt'
    await cp(join(base, license), join(out, notice))
    notices.push(notice)
  }
}
await copyFile('CREDITS.md', join(out, 'licenses', 'CREDITS.md'))
await copyFile('docs/交易行架构.md', join(out, '交易行架构.md'))
await copyFile('docs/联机版启动说明.txt', join(out, '使用说明.txt'))
await writeFile(join(pub, 'index.html'), html)
for (const f of await readdir(pub)) {
  if (/^game-[a-f0-9]+\.(css|js)(\.gz)?$/.test(f) && ![js, sheet].includes(f.replace(/\.gz$/, '')))
    await rm(join(pub, f))
}
// List only the files produced by this build. Local rooms and profiles stay out of the manifest.
const files = [
  'app.mjs',
  'market.mjs',
  '使用说明.txt',
  '交易行架构.md',
  ...notices,
  'maps/' + geometry,
  'public/index.html',
  ...[js, sheet].flatMap((name) => ['public/' + name, 'public/' + name + '.gz']),
  ...Object.keys(assets).map((file) => 'public/assets/' + file),
]
const sums = []
for (const file of files.sort()) {
  const digest = createHash('sha256').update(await readFile(join(out, file))).digest('hex')
  if (file.startsWith('public/assets/') && digest !== assetHashes[file.slice('public/assets/'.length)])
    throw Error('构建期间素材发生变化，请重新打包 ' + file)
  sums.push(digest + '  ' + file)
}
const manifest = join(out, 'SHA256SUMS')
const pending = manifest + '.' + process.pid + '.tmp'
try {
  await writeFile(pending, sums.join('\n') + '\n')
  await rename(pending, manifest)
} finally {
  await rm(pending, { force: true })
}
console.log('已构建多人服务器、网页客户端和地图资源', out, js, sheet, files.length + ' 个文件')
