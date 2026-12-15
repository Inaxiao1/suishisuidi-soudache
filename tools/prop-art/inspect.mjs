import assert from 'node:assert/strict'
import { join } from 'node:path'
// Exercise the shared reader through the published UI, without editing an item.
export async function inspectDraft(page, dest, key = 'studio') {
  const dialog = 'dialog.art-inspect[open]'
  const pause = (ms) => page.waitForTimeout(ms)
  const click = (selector) =>
    page
      .locator(selector + ':visible')
      .first()
      .click()
  const capture = async (name) => {
    await page.mouse.move(4, 4)
    await pause(380)
    await page.screenshot({ type: 'jpeg', quality: 96, path: join(dest, key + name + '.jpg') })
  }
  const get = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-attr-state]')].map((n) => n.getAttribute('data-attr-state')),
    )
  const before = await get()
  assert.ok(before.length)
  await click('[data-art-open]')
  await page.locator(dialog).waitFor({ timeout: 3500 })
  await page.waitForFunction(() => document.querySelector('.art-inspect strong')?.innerText.trim().length > 0)
  await capture('')
  const size = page.viewportSize()
  const x = size.width * 0.5,
    y = size.height * 0.5
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + size.width * 0.082, y - size.height * 0.052, { steps: 8 })
  await page.mouse.up()
  await page.mouse.wheel(0, -374)
  await pause(240)
  const scale = await page.locator(dialog + ' output').textContent()
  assert.ok(parseInt(scale) > 140, scale + ' zoom')
  await page.keyboard.down('Shift')
  await page.mouse.down()
  await page.mouse.move(x + size.width * 0.15, y + size.height * 0.07, { steps: 9 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await capture('-detail')
  await click('[data-art-flip]')
  await pause(500)
  await click('[data-art-spin]')
  assert.equal(await page.locator('[data-art-spin]').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('f')
  assert.equal(await page.locator('[data-art-spin]').getAttribute('aria-pressed'), 'false')
  assert.equal(await page.locator(dialog + ' output').textContent(), scale)
  await click('[data-art-spin]')
  await page.locator('.art-orbit').dblclick()
  assert.equal(await page.locator(dialog + ' output').textContent(), '100%')
  assert.equal(await page.locator('[data-art-spin]').getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog.art-inspect').count(), 0)
  assert.deepEqual(await get(), before)
  assert.ok(await page.locator('[data-art-open]').evaluate((button) => document.activeElement === button))
  await page.keyboard.press('v')
  await page.locator(dialog).waitFor({ timeout: 3500 })
  await click('[data-art-more]')
  assert.equal(await page.locator(dialog + ' output').textContent(), '125%')
  await click('[data-art-less]')
  await click('[data-art-close]')
  assert.deepEqual(await get(), before)
  console.log('Studio controls OK', scale, 'draft unchanged')
}
