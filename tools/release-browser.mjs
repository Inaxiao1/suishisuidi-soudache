// Open the distributable files, never the operator's profile or live server.
import { chromium } from 'playwright-core'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { gameName, offlineFilename } from '../src/branding.js'
import { openWeb } from '../server/web.js'

const folder = resolve(process.env.RELEASE_CHECK_DIR || 'output/online-test/release')
const local = resolve(process.env.RELEASE_GAME || offlineFilename)
const online = resolve(process.env.RELEASE_WEB || 'output/online/public')
const profile = await mkdtemp(join(tmpdir(), 'soudache-release-'))
const problems = []
const layouts = []
let browser, host
await mkdir(folder, { recursive: true })
const desktop = { width: 1600, height: 900 }
const monitor = (page) => {
  page.setDefaultTimeout(16000)
  page.on('pageerror', (e) => problems.push(e.message.slice(0, 140)))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(0, 140))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
}
const snap = async (page, name, wait = 530) => {
  if (!['valley', 'map'].includes(name)) await page.mouse.move(3, 3)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(wait)
  await page.screenshot({ path: join(folder, name + '.jpg'), type: 'jpeg', quality: 94 })
  console.log('Captured', name)
}
async function layout(page, online) {
  const bar = online ? '.sw-nav' : '.op-bar'
  const brand = online ? '.sw-wordmark b' : '.op-brand'
  assert.ok((await page.locator(brand).first().textContent()).includes(gameName))
  const sizes = online
    ? [1600, 1280, 1160, 1024, 960, 860, 768, 640, 390, 360]
    : [1600, 1440, 1280, 1161, 1152, 1024, 960]
  for (const width of sizes) {
    await page.setViewportSize({
      width,
      height: width < 600 ? 830 : Math.max(680, Math.round((width * 9) / 16)),
    })
    await page.waitForTimeout(175)
    const report = await page.evaluate(
      ([bar, brand]) => {
        const b = document.querySelector(bar),
          m = document.querySelector(brand)
        const range = document.createRange()
        range.selectNodeContents(m)
        const line = range.getBoundingClientRect()
        const height = parseFloat(getComputedStyle(m).fontSize)
        return {
          width: innerWidth,
          bar: b.scrollWidth - b.clientWidth,
          brandH: Math.round(line.height),
          font: height,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }
      },
      [bar, brand],
    )
    layouts.push({ barSelector: bar, ...report })
    console.log(bar, report.width, report.bar, report.brandH, report.font, report.overflow)
    if ([1280, 1024, 960, 768, 390, 360].includes(width))
      await snap(page, (online ? 'room' : 'solo') + '-' + width, 200)
  }
  await page.setViewportSize(desktop)
  await page.waitForTimeout(250)
}
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const game = await browser.newPage({ viewport: desktop, offline: true })
  monitor(game)
  await game.goto(pathToFileURL(local).href, { timeout: 90000 })
  await game.waitForFunction(() => window.ready, null, { timeout: 95000 })
  assert.equal(await game.title(), gameName)
  await snap(game, 'lobby', 1200)
  await layout(game, false)
  const nav = (k) =>
    game
      .locator('[data-action="' + k + '"]:visible')
      .first()
      .click()
  for (const screen of ['stash', 'loadout', 'armory']) {
    await nav(screen)
    if (screen === 'armory') {
      await nav('arItem-1')
      await game.locator('.ar-card.sel canvas[data-design="1"][data-ready=true]').waitFor()
    }
    await snap(game, screen)
    if (screen === 'loadout') await game.keyboard.press('Escape')
    else await nav('ready')
    await game.locator('#play').waitFor()
  }
  await nav('play')
  await game.locator('#hud').waitFor({ timeout: 35000 })
  await snap(game, 'valley', 2300)
  await game.keyboard.press('m')
  await snap(game, 'map', 500)
  await game.close()

  host = await openWeb({ host: '127.0.0.1', port: 0, publicDir: online, dataDir: profile })
  const lobby = await browser.newPage({ viewport: desktop })
  monitor(lobby)
  await lobby.goto(host.origin)
  await lobby.locator('[name=name]').first().waitFor()
  assert.equal(await lobby.title(), gameName + ' · 多人在线')
  await snap(lobby, 'login')
  await lobby.locator('[name=name]').first().fill('山谷旅人')
  const tap = (k) =>
    lobby
      .locator('[data-lobby="' + k + '"]:visible')
      .first()
      .click()
  await tap('register')
  await tap('saved')
  await lobby.waitForFunction(() => window.ready, null, { timeout: 90000 })
  await snap(lobby, 'lobby-online', 1100)
  await layout(lobby, true)
  await lobby.close()
  await writeFile(join(folder, 'results.json'), JSON.stringify({ layouts, problems }, null, 2))
  assert.deepEqual(problems, [])
  assert.deepEqual(
    layouts.filter((l) => l.bar > 1 || l.overflow > 1),
    [],
  )
  console.log('Release verified', gameName)
} finally {
  await browser?.close()
  await host?.close()
  await rm(profile, { recursive: true, force: true })
}
