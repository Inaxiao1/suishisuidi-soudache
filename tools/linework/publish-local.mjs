// Collect only our own client renders. No network, no third-party media.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { root, output, media } from './chapters.mjs'

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const load = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'))
const release = await load('release.json')
const ids = release.list.map((it) => it.id)
const after = join(root, 'after')
const proof = join(root, 'proof')
const sheet = '28款实机总览.jpg'
assert.equal(release.digest[1], hash(await readFile('assets/gallery.bin')))
assert.equal(release.target, hash(await readFile('造型实机对照.html')))
assert.equal(ids.length, 28)
assert.equal(new Set(ids).size, 28)
const game = hash(await readFile('随时随地搜打撤.html'))
const clip = await load('film.json')
const audit = await load('media-check.json')
assert.deepEqual(audit.media, clip.media)
assert.equal(audit.frames.length, 36)
assert.ok(audit.correlation.length === 8 && Math.min(...audit.correlation) > 0.92)
assert.equal(clip.clips.filter((c) => c.version === 'after' && c.sha256 === game).length, 3)
for (const file of Object.values(media))
  assert.equal(hash(await readFile(join(output, file))), clip.media[file])
for (const version of ['before', 'after']) {
  const gallery = await load(version + '/gallery/observations.json')
  const first = await load(version + '/first/observations.json')
  assert.deepEqual(first.errors, [])
  assert.deepEqual(
    first.seen,
    ids.filter((n) => n < 24),
  )
  for (const n of ids) assert.ok(gallery.some((row) => row.id === n && row.current === n && row.count === 4))
}
// Render a contact sheet with uncropped frames, one row per collection.
// Each item retains its in-game framing. It is not a physical scale chart.
async function contactSheet() {
  const groups = Map.groupBy(release.list, (item) => item.label)
  assert.equal(groups.size, 7)
  const thumbs = []
  for (const [label, items] of groups) {
    assert.equal(items.length, 4)
    thumbs.push({
      label,
      images: await Promise.all(
        items.map(async (item) => ({
          title: item.code,
          source:
            'data:image/jpeg;base64,' +
            (await readFile(join(after, 'gallery', 'aligned-' + item.id + '.jpg'))).toString('base64'),
        })),
      ),
    })
  }
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 2048, height: 1920 }, offline: true })
    await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><style>
    *{box-sizing:border-box}
    body{background:#070f15;color:#ecf4f8;font-family:Arial,"PingFang SC",sans-serif;margin:0;padding:0 48px}
    header,footer{display:flex;align-items:center;gap:20px}
    header{height:145px}
    h1,b,small,span{display:block}
    h1{font-size:43px;letter-spacing:.07em;margin-right:auto}
    header span{font-size:30px;font-weight:700;letter-spacing:2px;padding-right:28px;margin-right:6px;border-right:2px solid #34525e;color:#64f2c9}
    header b{font-size:24px;color:#becbd2;font-weight:500}
    header b em{font-style:normal;font-weight:700;color:#65e6c9;font-size:29px;margin-right:12px;font-variant-numeric:tabular-nums}
    header i{background:#365461;height:11px;width:2px;margin:0 9px}
    section{display:grid;grid-template-columns:168px repeat(4,minmax(0,1fr));gap:14px;margin-bottom:14px;align-items:stretch}
    aside{padding-top:24px;border-top:1px solid #3e5d66}
    small{font-weight:700;letter-spacing:3px;color:#5ee7c7;font-size:21px;margin-bottom:14px}
    aside b{font-size:24px;letter-spacing:1px}
    article{overflow:hidden;position:relative;border:1px solid #233940;border-radius:4px;display:grid;align-content:center;background:#07131c}
    img{width:100%;display:block}
    article b{position:absolute;bottom:11px;left:19px;font-weight:600;font-size:20px;letter-spacing:.7px;color:#e0ebee;text-shadow:0 1px 2px #000}
    footer{border-top:1px solid #29404d;color:#809eae;letter-spacing:1px;font-size:21px;margin-top:26px;height:84px}
    footer b{margin-right:auto;letter-spacing:4px;font-size:19px}
    </style><header><svg viewBox="0 0 32 30" width="51" height="50" fill="#5ee7c7" aria-hidden="true"><path d="M2 2h29L23 9H8L15 15H27L12 29 5 23h6l4-4H8L1 12h8Z"/></svg>
    <span>随时随地搜打撤</span><h1>武器库造型总览</h1><b><em>24</em>主装备</b><i></i><b><em>04</em>副装备</b></header>
    <main></main><footer><b>随时随地搜打撤</b>游戏内原始材质　·　各款按预览窗口独立取景</footer></html>`)
    const result = await page.evaluate(async (groups) => {
      const append = (tag, parent, value = '') => {
        const e = document.createElement(tag)
        e.textContent = value
        parent.append(e)
        return e
      }
      groups.forEach(({ label, images }, i) => {
        const row = append('section', document.querySelector('main'))
        const tag = append('aside', row)
        append('small', tag, String(i + 1).padStart(2, '0'))
        append('b', tag, label)
        for (const item of images) {
          const cell = append('article', row)
          append('img', cell).src = item.source
          append('b', cell, item.title)
        }
      })
      await document.fonts.ready
      await Promise.all([...document.images].map((i) => i.decode()))
      return {
        height: Math.ceil(document.querySelector('footer').getBoundingClientRect().bottom),
        ok: [...document.images].filter(
          (i) => i.naturalWidth >= 1440 && i.naturalWidth === 2 * i.naturalHeight,
        ).length,
      }
    }, thumbs)
    assert.equal(result.ok, 28)
    await page.setViewportSize({ width: 2048, height: result.height })
    return await page.screenshot({ type: 'jpeg', quality: 96 })
  } finally {
    await browser.close()
  }
}
async function save(file, bytes) {
  assert.equal(bytes.readUInt16BE(), 0xffd8)
  assert.ok(bytes.length > 18000)
  const target = join(output, file),
    pending = target + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(pending, bytes)
    await rename(pending, target)
  } finally {
    await rm(pending, { force: true })
  }
  return hash(bytes)
}
await mkdir(output, { recursive: true })
const contact = await contactSheet()
await writeFile(join(root, 'sheet.jpg'), contact)
if (process.argv.includes('--preview')) {
  console.log('Sheet preview', contact.length)
} else {
  const checks = await load('proof/checked.json')
  assert.deepEqual(checks.ids, ids)
  assert.deepEqual(checks.errors, [])
  assert.equal(checks.digest, release.target)
  assert.ok(!checks.working && checks.angles)
  const files = {
    正侧对照: 'format-1680',
    斜面对照: 'oblique-1',
    剪影叠合: 'mask-1',
    俯视对照: 'top-1',
    斜面特写: 'solo-1',
    游戏武器库: 'direct-1',
    检视对照: 'inspect-1',
    实录回看: 'screening',
    窄屏: 'format-390',
    新版侧面: join(after, 'gallery', 'aligned-1'),
    局内检视: join(after, 'first', 'inspect-1'),
    第一人称: join(after, 'first', 'player-1'),
    改装台: join(after, 'first', 'bench-1'),
  }
  const exported = { [sheet]: await save(sheet, contact) }
  for (const [suffix, value] of Object.entries(files)) {
    const path = value.startsWith(root) ? value : join(proof, value)
    const name = 'AK47-' + suffix + '.jpg'
    exported[name] = await save(name, await readFile(path + '.jpg'))
  }
  await writeFile(
    join(root, 'export.json'),
    JSON.stringify(
      { game, viewer: release.target, art: release.digest, media: clip.media, exported },
      null,
      2,
    ),
  )
  console.log('Verified game, media, viewer and', Object.keys(exported).length, 'local stills')
}
