// Capture only local UI from the packaged browser game, using an isolated offline context.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { mkdir } from 'node:fs/promises'
const dest = resolve('output/online-test/game-look/scenes')
await mkdir(dest, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 900 } })
  const click = (s) => page.locator(s).first().click()
  const act = (v) => click('[data-action="' + v + '"]:visible')
  const pause = (ms) => page.waitForTimeout(ms)
  const take = async (id, ms = 620) => {
    if (id !== 'first-person') await page.mouse.move(3, 3)
    await pause(ms)
    await page.screenshot({
      path: join(dest, id + '.jpg'),
      type: 'jpeg',
      quality: 96,
      style: '.ar-restore{visibility:hidden}',
    })
    console.log('Captured', id)
  }
  page.setDefaultTimeout(20000)
  async function open() {
    await page.goto(pathToFileURL(resolve('随时随地搜打撤.html')).href, { timeout: 70000 })
    await page.waitForFunction(() => window.ready, null, { timeout: 70000 })
  }
  await open()
  await act('armory')
  await act('arGroup-0')
  await act('arItem-0')
  await page.waitForFunction(() => document.querySelectorAll('.ar-card canvas[data-ready=true]').length === 4)
  await act('arFull')
  const area = page.locator('[data-ar-orbit]').first()
  await area.waitFor()
  await page.mouse.move(750, 425)
  await page.mouse.down()
  await page.mouse.move(804, 486, { steps: 10 })
  await page.mouse.up()
  await page.mouse.wheel(0, -785)
  await take('material', 930)
  await page.goto('about:blank')
  await open()
  await act('loadout')
  await click('.ft-equipment [data-slot=weapon]')
  await page.locator('.ft-products').first().waitFor()
  await take('selection', 900)
  await click('.ft-choice-actions [data-fit=edit]')
  await take('layout', 860)
  await act('tryDraft')
  await page.locator('.trial-score').first().waitFor()
  await take('first-person', 1120)
} finally {
  await browser.close()
}
