// Build a local review from the actual old and new game recordings.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import * as gestures from './chapters.mjs'
const { chapters, media, output, root } = process.env.LINEWORK
  ? await import('../linework/chapters.mjs')
  : gestures

const base = resolve(root || 'output/online-test/gesture-review')
const deliver = resolve(output)
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const file = (ver, name) => join(base, ver, 'capture', name)
const run = (bin, args) => execFileSync(bin, args, { stdio: 'inherit' })
mkdirSync(deliver, { recursive: true })
writeFileSync(join(base, 'timeline.json'), JSON.stringify(chapters, null, 2))
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 2560, height: 900 } })
  for (const [i, part] of chapters.entries()) {
    await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;background:#10161c;color:#f2f7f7;font-family:"PingFang SC",sans-serif}
    header{height:125px;padding:0 30px;display:flex;align-items:center;gap:30px;background:linear-gradient(112deg,#18242d,#10161c 60%)}
    .stamp{color:#88e8ca;font:600 34px/1.2 Menlo,monospace;letter-spacing:1px;padding-right:24px;border-right:1px solid #3b4b50}
    h1{margin:0;font-size:43px;letter-spacing:2px} p{font-size:29px;color:#ccdbdf}
    .brand{margin-left:auto;font-size:25px;letter-spacing:4px;color:#94aab7}
    footer{position:absolute;bottom:0;width:100%;display:grid;grid-template-columns:1fr 1fr;height:73px;background:#10161c}
    b{display:flex;align-items:center;gap:16px;padding:0 31px;color:#cbdae2;font-size:29px;letter-spacing:1.5px}
    i{width:8px;height:29px;background:currentColor;display:block} b:last-child{color:#87efce}
    span{font-size:23px;margin-left:auto;color:#b8c8cf;font-weight:400;letter-spacing:1px}
    </style><body><header><div class="stamp">0${i + 1} / ${String(chapters.length).padStart(2, '0')}</div><h1>${part.label}</h1><p>${part.hint}</p><div class="brand">随时随地搜打撤　/　${root ? '造型复核' : '训练场'}</div></header>
    <footer><b><i></i>调整前<span>同一按键时刻对齐</span></b><b><i></i>本次调整<span>新版实机原声　·　60 FPS</span></b></footer></body></html>`)
    await page.screenshot({ path: join(base, 'plate-' + part.id + '.png') })
  }
} finally {
  await browser.close()
}
if (process.argv.includes('--plates')) process.exit(0)
const report = { clips: [], media: {} }
for (const version of ['before', 'after']) {
  const expected = digest(version === 'after' ? '随时随地搜打撤.html' : join(base, 'before', '断流行动.html'))
  const parts = [],
    header = Buffer.alloc(44)
  let hz = 0
  for (const part of chapters) {
    const source = file(version, part.id)
    const log = JSON.parse(readFileSync(join(source, 'clip.json')))
    assert.equal(log.sha256, expected)
    assert.equal(log.duration, part.duration)
    assert.equal(log.lead, 550)
    const times = readFileSync(join(source, 'frames.csv'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => +line.split(',')[1])
    const errors = Array.from({ length: part.duration * 0.06 }, (_, i) =>
      Math.min(...times.map((t) => Math.abs(t - (i * 1000) / 60))),
    )
    const peakError = Math.max(...errors)
    assert.ok(peakError < 26, version + '/' + part.id + ' frame gap ' + peakError)
    report.clips.push({ version, ...log, peakError })
    const input = readFileSync(join(source, 'capture.wav'))
    assert.equal(input.readUint16LE(22), 2)
    assert.equal(input.readUint16LE(34), 16)
    if (!hz) {
      hz = input.readUint32LE(24)
      input.copy(header, 0, 0, 44)
    }
    assert.equal(hz, input.readUint32LE(24))
    const length = (hz * part.duration) / 1000
    const pcm = input.subarray(44, 44 + length * 4)
    assert.equal(pcm.length, length * 4)
    // Only taper the ends of the room tone, never change the relative action levels.
    const fade = Math.round(hz * 0.024)
    for (let i = 0; i < fade; i++)
      for (const j of [i, length - i - 1])
        for (const off of [j * 4, j * 4 + 2]) {
          pcm.writeInt16LE(Math.round((pcm.readInt16LE(off) * i) / fade), off)
        }
    parts.push(pcm)
  }
  const audio = Buffer.concat(parts)
  header.writeUInt32LE(36 + audio.length, 4)
  header.writeUInt32LE(audio.length, 40)
  const wav = join(base, version + '.wav'),
    m4a = join(base, version + '.m4a')
  writeFileSync(wav, Buffer.concat([header, audio]))
  rmSync(m4a, { force: true })
  run('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '192000', wav, m4a])
}
for (const [mode, title] of Object.entries(media)) {
  const temp = join(base, randomUUID() + '.mp4'),
    mux = join(base, randomUUID() + '.mp4')
  try {
    run('swift', [join(import.meta.dirname, 'encode.swift'), base, temp, mode])
    run('swift', [
      join(import.meta.dirname, 'mix.swift'),
      temp,
      join(base, (mode === 'pair' ? 'after' : mode) + '.m4a'),
      mux,
    ])
    report.media[title] = digest(mux)
    renameSync(mux, join(deliver, title))
  } finally {
    rmSync(temp, { force: true })
    rmSync(mux, { force: true })
  }
}
writeFileSync(join(base, 'film.json'), JSON.stringify(report, null, 2))
