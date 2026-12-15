// Browser frame pacing, isolated profile, local packaged pages only.
// RequestAnimationFrame intervals include the browser compositor and system
// load. They are deliberately reported separately from model construction.
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const out = resolve('output/online-test/art-refresh')
const browser = await chromium.launch({ channel: 'chrome' })
const reports = []
async function sample(name, revision, page) {
  const frames = await page.evaluate(async () => {
    const deltas = []
    let prev, start
    await new Promise((resolve) => {
      function frame(t) {
        if (start === undefined) start = t
        if (prev !== undefined) deltas.push(t - prev)
        prev = t
        if (t - start >= 4600 || deltas.length >= 480) return resolve()
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    return deltas
  })
  assert.ok(frames.length > 3)
  const ordered = [...frames].sort((a, b) => a - b)
  const row = {
    name,
    revision,
    samples: ordered.length,
    fps: (1000 * ordered.length) / frames.reduce((n, v) => n + v, 0),
    median: ordered[Math.floor(ordered.length / 2)],
    p95: ordered[Math.floor(ordered.length * 0.95)],
  }
  reports.push({ ...row, frames })
  console.log(
    revision,
    name,
    row.samples,
    'frames, mean',
    row.fps.toFixed(1),
    'median',
    row.median.toFixed(1),
    'p95',
    row.p95.toFixed(1),
  )
}
async function run(revision) {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 220))
  })
  const act = (id) =>
    page
      .locator('[data-action="' + id + '"]:visible')
      .first()
      .click()
  const wait = (ms) => page.waitForTimeout(ms)
  await page.goto(pathToFileURL(resolve(revision === 'old' ? out + '/previous/断流行动.html' : '随时随地搜打撤.html')).href, {
    timeout: 95000,
  })
  await page.waitForFunction(() => window.ready, null, { timeout: 95000 })
  await wait(1400)
  await sample('lobby', revision, page)
  await act('armory')
  await page.waitForFunction(() => document.querySelectorAll('.ar-card canvas[data-ready=true]').length === 4)
  await act('arGroup-0')
  await act('arItem-0')
  await act('arFull')
  await page.waitForSelector('.ar-full')
  await wait(1200)
  await sample('catalog', revision, page)
  await page.keyboard.press('v')
  await act('loadout')
  await page.locator('.ft-equipment [data-slot=weapon]').first().click()
  await page.locator('.ft-choice-actions [data-fit=edit]').first().click()
  await page.locator('.kt-canvas').first().waitFor()
  await wait(1050)
  await sample('workshop', revision, page)
  await act('tryDraft')
  await page.locator('.trial-score').first().waitFor()
  await wait(1800)
  await sample('trial', revision, page)
  assert.deepEqual(errors, [])
  await page.close()
}
try {
  for (const revision of process.argv.slice(2).length ? process.argv.slice(2) : ['old', 'new']) {
    await run(revision)
    await writeFile(out + '/frame-pacing.json', JSON.stringify(reports, null, 1))
  }
} finally {
  await browser.close()
}
