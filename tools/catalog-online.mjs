// The read-only network gallery uses the real web app and an isolated database.
import { chromium } from 'playwright-core'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { openWeb } from '../server/web.js'
import { library } from '../src/armory.js'
import { itemForDesign } from '../src/kitCatalog.js'

const dir = await mkdtemp(join(tmpdir(), 'catalog-test-'))
const output = resolve(process.env.ART_QA || 'output/online-test/model-revision/network')
await mkdir(output, { recursive: true })
let browser, host, page
const problems = []
try {
  host = await openWeb({
    host: '127.0.0.1',
    port: 0,
    publicDir: resolve('output/online/public'),
    dataDir: dir,
  })
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server'] })
  page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const el = (s) => page.locator(s).first()
  const tap = (selector) => el(selector).click()
  const nav = (x) => tap('[data-lobby="' + x + '"]')
  const action = (x) => tap('[data-action="' + x + '"]')
  const pause = (ms) => page.waitForTimeout(ms)
  const shot = async (n, wait = 405) => {
    await page.mouse.move(1, 1)
    await pause(wait)
    await page.screenshot({ path: join(output, n + '.png') })
  }
  const ready = async () => {
    await page.waitForFunction(
      () => document.querySelectorAll('.ar-card canvas[data-ready=true]').length === 4,
    )
    await pause(80)
  }
  const profile = async () => {
    const r = await page.request.post(host.origin + '/api/state', {
      headers: { Origin: host.origin },
      data: {},
    })
    assert.ok(r.ok())
    const { profile, revision } = await r.json()
    assert.ok(profile)
    return { profile, revision }
  }
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(0, 128))
  })
  page.on('pageerror', (e) => {
    console.warn(e.message.slice(0, 120))
    problems.push(e.message)
  })
  page.setDefaultTimeout(12000)
  await page.goto(host.origin)
  await el('[name=name]').fill('流域')
  await nav('register')
  await nav('saved')
  const before = await profile()
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  await nav('armory')
  await ready()
  assert.equal(await page.locator('.ar-list button').count(), 7)
  assert.equal(await page.locator('.arsenal [data-action=arStar],.arsenal [data-action=arEquip]').count(), 0)
  await shot('gallery')
  await tap('[data-ar-open]')
  const query = el('.ar-find input')
  await query.fill('Ｇｌｏｃｋ１７')
  await query.press('Enter')
  await page.locator('.ar-card.sel canvas[data-design="28"]').waitFor()
  await tap('[data-ar-open]')
  await query.fill('VX17')
  await query.press('Enter')
  await page.locator('.ar-card.sel canvas[data-design="0"]').waitFor()
  await tap('[data-ar-open]')
  await query.fill('missing-model')
  assert.equal(await page.locator('.ar-find-items button').count(), 0)
  await query.press('Escape')
  await page.locator('dialog.ar-find').waitFor({ state: 'hidden' })
  await ready()
  await page.keyboard.press('c')
  await el('.ar-pair').waitFor()
  await page.keyboard.press('ArrowRight')
  await ready()
  await shot('compare')
  await action('arFlip')
  await page.locator('.ar-model-tools [data-action=arFlip].sel').waitFor()
  await shot('compare-reverse', 850)
  await page.keyboard.press('c')
  await page.keyboard.press('v')
  await el('.ar-full').waitFor()
  await page.locator('.ar-restore [data-action=arFlip].sel').waitFor()
  await page.keyboard.press('f')
  assert.equal(await page.locator('.ar-restore [data-action=arFlip].sel').count(), 0)
  await page.keyboard.press('Escape')
  await el('.ar-top').waitFor()
  await action('arSpin')
  await page.keyboard.press('r')
  const goPreview = async (id) => {
    const d = library[id],
      entry = itemForDesign(d)
    await action('arGroup-' + d.group)
    await action('arItem-' + d.id)
    await ready()
    assert.ok((await el('.ar-top h2').innerText()).includes(d.code))
    await action('arFit')
    const selected = el('.ft-products [aria-pressed=true]')
    await selected.waitFor()
    assert.equal(await selected.getAttribute('data-tier'), String(entry.t))
    assert.ok((await selected.innerText()).includes(d.code))
    await shot('fit-' + id, 620)
    await page.keyboard.press('Escape')
    await el('.ft-equipment').waitFor()
    await page.keyboard.press('Escape')
    await nav('armory')
    await ready()
    console.log('Preview and return', id)
  }
  await goPreview(13)
  await goPreview(31)
  for (const [width, height] of [
    [1280, 720],
    [1024, 660],
    [860, 514],
    [720, 540],
    [640, 420],
    [390, 844],
    [360, 684],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('gallery-' + width)
    const observations = await page.evaluate(() => {
      const home = document.querySelector('.sw-nav')
      const a = document.querySelector('.ar-scene').getBoundingClientRect()
      const footer = document.querySelector('.ar-foot')
      const test = (n) => n.scrollWidth - n.clientWidth
      const labels = [
        ...document.querySelectorAll('.ar-card,.ar-top h2,.ar-tools,.ar-cards,.ar-model-tools'),
      ].map(test)
      return {
        width: Math.round(a.width),
        height: Math.round(a.height),
        bar: test(home),
        footer: test(footer),
        overflow: Math.max(...labels),
      }
    })
    console.log(width, JSON.stringify(observations))
    if (
      observations.bar > 3 ||
      observations.footer > 3 ||
      observations.overflow > 3 ||
      observations.height < 58
    )
      problems.push('Layout ' + width + ': ' + JSON.stringify(observations))
  }
  await goPreview(1)
  await action('back')
  await el('[data-sw=home]').waitFor()
  const after = await profile()
  assert.deepEqual(after, before)
  assert.deepEqual(problems, [])
  console.log('Catalog online passed. Profile and revision unchanged.')
} catch (err) {
  await page?.screenshot({ path: join(output, 'error.png') })
  throw err
} finally {
  await browser?.close()
  await host?.close()
  await rm(dir, { recursive: true, force: true })
}
