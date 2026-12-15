// Screenshot the packaged game through its public UI. No real game account or saved browser state.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { library } from '../src/armory.js'
import { PROFILE_KEY, loadProfile } from '../src/application/profile.js'

const dest = resolve(process.argv[2] || 'output/online-test/model-revision/current')
const file = resolve(process.argv[3] || '随时随地搜打撤.html')
const subset = process.argv.slice(4).map(Number)
const tones = process.env.CATALOG_SWATCHES === '1'
const aligned = process.env.CATALOG_ALIGNED === '1'
const records = []
const issues = []
const width = 1440
const height = 810
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const p = await browser.newPage({ viewport: { width, height }, offline: true })
const action = (id) =>
  p
    .locator('[data-action="' + id + '"]:visible')
    .first()
    .click()
const wait = (ms) => p.waitForTimeout(ms)
const shot = async (id) => {
  await p.mouse.move(2, 2)
  await p.waitForFunction(() => document.querySelectorAll('.ar-card canvas[data-ready=true]').length === 4)
  await p.evaluate(() => document.fonts.ready)
  await wait(410)
  const record = await p.evaluate((id) => {
    const heading = document.querySelector('.ar-top h2')
    const count = document.querySelectorAll('.ar-card').length
    return {
      id,
      heading: heading.innerText,
      room: heading.clientWidth - heading.scrollWidth,
      count,
      current: Number(document.querySelector('.ar-card.sel canvas').dataset.design),
      entries: [...document.querySelectorAll('.ar-card canvas')].map((c) => +c.dataset.design),
    }
  }, id)
  assert.equal(record.current, id)
  assert.equal(record.count, 4)
  assert.ok(record.room >= -1)
  console.log('captured', id, record.heading)
  await p.screenshot({ path: join(dest, 'item-' + id + '.png') })
  await p.screenshot({ path: join(dest, 'item-' + id + '.jpg'), quality: 94, type: 'jpeg' })
  if (tones) {
    // Native viewfinder captures, preserving lighting and framing for both finishes.
    await p.setViewportSize({ width: 1664, height: 832 })
    for (const k of ['neutral', 'prism']) {
      if (k === 'prism') {
        await action('arPaint')
        await p.mouse.move(2, 2)
        await p.waitForFunction(
          () => document.querySelectorAll('.ar-card canvas[data-ready=true]').length === 4,
        )
        await wait(180)
      }
      await action('arFull')
      await p.locator('.ar-full').waitFor()
      await wait(260)
      await p.screenshot({
        path: join(dest, k + '-' + id + '.jpg'),
        quality: 94,
        type: 'jpeg',
        style: '.ar-restore{visibility:hidden}',
      })
      await p.keyboard.press('v')
      await p.locator('.ar-top').waitFor()
    }
    await action('arPaint')
    await p.setViewportSize({ width, height })
  }
  if (aligned) {
    await p.setViewportSize({ width: 1664, height: 832 })
    await action('arFlat')
    await action('arFull')
    await p.locator('.ar-full').waitFor()
    if (id % 2 === 0) await p.keyboard.press('f')
    else await action('arFlip')
    await p.locator('.ar-restore [data-action=arFlip].sel').waitFor()
    await p.mouse.move(2, 2)
    await wait(840)
    await p.screenshot({
      path: join(dest, 'aligned-' + id + '.jpg'),
      type: 'jpeg',
      quality: 95,
      style: '.ar-restore{visibility:hidden}',
    })
    await p.keyboard.press('r')
    await p.keyboard.press('v')
    await p.locator('.ar-top').waitFor()
    assert.equal(await p.locator('.ar-model-tools [data-action=arFlip].sel').count(), 0)
    await p.setViewportSize({ width, height })
  }
  records.push(record)
}
p.setDefaultTimeout(14000)
p.on('pageerror', (e) => {
  console.error(e)
  issues.push(e.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    console.warn(m.text().slice(0, 2600))
    issues.push(m.text().slice(0, 180))
  }
})
p.on('requestfailed', (r) => issues.push(r.url().slice(0, 120)))
try {
  await mkdir(dest, { recursive: true })
  if (tones) {
    const profile = loadProfile().profile
    profile.finish = 'prism'
    await p.addInitScript(({ key, profile }) => localStorage.setItem(key, JSON.stringify(profile)), {
      key: PROFILE_KEY,
      profile,
    })
  }
  await p.goto(pathToFileURL(file).href, { timeout: 90000 })
  await p.waitForFunction(() => window.ready, null, { timeout: 90000 })
  await action('armory')
  await p.locator('.ar-top h2').waitFor()
  let prev = -1
  for (const row of library) {
    if (subset.length ? !subset.includes(row.id) : !tones && !['primary', 'sidearm'].includes(row.slot))
      continue
    if (prev !== row.group) await action('arGroup-' + row.group)
    prev = row.group
    await action('arItem-' + row.id)
    await shot(row.id)
  }
  if (!subset.length) {
    await action('arGroup-0')
    if (await p.locator('[data-ar-open]').count()) await p.locator('[data-ar-open]').click()
    const search = p.locator('dialog.ar-find input')
    if (await search.count()) {
      await search.fill('VX24')
      await search.press('Enter')
      await p.locator('.ar-card.sel canvas[data-design="1"]').waitFor()
      await p.locator('[data-ar-open]').click()
      await search.fill('gLoCk17')
      await search.press('Enter')
      await p.locator('.ar-card.sel canvas[data-design="28"]').waitFor()
      await p.locator('[data-ar-open]').click()
      await search.press('Escape')
      await p.locator('dialog.ar-find').waitFor({ state: 'hidden' })
    }
    await action('arGroup-0')
    await action('arCompare')
    await p.locator('.ar-pair').waitFor()
    await wait(640)
    await p.screenshot({ path: join(dest, 'pair.png') })
    await action('arCompare')
    await action('arFlat')
    await wait(660)
    await p.screenshot({ path: join(dest, 'side.png') })
  }
  await writeFile(join(dest, 'observations.json'), JSON.stringify(records, null, 2))
  assert.deepEqual(issues, [])
} catch (err) {
  await p.screenshot({ path: join(dest, 'unexpected.png') })
  throw err
} finally {
  await browser.close()
}
