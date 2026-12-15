// Two independent offline playthroughs. Only browser frames are stored.
// The comparison clock starts 400 ms before the same KeyI event in each UI.
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { designOf, primaryOrder } from '../../../src/kitCatalog.js'
import { PROFILE_KEY } from '../../../src/application/profile.js'
const folder = resolve(import.meta.dirname, '../../..')
const qa = join(folder, 'output/online-test/art-refresh')
const out = join(qa, 'film/paired')
const selected = process.argv.slice(3).map(Number)
const mode = process.argv[2] || 'both'
assert.ok(['before', 'after', 'both'].includes(mode))
assert.ok(selected.every((v) => Number.isInteger(v) && v >= 0 && v <= 23))
const screen = { width: 1248, height: 702 }
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
async function capture(revision) {
  const current = revision === 'after'
  const file = current ? join(folder, '随时随地搜打撤.html') : join(qa, 'previous', '断流行动.html')
  const hash = createHash('sha256')
  for await (const buf of createReadStream(file)) hash.update(buf)
  const sha256 = hash.digest('hex')
  const page = await browser.newPage({ offline: true, viewport: screen, deviceScaleFactor: 1 })
  const cdp = await page.context().newCDPSession(page)
  const errors = []
  page.setDefaultTimeout(26000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 260))
  })
  const wait = (ms) => page.waitForTimeout(ms)
  const choice = (s) => page.locator(s).first()
  const act = (n) => choice(`[data-action="${n}"]:visible`).click()
  const draft = () =>
    choice('.kt-attributes .ga-summary').evaluate((n) => JSON.parse(n.dataset.attrState).gear)
  const save = () => page.evaluate((k) => localStorage.getItem(k), PROFILE_KEY)
  await page.addInitScript(() => {
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'KeyI') window.markerTime = performance.timeOrigin + e.timeStamp
      },
      { capture: true },
    )
  })
  await page.goto(pathToFileURL(file).href, { timeout: 88000 })
  await page.waitForFunction(() => window.ready, null, { timeout: 88000 })
  const original = await save()
  await act('loadout')
  await choice('.ft-equipment [data-slot=weapon]').click()
  await choice('.ft-choice-actions [data-fit=edit]').click()
  await choice('.kt-attributes').waitFor()
  let frames, dir
  cdp.on('Page.screencastFrame', (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
    if (!frames) return
    const stamp = f.metadata.timestamp * 1000
    const name = String(frames.length).padStart(4, '0') + '.jpg'
    writeFileSync(join(dir, name), Buffer.from(f.data, 'base64'))
    frames.push({ name, stamp })
  })
  const sequence = []
  for (const k of primaryOrder.keys()) {
    if (k) await act('ktNext')
    const before = await draft()
    const { id } = designOf('weapon', before.weapon)
    assert.equal(id, k)
    if (selected.length && !selected.includes(id)) continue
    dir = join(out, revision, String(id))
    await mkdir(dir, { recursive: true })
    await act('tryDraft')
    await choice('.trial-score').waitFor()
    await page.mouse.move(2, 2)
    await wait(sequence.length ? 420 : 1200)
    for (let pass = 1; pass <= 3; pass++) {
      const previous = await page.evaluate(() => window.markerTime)
      frames = []
      await cdp.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 92,
        maxWidth: screen.width,
        maxHeight: screen.height,
        everyNthFrame: 1,
      })
      await wait(580)
      await page.keyboard.press('i')
      const base = await page.evaluate(() => window.markerTime)
      assert.ok(base && base !== previous)
      await wait(915)
      if (current)
        assert.equal(await choice('.trial-score').evaluate((n) => getComputedStyle(n).opacity), '0')
      await wait(3840)
      await cdp.send('Page.stopScreencast')
      await wait(100)
      if (current)
        assert.equal(await choice('.trial-score').evaluate((n) => getComputedStyle(n).opacity), '1')
      const rows = frames
        .sort((a, b) => a.stamp - b.stamp)
        .map((f) => ({ name: f.name, dt: f.stamp - base + 400 }))
      frames = null
      const samples = rows.filter((f) => f.dt >= 0 && f.dt < 5000)
      const gaps = samples
        .slice(1)
        .map((f, i) => f.dt - samples[i].dt)
        .sort((a, b) => a - b)
      const maxGap = +gaps.at(-1).toFixed(2)
      const record = {
        revision,
        id,
        sha256,
        ...screen,
        pass,
        count: samples.length,
        maxGap,
        p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(2),
        first: rows[0].dt,
        last: rows.at(-1).dt,
      }
      console.log(revision, id, 'pass', pass, record.count, 'frames', 'gap', record.maxGap, 'p95', record.p95)
      if (maxGap > 54 || record.count < 293 || record.first > 0 || record.last < 4999) {
        assert.ok(pass < 3, JSON.stringify(record))
        await wait(210)
        continue
      }
      await writeFile(join(dir, 'frames.csv'), rows.map((s) => s.name + ',' + s.dt.toFixed(4)).join('\n'))
      await writeFile(join(dir, 'report.json'), JSON.stringify(record, null, 2))
      sequence.push(id)
      break
    }
    await page.keyboard.press('Escape')
    await choice('.kt-attributes').waitFor()
    assert.deepEqual(await draft(), before)
    assert.equal(await save(), original)
    assert.deepEqual(errors, [])
  }
  assert.equal(new Set(sequence).size, selected.length || primaryOrder.length)
  console.log('Full motion captured', revision, sequence.length, 'draft and profile unchanged')
  await page.close()
}
try {
  for (const rev of mode === 'both' ? ['before', 'after'] : [mode]) await capture(rev)
} finally {
  await browser.close()
}
