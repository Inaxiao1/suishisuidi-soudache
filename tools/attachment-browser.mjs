import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const out = 'output/online-test/attributes/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (name) => page.screenshot({ path: out + name + '.png' })
  await page.goto(new URL('../配件图鉴.html', import.meta.url).href)
  const search = page.locator('[type=search]')
  const rows = page.locator('[data-ai-item]')
  for (const width of [1280, 860, 390]) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 780 })
    await page.locator('[data-ai-reset]').first().click()
    await shot('directory-' + width)
    assert.equal(await rows.count(), 58)
    assert.deepEqual(
      await rows.evaluateAll((els) =>
        els
          .filter(
            (el) =>
              el.scrollWidth > el.clientWidth + 1 ||
              el.scrollHeight > el.clientHeight + 1 ||
              !el.querySelector('svg'),
          )
          .map((el) => el.dataset.aiItem),
      ),
      [],
    )
    assert.ok(await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    for (const [q, n] of [
      ['红点', 5],
      ['全息', 1],
      ['4倍', 1],
      ['消音', 1],
      ['四倍镜', 1],
      ['４Ｘ', 1],
      ['4×', 1],
      ['全息镜', 1],
      ['红点 侧置', 3],
      ['找不到', 0],
    ]) {
      await search.fill(q)
      assert.equal(await rows.count(), n, q)
    }
    await page.locator('[data-ai-query="4倍"]').click()
    assert.ok((await rows.first().getAttribute('href')).includes('/items/accaccscope/'))
    await search.fill('')
    await page.locator('select').selectOption('optic')
    assert.equal(await rows.count(), 6)
    await shot('directory-optics-' + width)
  }
  await page.goto(new URL('../装备手册.html', import.meta.url).href)
  await page.locator('#query').fill('四倍镜')
  assert.equal(await page.locator('#match').innerText(), '1 件')
  assert.deepEqual(errors, [])
  console.log('58 件独立图鉴、原名与简称、检索别名、3 种视口及装备手册通过')
} finally {
  await browser.close()
}
