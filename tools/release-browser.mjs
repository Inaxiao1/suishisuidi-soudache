// Exercise the shipped client with an isolated account. Never touch live profiles.
import { chromium } from 'playwright-core'
import { openWeb } from '../server/web.js'
import { openProfiles } from '../server/profiles.js'
import { deposit } from '../src/cargo.js'
import { nextProject, requisition } from '../src/outpost.js'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { gameName } from '../src/branding.js'
import { gearOffer } from '../src/application/procurement.js'
import { seedFitting } from './fitting-fixture.mjs'
const dir = await mkdtemp(join(tmpdir(), 'spillway-unified-'))
const shots = resolve('output/online-test/unified')
await mkdir(shots, { recursive: true })
const host = await openWeb({
  fixtureAccounts: true,
  host: '127.0.0.1',
  port: 0,
  dataDir: dir,
  publicDir: resolve('output/online/public'),
})
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--no-proxy-server',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
  ],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.stack)
})
page.on('response', (r) => {
  if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname)
})
const el = (s) => page.locator(s).first()
const click = (k) => el('[data-lobby="' + k + '"]:visible').click()
const fit = (k) => el('[data-fit="' + k + '"]:visible').click()
const ready = () => page.waitForFunction(() => window.ready, null, { timeout: 60000 })
async function commit(op, act) {
  const [res] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/' + op)), act()])
  const result = await res.json()
  assert.ok(res.ok(), result.error)
  return result
}
async function state() {
  const res = await page.request.post(host.origin + '/api/state', {
    headers: { Origin: host.origin },
    data: {},
  })
  assert.ok(res.ok())
  return res.json()
}
// A raid changes the context and available actions, never the location of the
// equipment or carried items. Compare actual CSS pixels at each breakpoint.
const sizes = [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [1024, 768],
  [844, 390],
  [1280, 720],
]
async function inventoryLayout() {
  const layouts = {}
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    // Resolve and measure in one browser task. A heartbeat can replace the
    // previous node between a locator lookup and a second evaluate call.
    await el('.wh-room').waitFor({ state: 'visible' })
    const layout = await page.evaluate(() => {
      const root = document.querySelector('.wh-room')
      const rect = (el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x, y, width, height].map(Math.round)
      }
      const boxes = (selector) => [...root.querySelectorAll(selector)].map(rect)
      const carried = root.querySelector('.wh-carried .wh-scroll')
      carried.scrollTop = 0
      return {
        columns: boxes('.wh-equipped, .wh-carried, .wh-stored, .rp-pane'),
        gear: boxes('.wh-wear, .wh-safe'),
        sections: boxes('.wh-carried header, .wh-section'),
        grids: boxes('.wh-carried .sw-grid'),
        items: boxes('.wh-carried .sw-cell'),
        overflow: carried.scrollWidth - carried.clientWidth,
      }
    })
    assert.ok(
      layout.columns.every(([, , w, h]) => w > 0 && h > 0),
      'empty layout ' + width,
    )
    assert.equal(layout.gear.length, 9)
    assert.equal(layout.grids.length, 4)
    assert.ok(layout.overflow <= 1, JSON.stringify({ width, height, layout }))
    layouts[width] = layout
  }
  return layouts
}

async function shot(name) {
  await page.waitForTimeout(800)
  // This fixture uses fixed names so the assertion only covers game-authored copy.
  assert.doesNotMatch(await page.locator('body').innerText(), /[\/／]/u, name)
  await page.screenshot({ path: join(shots, name + '.jpg'), quality: 91 })
  console.log(name)
}
// Test the same home controls at both extremes before exercising the full raid.
async function checkLobby() {
  const party = el('.sw-party')
  const summary = el('.sw-party > summary')
  const custom = el('.sw-custom summary')
  const field = el('#invite-code')
  const before = await state()
  const visible = async (selector) => {
    const node = el(selector)
    assert.ok(await node.isVisible(), selector)
    assert.ok(
      await node.evaluate((e) => {
        const r = e.getBoundingClientRect()
        return (
          r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
          e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        )
      }),
      selector + ' covered or outside viewport',
    )
  }
  for (const [width, height] of [[1920, 884], [1366, 768], [1024, 768], [844, 390], [640, 360], [390, 844], [360, 720], [1440, 810]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(250)
    assert.equal(await party.evaluate((d) => d.open), false)
    assert.equal(await field.isVisible(), false)
    assert.equal(await el('.sw-deploy .sw-cta').innerText(), '行前备战')
    assert.equal(await page.locator('.sw-create button:visible').count(), 1)
    await visible('.sw-party > summary')
    await visible('.sw-deploy .sw-cta')
    await visible('.sw-wallet')
    await visible('.sw-nav [data-lobby=bench]')
    assert.equal(await page.locator('.sw-wallet .ft-coin').count(), 1)
    assert.ok(!(await el('#ops').innerText()).includes('◈'))
    await shot('home-' + width)
    await summary.click()
    await visible('#invite-code')
    await visible('[data-lobby=squad][data-size="3"]')
    await field.fill('abc123')
    await custom.click()
    await el('[data-lobby=create]').scrollIntoViewIfNeeded()
    await visible('[data-lobby=create]')
    if (width === 1440 || width === 390) await shot('rooms-' + width)
    await page.keyboard.press('Escape')
    assert.ok(await field.isVisible())
    await page.keyboard.press('Escape')
    assert.ok(!(await field.isVisible()))
    await summary.click()
    assert.equal((await field.inputValue()).toUpperCase(), 'ABC123')
    await field.fill('')
    await summary.click()
    await visible('.sw-deploy .sw-cta')
  }
  await page.evaluate(() => { location.hash = 'join=ab12cd' })
  await field.waitFor({ state: 'visible' })
  assert.equal(await field.inputValue(), 'AB12CD')
  await page.keyboard.press('Escape')
  await page.evaluate(() => history.replaceState(null, '', '/'))
  await el('.sw-summary').click()
  await el('.wh-room').waitFor()
  await visible('.wh-carried .sw-money')
  assert.ok(await el('.wh-carried .sw-money .ft-coin').isVisible())
  await page.keyboard.press('Escape')
  await visible('.sw-deploy .sw-cta')
  const after = await state()
  assert.equal(after.room, null)
  assert.deepEqual(after.profile, before.profile)
  assert.deepEqual(errors, [])
  console.log('Lobby navigation, invitation and responsive controls OK')
}

async function checkWarehouse(user) {
  const { seedWorkshopAccount } = await import('./copy-browser.mjs')
  const { worth } = await import('../src/cargo.js')
  const q = seedWorkshopAccount(dir, user.id)
  const esc = () => page.keyboard.press('Escape')
  const at = (key) => el('[data-sw="' + key + '"]').waitFor()
  const wear = (key) => el('.wh-wear[data-slot="' + key + '"]')
  const cell = (n) => el('.sw-grid [data-from=stash][data-index="' + n + '"]')
  const uid = (v) => '#' + v.slice(-6).toUpperCase()
  const serial = async (v) => assert.ok((await el('.sw-mod-tally').innerText()).includes(uid(v)))
  const leaveSavedWorkshop = async (v) => {
    await el('#ops:not([aria-busy=true]) .ws-overview .sw-mod-tally').waitFor()
    await serial(v)
    assert.equal(await page.locator('[data-lobby=editReset]').count(), 0)
    await click('editBack')
  }
  const target = (v) => el('.bc-list [data-target="' + v + '"]').click()
  await page.reload()
  await ready()
  await click('stash')
  for (const k of ['helmet', 'vest', 'pack', 'rig', 'sidearm', 'secondary', 'melee', 'weapon']) {
    await wear(k).click()
    await el('.wh-drawer').waitFor()
    if (k === 'weapon') {
      await shot('worn-item')
      await page.setViewportSize({ width: 390, height: 844 })
      await click('sell')
      await el('[role=dialog] [data-lobby=confirm]').waitFor()
      await shot('phone-sale')
      await click('cancel')
      await page.setViewportSize({ width: 1440, height: 810 })
    }
    if (k === 'helmet') await click('back')
    else await esc()
    assert.equal(await page.locator('.wh-drawer').count(), 0)
    await at('stash')
  }
  await wear('helmet').click()
  await click('chooseWear')
  await el('[data-fitting=helmet]').waitFor()
  await esc()
  await at('stash')
  await click('settings')
  await click('back')
  await at('stash')
  await click('bench')
  await el('.ft-catalog-tools').waitFor()
  await esc()
  await at('stash')
  await click('actor')
  await esc()
  await at('stash')
  await click('kit')
  await fit('warehouse')
  const idx = q.layout.stash.findIndex((p) => p.condition === 35)
  await cell(idx).click()
  await click('consign')
  await at('market')
  await click('back')
  await at('stash')
  await click('back')
  await el('.bf-check').waitFor()
  await esc()
  await at('home')
  console.log('warehouse return paths ok')
  await click('stash')
  const stored = q.layout.stash.findIndex((p) => p.attached?.mag)
  const copy = q.layout.stash[stored]
  await cell(stored).click()
  await click('workshop')
  await serial(copy.uid)
  await click('editBack')
  await at('stash')
  await el('.wh-drawer').waitFor()
  await click('plan')
  const modify = () => el('.bc-go').click()
  await click('bench')
  await at('bench')
  assert.equal(await page.locator('.sw-ports').count(), 0)
  assert.equal(await el('.bc-list [aria-pressed=true]').getAttribute('data-target'), q.gearUids.weapon)
  await shot('choose-weapon')
  await el('[data-bc=import]').click()
  await el('input[name=benchCode]').fill('invalid')
  await el('[data-bc=apply]').click()
  assert.match(await el('.bc-message').innerText(), /无效/)
  await el('input[name=benchCode]').fill('DL2-01-01101100')
  await el('[data-bc=apply]').click()
  await at('bench')
  assert.match(await el('[data-bc=presets]').innerText(), /已导入/)
  await modify()
  await serial(q.gearUids.weapon)
  await el('[data-lobby=editReset]').waitFor()
  await click('editBack')
  await el('[data-bc=presets]').click()
  await el('[data-bc=preset][data-index="-1"]').click()
  assert.deepEqual((await state()).profile, q)
  await modify()
  await serial(q.gearUids.weapon)
  await shot('current-weapon')
  await click('editClear')
  await click('editPicker')
  await el('.bc-discard').waitFor()
  await esc()
  await serial(q.gearUids.weapon)
  await click('editReset')
  await click('editPicker')
  await target(copy.uid)
  await modify()
  await serial(copy.uid)
  await click('editBack')
  assert.equal(await el('.bc-list [aria-pressed=true]').getAttribute('data-target'), copy.uid)
  await el('.bc-groups [data-index="2"]').click()
  await shot('models')
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1280, 720],
    [1920, 884],
  ]) {
    await page.setViewportSize({ width, height })
    if (width === 390 || width === 1920) await shot('models-' + width)
    for (const selector of ['.bc-list', '.bc-groups', '.bc-details', '.bc-go']) {
      assert.ok(
        await el(selector).evaluate((node) => {
          const r = node.getBoundingClientRect()
          return (
            r.top >= 0 &&
            r.right <= innerWidth + 1 &&
            r.bottom <= innerHeight + 1 &&
            r.width > 30 &&
            r.height > 22
          )
        }),
        selector,
      )
    }
  }
  await page.setViewportSize({ width: 2736, height: 1260 })
  await page.locator('.bc-list button').nth(1).click()
  await el('[data-bc-scroll=stats]').evaluate((el) => {
    el.scrollTop = el.scrollHeight * 0.66
  })
  await shot('catalog-details')
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.locator('.bc-list button').last().click()
  await modify()
  assert.match(await el('.sw-mod-tally').innerText(), /预览/)
  await esc()
  await at('bench')
  await esc()
  await el('.bf-check').waitFor()
  await fit('discard')
  await fit('warehouse')
  assert.deepEqual((await state()).profile, q)
  const dragToStock = async (slot) => {
    const grid = el('.sw-grid[data-zone=stash]')
    await grid.evaluate((node) => {
      node.parentElement.scrollTop = node.parentElement.scrollHeight
    })
    const box = await grid.boundingBox()
    return commit('inventory', () =>
      wear(slot).dragTo(grid, {
        sourcePosition: { x: 6, y: 6 },
        targetPosition: { x: box.width / 18, y: box.height * 0.85 },
      }),
    )
  }
  const moved = await dragToStock('weapon')
  const old = moved.profile.layout.stash.at(-1)
  assert.deepEqual([old.uid, old.attached.mag.uid, old.x, old.y], [q.gearUids.weapon, q.gearUids.mag, 0, 8])
  assert.equal(moved.profile.gear.weapon, 0)
  await shot('stowed-weapon')
  await click('bench')
  await el('.bc-list').waitFor()
  assert.equal(await page.locator('.sw-ports').count(), 0)
  await esc()
  await at('stash')
  const second = await commit('inventory', () => cell(q.stash.length).dragTo(wear('secondary')))
  assert.equal(second.profile.gearUids.secondary, old.uid)
  assert.equal(second.profile.gearUids['secondary.mag'], old.attached.mag.uid)
  await wear('secondary').click()
  await click('workshop')
  await el('.sw-ports').waitFor()
  await serial(old.uid)
  assert.match(await el('.sw-mod-tally').innerText(), /副武器/)
  await shot('secondary-editor')
  await esc()
  await at('stash')
  if (await el('.wh-drawer').count()) await esc()
  await dragToStock('secondary')
  const restored = await commit('inventory', () => cell(q.stash.length).dragTo(wear('weapon')))
  assert.deepEqual(restored.profile.gearUids, q.gearUids)
  await dragToStock('helmet')
  const equipped = await commit('inventory', () => cell(q.stash.length).click({ button: 'right' }))
  assert.equal(equipped.profile.gearUids.helmet, q.gearUids.helmet)
  console.log('bidirectional equipment drag ok')
  await wear('weapon').click()
  await click('workshop')
  await click('editClear')
  const saved = await commit('kit', () => click('editSave'))
  await leaveSavedWorkshop(q.gearUids.weapon)
  await at('stash')
  assert.equal(saved.profile.gearUids.weapon, q.gearUids.weapon)
  assert.equal(saved.profile.gear.mag, 0)
  assert.equal(saved.profile.layout.stash.at(-1).uid, q.gearUids.mag)
  await esc()
  await click('bulk')
  await cell(stored).click()
  await click('bulkSell')
  await el('.wh-sale-list').waitFor()
  assert.match(await el('.wh-sale-list').innerText(), /含 3 件/)
  await shot('sale-confirmation')
  await esc()
  await esc()
  assert.equal((await state()).revision, saved.revision)
  await cell(stored).click()
  await click('sell')
  const sold = await commit('inventory', () => click('confirm'))
  assert.equal(sold.profile.credits, saved.profile.credits + worth([q.stash[stored]], [copy]))
  await wear('weapon').click()
  await click('sell')
  const none = await commit('inventory', () => click('confirm'))
  assert.equal(none.profile.gear.weapon, 0)
  await page.reload()
  await ready()
  assert.deepEqual((await state()).profile, none.profile)
  await click('bench')
  await el('.bc-list').waitFor()
  await esc()
  await at('home')
  await click('stash')
  await click('bench')
  const row = el(`.bc-list [data-copy="${stored}"]`)
  await row.click()
  await modify()
  await serial(none.profile.layout.stash[stored].uid)
  await click('editClear')
  await commit('workshop', () => click('editSave'))
  await leaveSavedWorkshop(none.profile.layout.stash[stored].uid)
  await el('.ft-catalog-tools').waitFor()
  assert.equal(await row.getAttribute('aria-pressed'), 'true')
  await esc()
  await at('stash')
  await click('tasks')
  await click('back')
  await at('home')
  console.log('workshop selection, equipped save, sales and persistence ok')

  // A catalogue model must never be purchased as a side effect. Check that
  // its new loose sight has a stable identity when fitted to a different gun.
  const before = (await state()).profile
  assert.equal(before.stash.includes('modweapon5'), false)
  const { cost } = gearOffer(before, 'modoptic1')
  await click('bench')
  await target('modweapon5')
  await el('[data-bc=edit][data-part=optic]').click()
  await el('[data-uid="buy:modoptic1"]').click()
  const { profile: loose } = await commit('workshop', () => click('editCommit'))
  assert.deepEqual(loose.stash, [...before.stash, 'modoptic1'])
  assert.deepEqual(loose.gearUids, before.gearUids)
  assert.equal(loose.credits, before.credits - cost)
  const sight = loose.layout.stash.at(-1).uid
  assert.ok(sight)
  await el(`.ws-shelf [data-uid="${sight}"][aria-pressed=true]`).waitFor()
  assert.equal(await page.locator('[role=dialog]:visible').count(), 0)
  await shot('loose-received')
  await esc()
  await el('.ws-overview').waitFor()
  await esc()
  await el('.bc-list [data-target=modweapon5][aria-pressed=true]').waitFor()
  await esc()
  await at('home')
  await click('stash')
  const { profile: secondGun } = await commit('inventory', () => cell(stored).dragTo(wear('secondary')))
  await wear('secondary').click()
  await click('workshop')
  await el('[data-part=guard]').click()
  await el('[data-uid="buy:modguard1"]').click()
  await click('editInstall')
  await el('[data-part=optic]').click()
  await el(`[data-uid="${sight}"]`).click()
  const { profile: fitted } = await commit('kit', () => click('editCommit'))
  assert.equal(fitted.credits, secondGun.credits)
  assert.equal(fitted.gearUids['secondary.optic'], sight)
  assert.equal(fitted.gearUids.secondary, secondGun.gearUids.secondary)
  assert.equal(fitted.gearUids['secondary.guard'], undefined)
  assert.equal(fitted.layout.stash.some((pos) => pos.uid === sight), false)
  await el('.ws-shelf [data-item-id=modoptic1][aria-pressed=true]').waitFor()
  await esc()
  await el('.ws-overview [data-part=guard].altered').waitFor()
  await el('.ws-overview [data-part=optic].filled:not(.altered)').waitFor()
  await click('editReset')
  await leaveSavedWorkshop(secondGun.gearUids.secondary)
  await el('.wh-drawer').waitFor()
  await page.reload()
  await ready()
  assert.deepEqual((await state()).profile, fitted)
  assert.deepEqual(errors, [])
  console.log('未持有枪型单买入库、指定实物免费装副武器、预装隔离与刷新持久化通过')
}

const selectFacility = (key) => el(`[data-lobby=facility][data-key="${key}"]`).click()
async function selectSupply() {
  await click('market')
  await el('[data-mx=group][data-value="补给"]').click()
  await el('[data-mx=item][data-value=aid]').click()
  await el('[data-mx=source][data-value=system][aria-pressed=true]').waitFor()
}
async function checkFacilities(user) {
  await click('base')
  for (const [width, height] of [[1024, 660], [390, 844], [844, 390], [1440, 810]]) {
    await page.setViewportSize({ width, height })
    for (const key of ['store', 'med', 'tech', 'trade', 'archive', 'gallery', 'work']) {
      await selectFacility(key)
      const overflow = await page.locator('.fo-base, .fo-detail, .fo-project, .fo-tools').evaluateAll(
        (panels) => panels.map((e) => e.scrollWidth - e.clientWidth))
      assert.deepEqual(overflow, [0, 0, 0, 0], key + ' at ' + width)
      if (key === 'work' || (width === 1440 && key === 'med')) await shot(key + '-' + width)
    }
  }
  await el('.fo-project [data-lobby=findMaterial][data-key=wire]').click()
  await el('[data-mx=item][data-value=wire][aria-pressed=true]').waitFor()
  await page.keyboard.press('Escape')
  await el('[data-lobby=facility][data-key=work][aria-pressed=true]').waitFor()
  const tracked = await commit('inventory', () => el('[data-kind=track]').click())
  assert.equal(tracked.profile.goal, 'work')
  await el('[data-kind=craft][data-key="0"]:enabled').click()
  const made = await commit('inventory', () => click('confirm'))
  assert.equal(made.profile.stash.includes('wire'), false)
  assert.equal(made.profile.layout.stash.at(-1).source, 'craft')
  assert.ok(made.profile.layout.stash.at(-1).bound)
  await el('[data-kind=craft][data-key="0"]:disabled').waitFor()
  await selectFacility('gallery')
  const exhibit = () => el('[data-kind=exhibit][data-key=watch]').click()
  const shown = await commit('inventory', exhibit)
  assert.ok(shown.profile.exhibits.watch)
  await el('[data-kind=exhibit][data-key=watch]').filter({ hasText: '收回' }).waitFor()
  const returned = await commit('inventory', exhibit)
  assert.deepEqual(returned.profile.exhibits, {})
  assert.ok(returned.profile.stash.includes('watch'))
  await selectSupply()
  assert.equal(await page.locator('.mx-row').count(), 5)
  await el('[data-mx=amount][data-value="2"]').click()
  await el('[data-mx=buy]:enabled').click()
  await el('[role=dialog][aria-label=确认补购]').waitFor()
  await shot('confirm')
  await click('cancel')
  assert.equal((await state()).revision, returned.revision)
  await el('[data-mx=buy]:enabled').click()
  const paid = await commit('inventory', () => click('confirm'))
  assert.equal(paid.profile.credits, returned.profile.credits - 2900)
  assert.deepEqual(paid.profile.stash.slice(-2), ['aid', 'aid'])
  assert.ok(paid.profile.layout.stash.slice(-2).every((entry) => entry.bound))
  await el('[data-mx=tab][data-value=history]').click()
  await el('.mx-empty').waitFor()
  // Simulate an extraction in the temporary account. Exercise all spending in the UI.
  const db = openProfiles(join(dir, 'players.sqlite'))
  let plan, order
  try {
    db.visit(user.id, (q) => {
      q.credits = 30000
      plan = nextProject(q, 'store')
      order = requisition(q)
      q.stamps[plan.site] = 1
      for (const id of ['relay', 'relay', 'wire', 'wire', 'part'])
        assert.ok(deposit(q, id, { source: 'raid' }))
    })
  } finally {
    db.close()
  }
  await page.reload()
  await ready()
  await click('base')
  await el('[data-lobby=facility][data-key=work][aria-pressed=true]').waitFor()
  const stopped = await commit('inventory', () => el('[data-kind=track]').click())
  assert.equal(stopped.profile.goal, null)
  await el('[data-kind=track][data-key=work]').waitFor()
  await selectFacility('store')
  await el('[data-kind=upgrade]:enabled').click()
  await shot('upgrade')
  const upgraded = await commit('inventory', () => click('confirm'))
  assert.equal(upgraded.profile.baseLevels.store, 1)
  assert.equal(upgraded.profile.stamps[plan.site], 0)
  assert.equal(upgraded.profile.stash.includes('relay'), false)
  await el('.fo-hero b').filter({ hasText: '108 格' }).waitFor()
  await el('[data-kind=benefit]:enabled').click()
  const trained = await commit('inventory', () => click('confirm'))
  assert.equal(trained.profile.levels[0], 1)
  assert.equal(trained.profile.credits, 18000)
  await selectFacility('archive')
  await el('.fo-tools [data-lobby=tasks]').click()
  await el('[data-kind=deliver]:enabled').click()
  const delivered = await commit('inventory', () => click('confirm'))
  assert.equal(delivered.profile.credits, trained.profile.credits + order.amount)
  await el('[data-kind=deliver]:disabled').waitFor()
  await page.keyboard.press('Escape')
  await el('[data-lobby=facility][data-key=archive][aria-pressed=true]').waitFor()
  await el('.fo-tools').filter({ hasText: '本期已交付' }).waitFor()
  await page.reload()
  await ready()
  assert.deepEqual((await state()).profile, delivered.profile)
  assert.deepEqual(errors, [])
  console.log('Verified facilities, capacity, production, collection, delivery and fixed-price purchases')
}

async function checkFullGame(user) {
  await click('actor')
  await el('[data-fitting=profile]').waitFor()
  await page.keyboard.press('Escape')
  await el('[data-sw=home]').waitFor()
  assert.equal(await page.locator('[data-lobby=armory]').count(), 0)
  await click('bench')
  await el('.bc-go').click()
  await el('.sw-ports').waitFor()
  await click('editBack')
  await el('.ft-catalog-tools').waitFor()
  await click('back')
  await click('market')
  await el('[data-sw=market]').waitFor()
  await click('home')
  await click('tasks')
  await el('.sv-card').waitFor()
  await click('base')
  await shot('base')
  await selectFacility('med')
  await commit('inventory', () => el('[data-kind=track][data-key=med]').click())
  assert.equal((await state()).profile.goal, 'med')
  await click('settings')
  await el('[data-setting=motion]').fill('75')
  await selectSupply()
  await shot('supply')
  await el('[data-mx=buy]:enabled').click()
  await el('[role=dialog]').waitFor()
  const pending = await state()
  await commit('inventory', () => click('confirm'))
  assert.equal((await state()).profile.credits, pending.profile.credits - 1450)
  await click('home')
  await click('kit')
  await shot('briefing')
  await page.keyboard.press('l')
  await el('.ft-plans').waitFor()
  await shot('plans')
  await page.keyboard.press('Escape')
  await el('.bf-check').waitFor()
  await page.keyboard.press('Tab')
  await el('.wh-room').waitFor()
  await shot('stash')
  const initial = await state()
  await click('bulk')
  const slot = initial.profile.stash.indexOf('wire')
  await el('[data-from=stash][data-index="' + slot + '"]').click()
  await click('bulkSell')
  await click('cancel')
  assert.equal((await state()).revision, initial.revision)
  await click('bulkSell')
  const sold = await commit('inventory', () => click('confirm'))
  assert.equal(sold.profile.stash.length, initial.profile.stash.length - 1)
  assert.ok(sold.profile.credits > initial.profile.credits)
  const before = await state()
  const index = before.profile.stash.indexOf('aid')
  assert.ok(index >= 0)
  const source = el('.sw-grid[data-zone=stash] .sw-cell[data-index="' + index + '"]')
  const dest = el('.sw-grid[data-zone=pack]')
  const moved = await commit('inventory', () => source.dragTo(dest, { targetPosition: { x: 14, y: 14 } }))
  assert.equal(moved.profile.stash.length, before.profile.stash.length - 1)
  assert.equal(moved.profile.prepared.at(-1), 'aid')
  const pos = moved.profile.layout.prepared.at(-1)
  assert.deepEqual([pos.zone, pos.x, pos.y], ['pack', 0, 0])
  await page.reload()
  await ready()
  await click('stash')
  await el('[data-zone=pack] [data-from=pack]').waitFor()
  assert.deepEqual((await state()).profile.layout.prepared.at(-1), pos)
  await click('kit')
  await fit('acceptKit')
  await el('.sw-create').waitFor()
  await click('stash')
  await commit('inventory', () => click('sort'))
  await click('home')
  const queued = await commit('create', () => click('queue'))
  assert.equal(queued.room.phase, 'queued')
  await el('[data-queue-time]').waitFor()
  await shot('matching')
  await commit('leave', () => click('leave'))
  assert.equal((await state()).room, null)
  await click('stash')
  const back = await commit('inventory', () => el('[data-from=pack]').click())
  assert.equal(back.profile.stash.length, before.profile.stash.length)
  await click('home')
  assert.equal(await page.locator('[data-lobby=start]').count(), 0)
  await click('kit')
  await el('[data-fit=acceptKit]').waitFor()
  assert.equal((await state()).room, null)
  await page.keyboard.press('Escape')
  await el('.sw-create').waitFor()
  assert.equal((await state()).room, null)
  seedFitting(dir, user.id)
  await page.reload()
  await ready()
  await click('kit')
  await fit('plans')
  await el('[data-plan="0"]').click()
  await shot('preset')
  await page.keyboard.press('Escape')
  await el('[data-fit=discard]').waitFor()
  const previewValue = await el('.bf-identity div').innerText()
  const inStock = await state()
  await page.keyboard.press('Tab')
  await commit('inventory', () => click('sort'))
  await el('[data-lobby=back]').click()
  await el('[data-fit=discard]').waitFor()
  assert.equal(await el('.bf-identity div').innerText(), previewValue)
  await fit('discard')
  assert.equal(await page.locator('[data-fit=discard]').count(), 0)
  assert.notEqual(await el('.bf-identity div').innerText(), previewValue)
  assert.equal((await state()).profile.credits, inStock.profile.credits)
  await fit('plans')
  await el('[data-plan="0"]').click()
  await page.keyboard.press('Escape')
  await fit('acceptKit')
  await el('[data-fit=confirm]').waitFor()
  await commit('kit', () => fit('confirm'))
  await el('.sw-create').waitFor()
  await shot('approved')
  await click('stash')
  await shot('equipped')
  await click('kit')
  await shot('loaded')
  const total = await el('.bf-identity div').innerText()

  await el('.sw-nav [data-lobby=stash]').click()
  const warehouseLayout = await inventoryLayout()
  await shot('warehouse-720')
  await click('bulk')
  await click('extras')
  await shot('bulk')
  await click('bulk')
  await el('[data-from=stash]').click()
  await shot('details')
  await click('dismiss')
  await click('home')
  await el('[data-lobby=start]:enabled').waitFor()
  await click('start')
  await el('#hud').waitFor({ timeout: 75000 })
  await page.keyboard.press('Tab')
  await el('.wh-carried section').waitFor()
  await el('.wh-room [data-dress=safe][data-ready]').waitFor({ state: 'attached' })
  assert.deepEqual(await inventoryLayout(), warehouseLayout)
  assert.equal(await page.locator('#online-panel [data-lobby], #online-panel [data-transfer]').count(), 0)
  assert.ok(await el('.wh-carried .sw-money .ft-coin').isVisible())
  await shot('in-raid')
  console.log('仓库与局内的装备、分区、物资格位对齐', sizes)
  await page.setViewportSize({ width: 1440, height: 810 })
  await shot('in-raid-810')
  await page.setViewportSize({ width: 1280, height: 720 })
  const weight = await el('[data-rp=mass]').innerText()
  const value = await el('[data-rp=worth]').innerText()
  assert.ok(total.includes(weight.split(' ')[0]), total + ' vs ' + weight)
  assert.ok(total.includes(value.trim()), total + ' vs ' + value)

  const counts = await page.locator('.wh-carried section>header span').allTextContents()
  assert.deepEqual(
    counts.map((s) => s.replaceAll(' ', '')),
    ['已用3格，共13格', '已用5格，共5格', '已用0格，共12格', '已用2格，共9格'],
  )
  const cartridge = el('[data-zone=safe] [data-room-action=pick]')
  await el('.wh-carried .wh-scroll').evaluate((node) => (node.scrollTop = node.scrollHeight))
  const offset = () => el('.wh-carried .wh-scroll').evaluate((e) => e.scrollTop)
  const scrolled = await offset()
  assert.ok(scrolled > 0)
  await cartridge.click()
  await el('[data-room-action=restore]').waitFor()
  assert.equal(await offset(), scrolled)
  await shot('in-raid-safe')
  await page.keyboard.press('Tab')
  await page.keyboard.press('m')
  await el('[data-action=cert-2]').click()
  await page.locator('#toast').waitFor({ state: 'hidden' })
  await shot('map')
  await el('[data-action=layer-4]').click()
  await el('[data-action=route-4]').click()
  await el('.mapExit.chosen #conditionE').waitFor()
  await shot('map-b1')
  await el('#atlasQuery').fill('联合办公区')
  await el('#atlasMatches button').click()
  await el('.mapExit.chosen #conditionE').waitFor()
  await shot('map-office')
  await page.keyboard.press('m')
  await page.keyboard.press('p')
  const action = (k) => el('[data-room-action="' + k + '"]').click()
  await action('abandon')
  await action('confirm')
  await el('.rp-results').waitFor()
  await shot('results')
  await action('stash')
  await el('.wh-room').waitFor({ timeout: 45000 })
  await click('home')
  await el('.sw-create').waitFor()
  const settled = await state()
  assert.equal(settled.room, null)
  assert.equal(settled.profile.runs, 1)
  assert.equal(settled.profile.stash.filter((x) => x === 'ammo').length, 2)
  assert.equal(settled.profile.goal, 'med')
  assert.deepEqual(errors, [])
  console.log('Verified shared inventory, confirmation, preset, navigation and persistence')
}
try {
  await page.goto(host.origin)
  assert.equal(await page.title(), gameName)
  await el('[name=name]').fill('山岚')
  const { user } = await commit('register', () => click('register'))
  await click('saved')
  await ready()
  assert.equal(await page.locator('.sw-nav [data-lobby=kit]').count(), 0)
  assert.deepEqual(await page.locator('.sw-nav nav button').allTextContents(),
    ['开始游戏', '仓库', '特战干员', '部门', '交易行', '特勤处', '改枪台'])
  if (process.argv.includes('--facilities')) await checkFacilities(user)
  else if (process.argv.includes('--lobby')) await checkLobby()
  else if (process.argv.includes('--warehouse')) await checkWarehouse(user)
  else {
    await shot('home')
    await checkFullGame(user)
  }
} catch (e) {
  await shot('error')
  console.error((await page.locator('#ops').innerText()).slice(0, 460))
  throw e
} finally {
  await browser.close()
  await host.close()
  await rm(dir, { recursive: true, force: true })
}
