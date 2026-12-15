// Verify source identity, playback, image alignment and the game's own mix.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chapters, media, output, root } from './chapters.mjs'
const text = (f) => readFileSync(f, 'utf8')
const digest = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const report = JSON.parse(text(join(root, 'film.json')))
const evidence = { media: report.media, frames: [], correlation: [] }
for (const edition of ['before', 'after']) {
  const sha = digest(edition === 'after' ? '随时随地搜打撤.html' : join(root, edition, '断流行动.html'))
  assert.equal(
    report.clips.filter((c) => c.version === edition && c.sha256 === sha && c.peakError < 26).length,
    chapters.length,
  )
}
const samples = (path) => {
  const wav = readFileSync(path),
    start = wav.indexOf('data') + 8
  assert.equal(wav.readUInt32LE(24), 44100)
  return new Int16Array(wav.buffer, wav.byteOffset + start, (wav.length - start) / 2)
}
const a = samples(join(root, 'after.wav'))
const browser = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files'] })
try {
  const p = await browser.newPage({ offline: true })
  p.setDefaultTimeout(12000)
  for (const [mode, name] of Object.entries(media)) {
    const path = resolve(output, name)
    assert.equal(digest(path), report.media[name])
    const decoded = join(root, 'decoded-' + mode + '.wav')
    rmSync(decoded, { force: true })
    try {
      execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', path, decoded])
      const b = samples(decoded)
      for (const centre of [10.27, 12.69, 15.98, 17.2]) {
        let x = 0,
          y = 0,
          xy = 0
        for (let i = Math.round((centre - 0.105) * 88200); i < Math.round((centre + 0.129) * 88200); i++) {
          x += a[i] ** 2
          y += b[i] ** 2
          xy += a[i] * b[i]
        }
        const r = xy / Math.sqrt(x * y)
        assert.ok(r > 0.92, mode + ' audio ' + r + ' at ' + centre)
        evidence.correlation.push(r)
      }
    } finally {
      rmSync(decoded, { force: true })
    }
    await p.goto(pathToFileURL(path).href)
    const v = p.locator('video')
    await v.evaluate((m) => {
      m.pause()
      m.preload = 'auto'
    })
    await p.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
    const [w, h, d] = await v.evaluate((m) => [m.videoWidth, m.videoHeight, m.duration])
    assert.equal(w, mode === 'pair' ? 2560 : 1600)
    assert.equal(h, 900)
    assert.ok(Math.abs(d - chapters.reduce((s, c) => s + c.duration, 0) * 0.001) < 0.03)
    let start = 0
    for (const cut of chapters) {
      for (const frame of {
        turn: [23, 110, 208, 334, 474],
        inspect: [72, 145, 226, 277],
        return: [46, 95, 133],
      }[cut.id]) {
        const t = frame / 60
        await v.evaluate(
          (video, to) =>
            new Promise((resolve, reject) => {
              video.onseeked = () => resolve()
              video.onerror = () => reject(Error('decode'))
              video.currentTime = to
            }),
          start + (frame + 0.13) / 60,
        )
        for (const version of mode === 'pair' ? ['before', 'after'] : ['after']) {
          const folder = join(root, version, 'capture', cut.id)
          const nearest = text(join(folder, 'frames.csv'))
            .trim()
            .split('\n')
            .map((r) => r.split(','))
            .sort((a, b) => Math.abs(a[1] - t * 1e3) - Math.abs(b[1] - t * 1e3))[0]
          const url = 'data:image/jpeg;base64,' + readFileSync(join(folder, nearest[0])).toString('base64')
          const error = await v.evaluate(
            async (video, { url, mode, version }) => {
              const img = new Image()
              img.src = url
              await img.decode()
              const c = document.createElement('canvas')
              c.width = 288
              c.height = 162
              const g = c.getContext('2d', { willReadFrequently: true })
              const sample = (img, x, y, w, h) => {
                g.imageSmoothingQuality = 'high'
                g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height)
                return g.getImageData(0, 0, c.width, c.height).data
              }
              const one = sample(img, 0, 0, 1600, 900)
              const two =
                mode === 'pair'
                  ? sample(video, version === 'before' ? 24 : 1288, 125, 1248, 702)
                  : sample(video, 0, 0, 1600, 900)
              let d = 0
              for (let i = 0; i < one.length; i++) if (i % 4 !== 3) d += Math.abs(one[i] - two[i])
              return d / (c.width * c.height * 3)
            },
            { url, mode, version },
          )
          assert.ok(error < 12, JSON.stringify({ error, mode, version, t }))
          evidence.frames.push({ mode, version, time: t + start, error })
        }
      }
      start += cut.duration / 1e3
    }
    console.log('Verified', mode, d, w, h)
  }
  writeFileSync(join(root, 'media-check.json'), JSON.stringify(evidence, null, 2))
  console.log(
    'Decoded frames',
    evidence.frames.length,
    'worst mean error',
    Math.max(...evidence.frames.map((v) => v.error)),
    'minimum audio correlation',
    Math.min(...evidence.correlation),
  )
} finally {
  await browser.close()
}
