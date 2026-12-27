import { chromium } from 'playwright-core'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { openWeb } from '../server/web.js'
import assert from 'node:assert/strict'
import { once } from 'node:events'
// Build with node tools/build.mjs --stage=raid-recovery --toy-origin=http://127.0.0.1:15543
// Local Chrome + real room. Only the platform identity and cloud are fixtures.
const stage = process.argv[2] || 'raid-recovery'
assert.match(stage, /^[a-z0-9_-]+$/)
const folder = 'output/online-test/' + stage + '/',
  root = folder + 'output/toy/'
assert.ok(readFileSync(root + 'index.html', 'utf8').includes('http://127.0.0.1:15543/api/behavior'))
const mobile = process.argv.includes('--mobile')
const graphics = process.argv.includes('--graphics')
const shot = folder + (mobile ? 'mobile-' : '')
const origin = 'http://127.0.0.1:15544'
const toy = { id: '12345678', origins: [origin], secret: randomUUID() }
const dataDir = mkdtempSync(join(tmpdir(), 'toy-chrome-'))
const web = await openWeb({ toy, profileAuth: true, port: 15543, dataDir })
const host = createServer((req, res) => {
  const file = new URL(req.url, origin).pathname.replace('/demo/', '')
  if (!/^[a-z0-9_.-]+$|^assets\/[a-z0-9_.-]+$/i.test(file)) {
    res.writeHead(404)
    res.end()
    return
  }
  try {
    const data = readFileSync(root + file)
    res.setHeader(
      'content-type',
      { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png' }[
        file.split('.').pop()
      ] || 'application/octet-stream',
    )
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
host.listen(15544, '127.0.0.1')
await once(host, 'listening')
let browser, page
const errors = []
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--no-proxy-server',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const matches = []
  let cloud = {}
  async function freshPage() {
    page = await browser.newPage(
      mobile
        ? {
            viewport: { width: 844, height: 390 },
            hasTouch: true,
            isMobile: true,
            deviceScaleFactor: 2,
            userAgent:
              'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
          }
        : { viewport: { width: 1440, height: 810 } },
    )
    await page.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
    )
    page.setDefaultTimeout(18000)
    page.on('pageerror', (e) => {
      console.log(e.stack?.slice(0, 480))
      errors.push(e.message)
    })
    page.on('response', (r) => {
      if (r.status() >= 400) console.log('HTTP', r.url().slice(0, 100), r.status())
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text().slice(0, 200))
      if (msg.type() === 'error' && /shader error|GL_INVALID/i.test(msg.text())) errors.push(msg.text().slice(0, 200))
    })

    page.on('websocket', (ws) => matches.push(new URL(ws.url()).pathname))
    await page.exposeFunction('readSave', () => cloud)
    await page.exposeFunction('writeSave', (items) => {
      cloud = { ...cloud, ...items }
    })
    await page.route('https://s1.hdslb.com/**', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `
globalThis.toy={
 async getIdentityToken(){throw {type:'no_permission'}},
 async getUserProfile(){return {nickname:'雨林',toyOpenId:'smoke-test-raid-player'}},
 getCloudStorage:readSave,setCloudStorage:writeSave
}`,
      }),
    )
  }
  await freshPage()
  const home = origin + '/demo/index.html'
  const click = (selector) =>
    page
      .locator(selector + ':visible')
      .first()
      .click({ timeout: 12000 })
  await page.goto(home)
  if (graphics) {
    await click('[data-lobby=settings]')
    await click('[data-quality="25"]')
    await page.reload()
    await click('[data-lobby=settings]')
    await page.waitForSelector('[data-quality="25"][aria-pressed=true]')
    await page.screenshot({ path: shot + 'graphics-lobby.png' })
    await click('[data-lobby=back]')
  }
  await click('[data-lobby=kit]')
  await click('[data-fit=acceptKit]')
  await page.waitForTimeout(500)
  if (await page.locator('[data-fit=confirm]').first().isVisible()) await click('[data-fit=confirm]')
  if (graphics) {
    await click('[data-lobby=entries]')
    await click('.ep-list [data-lobby=entryPick][data-index="' + (Number(process.env.QA_ENTRY) || 0) + '"]')
    await click('.ep [data-lobby=confirm]')
  }
  await click('[data-lobby=start]')
  await page.waitForURL('**/*?play#match=*', { timeout: 18000 })
  const live = () =>
    page.waitForFunction(
      () =>
        window.ready &&
        !document.querySelector('#hud').hidden &&
        document.querySelector('#weapon').textContent,
      null,
      { timeout: 65000 },
    )
  await live()
  console.log('entered', await page.locator('#weapon').textContent())
  if (graphics) {
    const cpu = await page.context().newCDPSession(page)
    const rate = Number(process.env.QA_CPU) || 1
    console.log('CPU throttling rate', rate)
    // Count only actual WebGL submissions on the world canvas, never UI draws.
    await page.evaluate(() => {
      const gl = document.querySelector('#world').getContext('webgl2')
      const stats = { calls: 0, triangles: 0 }
      window.frameStats = stats
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = gl[name].bind(gl)
        gl[name] = (...args) => {
          stats.calls++
          if (args[0] === gl.TRIANGLES)
            stats.triangles += args[name.startsWith('drawArrays') ? 2 : 1] / 3 * (name.endsWith('Instanced') ? args.at(-1) : 1)
          return draw(...args)
        }
      }
    })
    const results = []
    for (const quality of [25, 50, 100, 50, 25]) {
      await page.keyboard.press('KeyP')
      await click('[data-room-action=settings]')
      if (!results.length) await page.waitForSelector('[data-quality="25"][aria-pressed=true]')
      await click('[data-quality="' + quality + '"]')
      await page.waitForSelector('[data-quality="' + quality + '"][aria-pressed=true]')
      if (quality === 25) await page.screenshot({ path: shot + 'graphics-menu.png' })
      await click('[data-room-action=pause]')
      await click('[data-room-action=play]')
      await live()
      await cpu.send('Emulation.setCPUThrottlingRate', { rate })
      await page.waitForTimeout(1600)
      const result = await page.evaluate(async () => {
        const canvas = document.querySelector('#world')
        const stats = window.frameStats, calls = [], triangles = [], ms = []
        const frame = () => new Promise(requestAnimationFrame)
        const start = await frame()
        let last = start
        do {
          stats.calls = stats.triangles = 0
          const now = await frame()
          if (stats.calls) {
            calls.push(stats.calls)
            triangles.push(stats.triangles)
            ms.push(now - last)
            last = now
          }
          if (now - start > 7000) throw new Error('No active world frames')
        } while (last - start < 1800)
        const percentile = (values, p) => Math.round(values.sort((a, b) => a - b)[Math.floor(values.length * p)] * 10) / 10
        return { width: canvas.width, height: canvas.height, calls: percentile(calls, .5), triangles: percentile(triangles, .5),
          fps: Math.round(ms.length * 1000 / (last - start)), p95: percentile(ms, .95) }
      })
      console.log('graphics', quality, JSON.stringify(result))
      await cpu.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      results.push(result)
      await page.screenshot({ path: shot + 'graphics-' + quality + '.png' })
    }
    const [minimal, low, high, back, again] = results
    if (rate === 1) assert.ok(minimal.width < low.width && again.width < back.width && low.width < high.width)
    assert.ok(minimal.triangles < low.triangles && again.triangles < back.triangles)
    assert.equal(matches.length, 1)
  }
  await page.keyboard.down('KeyC')
  await page.waitForTimeout(500)
  await page.keyboard.press('Tab')
  await page.waitForSelector('[data-mode=bag]')
  await page.keyboard.up('KeyC')
  await page.waitForTimeout(900)
  await page.screenshot({ path: shot + 'bag.png' })
  await page.keyboard.press('Tab')
  await live()
  await page.close()
  await freshPage()
  await page.goto(home)
  await page.getByText('重返对局', { exact: true }).waitFor()
  await page.screenshot({ path: shot + 'resume.png' })
  await page.getByText('重返对局', { exact: true }).click()
  await live()
  assert.equal(matches.length, 2)
  assert.equal(matches[1], matches[0])
  console.log('reopened same room', await page.locator('#weapon').textContent())
  await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    window.ext = gl.getExtension('WEBGL_lose_context')
    window.ext.loseContext()
  })
  await page.waitForSelector('[data-mode=pause]')
  await page.waitForTimeout(500)
  await page.evaluate(() => window.ext.restoreContext())
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('画面已恢复'))
  if (mobile) await click('[data-room-action=play]')
  else await page.keyboard.press('Enter')
  await live()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: shot + 'restored.png' })
  assert.equal(matches.length, 2)
  assert.deepEqual(errors, [])
  console.log('PASS context restored without reconnect')
  const session = await page.context().newCDPSession(page)
  for (let pass = 0; pass < 3; pass++) {
    for (let cycle = 0; cycle < 8; cycle++) {
      await page.keyboard.press('Tab')
      await page.waitForSelector('[data-mode=bag]', { timeout: 3000 })
      await page.waitForTimeout(155)
      await page.keyboard.press('Tab')
      await live()
      await page.waitForTimeout(150)
    }
    await session.send('HeapProfiler.collectGarbage')
    const heap = await session.send('Runtime.getHeapUsage')
    console.log(
      'bag cycles',
      8 * (pass + 1),
      'heap MB',
      Math.round(heap.usedSize / 1048576),
      'array buffers MB',
      Math.round(heap.backingStorageSize / 1048576),
    )
  }
  assert.deepEqual(errors, [])
} catch (e) {
  if (!page?.isClosed()) await page?.screenshot({ path: shot + 'failure.png' }).catch(() => {})
  if (!page?.isClosed())
    console.log(
      (
        await page
          ?.locator('body')
          .innerText()
          .catch(() => '')
      )?.slice(-450),
    )
  throw e
} finally {
  await browser?.close()
  host.closeAllConnections()
  host.close()
  await web.close()
  rmSync(dataDir, { recursive: true, force: true })
}
