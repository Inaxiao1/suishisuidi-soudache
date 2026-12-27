import { build } from 'esbuild'
import { readFile, writeFile, readdir, mkdir, copyFile, cp, rm, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync, brotliDecompressSync } from 'node:zlib'
import { join } from 'node:path'
import { currentMap } from '../src/content/maps/index.js'
import { packAssets } from './pack-assets.mjs'

// Staged releases are checked against the running version before switching.
const stage = process.argv.find((arg) => arg.startsWith('--stage='))?.slice(8)
if (stage !== undefined && !/^[a-z0-9][a-z0-9_-]*$/.test(stage)) throw Error('暂存目录名无效')
const out = stage ? join('output/online-test', stage, 'output/online') : 'output/online'
const endpoint = process.argv.find((a) => a.startsWith('--toy-origin='))?.slice(13)
  ?? process.env.SPILLWAY_TOY_API ?? 'https://xy.lwjoffer.com/anytime-zhou'
const gateway = new URL(endpoint)
if (gateway.origin + (gateway.pathname === '/' ? '' : gateway.pathname) !== endpoint ||
    !/^\/(?:[a-z0-9_-]+)?$/.test(gateway.pathname) ||
    (!endpoint.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(endpoint)))
  throw Error('请提供游戏服务器 HTTPS 来源')
const pub = join(out, 'public')
await mkdir(pub, { recursive: true })
const { assets, sizes, transfer, stored } = await packAssets(join(pub, 'assets'))
const browser = await build({
  entryPoints: ['src/game.js'],
  bundle: true,
  format: 'esm',
  banner: {
    js:
      'if(document.getElementById("toy-runtime"))globalThis.spillwayServer=' + JSON.stringify(endpoint) +
      ';globalThis.spillwayAssets=' +
      JSON.stringify(assets) +
      ';globalThis.spillwayAssetSizes=' +
      JSON.stringify(sizes) +
      ';globalThis.spillwayTransferSizes=' +
      JSON.stringify(transfer) +
      ';',
  },
  minify: true,
  charset: 'utf8',
  legalComments: 'inline',
  target: ['chrome100', 'safari15.4', 'firefox112'],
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
const css = (await Promise.all(styles.map((path) => readFile(path, 'utf8'))))
  .join('\n')
  .replace(/\/assets\/([a-zA-Z0-9_.-]+)/g, (url, name) => assets[name] || url)
// Hash the final relative assets and endpoint so cached clients cannot drift.
const relative = (s) => s.replaceAll('/assets/', './assets/')
const js = await fileOf(relative(browser.outputFiles[0].text), 'js')
const sheet = await fileOf(relative(css), 'css')
const bootGuard = (await readFile('tools/boot-guard.js', 'utf8')).replace('__BEHAVIOR_API__', endpoint + '/api/behavior')
const html = template
  .replace('<head>', '<head><style>html,body{background:#10171a;color:#eee}</style>')
  .replace('<script type="module"', '<script>' + bootGuard + '</script><script type="module"')
  .replace(/<link rel="stylesheet".*?>\n/g, '')
  .replace(/<script type="importmap">.*?<\/script>/s, '<link rel="stylesheet" href="./' + sheet + '">')
  .replace('src="src/game.js"', 'src="./' + js + '"')
  .replace('<script type="module"',
    '<meta id="toy-runtime" name="application-name" content="随时随地搜打撤">\n' +
    '<script src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js" async id="toy-sdk"></script>\n<script type="module"')
  .replace('正在装载水电站', '正在接入行动大厅')
await mkdir(join(out, 'maps'), { recursive: true })
const geometry = currentMap.id + '.v' + currentMap.version + '.json.gz'
await copyFile(join('server/maps', geometry), join(out, 'maps', geometry))
for (const [entry, target] of [
  ['tools/online-host.mjs', 'app.mjs'],
  ['tools/match-worker.mjs', 'worker.mjs'],
])
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: join(out, target),
    target: 'node24',
    charset: 'utf8',
    banner: {
      js: "import { createRequire as __nodeRequire } from 'node:module';const require=__nodeRequire(import.meta.url);",
    },
    external: ['bufferutil', 'utf-8-validate'],
  })
// A separate CLI keeps all local operator commands out of the HTTP surface.
for (const tool of ['market', 'assets'])
  await build({
    entryPoints: ['tools/' + tool + '-admin.mjs'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: join(out, tool + '.mjs'),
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
await copyFile('docs/玩家资产升级与恢复.md', join(out, '玩家资产升级与恢复.md'))
const launcher = '启动随时随地搜打撤.command'
await copyFile(launcher, join(out, launcher))
await copyFile('docs/启动说明.txt', join(out, '使用说明.txt'))
await writeFile(join(pub, 'index.html'), html)
for (const f of await readdir(pub)) {
  if (/^game-[a-f0-9]+\.(css|js)(\.gz)?$/.test(f) && ![js, sheet].includes(f.replace(/\.gz$/, '')))
    await rm(join(pub, f))
}
// List only the files produced by this build. Local rooms and profiles stay out of the manifest.
const files = [
  'app.mjs',
  'worker.mjs',
  'market.mjs',
  'assets.mjs',
  launcher,
  '使用说明.txt',
  '交易行架构.md',
  '玩家资产升级与恢复.md',
  ...notices,
  'maps/' + geometry,
  'public/index.html',
  ...[js, sheet].flatMap((name) => ['public/' + name, 'public/' + name + '.gz']),
  ...Array.from(stored.keys(), (file) => 'public/assets/' + file),
]
const sums = []
for (const file of files.sort()) {
  const digest = createHash('sha256')
    .update(await readFile(join(out, file)))
    .digest('hex')
  if (file.startsWith('public/assets/') && digest !== stored.get(file.slice('public/assets/'.length)))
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
console.log('已构建联机服务和地图资源', out, js, sheet, files.length + ' 个文件')

// The static Toy host does not implement our Brotli URL rewriting. Export
// logical files and relative URLs from the same bundle as the game server.
{
  const target = join(out, '..', 'toy')
  const tmp = target + '.' + process.pid
  await mkdir(join(tmp, 'assets'), { recursive: true })
  for (const name of stored.keys()) {
    const bytes = await readFile(join(pub, 'assets', name))
    const logical = name.replace(/\.[a-f0-9]{16}\.\d+\.br$/, '')
    await writeFile(join(tmp, 'assets', logical), logical === name ? bytes : brotliDecompressSync(bytes))
  }
  for (const name of [js, sheet, 'index.html']) await copyFile(join(pub, name), join(tmp, name))
  await cp(join(out, 'licenses'), join(tmp, 'licenses'), { recursive: true })
  await rm(target, { recursive: true, force: true })
  await rename(tmp, target)
  console.log('Toy 客户端', target)
}
