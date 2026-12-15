// Exercise the packaged file in a fresh context, including persistence without a network.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { PROFILE_KEY } from '../src/application/profile.js'
const out = 'output/online-test/fit/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
  page.setDefaultTimeout(8500)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  const n = (selector) => page.locator(selector).first()
  const act = (key) => n('[data-action="' + key + '"]:visible').click()
  const fit = (key) => n('[data-fit="' + key + '"]:visible').click()
  const get = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PROFILE_KEY)
  const shot = async (name) => {
    await page.waitForTimeout(550)
    await page.screenshot({ path: out + 'offline-' + name + '.png' })
  }
  const open = async () => {
    await page.goto(new URL('../随时随地搜打撤.html', import.meta.url).href, { timeout: 50000 })
    await page.waitForFunction(() => window.ready, null, { timeout: 50000 })
    await act('loadout')
    await n('.ft-page').waitFor()
  }
  try {
    await open()
    const start = await get()
    assert.equal(await page.locator('.ft-plans button').count(), 7)
    assert.equal(await page.locator('.ft-slot').count(), 8)
    await shot('start')
    await n('[data-type=ammo]').click()
    await n('[data-fit=putIn][data-zone=safe]').click()
    await fit('add')
    await fit('acceptSupply')
    await n('.ft-zone-pocket [data-x="2"]').click()
    await n('[data-fit=add][data-id=aid]').click()
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.ft-zone-pocket .ft-tile').count(), 0)
    await fit('edit')
    await act('ktTry-1')
    await act('ktBring')
    assert.match(await n('[data-slot=weapon]').getAttribute('aria-label'), /含 1 件/)
    await fit('edit')
    await act('ktTry-2')
    await page.keyboard.press('Escape')
    assert.equal(await n('.ft-tile').getAttribute('data-supply'), 'ammo')
    await fit('save')
    await n('input[name=bookName]').fill('双岸线')
    await page.keyboard.press('Enter')
    await n('[data-plan="0"]:has-text("双岸线")').waitFor()
    const pending = await get()
    assert.equal(pending.credits, start.credits)
    assert.deepEqual(pending.gear, start.gear)
    assert.equal(pending.secured.length, 0)
    await page.reload({ timeout: 50000 })
    await page.waitForFunction(() => window.ready, null, { timeout: 50000 })
    await act('loadout')
    await n('[data-plan="0"]').click()
    assert.equal(await n('.ft-tile').getAttribute('data-supply'), 'ammo')
    await shot('recall')
    await fit('review')
    await fit('confirm')
    await n('.ft-dialog').waitFor({ state: 'detached' })
    const final = await get()
    assert.deepEqual(final.secured, ['ammo'])
    assert.equal(final.gear.optic, 1)
    assert.ok(final.credits < start.credits && final.credits >= 0)
    await fit('party')
    await n('.loadout-pane').waitFor()
    await page.keyboard.press('Escape')
    await n('.ft-page').waitFor()
    await page.keyboard.press('Escape')
    await n('[data-action=loadout]').waitFor()
    assert.deepEqual(errors, [])
    console.log('断网单文件通过，方案保存、重载、物品格位、取消、改装带回、扣款及补给入口')
  } catch (e) {
    await shot('error')
    console.log(
      '当前界面',
      await n('#ops')
        .innerText()
        .then((x) => x.slice(-180)),
    )
    throw e
  }
} finally {
  await browser.close()
}
