// Capture the live animation in the packaged game for every long illustration.
// This test only touches a temporary browser context and its uncommitted draft.
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { designOf, primaryOrder } from '../../src/kitCatalog.js'
import { PROFILE_KEY } from '../../src/application/profile.js'
const out = resolve(process.argv[2] || 'output/online-test/art-refresh/current/player')
const subset = process.argv.slice(3).map(Number)
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const width = Number(process.env.WIDTH) || 1280,
  height = Math.round(width * 0.5625)
const target = resolve(process.env.ART_GAME || '随时随地搜打撤.html')
const current = !process.env.ART_GAME
let page
try {
  page = await browser.newPage({ offline: true, viewport: { width, height } })
  page.setDefaultTimeout(18000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') {
      console.error(e.text().slice(0, 400))
      errors.push(e.text().slice(0, 400))
    }
  })
  const act = (a) =>
    page
      .locator('[data-action="' + a + '"]:visible')
      .first()
      .click()
  const gear = () =>
    page.locator('.kt-attributes .ga-summary').evaluate((n) => JSON.parse(n.dataset.attrState).gear)
  const save = () => page.evaluate((k) => localStorage.getItem(k), PROFILE_KEY)
  const wait = (t) => page.waitForTimeout(t)
  const shot = async (name, t = 200) => {
    await wait(t)
    await page.screenshot({ type: 'jpeg', quality: 94, path: join(out, name + '.jpg') })
  }
  await page.goto(pathToFileURL(target).href, { timeout: 85000 })
  await page.waitForFunction(() => window.ready, null, { timeout: 85000 })
  const original = await save()
  await act('loadout')
  await page.locator('.ft-equipment [data-slot=weapon]').first().click()
  await page.locator('.ft-choice-actions [data-fit=edit]').first().click()
  await page.locator('.kt-attributes').waitFor()
  const seen = []
  for (let k = 0; k < primaryOrder.length; k++) {
    if (k) await act('ktNext')
    const before = await gear()
    const { id } = designOf('weapon', before.weapon)
    if (subset.length && !subset.includes(id)) continue
    await page.mouse.move(2, 2)
    await shot('bench-' + id, 345)
    await act('tryDraft')
    await page.locator('.trial-score').first().waitFor()
    await shot('player-' + id, k ? 560 : 1150)
    await page.mouse.down({ button: 'right' })
    await shot('frame-' + id, 600)
    await page.mouse.up({ button: 'right' })
    await wait(370)
    await page.keyboard.press('i')
    await shot('inspect-' + id, 800)
    if (current)
      assert.equal(await page.locator('.trial-score').evaluate((n) => getComputedStyle(n).opacity), '0')
    if ([0, 3, 7, 11, 14, 21].includes(id)) {
      await shot('reverse-' + id, 1930)
      if (current)
        await page.waitForFunction(
          () => getComputedStyle(document.querySelector('.trial-score')).opacity === '1',
          null,
          { timeout: 4400 },
        )
    }
    await page.keyboard.press('Escape')
    await page.locator('.kt-attributes').waitFor()
    assert.deepEqual(await gear(), before)
    assert.equal(await save(), original)
    assert.deepEqual(errors, [])
    seen.push(id)
    console.log('Animation and return', id, 'OK')
  }
  assert.equal(new Set(seen).size, subset.length || 24)
  await writeFile(join(out, 'observations.json'), JSON.stringify({ width, height, seen, errors }, null, 2))
} catch (e) {
  if (page) await page.screenshot({ path: join(out, 'unexpected.png') })
  throw e
} finally {
  await browser.close()
}
