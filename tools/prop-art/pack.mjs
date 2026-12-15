// Build a local, private review copy from named deliverables only. No game
// data directory, server configuration, user profile or invitation files.
import { Zip, ZipDeflate, ZipPassThrough } from 'three/addons/libs/fflate.module.js'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, openSync, writeSync, closeSync } from 'node:fs'
import { copyFile, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
const root = resolve(import.meta.dirname, '../..')
const qa = join(root, 'output/online-test/art-refresh/current/qa')
const name = '随时随地搜打撤-武器库本地评审'
const target = join(root, name + '.zip')
const temp = join(qa, randomUUID() + '.zip')
const media = '实机截图/美术升级/'
const book = '武器库美术升级对照.html'
const data = async (filename) => JSON.parse(await readFile(join(qa, filename), 'utf8'))
const [review, refs, checked] = await Promise.all(['review.json', 'links.json', 'media/log.json'].map(data))
assert.equal(review.items.length, 28)
assert.equal(
  review.errors.length +
    review.network.length +
    refs.errors.length +
    checked.remote.length +
    checked.failures.length,
  0,
)
assert.equal(refs.report.length, 32)
assert.ok(refs.report.every((r) => r.complete))
assert.deepEqual(
  checked.checked,
  refs.report.map((r) => r.name + '.jpg'),
)
assert.equal(checked.film.length, 5)
assert.equal(checked.motion.length, 24)
const paired = await data('paired.json')
assert.equal(paired.clips.length, 48)
await copyFile(join(qa, 'media/paired-7.jpg'), join(root, media, '09-动作对照.jpg'))
const list = [
  '随时随地搜打撤.html',
  book,
  '装备外观图鉴.html',
  '三款游戏武器美术对照.html',
  media + '武器库与检视实录.mp4',
  media + '24件检视动作对照.mp4',
  ...checked.checked.map((n) => media + '三作对照/' + n),
]
for (const [dir, pattern, count] of [
  ['', /^0[0-9]-.+\.jpg$/, 10],
  ['分组实拍/', /^(展台-0[1-7]-|检视-0[1-6]-|三作同名-[上下]).*\.jpg$/, 15],
]) {
  const pics = (await readdir(join(root, media + dir))).filter((f) => pattern.test(f)).sort()
  assert.equal(pics.length, count)
  for (const item of pics) list.push(media + dir + item)
}
const help = `随时随地搜打撤    /    武器库内部评审

请先完整解压。建议使用开启硬件加速的桌面 Chrome。

1   查看结果
    打开「武器库美术升级对照.html」。左边选条目，顶部切换对照方式。
    在「三作对照」点「离线截图」可直接翻看 28 页。场景回看还有 4 页。
    在「实机前后」点「检视动作」，左右两边同步播放。方向键可逐帧查看。
    点顶部播放图标观看实机录像。可直接跳到双款对照、改装台或第一人称检视。
    第三方公开图像默认关闭，需要时点「载入外部预览」。

2   进入游戏
    打开「随时随地搜打撤.html」或点击对照页右上方的「打开游戏」。
    武器库按 F 翻面，C 对照，V 全屏，R 复位。
    改装台按 V 进入全屏检视，Shift 拖动平移，Esc 回到草稿。
    进入试用场后按 I 查看第一人称动画。
    这里是离线版。存档由本机浏览器保存，目录或浏览器变化可能影响读取。

3   检查其他外观
    「装备外观图鉴.html」包含 36 款共 72 张实机图。
    新版重绘 28 件主副装备。特殊和近战两类沿用旧造型。
    「三款游戏武器美术对照.html」保留上次评审的历史版本。

请保留「实机截图」目录的文件名和相对位置。第三方游戏图片仅用于内部美术比较。
未随包附带服务器、邀请码或个人存档。素材说明和图源记录在「资料」目录。`
const mapping = new Map([
  ['tools/visual-review/references.json', '参考图记录.json'],
  ['tools/meshoptimizer.LICENSE.txt', 'meshoptimizer.LICENSE.txt'],
  ['tools/gallery-sources.json', '历史外观来源.json'],
])
const credits = (await readFile(join(root, 'CREDITS.md'), 'utf8')).replace(
  /\[([^\]]+)\]\(\.\/([^)]+)\)/g,
  (_, text, path) => {
    if (path === book) return '[' + text + '](../' + book + ')'
    if (mapping.has(path)) return '[' + text + '](./' + mapping.get(path) + ')'
    return text + '（项目中的 ' + path + '）'
  },
)
const hashes = []
let ended = false
const fd = openSync(temp, 'wx')
const zip = new Zip((err, chunk, last) => {
  if (err) throw err
  let offset = 0
  while (offset < chunk.length) offset += writeSync(fd, chunk, offset, chunk.length - offset)
  if (last) ended = true
})
async function add(file, source, body) {
  assert.ok(!file.split('/').some((f) => !f || f === '..' || f === '.' || f.includes('\\')))
  const hash = createHash('sha256')
  const filename = name + '/' + file
  const fileEntry = /\.(jpg|mp4)$/i.test(file)
    ? new ZipPassThrough(filename)
    : new ZipDeflate(filename, { level: 4 })
  zip.add(fileEntry)
  const stream =
    body == null ? createReadStream(join(root, source), { highWaterMark: 1024 * 256 }) : [Buffer.from(body)]
  for await (const buf of stream) {
    hash.update(buf)
    fileEntry.push(buf, false)
  }
  fileEntry.push(new Uint8Array(), true)
  const digest = hash.digest('hex')
  if (file === book) assert.equal(digest, review.file, 'Run gallery:review first')
  if (file === media + '24件检视动作对照.mp4') assert.equal(digest, paired.file, 'Motion file has changed')
  hashes.push(digest + '  ' + file)
}
try {
  try {
    await add('先读我.txt', null, help + '\n')
    for (const file of list) await add(file, file)
    for (const [file, to] of mapping) await add('资料/' + to, file)
    await add('资料/素材与许可.md', null, credits)
    await add('校验值.sha256', null, hashes.join('\n') + '\n')
    zip.end()
    assert.ok(ended)
  } finally {
    closeSync(fd)
  }
  await rename(temp, target)
  console.log(
    'Private review',
    hashes.length,
    'entries',
    ((await stat(target)).size / 1048576).toFixed(2),
    'MiB',
  )
} finally {
  await rm(temp, { force: true })
}
