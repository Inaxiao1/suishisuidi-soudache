// Exercise both entrances to the shared picker using a disposable account.
import { chromium } from 'playwright-core'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { openWeb } from '../server/web.js'
import { library } from '../src/armory.js'
import { openProfiles } from '../server/profiles.js'
import { deposit } from '../src/cargo.js'
import { gearId, itemForDesign, primaryGroups } from '../src/kitCatalog.js'

const dir = await mkdtemp(join(tmpdir(), 'catalog-test-'))
const output = resolve(process.env.ART_QA || 'output/online-test/model-revision/network')
await mkdir(output, { recursive: true })
let browser, host, page
const problems = []
try {
  host = await openWeb({
  fixtureAccounts: true,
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
  const selected = el('.ft-products [aria-pressed=true],.bc-list [aria-pressed=true]')
  const ready = async () => {
    await selected.waitFor()
    assert.equal(await page.locator('.ft-products,.bc-list').count(), 1)
    assert.equal(await page.locator('.sw-nav [data-lobby=armory]').count(), 0)
    assert.equal(await page.locator('.arsenal, [data-action=arFit]').count(), 0)
  }
  const search = async (name) => {
    await tap('[data-ar-open]')
    const query = el('.ar-find input')
    await query.fill(name)
    await query.press('Enter')
  }
  const back = () => page.keyboard.press('Escape')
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
  const registering = page.waitForResponse((r) => r.url().endsWith('/api/register'))
  await nav('register')
  const { user } = await (await registering).json()
  await nav('saved')
  const db = openProfiles(join(dir, 'players.sqlite'))
  try {
    db.visit(user.id, (q) => {
      for (let n = 0; n < 2; n++) deposit(q, gearId('weapon', 1))
    })
  } finally {
    db.close()
  }
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  const before = await profile()
  await nav('bench')
  await ready()
  assert.equal(await page.locator('.bc-groups button').count(), primaryGroups.length + 2)
  const copies = page.locator('.bc-list [data-tier="1"]:not([data-copy=""])')
  assert.equal(await copies.count(), 2)
  await copies.last().click()
  const copy = await selected.getAttribute('data-copy')
  await page.keyboard.press('v')
  await el('.ft-inspection').waitFor()
  await page.keyboard.press('c')
  await el('.ft-comparison').waitFor()
  await page.keyboard.press('ArrowRight')
  await shot('compare')
  await action('arFlip')
  await el('.ft-inspection [data-action=arFlip].sel').waitFor()
  await shot('compare-reverse', 850)
  await page.keyboard.press('f')
  assert.equal(await page.locator('.ft-inspection [data-action=arFlip].sel').count(), 0)
  await action('arSpin')
  await page.keyboard.press('r')
  await back()
  await ready()
  assert.equal(await selected.getAttribute('data-copy'), copy)
  await search('Ｇｌｏｃｋ１７')
  await el('[data-fitting=sidearm]').waitFor()
  assert.equal(await selected.getAttribute('data-tier'), '1')
  await search('VX17')
  await el('[data-fitting=weapon]').waitFor()
  assert.equal(await selected.getAttribute('data-tier'), '1')
  await tap('[data-ar-open]')
  await el('.ar-find input').fill('missing-model')
  assert.equal(await page.locator('.ar-find-items button').count(), 0)
  await back()
  await page.locator('dialog.ar-find').waitFor({ state: 'hidden' })
  await ready()
  await shot('gallery')
  await action('arCompare')
  await search(library[13].code)
  await action('arFocus')
  assert.equal(await selected.getAttribute('data-tier'), String(itemForDesign(library[13]).t))
  await back()
  await el('[data-sw=home]').waitFor()
  await nav('kit')
  await tap('.ft-slot [data-fit=inspect][data-slot=weapon]')
  await ready()
  await shot('from-slot')
  const tiers = new Set()
  for (let idx = 0; idx <= primaryGroups.length; idx++) {
    await tap('[data-fit=category][data-idx="' + idx + '"]')
    for (const tier of await page
      .locator('.ft-products button')
      .evaluateAll((rows) => rows.map((r) => r.dataset.tier)))
      tiers.add((await el('#ops').getAttribute('data-fitting')) + '/' + tier)
  }
  assert.equal(tiers.size, library.filter(itemForDesign).length)
  for (const id of [13, 31, 1]) {
    const d = library[id],
      entry = itemForDesign(d)
    await search(d.code)
    await ready()
    assert.equal(await el('#ops').getAttribute('data-fitting'), entry.k)
    assert.equal(await selected.getAttribute('data-tier'), String(entry.t))
    assert.ok((await selected.innerText()).includes(d.code))
    await shot('fit-' + id, 620)
  }
  await back()
  await el('.bf-check').waitFor()
  await back()
  await nav('bench')
  await ready()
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
      const box = (selector) => document.querySelector(selector).getBoundingClientRect()
      const footer = box('.bc-page > footer')
      const active = box('.bc-groups [aria-pressed=true]')
      const nav = box('.bc-page > header')
      const category = box('.bc-groups')
      const controls = box('.ft-catalog-tools')
      const confirm = box('.bc-go')
      const panels = ['.bc-groups', '.bc-list', '.bc-details', '.bc-plans', '.ft-catalog-tools', '.bc-go']
      const off = panels.filter((s) => {
        const r = box(s)
        return r.left < -1 || r.right > innerWidth + 1 || r.top < nav.bottom - 1 || r.bottom > footer.top + 1
      })
      return {
        off,
        currentVisible: active.left >= category.left - 1 && active.right <= category.right + 1,
        tabsVisible: category.top >= nav.bottom - 1,
        toolsSeparate:
          (controls.right <= confirm.left + 1 && controls.left >= box('.bc-details').right - 1) ||
          (controls.top >= box('.bc-details').bottom && controls.right <= confirm.left + 1),
      }
    })
    console.log(width, JSON.stringify(observations))
    assert.deepEqual(observations, { off: [], currentVisible: true, tabsVisible: true, toolsSeparate: true })
  }
  await action('arFull')
  await shot('inspect-phone')
  await back()
  await nav('back')
  await el('[data-sw=home]').waitFor()
  const after = await profile()
  assert.deepEqual(after, before)
  await page.setViewportSize({ width: 1280, height: 720 })
  await nav('bench')
  await search(library[13].code)
  await tap('.bc-go')
  await el('.sw-ports').waitFor()
  assert.match(await el('.sw-mod-tally').innerText(), /型号预览/)
  const optic = gearId('optic', 1)
  await tap('[data-part=optic]')
  await tap('[data-uid="buy:' + optic + '"]')
  const buy = el('[data-lobby=editCommit]')
  assert.match(await buy.innerText(), /购买入库/)
  const cost = Number((await buy.locator('.ws-price').innerText()).replaceAll(',', ''))
  assert.ok(cost > 0)
  assert.deepEqual(await profile(), before)
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/workshop')),
    buy.click(),
  ])
  const result = await response.json()
  assert.ok(response.ok(), result.error)
  const bought = result.profile
  assert.equal(bought.credits, before.profile.credits - cost)
  assert.deepEqual(bought.stash, [...before.profile.stash, optic])
  assert.deepEqual(bought.layout.stash.slice(0, -1), before.profile.layout.stash)
  assert.deepEqual(bought.gear, before.profile.gear)
  assert.deepEqual(bought.gearUids, before.profile.gearUids)
  const uid = bought.layout.stash.at(-1).uid
  await el('.ws-shelf [data-uid="' + uid + '"]').waitFor()
  assert.equal(await page.locator('[role=dialog]:visible').count(), 0)
  await shot('preview-bought')
  await back()
  await el('.ws-overview').waitFor()
  await nav('editSave')
  await el('.bf-check').waitFor()
  assert.ok((await el('.ft-slot [data-slot=weapon]').innerText()).includes(library[13].code))
  assert.deepEqual(await profile(), { profile: bought, revision: result.revision })
  assert.deepEqual(problems, [])
  console.log('Catalog online passed. Only the selected accessory was purchased and stored.')
} catch (err) {
  await page?.screenshot({ path: join(output, 'error.png') })
  throw err
} finally {
  await browser?.close()
  await host?.close()
  await rm(dir, { recursive: true, force: true })
}
