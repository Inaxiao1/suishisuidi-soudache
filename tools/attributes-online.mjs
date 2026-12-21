// Run after online:build. Real browser, loopback-only host and disposable DB.
// Nothing in this flow purchases, confirms or persists equipment changes.
import { inspectDraft } from './prop-art/inspect.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { openWeb } from '../server/web.js'
import { openProfiles } from '../server/profiles.js'
import { seedFitting } from './fitting-fixture.mjs'
import { deposit } from '../src/cargo.js'
import { gearId } from '../src/kitCatalog.js'
import { gameDamage, gameStats } from '../src/simulation/gameStats.js'

const dir = await mkdtemp(join(tmpdir(), 'spillway-attributes-'))
const shots = resolve(process.env.ART_QA || 'output/online-test/attributes')
let host, browser
try {
  await mkdir(shots, { recursive: true })
  host = await openWeb({
  fixtureAccounts: true,
    host: '127.0.0.1',
    port: 0,
    publicDir: resolve('output/online/public'),
    dataDir: dir,
  })
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server'] })
  const desktop = { width: 1280, height: 720 }
  const page = await browser.newPage({ viewport: desktop })
  const errors = []
  page.setDefaultTimeout(13000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  const el = (selector) => page.locator(selector).first()
  const tap = (selector) => el(selector).click()
  const click = (id) => tap('[data-lobby="' + id + '"]')
  const back = () => page.keyboard.press('Escape')
  const shot = async (name, ms = 300) => {
    await page.waitForTimeout(ms)
    await page.screenshot({ path: join(shots, 'online-' + name + '.png') })
  }
  const profile = async () => {
    const response = await page.request.post(host.origin + '/api/state', {
      headers: { Origin: host.origin },
      data: {},
    })
    assert.ok(response.ok())
    const data = await response.json()
    assert.ok(data.profile)
    return data.profile
  }
  const summary = () => el('.ga-summary').evaluate((n) => JSON.parse(n.dataset.attrState))
  const read = (key) =>
    el('.ga-summary [data-attr-open=' + key + '] .ga-amount').evaluate((n) =>
      Number.parseFloat(n.textContent),
    )
  const shop = async (k, t) => {
    await tap('[data-part=' + k + ']')
    await tap('[data-uid="buy:' + gearId(k, t) + '"]')
    assert.equal((await summary()).gear[k], t)
    assert.ok(
      await el('.sw-ports').evaluate((el) => {
        const { left, width } = el.getBoundingClientRect()
        return left === 0 && width === innerWidth && el.closest('#ops').scrollWidth === innerWidth
      }),
      'rolling the shelf must not move the overlay',
    )
    await click('editInstall')
  }
  const dialog = el('dialog[data-attributes]')
  const tab = (id) => tap('dialog [data-attr-tab=' + id + ']')
  const open = async (id) => {
    await tap('.ga-summary [data-attr-open=' + id + ']')
    await dialog.waitFor()
    assert.equal(
      await el('dialog [data-attr-tab][aria-pressed=true]').getAttribute('data-attr-tab'),
      id === 'range' ? 'damage' : id,
    )
  }
  const close = async () => {
    await back()
    await dialog.waitFor({ state: 'detached' })
  }
  await page.goto(host.origin)
  await el('[name=name]').fill('流域')
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/register')),
    click('register'),
  ])
  assert.ok(response.ok())
  const { user } = await response.json()
  await click('saved')
  seedFitting(dir, user.id)
  const db = openProfiles(join(dir, 'players.sqlite'))
  let index
  try {
    const q = db.visit(user.id, (p) => {
      // An already modified item gives the test three distinct states:
      // bare model, original from storage and uncommitted draft.
      assert.ok(deposit(p, gearId('weapon', 1), { attached: { optic: { id: gearId('optic', 2) } } }))
    }).profile
    index = q.stash.length - 1
  } finally {
    db.close()
  }
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 45000 })
  const initial = await profile()
  await click('stash')
  await tap('.sw-cell[data-index="' + index + '"]')
  const stock = await summary()
  assert.equal(stock.gear.optic, 2)
  assert.equal(stock.folded, true)
  await tap('[data-attr-more]')
  assert.equal(await page.locator('.ga-secondary:visible').count(), 6)
  await shot('stock')
  await open('handling')
  await close()
  await click('workshop')
  await el('.sw-leader path[d]').waitFor({ state: 'attached' })
  await shot('overview', 520)
  await tap('[data-part=topRail]')
  await shot('slot', 500)
  await click('editFilter')
  await tap('[data-filter=owned]')
  assert.equal(await el('[data-lobby=editInstall]').isDisabled(), true)
  await click('editFilter')
  await tap('[data-filter=high]')
  const prices = (await page.locator('.sw-choices .ws-price').allTextContents()).map((text) =>
    Number(text.replaceAll(',', '')),
  )
  assert.ok(prices.length > 1 && prices.every(Number.isFinite))
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => b - a),
  )
  await back()
  assert.equal(await page.locator('.sw-ports .altered').count(), 0)
  await click('editStats')
  assert.deepEqual((await summary()).base, stock.gear)
  await tap('[data-find-attachment]')
  await tap('[data-ai-query="红点"]')
  assert.ok((await page.locator('[data-ai-item]').count()) >= 2)
  await shot('parts-index')
  assert.ok(
    await el('.ai-meta label').evaluate(
      (el) => el.clientHeight < parseFloat(getComputedStyle(el).lineHeight) * 1.5,
    ),
  )
  await tap('[data-ai-item=modoptic1]')
  await el('.sw-choices .ai-located[data-item-id=modoptic1]').waitFor()
  assert.deepEqual((await summary()).gear, stock.gear)
  await shot('parts-optics')
  await tap('[data-find-attachment]')
  await tap('[data-ai-query="全息"]')
  await tap('[data-ai-item=modoptic2]')
  await el('.sw-choices .ai-located[data-item-id=modoptic2]').waitFor()
  await tap('[data-find-attachment]')
  await back()
  await el('dialog.ai-sheet').waitFor({ state: 'detached' })
  assert.deepEqual((await summary()).gear, stock.gear)
  await back()
  await shop('device', 2)
  await shop('stock', 2)
  await shop('barrel', 2)
  await shop('frontGrip', 1)
  await shop('mag', 2)
  await el('.sw-leader path[d]').waitFor({ state: 'attached' })
  await el('[data-lobby=editSave]:enabled').waitFor()
  if (process.argv.includes('--trial')) {
    const pending = await page.locator('.sw-ports .altered').count()
    assert.ok(pending >= 5)
    for (let round = 0; round < 2; round++) {
      await click('editTrial')
      await el('#hud.trial .trial-score').waitFor({ timeout: 90000 })
      assert.equal(await page.locator('.trial-score').count(), 1)
      if (!round) {
        await shot('trial', 700)
        await back()
      } else await tap('.ws-range button')
      await el('.sw-ports .altered').waitFor()
      assert.equal(await page.locator('.trial-score').count(), 0)
      assert.equal(await page.locator('.sw-ports .altered').count(), pending)
    }
    assert.deepEqual(await profile(), initial)
  }
  await click('editStats')
  const draft = await summary()
  const stats = gameStats(draft.gear)
  assert.ok(stats.hasModule)
  assert.equal(await read('handling'), stats.handling)
  assert.ok(await page.locator('.ga-summary .ga-delta').count())
  await shot('workshop', 650)
  await inspectDraft(page, shots, 'online-studio')
  await click('editCompare')
  assert.deepEqual((await summary()).gear, stock.gear)
  assert.equal(await page.locator('.ga-summary .ga-delta').count(), 0)
  await shot('original')
  await click('editCompare')
  assert.deepEqual((await summary()).gear, draft.gear)
  await click('library')
  await el('input[name=bookName]').waitFor()
  await back()
  await el('input[name=bookName]').waitFor({ state: 'hidden' })
  await el('.sw-mod-attributes').waitFor()
  await open('range')
  const distance = el('[data-attr-distance]')
  assert.equal(Number(await distance.inputValue()), stats.range)
  await distance.press('ArrowRight')
  for (const zone of ['head', 'body', 'limb']) {
    assert.equal(
      Number(await el('[data-ga-zone=' + zone + ']').textContent()),
      gameDamage(stats, stats.range + 1, zone),
    )
  }
  await shot('damage')
  for (const key of ['control', 'handling', 'stability', 'hip']) {
    await tab(key)
    await el('[data-ga-detail]').waitFor()
    await shot(key)
  }
  await tap('dialog [data-attr-module]')
  await tab('handling')
  assert.ok(
    (await el('[data-ga-detail=adsMs]').innerText()).includes(String(gameStats(draft.gear, true).adsMs)),
  )
  await tap('dialog [data-attr-reset]')
  assert.equal(await el('dialog [data-attr-module]').isDisabled(), true)
  assert.ok((await el('[data-ga-detail=adsMs]').innerText()).includes(String(gameStats({ weapon: 1 }).adsMs)))
  await shot('bare')
  await tap('dialog [data-attr-reset]')
  await close()
  assert.equal(await read('handling'), gameStats(draft.gear, true).handling)
  await tap('.ga-summary [data-attr-module]')
  assert.equal(await read('handling'), stats.handling)
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('workshop-small', 500)
  await inspectDraft(page, shots, 'online-narrow')
  await back()
  await shot('narrow')
  await click('editStats')
  await el('.sw-mod-attributes').waitFor()
  await shot('narrow-summary')
  await open('damage')
  await shot('narrow-damage')
  await tab('stability')
  await shot('narrow-stability')
  await close()
  assert.equal(await el('.sw-mod-attributes').isVisible(), true)
  await back()
  await el('.sw-mod-attributes').waitFor({ state: 'hidden' })
  await back()
  await el('.sw-mod-view').waitFor({ state: 'detached' })
  await page.setViewportSize(desktop)
  await el('.sw-cell').waitFor()
  const after = await profile()
  for (const key of ['credits', 'stash', 'layout', 'gear', 'gearUids', 'templates'])
    assert.deepEqual(after[key], initial[key], key)
  assert.deepEqual(errors, [])
  console.log('Passed online attributes, desktop + mobile, no profile mutation.')
} finally {
  await browser?.close()
  await host?.close()
  await rm(dir, { recursive: true, force: true })
}
