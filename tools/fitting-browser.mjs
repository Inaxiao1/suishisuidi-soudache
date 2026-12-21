// Reference-frame regression. This process only provisions a disposable local
// directory. The actual flows are driven through the release build and its API.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { openWeb } from '../server/web.js'
import { seedFitting } from './fitting-fixture.mjs'
import { levels, meleeItems } from '../src/kitCatalog.js'
import { kitQuote, outfit } from '../src/kit.js'
import { planEntries } from '../src/planLibrary.js'
import { recall } from '../src/fitting/data.js'
import { packingList } from '../src/packingList.js'

const dir = await mkdtemp(join(tmpdir(), 'spillway-outfit-'))
const shots = 'output/online-test/fit'
await mkdir(shots, { recursive: true })
const host = await openWeb({
  fixtureAccounts: true,
  host: '127.0.0.1',
  port: 0,
  publicDir: resolve('output/online/public'),
  dataDir: dir,
})
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server'] })
const desktop = { width: 1280, height: 720 }
const page = await browser.newPage({ viewport: desktop })
const errors = []
page.setDefaultTimeout(14500)
page.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e.message)
})
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text().slice(0, 195))
})
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
})
const el = (selector) => page.locator(selector).first()
const tap = async (selector) => el(selector).click()
const click = (id) => tap((id === 'review' ? '.ft-order ' : '') + '[data-fit="' + id + '"]')
const back = () => page.keyboard.press('Escape')
const open = (slot) => tap('.ft-slot [data-fit=inspect][data-slot=' + slot + ']')
const shot = async (name, ms = 380) => {
  await page.waitForTimeout(ms)
  await page.screenshot({ path: join(shots, name + '.png') })
}
const ready = () => page.waitForFunction(() => window.ready, null, { timeout: 45000 })
const commit = async (op, action) => {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/' + op)),
    action(),
  ])
  const data = await response.json()
  assert.ok(response.ok(), data.error)
  return data
}
const state = async () => {
  const resp = await page.request.post(host.origin + '/api/state', {
    headers: { Origin: host.origin },
    data: {},
  })
  assert.ok(resp.ok())
  return resp.json()
}
async function geometry(selector) {
  return page
    .locator(selector)
    .evaluateAll((els) =>
      Object.fromEntries(
        els.map((el) => [
          el.className,
          ['x', 'y', 'width', 'height'].map((k) => Math.round(el.getBoundingClientRect()[k])),
        ]),
      ),
    )
}
function near(boxes, ref, tolerance = 2) {
  for (const [name, expected] of Object.entries(ref)) {
    const pos = boxes[name]
    assert.ok(
      pos && expected.every((n, i) => Math.abs(pos[i] - n) <= tolerance),
      name + ' ' + pos + ' expected ' + expected,
    )
  }
}
async function visible(selector) {
  const off = await page.locator(selector).evaluateAll((rows) =>
    rows
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return !(
          r.left >= -1 &&
          r.top >= -1 &&
          r.right <= innerWidth + 1 &&
          r.bottom <= innerHeight + 1 &&
          r.width &&
          r.height
        )
      })
      .map((el) => el.className),
  )
  assert.deepEqual(off, [], selector + ' 在当前尺寸越界 ' + off)
}
async function checkSelectionFooter(destination) {
  assert.equal(await page.locator('.ft-foot').count(), 1)
  assert.equal(await page.locator('.ft-foot nav, .ft-add, .ft-avatar, [data-portrait]').count(), 0)
  const footer = page.locator('.bf-foot')
  assert.equal(await footer.locator('button').count(), 1)
  assert.ok((await footer.locator('[data-fit=back]').innerText()).includes(destination))
  await visible('.bf-foot, .bf-foot > *, .ft-choice-actions button')
  const aligned = await footer.evaluate((bar) => {
    const rect = bar.getBoundingClientRect()
    const panels = document.querySelectorAll('.ft-products, .ft-descriptor, .ft-choice-actions, .ft-issue .ft-order')
    return (
      Math.abs(rect.bottom - innerHeight) < 1 &&
      bar.scrollWidth <= bar.clientWidth + 1 &&
      [...panels].every((node) => node.getBoundingClientRect().bottom <= rect.top)
    )
  })
  assert.ok(aligned, '选择页底栏应贴住屏幕下沿，并避开物品列表与操作按钮')
}
const wallet = () => el('.ft-bank strong').innerText()
const price = () => el('.ft-order .ft-accent span').innerText()
const role = (slot) => el('.ft-slot [data-fit=inspect][data-slot=' + slot + ']').getAttribute('aria-label')
const book = (index) => tap('[data-plan="' + index + '"]')
const active = () => el('.ft-plans [aria-pressed=true]').getAttribute('data-plan')
const waitDialog = () => el('.ft-dialog').waitFor({ state: 'detached' })
const columns = '.ft-plans,.ft-carrier,.ft-equipment,.ft-order,.ft-foot'
try {
  await page.goto(host.origin)
  await el('[name=name]').fill('流域')
  const account = await commit('register', () => tap('[data-lobby=register]'))
  await tap('[data-lobby=saved]')
  const q = seedFitting(dir, account.user.id)
  await page.reload()
  await ready()
  await tap('[data-lobby=kit]')
  const beforeHelmet = await role('helmet')
  await open('helmet')
  await checkSelectionFooter('返回配装')
  await shot('briefing-helmet', 750)
  await tap('.ft-products [data-tier="3"]')
  await tap('.ft-choice-actions [data-fit=condition]')
  await back()
  await checkSelectionFooter('返回配装')
  await tap('.bf-foot [data-fit=back]')
  assert.equal(await role('helmet'), beforeHelmet)
  assert.equal(await page.locator('.bf-check').count(), 1)
  await click('plans')
  await book(0)
  await shot('overview', 800)
  const boxes = await geometry(columns)
  near(boxes, {
    'ft-plans': [58, 116, 150, 377],
    'ft-carrier': [235, 119, 331, 531],
    'ft-equipment': [588, 115, 176, 535],
    'ft-order': [1023, 561, 199, 89],
    'ft-foot': [0, 682, 1280, 38],
  })
  assert.deepEqual(await page.locator('.ft-plans button span').allTextContents(), [
    '上次配装',
    '当前配装',
    '11w',
    '30w',
    '50W',
    '100W',
    '200W',
  ])
  assert.deepEqual(
    (await page.locator('.ft-zone header button:first-child').allTextContents()).map((s) => s.trim()),
    ['胸挂　已用 3 格，共 13 格', '口袋　已用 5 格，共 5 格', '背包', '安全箱　已用 2 格，共 9 格'],
  )
  assert.equal(await page.locator('.ft-slot').count(), 8)
  assert.equal(await page.locator('.ft-zone-rig .ft-cell').count(), 13)
  assert.equal(await page.locator('.ft-zone-rig .ft-bin').count(), 6)
  assert.equal(await page.locator('.ft-page select,.sw-nav,.sw-stack').count(), 0)
  assert.equal(await page.locator('[data-portrait][data-ready=true]').count(), 1)
  const original = await price(),
    start = await wallet()
  assert.equal(original, kitQuote(q, recall(q, outfit(q), planEntries(q)[0])).cost.toLocaleString('en-US'))
  const gear = await role('weapon')
  const gearBefore = await role('vest')
  await page.mouse.move(1024, 348)
  await page.mouse.down()
  await page.mouse.move(1130, 388, { steps: 7 })
  assert.equal(await page.locator('.ft-orbit.turning').count(), 1)
  await page.mouse.up()
  await page.mouse.wheel(0, -210)
  await shot('orbit', 380)
  await page.mouse.dblclick(1080, 344)
  await page.waitForTimeout(500)
  console.log(
    '1280 × 720 参考落位、五个自定义名称、六个独立隔间、试装前报价及拖转通过',
    JSON.stringify(boxes),
  )
  await click('review')
  await shot('review')
  await el('[data-key=vest]').focus()
  await page.keyboard.press('Space')
  assert.equal(await el('[data-key=vest]').getAttribute('aria-checked'), 'false')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'vest')
  await page.keyboard.press('Space')
  assert.equal(await el('[data-key=vest]').getAttribute('aria-checked'), 'true')
  await click('checkAll')
  assert.equal(await el('[data-fit=confirm]').isDisabled(), true)
  await click('checkAll')
  assert.equal(await el('[data-fit=confirm]').isDisabled(), false)
  await tap('[data-key=vest]')
  assert.ok(!(await el('[data-fit=confirm]').innerText()).includes(original))
  await back()
  assert.equal(await price(), original)
  await tap('[data-fit=condition][data-slot=vest]')
  await shot('condition')
  const grade = await geometry('.ft-dialog')
  near(grade, { 'ft-dialog ft-quality': [243, 184, 795, 352] })
  await tap('[data-fit=grade][data-idx="100"]')
  await back()
  assert.equal(await price(), original)
  await tap('[data-fit=condition][data-slot=vest]')
  await tap('[data-fit=gradeDefault][data-idx="100"]')
  await click('setLife')
  assert.notEqual(await price(), original)
  assert.equal(await wallet(), start)
  await book(0)
  assert.equal(await price(), original)
  assert.equal(await page.locator('.ft-tile').count(), 9)
  await click('save')
  await shot('save')
  await click('write')
  assert.equal(await el('[data-fit=write]').innerText(), '确认覆盖')
  await back()
  await tap('[data-type=med]')
  await shot('supply', 780)
  await checkSelectionFooter('返回方案')
  near(await geometry('.ft-issue .ft-carrier,.ft-shelf,.ft-issue .ft-order'), {
    'ft-carrier': [398, 102, 334, 502],
    'ft-shelf': [742, 102, 480, 506],
    'ft-order': [1023, 614, 199, 40],
  })
  assert.equal(await page.locator('.ft-issue canvas[data-dress]').count(), 0)
  assert.equal(await page.locator('.ft-product').count(), 3)
  await tap('[data-fit=putIn][data-zone=safe]')
  await tap('[data-fit=add][data-id=aid]')
  await back()
  assert.equal(await page.locator('.ft-zone-safe .ft-tile').count(), 2)
  await tap('[data-type=ammo]')
  await shot('ammo', 780)
  assert.deepEqual(await page.locator('.ft-ammo [data-fit=add]').evaluateAll(rows => rows.map(row => row.dataset.id)),
    ['ammo9_1', 'ammo9_2', 'ammo9_3'])
  await checkSelectionFooter('返回方案')
  assert.equal(await el('.ft-minus span').innerText(), '120')
  const beforeAmmo = await el('[data-fit=acceptSupply]').innerText()
  await el('.ft-product [data-fit=add]').dragTo(el('.ft-zone-safe [data-x="2"][data-y="0"]'))
  assert.equal(await el('.ft-minus span').innerText(), '150')
  assert.equal(await page.locator('.ft-zone-safe .ft-tile').count(), 3)
  await tap('.ft-minus button')
  assert.equal(await el('.ft-minus span').innerText(), '120')
  assert.equal(await el('[data-fit=acceptSupply]').innerText(), beforeAmmo)
  await back()
  assert.equal(await price(), original)
  assert.equal(await wallet(), start)
  for (const slot of ['vest', 'rig', 'helmet', 'pack', 'weapon', 'secondary', 'melee', 'sidearm']) {
    await open(slot)
    await shot(slot, 650)
    await visible('.ft-products,.ft-descriptor,.ft-choice-actions')
    await checkSelectionFooter('返回方案')
    if (slot === 'vest') {
      await tap('.ft-products [data-tier="3"]')
      await shot('stock', 500)
      assert.ok((await el('.ft-descriptor').innerText()).includes('实物编号'))
    }
    if (slot === 'rig' || slot === 'pack') {
      await tap('.ft-products [data-tier="3"]')
      await tap('.ft-capacity button')
      const grid = slot === 'rig' ? 20 : 24
      assert.equal(await page.locator('.ft-dialog .ft-shape i').count(), grid)
      await back()
      assert.equal(await el('.ft-products [aria-pressed=true]').getAttribute('data-tier'), '3')
    }
    if (slot === 'weapon' || slot === 'secondary') {
      assert.equal(await page.locator('.ft-products [data-tier]').evaluateAll((rows) => new Set(rows.map((el) => el.dataset.tier)).size), levels.weapon)
      await page.keyboard.press('KeyE')
      assert.equal(await el('[data-fit=category][aria-pressed=true]').getAttribute('data-idx'), '0')
      await page.keyboard.press('KeyQ')
      assert.equal(await el('[data-fit=category][aria-pressed=true]').getAttribute('data-idx'), '-1')
      await tap('[data-fit=pick][data-tier="8"]')
      await tap('.ft-choice-actions [data-fit=edit]')
      await el('.sw-ports').waitFor()
      await back()
      // The editor returns to the highlighted item before leaving the picker.
      assert.equal(await el('[data-fit=pick][aria-pressed=true]').getAttribute('data-tier'), '8')
      await back()
      assert.equal(await role('weapon'), gear)
      continue
    }
    if (slot === 'melee') {
      const stamps = await page
        .locator('.ft-products canvas')
        .evaluateAll((nodes) => nodes.map((c) => c.toDataURL()))
      assert.equal(new Set(stamps).size, meleeItems.length)
    }
    await back()
  }
  assert.equal(await role('vest'), gearBefore)
  assert.equal(await active(), '0')
  assert.equal(await price(), original)
  const noSpend = await state()
  assert.deepEqual(noSpend.profile.stash, q.stash)
  assert.equal(noSpend.profile.credits, q.credits)
  console.log('8 类试选、成色取消与确认、主装备试选退出、实物来源及未结算余额通过')
  for (let i = 1; i < 5; i++) {
    await book(i)
    assert.equal(await active(), String(i))
  }
  await shot('tier5')
  await click('togglePack')
  await shot('expanded')
  assert.equal(await page.locator('.ft-zone-pack:not(.folded) .ft-tile').count(), 2)
  await book(0)
  await tap('[data-fit=capacity][data-zone=rig]')
  await shot('shape')
  await back()
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1024, 768],
    [2560, 1080],
    [844, 390],
    [390, 844],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height })
    await visible(columns)
    await open('helmet')
    await checkSelectionFooter('返回方案')
    await back()
    if (width === 1440) await shot('wide')
    if (width === 390) {
      await shot('portrait')
      await open('vest')
      await visible('.ft-products,.ft-descriptor,.ft-choice-actions')
      await shot('portrait-vest', 600)
      await back()
      for (const selector of [
        '[data-fit=condition][data-slot=vest]',
        '[data-fit=save]',
        '[data-fit=review]',
        '[data-type=med]',
      ]) {
        await tap(selector)
        if (selector.includes('med')) {
          await visible('.ft-issue .ft-carrier,.ft-shelf,.ft-issue .ft-order')
          await shot('portrait-supply', 680)
        } else await visible('.ft-dialog,.ft-dialog .ft-back,.ft-dialog .ft-actions')
        await back()
      }
    }
  }
  await page.setViewportSize(desktop)
  console.log('横屏、竖屏、超宽屏布局与弹窗可见性通过')
  await book(0)
  await el('.ft-zone-rig [data-supply=plate]').dragTo(el('.ft-zone-rig [data-x="1"][data-y="0"]'))
  const at = await el('.ft-zone-rig [data-supply=plate]').evaluate((el) => el.style.gridArea)
  assert.match(at, /1\s*\/\s*2\s*\/\s*span 1\s*\/\s*span 2/)
  await tap('[data-type=ammo]')
  await tap('[data-fit=putIn][data-zone=safe]')
  await tap('[data-fit=add][data-id=ammo9_1]')
  await click('acceptSupply')
  await click('save')
  await click('write')
  await el('[name=bookName]').fill('摆位回查')
  await click('write')
  assert.equal(await el('[data-fit=write]').innerText(), '确认覆盖')
  const saved = await commit('template', () => click('write'))
  await waitDialog()
  assert.ok(
    saved.profile.templates[0][0].supplies.find(
      ([id, z, x, y, t]) => id === 'plate' && z === 'rig' && x === 1 && y === 0 && t === 1,
    ),
  )
  assert.equal(saved.profile.credits, q.credits)
  await book('current')
  assert.equal(await page.locator('.ft-tile').count(), 0)
  await book(0)
  assert.equal(await page.locator('.ft-zone-safe .ft-tile').count(), 3)
  const fee = Number((await price()).replaceAll(',', ''))
  await click('review')
  const applied = await commit('kit', () => click('confirm'))
  await waitDialog()
  assert.equal(applied.profile.credits, q.credits - fee)
  assert.equal(applied.profile.carrierLayout, 'divided')
  assert.equal(applied.profile.layout.prepared.filter((p) => p.zone === 'pocket').length, 5)
  const sort = (rows) => rows.map((r) => r.join(':')).sort()
  assert.deepEqual(sort(packingList(applied.profile)), sort(saved.profile.templates[0][0].supplies))
  await page.goto(host.origin + '/#kit=1')
  await page.reload()
  await ready()
  assert.equal(await active(), '0')
  assert.equal(await price(), '确认配装')
  assert.equal(await el('[data-plan="0"] span').innerText(), '摆位回查')
  assert.equal((await state()).profile.credits, q.credits - fee)
  assert.deepEqual(errors, [])
  console.log('格位拖放与转向、覆盖确认、重载、补购结算、配装链接、已拥有不重复计费通过')
} catch (error) {
  console.error('浏览器异常', errors.slice(0, 4))
  if ((await el('#ops').getAttribute('data-sw')) !== 'auth') await shot('browser-error', 50)
  throw error
} finally {
  await browser.close()
  await host.close()
  await rm(dir, { recursive: true, force: true })
}
