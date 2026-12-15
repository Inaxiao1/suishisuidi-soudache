// Run only for the editorial review, on the opt-in games tab. The browser
// loads each publisher's public game preview normally. No files are imported
// into the game or extracted from the publisher.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { library } from '../../src/armory.js'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { scenes } from '../visual-review/critique.mjs'
const sources = JSON.parse(
  await readFile(new URL('../visual-review/references.json', import.meta.url), 'utf8'),
)
const videoFrames = JSON.parse(await readFile('output/online-test/game-look/footage/sources.json', 'utf8'))
const out = resolve('实机截图/美术升级/三作对照')
const dest = resolve('output/online-test/art-refresh/current/qa')
await Promise.all([out, dest].map((d) => mkdir(d, { recursive: true })))
const items = library.filter((item) => item.slot === 'primary' || item.slot === 'sidearm')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1820, height: 985 } })
const errors = [],
  report = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(6500)
const action = (k) =>
  page
    .locator('[data-do=' + k + ']:visible')
    .first()
    .click()
const select = (i) => page.locator('[data-pick="' + i + '"]').click()
async function check(name, linkA, linkB, group, record) {
  const image = '.pane:not([hidden]) .trio img'
  await page.mouse.move(4, 4)
  const ready = () =>
    page.waitForFunction(
      (sel) => {
        const imgs = [...document.querySelectorAll(sel)]
        return imgs.length === 3 && imgs.every((i) => i.complete && i.naturalWidth > 320)
      },
      image,
      { timeout: 14000 },
    )
  try {
    await ready()
  } catch {
    await action('refs')
    await action('refs')
    try {
      await ready()
    } catch {}
  }
  const sizes = await page
    .locator(image)
    .evaluateAll((imgs) => imgs.map((i) => [i.naturalWidth, i.naturalHeight]))
  const captions = await page
    .locator('.pane:not([hidden]) .ref-caption a')
    .evaluateAll((list) => list.map((el) => el.href))
  assert.deepEqual(captions, linkA ? [linkA.link, linkB.link] : [linkB.link])
  const expected = linkA
    ? [
        [linkA.width, linkA.height],
        [1664, 832],
        [linkB.width, linkB.height],
      ]
    : [
        [record.width, record.height],
        [1600, 900],
        [linkB.width, linkB.height],
      ]
  const complete = JSON.stringify(expected) === JSON.stringify(sizes)
  report.push({ name, sizes, expected, complete, group, captions })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(140)
  console.log(name, complete ? 'OK' : JSON.stringify(sizes))
  if (complete) await page.screenshot({ type: 'jpeg', quality: 96, path: join(out, name + '.jpg') })
}
try {
  await page.goto(pathToFileURL(resolve('武器库美术升级对照.html')).href + '#games/0', { timeout: 70000 })
  await action('refs')
  for (const [i, row] of items.entries()) {
    if (i) await select(row.id)
    const { df, mw } = sources.refs[row.id]
    const tags = await page.locator('#games .card-caption span').allTextContents()
    const group = tags.filter((v) => v === '同名条目').length
    await check(String(i + 1).padStart(2, '0') + '-' + row.code, df, mw, group)
  }
  await page.locator('[data-tab=scene]').click()
  await action('references')
  for (const [i, s] of scenes.entries()) {
    if (i) await select(i)
    await check(
      '场景-' + String(i + 1).padStart(2, '0') + '-' + s.name,
      null,
      sources.scenes[s.mw],
      -1,
      videoFrames[s.source],
    )
  }
  await action('refs')
  assert.equal(await page.locator('[data-remote]').count(), 0)
  assert.deepEqual(errors, [])
  assert.deepEqual(
    [2, 1, 0].map((count) => report.filter((r) => r.group === count).length),
    [7, 10, 11],
  )
  console.log('Verified', report.filter((r) => r.complete).length, 'of', report.length)
  if (report.some((r) => !r.complete)) process.exitCode = 1
} finally {
  await writeFile(join(dest, 'links.json'), JSON.stringify({ errors, report }, null, 2))
  await browser.close()
}
