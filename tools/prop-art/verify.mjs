// Exercise the actual portable editorial viewer and its no-network fallback.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { library } from '../../src/armory.js'
const items = library.filter((d) => d.slot === 'primary' || d.slot === 'sidearm')
const file = resolve('武器库美术升级对照.html')
const out = resolve('实机截图/美术升级')
const report = resolve('output/online-test/art-refresh/current/qa')
await Promise.all([out, report].map((d) => mkdir(d, { recursive: true })))
const audit = {
  file: createHash('sha256')
    .update(await readFile(file))
    .digest('hex'),
  items: [],
  pictures: [],
  dims: [],
  errors: [],
  network: [],
}
const browser = await chromium.launch({ channel: 'chrome' })
let page
const el = (s) => page.locator(s).first()
const click = (s) => el(s).click()
const act = (k) => click('[data-do="' + k + '"]:visible')
const tab = (k) => click('[data-tab="' + k + '"]')
const shots = '.pane:not([hidden]) img'
const wait = (t) => page.waitForTimeout(t)
async function images(n) {
  await page.waitForFunction(
    ([s, n]) => {
      const images = [...document.querySelectorAll(s)]
      return images.length === n && images.every((i) => i.complete && i.naturalWidth > 320)
    },
    [shots, n],
    { timeout: 7000 },
  )
}
async function take(key, dir = out) {
  await page.mouse.move(1, 1)
  await page.evaluate(() => document.fonts.ready)
  await wait(150)
  await page.screenshot({ type: 'jpeg', quality: 97, path: join(dir, key + '.jpg') })
  audit.pictures.push(key)
}
async function geometry(id) {
  await page.waitForFunction((id) => document.querySelector('#orbit').dataset.pair === String(id), id)
  const visibility = await el('#orbit').evaluate((c) => {
    const gl = c.getContext('webgl2')
    const data = new Uint8Array(c.width * c.height * 4)
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    const values = [0, 0]
    const vertical = matchMedia('(max-width:680px)').matches
    for (let i = 0; i < data.length; i += 16)
      if (data[i + 3]) {
        const half = vertical ? i / 4 >= (c.width * c.height) / 2 : (i / 4) % c.width >= c.width / 2
        values[+half]++
      }
    return values
  })
  assert.ok(
    visibility.every((n) => n > 140),
    id + ' ' + visibility,
  )
  return visibility
}
async function fits() {
  const metrics = await page.evaluate(() => {
    const list = ['.bar', 'main', '.page', '#options', '.titlebar', '.pane:not([hidden])']
    const rows = list.map((s) => document.querySelector(s))
    const overflow = rows.map((el) => el.scrollWidth - el.clientWidth)
    const buttons = [...document.querySelectorAll('.bar nav button, .bar-actions > *')]
    return {
      width: innerWidth,
      tab: document.body.dataset.view,
      overflow: Math.max(...overflow),
      hidden: buttons.some(
        (n) =>
          n.getBoundingClientRect().right > innerWidth + 1 ||
          n.getBoundingClientRect().bottom >
            document.querySelector('.bar').getBoundingClientRect().bottom + 1,
      ),
    }
  })
  audit.dims.push(metrics)
  assert.ok(metrics.overflow <= 1 && !metrics.hidden, JSON.stringify(metrics))
}
async function open(nogl = false) {
  page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 940 } })
  page.setDefaultTimeout(5800)
  page.on('pageerror', (e) => {
    console.error(e.message)
    audit.errors.push(e.message)
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) audit.network.push(r.url())
  })
  if (nogl)
    await page.addInitScript(() => {
      const old = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (id, ...args) {
        if (id === 'webgl2') return null
        return old.call(this, id, ...args)
      }
    })
  await page.goto(pathToFileURL(file).href, { timeout: 60000 })
  await images(2)
}
try {
  await open()
  assert.equal(await page.locator('.row').count(), 28)
  await take('01-实机对照')
  await act('slide')
  await page.locator('.compare input').fill('31')
  assert.equal(await page.locator('.compare').evaluate((n) => n.style.getPropertyValue('--cut')), '31%')
  await act('pair')
  for (const item of items) {
    await click('[data-pick="' + item.id + '"]')
    await images(2)
    assert.ok((await el('h1').textContent()).startsWith(item.code))
    const dimensions = await page
      .locator(shots)
      .evaluateAll((img) => img.map((i) => [i.naturalWidth, i.naturalHeight]))
    assert.ok(dimensions.every(([w, h]) => w === 1664 && h === 832))
    if (item.slot === 'primary') {
      await act('hands')
      await images(2)
      assert.ok(
        await page
          .locator(shots)
          .evaluateAll((images) => images.every((i) => i.naturalWidth === 1280 && i.naturalHeight === 720)),
      )
      if (item.id === 6) await take('02-第一人称')
      await act('desk')
    } else assert.ok(await el('[data-do=hands]').isDisabled())
    audit.items.push({ id: item.id, code: item.code })
  }
  await click('.fresh .pic')
  await page.locator('#light[open]').waitFor()
  await act('large')
  assert.match(await el('.large-shot img').evaluate((i) => i.style.transform), /1\.25/)
  await el('.large-shot').dblclick()
  assert.match(await el('.large-shot img').evaluate((i) => i.style.transform), /scale\(1\)/)
  await page.keyboard.press('Escape')
  await el('#query').fill(items[7].code.toLowerCase())
  assert.equal(await page.locator('.row').count(), 1)
  await page.keyboard.press('Enter')
  assert.ok((await el('h1').textContent()).startsWith(items[7].code))
  await el('#query').fill('')
  await tab('model')
  await geometry(7)
  await take('03-联动灰模')
  const canvas = el('#orbit'),
    previous = await canvas.getAttribute('data-angle')
  const rect = await canvas.boundingBox()
  await page.mouse.move(rect.x + rect.width * 0.72, rect.y + rect.height * 0.42)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.8, rect.y + rect.height * 0.51, { steps: 7 })
  await page.mouse.up()
  await page.mouse.wheel(0, -190)
  await wait(150)
  assert.notEqual(await canvas.getAttribute('data-angle'), previous)
  assert.ok(parseInt(await el('#gl-zoom').textContent()) > 120)
  await act('spin')
  await wait(80)
  assert.equal(await el('[data-do=spin]').getAttribute('aria-pressed'), 'true')
  await canvas.dblclick()
  assert.equal(await el('[data-do=spin]').getAttribute('aria-pressed'), 'false')
  assert.equal(await el('#gl-zoom').textContent(), '100%')
  for (const mode of ['back', 'wire', 'flat', 'front', 'gray', 'reset']) await act(mode)
  for (const item of audit.items) {
    await click('[data-pick="' + item.id + '"]')
    item.panels = await geometry(item.id)
  }
  await tab('shape')
  await take('04-轮廓重合')
  assert.deepEqual(await page.locator('.stat').allTextContents(), ['100%', '49.5%'])
  await act('nextPair')
  assert.equal(await page.locator('.stat').last().textContent(), '77.5%')
  await page.locator('#second').selectOption('7')
  assert.equal(await el('#second').inputValue(), '7')
  await tab('scene')
  for (let i = 0; i < 8; i++) {
    await click('[data-pick="' + i + '"]')
    await images(i < 4 ? 2 : 1)
    if (i === 0) await take('05-改装台前后')
    if (i < 4) {
      await act('references')
      await images(2)
      await act('ownscene')
    }
  }
  await tab('games')
  assert.equal(await page.locator('[data-external]').count(), 2)
  await act('info')
  await page.locator('#about[open]').waitFor()
  await page.keyboard.press('Escape')
  for (const width of [
    1920, 1281, 1280, 1111, 1031, 1030, 911, 844, 791, 790, 720, 680, 600, 401, 390, 360, 339, 320,
  ]) {
    await page.setViewportSize({ width, height: width < 640 ? 844 : 925 })
    if (width === 390) {
      await tab('photo')
      await act('directory')
      await el('#sidebar').waitFor()
      await click('[data-pick="3"]')
      await el('#sidebar').waitFor({ state: 'hidden' })
    }
    for (const v of ['photo', 'model', 'games', 'shape', 'scene']) {
      await tab(v)
      await wait(70)
      await fits()
      if (v === 'model' && width === 390) {
        await geometry(3)
        await take('06-窄屏联动')
      }
    }
  }
  await page.close()
  await open(true)
  await tab('model')
  await images(2)
  assert.equal(await el('#fallback').isVisible(), true)
  await take('无图形加速回退', report)
  assert.deepEqual(audit.errors, [])
  assert.deepEqual(audit.network, [])
  console.log(
    'Verified offline',
    audit.items.length,
    'model pairs,',
    audit.dims.length,
    'layouts, 8 scenes, zoom, drag, spin, no-WebGL fallback',
  )
} catch (e) {
  if (page && !page.isClosed()) await take('failure', report)
  throw e
} finally {
  await writeFile(join(report, 'review.json'), JSON.stringify(audit, null, 2))
  await browser.close()
}
