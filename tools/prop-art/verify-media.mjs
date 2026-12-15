// Check the on-disk review folder with the network disconnected. Works on
// an extracted private review package as well as at the repository root.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { library } from '../../src/armory.js'
import { scenes } from '../visual-review/critique.mjs'

const folder = resolve(process.argv[2] || '.')
const shots = resolve('output/online-test/art-refresh/current/qa/media')
await mkdir(shots, { recursive: true })
const file = join(folder, '武器库美术升级对照.html')
const items = library.filter((d) => d.slot === 'primary' || d.slot === 'sidearm')
const pictures = items.map((r, i) => String(i + 1).padStart(2, '0') + '-' + r.code + '.jpg')
const settings = scenes.map((r, i) => '场景-' + String(i + 1).padStart(2, '0') + '-' + r.name + '.jpg')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 940 } })
page.setDefaultTimeout(6500)
const log = { failures: [], remote: [], checked: [], film: [], sizes: [], motion: [] }
page.on('pageerror', (e) => log.failures.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) log.remote.push(r.url())
})
page.on('requestfailed', (r) => {
  if (/\.jpg$/.test(r.url())) log.failures.push(r.url())
})
const action = (id) => page.locator(`[data-do="${id}"]:visible`).first().click()
const locator = (s) => page.locator(s).first()
const pause = (ms) => page.waitForTimeout(ms)
const snap = async (key) => {
  // macOS can reuse tiles from the last viewport until its video compositor settles.
  await page.mouse.move(0, 2)
  await pause(225)
  await page.screenshot({ path: join(shots, key + '.jpg'), type: 'jpeg', quality: 93 })
}
async function showPicture(name) {
  await page.waitForFunction((name) => {
    const i = document.querySelector('#light[open] img')
    return (
      i?.complete &&
      i.naturalWidth === 1820 &&
      i.naturalHeight === 985 &&
      decodeURIComponent(i.src).endsWith('/' + name)
    )
  }, name)
  assert.ok(await locator('#light img').isVisible())
}
async function checkSet(files) {
  await action('stills')
  for (let i = 0; i < files.length; i++) {
    if (i) await action('next-still')
    await showPicture(files[i])
    assert.equal(await locator('#still-count').textContent(), i + 1 + ' / ' + files.length)
    log.checked.push(files[i])
    if (!i) await snap('strip-' + files.length)
  }
  await page.keyboard.press('ArrowRight')
  await showPicture(files[0])
  await action('prev-still')
  await showPicture(files.at(-1))
  await page.keyboard.press('ArrowLeft')
  await showPicture(files.at(-2))
  await action('large')
  const zoom = await locator('#light img').evaluate((i) => i.style.transform)
  assert.match(zoom, /scale\(1\.25\)/)
  await action('fit')
  await page.keyboard.press('Escape')
  await locator('#light').waitFor({ state: 'hidden' })
}
async function video() {
  await action('film')
  await page.waitForFunction(() => {
    const v = document.querySelector('#playback')
    return (
      v.currentTime > 0.1 &&
      v.readyState >= 2 &&
      v.videoWidth === 1600 &&
      v.videoHeight === 900 &&
      v.duration > 49 &&
      v.duration < 53
    )
  })
  const times = [0, 14.5, 23.3, 34.9, 43.1]
  for (let i = 0; i < times.length; i++) {
    await page.locator('#chapters button').nth(i).click()
    await page.waitForFunction(
      ([t, i]) => {
        const v = document.querySelector('#playback')
        return (
          !v.paused &&
          !v.seeking &&
          v.readyState >= 2 &&
          v.currentTime >= t &&
          v.currentTime < t + 1.4 &&
          document.querySelectorAll('#chapters button')[i].getAttribute('aria-current') === 'true'
        )
      },
      [times[i], i],
    )
    log.film.push(await locator('#playback').evaluate((v) => v.currentTime))
  }
  await pause(610)
  await snap('film')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#playback').hasAttribute('src'))
  await action('film')
  await page.waitForFunction(() => document.querySelector('#playback').currentTime > 43.1)
  await locator('#playback').evaluate((v) => v.pause())
  for (const [width, height] of [
    [1600, 940],
    [1280, 720],
    [844, 390],
    [720, 820],
    [390, 844],
    [320, 560],
  ]) {
    await page.setViewportSize({ width, height })
    const metrics = await locator('#film').evaluate((el) => ({
      overflow: el.scrollWidth - el.clientWidth,
      hidden: el.querySelector('#chapters').getBoundingClientRect().bottom > innerHeight + 1,
      width: innerWidth,
    }))
    assert.ok(metrics.overflow <= 1 && !metrics.hidden, JSON.stringify(metrics))
    if (width === 390) await snap('film-mobile')
    log.sizes.push(metrics)
  }
  await action('close')
  await page.waitForFunction(() => !document.querySelector('#playback').hasAttribute('src'))
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function paired() {
  const modal = locator('#motion')
  const button = (k) => locator('#motion-' + k)
  const v = locator('#motion video')
  const pauseAt = async (item, frame) => {
    await page.waitForFunction(
      ([id, n]) => {
        const v = document.querySelector('#motion video')
        const value = Number(document.querySelector('#motion-seek').value)
        return (
          !v.seeking &&
          v.paused &&
          v.readyState >= 2 &&
          value === n &&
          Math.abs((v.currentTime - id * 5) * 60 - n) < 0.7
        )
      },
      [item, frame],
    )
    assert.equal(await button('item').inputValue(), String(item))
  }
  const checkPlaying = async (id) =>
    page.waitForFunction((id) => {
      const v = document.querySelector('#motion video')
      return (
        !v.seeking &&
        !v.paused &&
        v.readyState >= 2 &&
        v.currentTime > id * 5 + 0.05 &&
        v.currentTime < id * 5 + 4.95
      )
    }, id)
  const mark = (frame) => locator('#motion [data-frame="' + frame + '"]').click()
  await locator('[data-tab=photo]').click()
  await locator('[data-pick="7"]').click()
  await action('hands')
  await action('motion')
  await checkPlaying(7)
  assert.deepEqual(
    await v.evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)]),
    [2560, 900, 120],
  )
  await button('rate').click()
  assert.equal(await v.evaluate((v) => v.playbackRate), 0.5)
  await mark(153)
  await pauseAt(7, 153)
  await page.keyboard.press('ArrowLeft')
  await pauseAt(7, 152)
  await button('plus').click()
  await pauseAt(7, 153)
  await button('next').click()
  await pauseAt(8, 153)
  await button('prev').click()
  await pauseAt(7, 153)
  await button('rate').click()
  await button('seek').fill('286')
  await pauseAt(7, 286)
  await button('play').click()
  await page.waitForFunction(() => {
    const v = document.querySelector('#motion video')
    return v.currentTime >= 35.04 && v.currentTime < 37 && !v.seeking && !v.paused
  })
  await button('repeat').click()
  await button('seek').fill('285')
  await pauseAt(7, 285)
  await button('play').click()
  await checkPlaying(8)
  assert.equal(await button('item').inputValue(), '8')
  await button('repeat').click()
  await mark(76)
  await pauseAt(8, 76)
  for (let id = 0; id < 24; id++) {
    await button('item').selectOption(String(id))
    await pauseAt(id, 76)
    if (id === 0 || id === 7) await snap('paired-' + id)
    await mark(153)
    await pauseAt(id, 153)
    await mark(211)
    await pauseAt(id, 211)
    await mark(76)
    await pauseAt(id, 76)
    log.motion.push(id)
  }
  await button('next').click()
  await pauseAt(0, 76)
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [910, 740],
    [844, 390],
    [790, 700],
    [720, 820],
    [568, 320],
    [390, 844],
    [320, 560],
  ]) {
    await page.setViewportSize({ width, height })
    const metrics = await modal.evaluate((el) => ({
      overflow: el.scrollWidth - el.clientWidth,
      hidden: el.querySelector('.motion-actions').getBoundingClientRect().bottom > innerHeight + 1,
      width: innerWidth,
    }))
    assert.ok(metrics.overflow <= 1 && !metrics.hidden, JSON.stringify(metrics))
    if ([390, 844].includes(width)) await snap('paired-width-' + width)
  }
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#motion video').hasAttribute('src'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await locator('[data-pick="30"]').click()
  assert.equal(await page.locator('[data-do=motion]').count(), 0)
  console.log(
    '24 paired recordings seek on front, turn and reverse. Step, scrub, loop, continuous, half speed, 9 layouts OK',
  )
}
try {
  await page.goto(pathToFileURL(file).href + '#games/0', { timeout: 70000 })
  await checkSet(pictures)
  await locator('[data-tab=scene]').click()
  await action('references')
  await checkSet(settings)
  await video()
  await action('ownscene')
  await locator('#scenes .pic').click()
  await locator('#light img').waitFor()
  assert.equal(await locator('#still-steps').isVisible(), false)
  assert.equal(await locator('#light-hint').isVisible(), true)
  await action('close')
  await paired()
  for (const href of await page.locator('a[href^="./"]').evaluateAll((links) => links.map((a) => a.href)))
    await access(fileURLToPath(href))
  assert.equal(log.checked.length, 32)
  assert.deepEqual(log.remote, [])
  assert.deepEqual(log.failures, [])
  console.log('All 32 offline panels, 5 film chapters, 6 player layouts, bookmark and relative links passed.')
} catch (e) {
  await snap('error')
  throw e
} finally {
  await writeFile(join(shots, 'log.json'), JSON.stringify(log, null, 2))
  await browser.close()
}
