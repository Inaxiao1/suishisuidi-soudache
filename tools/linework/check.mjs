// Exercise the offline proof and the local game in a fresh, isolated browser profile.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { PROFILE_KEY, loadProfile } from '../../src/application/profile.js'
import { library } from '../../src/armory.js'
const working = process.argv.includes('--working')
const out = resolve(process.env.PROOF_DIR || 'output/online-test/linework/proof')
const subset = process.argv
  .slice(2)
  .filter((n) => /^\d+$/.test(n))
  .map(Number)
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 1000 } })
  page.setDefaultTimeout(8500)
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 500))
      console.error(errors.at(-1))
    }
  })
  page.on('pageerror', (e) => {
    errors.push(e.message.slice(0, 300))
    console.error(errors.at(-1))
  })
  const app = resolve(working ? 'output/online-test/linework/working.html' : '造型实机对照.html')
  const settle = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const click = async (s) => {
    await page.locator(s).click()
    await page.mouse.move(2, 2)
    await settle()
  }
  const shot = async (name, clip = false) => {
    await settle()
    const pane = clip ? await page.locator('#stage').boundingBox() : null
    const buf = await page.screenshot({
      path: join(out, name + '.jpg'),
      type: 'jpeg',
      quality: 96,
      ...(pane ? { clip: pane } : {}),
    })
    assert(buf.length > 18000, name + ' empty')
  }
  const ready = (n, mode = 'model') => page.locator('[data-ready="' + n + '-' + mode + '"]').waitFor()
  const select = async (n) => {
    await page.selectOption('#library', String(n))
    await ready(n)
    await settle()
  }
  await page.goto(pathToFileURL(app).href, { timeout: 90000 })
  await ready(1)
  const ids = await page.locator('option').evaluateAll((rows) => rows.map((n) => +n.value))
  assert.equal(ids.length, 28)
  for (const n of subset.length ? subset : ids) {
    await select(n)
    const target = new URL(await page.locator('.play').evaluate((a) => a.href))
    assert.equal(target.hash, '#gallery=' + n)
    assert.equal(target.href, pathToFileURL(resolve('随时随地搜打撤.html')).href + target.hash)
    await shot('pair-' + n)
    if (n === 1 || process.env.EXTRA) {
      await click('[data-angle="1"]')
      await shot('oblique-' + n)
      await click('[data-angle="2"]')
      await shot('reverse-' + n)
      await click('[data-angle="4"]')
      await shot('top-' + n)
      await click('[data-angle="0"]')
      await click('[data-layout="layer"]')
      await shot('mask-' + n)
      await click('[data-layout="pair"]')
      await click('[data-paint="clay"]')
      await shot('clay-' + n)
      await click('[data-paint="skin"]')
    }
    if (!working) {
      for (const name of await page
        .locator('[data-tab]:visible')
        .evaluateAll((set) => set.map((b) => b.dataset.tab).slice(1))) {
        await click('[data-tab="' + name + '"]')
        await ready(n, name)
        await page.waitForFunction(
          () =>
            [...document.images].every((m) => m.naturalWidth > 1000) &&
            document.getElementById('loading').hidden,
        )
        if (n === 1) await shot(name + '-' + n)
      }
      await click('[data-tab="model"]')
      await ready(n)
    }
    console.log('Checked', n)
  }
  {
    const original = loadProfile().profile
    original.starredDesigns = [3, 11]
    await page.context().addInitScript(
      ({ key, original, url }) => {
        if (location.href.startsWith(url)) localStorage.setItem(key, JSON.stringify(original))
      },
      { key: PROFILE_KEY, original, url: pathToFileURL(resolve('随时随地搜打撤.html')).href },
    )
    for (const n of [29, 1]) {
      await select(n)
      const [popup] = await Promise.all([
        page.context().waitForEvent('page', { timeout: 30000 }),
        page.locator('.play').click(),
      ])
      try {
        popup.on('pageerror', (e) => errors.push(e.message.slice(0, 300)))
        await popup.waitForFunction(() => window.ready, null, { timeout: 90000 })
        await popup.locator('.ar-card.sel canvas[data-design="' + n + '"][data-ready=true]').waitFor()
        const heading = await popup.locator('.ar-top h2').textContent()
        assert.ok(heading.startsWith(library[n].code), heading)
        const get = () => popup.evaluate((k) => localStorage.getItem(k), PROFILE_KEY)
        const before = await get()
        assert.deepEqual(JSON.parse(before).collection, original.collection)
        assert.deepEqual(JSON.parse(before).starredDesigns, original.starredDesigns)
        await popup.waitForTimeout(520)
        await popup.screenshot({ path: join(out, 'direct-' + n + '.jpg'), type: 'jpeg', quality: 96 })
        await popup.keyboard.press('Escape')
        await popup.locator('.ar-top').waitFor({ state: 'hidden' })
        await popup.locator('[data-action="armory"]:visible').first().waitFor()
        assert.equal(await get(), before)
        console.log('Direct link', n, 'profile intact')
      } finally {
        await popup.close()
        await page.bringToFront()
      }
    }
  }
  await select(1)
  if (!working) {
    await click('#openFilm')
    const player = () => page.locator('#film')
    await page.waitForFunction(() => document.querySelector('#film').currentTime > 0.24)
    await player().evaluate((v) => v.pause())
    const at = (time, width) =>
      page.waitForFunction(
        ([t, w]) => {
          const m = document.getElementById('film')
          return (
            !m.seeking &&
            m.paused &&
            m.readyState >= 2 &&
            Math.abs(m.currentTime - t) < 0.005 &&
            m.videoWidth === w
          )
        },
        [time, width],
      )
    await click('[data-cut="1"]')
    await at(9.6, 2560)
    await click('[data-jog="1"]')
    await at(9.6 + 1 / 60, 2560)
    await player().evaluate((v) => (v.currentTime = 10.98))
    await at(10.98, 2560)
    await shot('screening')
    await click('[data-movie="after"]')
    await at(10.98, 1600)
    await click('#slow')
    assert.equal(await player().evaluate((m) => m.playbackRate), 0.5)
    await click('[data-cut="2"]')
    await at(15.4, 1600)
    await page.keyboard.press('ArrowLeft')
    await at(15.4 - 1 / 60, 1600)
    await click('[data-movie="pair"]')
    await at(15.4 - 1 / 60, 2560)
    assert.equal(await player().evaluate((m) => m.playbackRate), 0.5)
    await page.keyboard.press('Escape')
    await page.locator('#screening').waitFor({ state: 'hidden' })
    assert(await player().evaluate((v) => v.paused))
    assert.equal(await page.locator('#library').inputValue(), '1')
  }
  await click('[data-layout="single"]')
  await click('[data-angle="1"]')
  await shot('solo-1', true)
  await page.mouse.move(700, 565)
  await page.mouse.down()
  await page.mouse.move(770, 580, { steps: 5 })
  await page.mouse.up()
  await settle()
  assert.equal(await page.locator('#angleset [aria-pressed="true"]').count(), 0)
  await page.mouse.wheel(0, -230)
  await page.waitForTimeout(180)
  assert(!/1\.00/.test(await page.locator('#angles').innerText()))
  await click('#reset')
  await click('#turn')
  const heading = () => page.locator('#angles span').first().textContent()
  const a = await heading()
  await page.waitForTimeout(360)
  const b = await heading()
  assert.notEqual(a, b)
  await click('#turn')
  await click('#reset')
  await click('[data-layout="pair"]')
  for (const [width, height] of [
    [1680, 1290],
    [1280, 800],
    [320, 760],
    [360, 800],
    [375, 812],
    [390, 844],
    [768, 982],
  ]) {
    await page.setViewportSize({ width, height })
    await settle()
    await shot('format-' + width)
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      String(width) + ' horizontal overflow',
    )
    const gaps = await page.locator('nav button:visible').evaluateAll((nodes) =>
      nodes.map((b) => {
        const range = document.createRange()
        range.selectNodeContents(b)
        return b.clientWidth - range.getBoundingClientRect().width
      }),
    )
    assert.ok(gaps.length && Math.min(...gaps) > 6, width + ' crowded tab labels ' + gaps)
    if (!working && (width === 320 || width === 390)) {
      await click('[data-tab="inspect"]')
      await ready(1, 'inspect')
      await click('[data-tab="player"]')
      await ready(1, 'player')
      await click('[data-tab="model"]')
      await ready(1)
      await click('#openFilm')
      await page.waitForFunction(() => document.getElementById('film').readyState >= 2)
      await page.locator('#film').evaluate((v) => v.pause())
      await click('[data-cut="1"]')
      await page.waitForFunction(() => {
        const film = document.getElementById('film')
        return film.readyState >= 2 && !film.seeking && Math.abs(film.currentTime - 9.6) < 0.005
      })
      assert.ok(await page.locator('#screening').evaluate((d) => d.scrollWidth <= d.clientWidth))
      await shot('film-' + width)
      await click('#leave')
      await page.locator('#screening').waitFor({ state: 'hidden' })
      assert.equal(await page.locator('#library').inputValue(), '1')
    }
  }
  assert.deepEqual(errors, [])
  await writeFile(
    join(out, 'checked.json'),
    JSON.stringify({
      ids: subset.length ? subset : ids,
      working,
      errors,
      digest: createHash('sha256')
        .update(await readFile(app))
        .digest('hex'),
      angles: !!process.env.EXTRA,
    }),
  )
} finally {
  await browser.close()
}
