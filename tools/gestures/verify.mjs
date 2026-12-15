// Check the local review with network access disabled. Verify decoded video
// against the captured frames, rather than checking just the file size.
import { chromium } from 'playwright-core'
import { chapters, media, output } from './chapters.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const base = resolve('output/online-test/gesture-review'),
  dir = join(base, 'qa')
mkdirSync(dir, { recursive: true })
const report = JSON.parse(readFileSync(join(base, 'film.json')))
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const evidence = { audio: [], frames: [] }
function samples(path) {
  const raw = readFileSync(path),
    start = raw.indexOf('data') + 8
  assert.equal(raw.readUInt32LE(24), 44100)
  return new Int16Array(raw.buffer, raw.byteOffset + start, (raw.length - start) / 2)
}
for (const [name, file] of Object.entries(media)) {
  const path = resolve(output, file)
  assert.equal(digest(path), report.media[file])
  const decoded = join(dir, 'compare-' + name + '.wav')
  rmSync(decoded, { force: true })
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', path, decoded])
  const a = samples(join(base, (name === 'before' ? 'before' : 'after') + '.wav')),
    b = samples(decoded)
  for (const t of [7.58, 10.99, 14.59]) {
    let x = 0,
      y = 0,
      xy = 0
    for (let j = Math.round((t - 0.1) * 44100) * 2; j < Math.round((t + 0.07) * 44100) * 2; j++) {
      x += a[j] ** 2
      y += b[j] ** 2
      xy += a[j] * b[j]
    }
    const r = xy / Math.sqrt(x * y)
    assert.ok(r > 0.92, name + ' audio ' + r)
    evidence.audio.push({ name, t, r })
  }
  rmSync(decoded)
}
for (const version of ['before', 'after']) {
  const hash = digest(version === 'before' ? join(base, 'before', '断流行动.html') : '随时随地搜打撤.html')
  assert.equal(report.clips.filter((r) => r.version === version && r.sha256 === hash).length, 4)
}
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--allow-file-access-from-files'],
})
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 120))
  })
  page.setDefaultTimeout(6500)
  const shot = (name) => page.screenshot({ path: join(dir, name + '.jpg'), quality: 91 })
  const tap = (s) => page.locator(s).click()
  const ready = (mode) =>
    page.waitForFunction((m) => {
      const v = document.querySelector('#film')
      return v.dataset.mode === m && v.readyState >= 2 && !v.seeking && Math.abs(v.duration - 18.2) < 0.025
    }, mode)
  const time = () => page.locator('#film').evaluate((v) => v.currentTime)
  const reach = (t) =>
    page.waitForFunction((t) => {
      const v = document.querySelector('#film')
      return v.paused && !v.seeking && Math.abs(v.currentTime - t) < 0.008
    }, t)
  await page.goto(pathToFileURL(resolve('动作手感对照.html')).href)
  await ready('pair')
  await shot('review-wide')
  await tap('#play')
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.48)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('video').paused)
  let start = 0
  for (const [index, cut] of chapters.entries()) {
    const t = start + Math.round((0.55 + cut.mark + 0.025) * 60) / 60
    await tap('[data-index="' + index + '"]')
    await page.waitForFunction((t) => document.querySelector('video').currentTime > t + 0.08, start)
    await tap('#jump')
    await reach(t)
    for (const mode of ['pair', 'after', 'before']) {
      await tap('button[data-mode="' + mode + '"]')
      await ready(mode)
      await reach(t)
      const [w, h] = await page.locator('#film').evaluate((v) => [v.videoWidth, v.videoHeight])
      assert.equal(h, 900)
      assert.equal(w, mode === 'pair' ? 2560 : 1600)
      if (index === 1) await shot('focus-' + mode)
      for (const side of mode === 'pair' ? ['before', 'after'] : [mode]) {
        const folder = join(base, side, 'capture', cut.id)
        const times = readFileSync(join(folder, 'frames.csv'), 'utf8')
          .trim()
          .split('\n')
          .map((row) => row.split(','))
        const ms = (t - start) * 1000
        const file = times.reduce((a, b) => (Math.abs(b[1] - ms) < Math.abs(a[1] - ms) ? b : a))[0]
        const source = pathToFileURL(join(folder, file)).href
        const error = await page.evaluate(
          async ({ mode, side, source }) => {
            const v = document.querySelector('#film'),
              img = new Image()
            img.src = source
            await img.decode()
            const canvas = document.createElement('canvas')
            canvas.width = 216
            canvas.height = 122
            const ctx = canvas.getContext('2d', { willReadFrequently: true })
            function stamp(pic, x, y, w, h) {
              ctx.imageSmoothingQuality = 'high'
              ctx.drawImage(pic, x, y, w, h, 0, 0, 216, 122)
              return ctx.getImageData(0, 0, 216, 122).data
            }
            const a = stamp(img, 0, 0, 1600, 900)
            const b =
              mode === 'pair'
                ? stamp(v, side === 'before' ? 24 : 1288, 125, 1248, 702)
                : stamp(v, 0, 0, 1600, 900)
            let diff = 0
            for (let i = 0; i < a.length; i++) if (i % 4 !== 3) diff += Math.abs(a[i] - b[i])
            return diff / (216 * 122 * 3)
          },
          { mode, side, source },
        )
        assert.ok(error < 12, JSON.stringify({ mode, side, t, error }))
        evidence.frames.push({ mode, side, t, error })
      }
    }
    await tap('button[data-mode=pair]')
    await ready('pair')
    await tap('#next')
    await reach(t + 1 / 60)
    await page.keyboard.press('ArrowLeft')
    await reach(t)
    await tap('#prev')
    await reach(t - 1 / 60)
    start += cut.duration / 1000
  }
  await page.locator('#speed').selectOption('.5')
  await tap('#repeat')
  await tap('#sound')
  await page.locator('#scrub').fill('340')
  await tap('#play')
  await page.waitForFunction(() => {
    const v = document.querySelector('#film')
    return v.currentTime < 13.5 && v.currentTime >= 12.4 && !v.paused && v.playbackRate === 0.5 && v.muted
  })
  await tap('#play')
  await tap('#repeat')
  await tap('#sound')
  await page.keyboard.press('2')
  await page.waitForFunction(
    () =>
      document.querySelector('video').currentTime >= 5.85 &&
      document.querySelector('video').currentTime < 6.7,
  )
  await tap('#jump')
  for (const width of [1280, 820, 390, 360]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 720 })
    await page.waitForTimeout(150)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    if (width <= 390) {
      assert.ok(await page.locator('#oldView').isVisible())
      assert.ok(await page.locator('#newView').isVisible())
      const [up, low] = await page.evaluate(() => {
        return ['oldView', 'newView'].map((id) => {
          const ctx = document.getElementById(id).getContext('2d')
          const p = ctx.getImageData(0, 0, 960, 540).data
          let sum = 0
          for (let k = 0; k < p.length; k += 800) sum += p[k]
          return sum
        })
      })
      assert.ok(up > 10000 && low > 10000 && low !== up)
    }
    if (width === 390 || width === 1280) await shot('review-' + width)
  }
  assert.deepEqual(errors, [])
  console.log(
    'Verified camera selections',
    evidence.frames.length,
    'max colour error',
    Math.max(...evidence.frames.map((r) => r.error)).toFixed(2),
  )
  console.log(
    'Audio checks',
    evidence.audio.length,
    'min zero-lag correlation',
    Math.min(...evidence.audio.map((r) => r.r)).toFixed(3),
  )
  console.log(
    'Review chapter selection, previous/next, sound, repeat, slow motion and widths passed at',
    await time(),
  )
  writeFileSync(join(dir, 'delivery-check.json'), JSON.stringify(evidence, null, 2))
} finally {
  await browser.close()
}
