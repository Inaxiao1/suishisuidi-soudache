// Exercise the shipping workshop with a fresh, disposable account.
import { chromium } from 'playwright-core'
import { openWeb } from '../server/web.js'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const dir = await mkdtemp(join(tmpdir(), 'spillway-range-'))
const shots = resolve('output/online-test/range-refit/live')
await mkdir(shots, { recursive: true })
const host = await openWeb({
  fixtureAccounts: true,
  host: '127.0.0.1',
  port: 0,
  dataDir: dir,
  publicDir: resolve(process.env.RANGE_PUBLIC || 'output/online/public'),
})
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--no-proxy-server',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } })
  // Exercise drag-to-look, including browsers without pointer lock.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = undefined
  })
  page.setDefaultTimeout(25000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.stack)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text())
      console.error(msg.text())
    }
  })
  const requests = []
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname
    if (r.status() >= 400) errors.push(path + ' ' + r.status())
    if (path.includes('/assets/')) requests.push(path)
  })
  const el = (s) => page.locator(s).first()
  const click = (k) => el('[data-lobby="' + k + '"]:visible').click()
  const shot = async (name) => {
    await page.waitForTimeout(650)
    await page.screenshot({ path: join(shots, name + '.jpg'), quality: 96 })
    console.log('截图', name)
  }
  const state = async () => {
    const res = await page.request.post(host.origin + '/api/state', {
      headers: { Origin: host.origin },
      data: {},
    })
    assert.ok(res.ok())
    return (await res.json()).profile
  }
  const enter = async () => {
    await click('editTrial')
    await el('#hud.trial .trial-score').waitFor({ timeout: 60000 })
    assert.equal(await page.locator('.trial-score').count(), 1)
  }
  const turn = async (movementX) => el('#world').dispatchEvent('mousemove', { buttons: 1, movementX })
  const walk = async (code, ms) => {
    await page.keyboard.down(code)
    await page.waitForTimeout(ms)
    await page.keyboard.up(code)
  }
  await page.goto(host.origin)
  await el('[name=name]').fill('霁川')
  await click('register')
  await click('saved')
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  const before = await state()
  assert.ok(before)
  await click('bench')
  await el('.bc-go').click()
  await el('.sw-ports').waitFor()
  requests.length = 0
  await enter()
  await shot('entry')
  const panelHidden = () => el('.trial-score').evaluate((o) => o.classList.contains('watching'))
  assert.ok(await panelHidden())
  assert.ok(
    await page.evaluate(
      () =>
        document.querySelector('#life').getBoundingClientRect().bottom <=
        document.querySelector('#hp').getBoundingClientRect().top,
    ),
  )
  console.log('场景资源', requests)
  assert.ok(
    !requests.some((path) =>
      /vegetation|aerial|pine|terrain|rock_face|vehicle|valley-lod|watershed/i.test(path),
    ),
  )
  await walk('w', 298)
  await turn(696)
  await shot('aisle')
  await turn(-696)
  await walk('s', 950)
  await shot('lobby')
  await turn(214)
  await page.setViewportSize({ width: 1440, height: 810 })
  await shot('wide')
  await page.keyboard.press('Escape')
  await el('.sw-ports').waitFor()
  await page.setViewportSize({ width: 960, height: 720 })
  await enter()
  await page.waitForTimeout(900)
  await walk('w', 941)
  await shot('desk')
  assert.ok(!(await panelHidden()))
  await page.mouse.click(475, 357)
  await page.waitForTimeout(440)
  const values = () => page.locator('.trial-score b').allTextContents()
  console.log('统计', await values())
  assert.ok(Number((await values())[0]) > 0)
  await page.keyboard.press('g')
  await page.waitForTimeout(170)
  assert.deepEqual(await values(), ['0', '0', '0%', '0%', '0s'])
  await el('.ws-range button').click()
  await el('.sw-ports').waitFor()
  assert.equal(await page.locator('.trial-score').count(), 0)
  assert.deepEqual(await state(), before)
  assert.deepEqual(errors, [])
  console.log('试用、返回、复位与档案隔离正常')
} finally {
  await browser?.close()
  await host.close()
  await rm(dir, { recursive: true, force: true })
}
