// Verify the packaged game with the network disconnected, using only UI actions.
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { PROFILE_KEY } from '../src/application/profile.js'
import { gameStats, gameDamage } from '../src/simulation/gameStats.js'
const out = (process.env.ART_QA || 'output/online-test/attributes') + '/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.stack)
})
const n = (s) => page.locator(s).first()
const tap = (s) => n(s).click()
const act = (k) => tap('[data-action="' + k + '"]:visible')
const shot = async (key, wait = 320) => {
  await page.waitForTimeout(wait)
  await page.screenshot({ path: out + key + '.png' })
}
const dialog = 'dialog[data-attributes]'
const pause = (ms) => page.waitForTimeout(ms)
const back = () => page.keyboard.press('Escape')
const state = () => page.evaluate((k) => localStorage.getItem(k), PROFILE_KEY)
const summary = async () => JSON.parse(await n('.ga-summary').getAttribute('data-attr-state'))
page.setDefaultTimeout(9000)
try {
  await page.goto(new URL('../随时随地搜打撤.html', import.meta.url).href, { timeout: 60000 })
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  const before = await state()
  await act('loadout')
  await tap('.ft-equipment [data-slot=weapon]')
  await shot('fit-weapon', 680)
  assert.equal(await page.locator('.ga-line').count(), 6)
  await tap('[data-attr-open=range]')
  await n(dialog).waitFor()
  await shot('damage-first')
  await back()
  await n(dialog).waitFor({ state: 'detached' })
  assert.equal(await page.locator('.ft-products').count(), 1)
  await tap('.ft-choice-actions [data-fit=edit]')
  await shot('bench', 640)
  const originalGear = (await summary()).gear
  await tap('[data-find-attachment]')
  await shot('parts-index')
  assert.ok(
    await n('.ai-meta label').evaluate(
      (el) => el.clientHeight < parseFloat(getComputedStyle(el).lineHeight) * 1.5,
    ),
  )
  assert.ok(await n('.ai-meta input').evaluate((el) => el.clientWidth <= 23))
  await tap('[data-ai-query="4倍"]')
  assert.equal(await page.locator('[data-ai-item]').count(), 1)
  await tap('[data-ai-item=modoptic4]')
  await n('.kt-choice.ai-located').waitFor()
  assert.deepEqual((await summary()).gear, originalGear)
  await shot('parts-optics')
  await tap('[data-find-attachment]')
  await n('dialog.ai-sheet input[type=search]').fill('消音')
  assert.equal(await page.locator('[data-ai-item]').count(), 1)
  await tap('[data-ai-item=modmuzzle1]')
  await n('.kt-choice.ai-located').waitFor()
  await shot('parts-muzzle')
  await tap('[data-find-attachment]')
  await back()
  await n('dialog.ai-sheet').waitFor({ state: 'detached' })
  assert.deepEqual((await summary()).gear, originalGear)
  console.log('离线配件图鉴可搜索、定位，Esc 返回且不修改草稿')
  await act('ktSlot-device')
  await act('ktTry-2')
  await act('ktSlot-barrel')
  await act('ktTry-2')
  await act('ktSlot-stock')
  await act('ktTry-2')
  const draft = (await summary()).gear
  assert.equal(draft.device, 2)
  assert.equal(draft.barrel, 2)
  assert.equal(draft.stock, 2)
  const s = gameStats(draft)
  assert.equal(await page.locator('.ga-line').count(), 6)
  await tap('[data-attr-more]')
  await shot('bench-edited')
  assert.ok(
    await n('.kt-summary').evaluate(
      (el) => el.getBoundingClientRect().bottom <= el.closest('.kt-work').getBoundingClientRect().bottom + 1,
    ),
  )
  await tap('[data-attr-open=damage]')
  await shot('damage')
  const input = n('[data-attr-distance]')
  await input.focus()
  await page.keyboard.press('Home')
  for (let i = 0; i < 65; i++) await page.keyboard.press('ArrowRight')
  assert.equal(await input.inputValue(), '65')
  for (const region of ['head', 'body', 'limb'])
    assert.equal(Number(await n('[data-ga-zone=' + region + ']').textContent()), gameDamage(s, 65, region))
  await shot('distance')
  for (const tab of ['control', 'handling', 'stability', 'hip']) {
    await tap('[data-attr-tab=' + tab + ']')
    await shot(tab)
  }
  await tap('[data-attr-tab=handling]')
  await tap(dialog + ' [data-attr-module]')
  await shot('module')
  assert.ok((await n(dialog).innerText()).includes(String(gameStats(draft, true).adsMs)))
  await tap(dialog + ' [data-attr-reset]')
  assert.ok((await n(dialog).innerText()).includes(String(gameStats({ weapon: 1 }).adsMs)))
  await back()
  await n(dialog).waitFor({ state: 'detached' })
  assert.deepEqual((await summary()).gear, draft)
  console.log('预配装、离线改装台、5 个分类、距离读数、模块预览和初始值通过')
  await act('tryDraft')
  await n('.trial-score').waitFor()
  await shot('trial', 750)
  await page.keyboard.press('l')
  await page.waitForFunction(() => document.querySelector('#kitModule.active'))
  await page.mouse.down({ button: 'right' })
  await page.keyboard.down('Shift')
  await n('#focusMeter.steady').waitFor()
  await shot('focus', 420)
  await page.keyboard.up('Shift')
  await page.mouse.up({ button: 'right' })
  await pause(300)
  await page.mouse.down()
  await pause(460)
  await page.mouse.up()
  await shot('trial-scored', 560)
  const scores = await page.locator('.trial-score b').allTextContents()
  console.log('虚拟计分结果', scores)
  assert.ok(Number(scores[0]) > 0 && Number(scores[1]) > 0)
  await page.keyboard.press('g')
  await pause(100)
  assert.equal(Number(await n('.trial-score b').textContent()), 0)
  await back()
  await n('.kt-attributes').waitFor()
  assert.deepEqual((await summary()).gear, draft)
  assert.equal(await state(), before)
  for (const [tier, name] of [
    [1, 'red-dot'],
    [2, 'holo'],
    [4, '2x'],
    [3, '3x'],
    [6, '8x'],
    [5, 'panorama'],
  ]) {
    await act('ktSlot-optic')
    await act('ktTry-' + tier)
    if (tier === 1) {
      await act('ktSlot-muzzle')
      await act('ktTry-1')
    }
    const preview = (await summary()).gear
    await shot('preview-' + name, 420)
    await act('tryDraft')
    await n('.trial-score').waitFor()
    await page.mouse.down({ button: 'right' })
    await n('#focusMeter').waitFor()
    await shot('trial-' + name, 470)
    const zoom = [3, 4, 6].includes(tier)
    assert.equal(await n('#opticalMask').isVisible(), zoom)
    const text = await n('#viewMode').textContent()
    if (tier === 4) {
      assert.match(text, /2×/)
      await page.keyboard.press('x')
      await pause(350)
      assert.match(await n('#viewMode').textContent(), /4×/)
      await shot('trial-4x')
    }
    await page.mouse.up({ button: 'right' })
    await pause(290)
    assert.equal(await n('#opticalMask').isVisible(), false)
    await back()
    await n('.kt-attributes').waitFor()
    assert.deepEqual((await summary()).gear, preview)
    assert.equal(await state(), before)
  }
  console.log('六种瞄具模型和视图、2/4 倍切换、返回草稿通过')
  await act('ktBring')
  await n('.ft-page').waitFor()
  assert.equal(await state(), before)
  assert.deepEqual(errors, [])
  console.log('未购买组合试用、屏息、命中统计、清除和退回原草稿通过，存档未改变')
} catch (error) {
  await shot('fault', 0)
  throw error
} finally {
  await browser.close()
}
