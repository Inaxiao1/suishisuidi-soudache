import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { library } from '../src/armory.js'
import { createHash } from 'node:crypto'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, offline: true })
page.setDefaultTimeout(9000)
const out = resolve(process.env.ART_QA || 'output/online-test/art-refresh/current/catalog-check')
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.warn(e.message.slice(0, 260))
})
page.on('console', (m) => {
  if (m.type() === 'error') {
    console.warn(m.text().slice(0, 480))
    errors.push(m.text().slice(0, 110))
  }
})
page.on('requestfailed', (r) => errors.push(r.url().slice(0, 100)))
const click = (s) => page.locator(s).first().click()
const ready = async (id) =>
  page.waitForFunction((id) => document.querySelector('canvas')?.dataset.model === String(id), id)
const shot = async (name, target, delay = 140) => {
  await page.mouse.move(1, 1)
  await page.waitForTimeout(delay)
  const options = name ? { path: join(out, name + '.png') } : {}
  const buf = await (target ? page.locator(target) : page).screenshot(options)
  return createHash('sha256').update(buf).digest('hex')
}
const choose = async (id) => {
  const d = library[id]
  await click('[data-group="' + d.group + '"]')
  await click('[data-item="' + id + '"]')
  await ready(id)
}
try {
  await mkdir(out, { recursive: true })
  await page.goto(pathToFileURL(resolve('武器建模改版对照.html')).href)
  await page.locator('#previous').evaluate((img) => img.decode())
  assert.equal(await page.locator('#stage').getAttribute('data-view'), 'screens')
  assert.match(await page.locator('#sources .notice').innerText(), /未依据实物照片/)
  assert.match(await page.locator('#sourceLink').getAttribute('href'), /shooter-asset-library/)
  await shot('sources')
  await click('[data-mode=pair]')
  await ready(0)
  const first = await shot('book')
  await page.mouse.move(365, 324)
  await page.mouse.down()
  await page.mouse.move(461, 339, { steps: 5 })
  await page.mouse.up()
  await page.mouse.wheel(0, -65)
  assert.notEqual(await shot('drag'), first)
  await click('#reset')
  await choose(1)
  await shot('primary')
  await click('[data-mode=screens]')
  await page.locator('#latest').evaluate((img) => img.decode())
  await shot('evidence')
  await click('#game')
  await page.locator('#bigImage').evaluate((img) => img.decode())
  await shot('game-interface')
  await page.keyboard.press('Escape')
  await click('#switch')
  await page.locator('#scrub').fill('72')
  await shot('wipe')
  await click('#zoomBefore')
  await click('#flip')
  await page.keyboard.press('Escape')
  await click('[data-mode=current]')
  await ready(1)
  await shot('only')
  await click('[data-mode=pair]')
  await choose(29)
  await shot('sidearm')
  await click('#auto')
  await page.waitForTimeout(350)
  await click('#side')
  await shot('flat')
  await page.keyboard.press('v')
  await shot('full')
  await page.keyboard.press('Escape')
  await click('#reset')
  await page.fill('#search', 'VX24')
  await page.keyboard.press('Enter')
  await ready(1)
  for (const [width, height] of [
    [1280, 720],
    [860, 520],
    [390, 844],
    [360, 680],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('mobile-' + width)
    await click('[data-mode=screens]')
    await shot('mobile-wipe-' + width)
    await click('#switch')
    await shot('mobile-pair-' + width)
    await click('#switch')
    await click('[data-mode=pair]')
    const details = await page.evaluate(() => ({
      max: document.documentElement.scrollWidth - innerWidth,
      height: document.documentElement.scrollHeight - innerHeight,
      ports: [...document.querySelectorAll('.port')].map((p) => [p.clientWidth, p.clientHeight]),
    }))
    console.log(width, JSON.stringify(details))
    assert.ok(details.max <= 1 && details.height <= 1 && details.ports.every(([w, h]) => w > 120 && h > 60))
  }
  await page.setViewportSize({ width: 1440, height: 810 })
  const hashes = new Set()
  for (const row of library.filter((d) => ['primary', 'sidearm'].includes(d.slot))) {
    await choose(row.id)
    assert.equal(await page.locator('#now').innerText(), row.code)
    const pair = await page.evaluate(async () => {
      const read = async (id) => {
        const img = document.getElementById(id)
        await img.decode()
        return [img.naturalWidth, img.naturalHeight]
      }
      return [await read('previous'), await read('latest')]
    })
    assert.deepEqual(pair, [
      [1664, 832],
      [1664, 832],
    ])
    assert.equal(await page.locator('#webgl').getAttribute('data-cameras'), '2')
    if ([0, 1, 8, 29, 31].includes(row.id)) {
      await click('[data-mode=screens]')
      if (await page.locator('#wipe').isVisible()) await click('#switch')
      await page.locator('#latest').evaluate((img) => img.decode())
      await shot('source-game-' + row.id)
      await click('[data-mode=pair]')
      await ready(row.id)
    }
    const saved = await shot('prop-' + row.id, '.new .port', 40)
    hashes.add(saved)
  }
  assert.equal(hashes.size, 28)
  await page.goto(pathToFileURL(resolve('装备外观图鉴.html')).href)
  for (const tone of [0, 1]) {
    await click('[data-tone="' + tone + '"]')
    const cards = await page.locator('#grid .card img').evaluateAll(async (nodes) =>
      Promise.all(
        nodes.map(async (img) => {
          await img.decode()
          return [img.naturalWidth, img.naturalHeight]
        }),
      ),
    )
    assert.equal(cards.length, 36)
    assert.ok(cards.every(([w, h]) => w === 1664 && h === 832))
  }
  await click('[data-tone="0"]')
  await click('[data-id="1"]')
  await page.locator('dialog[open]').waitFor()
  await shot('material-gallery')
  await page.keyboard.press('Escape')
  await page.goto(pathToFileURL(resolve('装备手册.html')).href)
  for (const d of library.filter((x) => ['primary', 'sidearm'].includes(x.slot))) {
    const term = d.code.toLowerCase().replace(/[-\s]/g, '')
    await page.locator('#query').fill(term)
    const labels = await page.locator('#catalogue .card .text strong').allInnerTexts()
    assert.ok(
      labels.some((t) => t.includes(d.code)),
      d.code,
    )
  }
  await shot('kit-names')
  console.log('Verified 72 material captures and handbook search across 28 display names.')
  assert.deepEqual(errors, [])
  console.log('28 distinct rotating preview pairs, browser controls and responsive layout passed.')
} catch (e) {
  await shot('problem')
  throw e
} finally {
  await browser.close()
}
