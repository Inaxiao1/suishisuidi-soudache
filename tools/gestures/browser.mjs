// Exercise the normal controls in fresh Chrome profiles. Observe the final
// GPU uniforms, without reading or changing the game's JS state.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { serveGame } from '../server.mjs'
import { spillwayWorld } from '../../server/map.js'
import { createRoom } from '../../server/room.js'
import { openGateway } from '../../server/gateway.js'
import { planSpawns } from '../../server/placements.js'
import { loadProfile, PROFILE_KEY } from '../../src/application/profile.js'

const out = resolve(process.env.ART_QA || 'output/online-test/gesture-review/qa')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: [
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const errors = []
async function openPage(offline) {
  const page = await browser.newPage({ offline, viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(11000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 300))
  })
  await page.addInitScript(() => {
    const names = new WeakMap()
    const proto = WebGL2RenderingContext.prototype,
      old = proto.getUniformLocation
    proto.getUniformLocation = function (program, name) {
      const slot = old.call(this, program, name)
      if (slot) names.set(slot, name)
      return slot
    }
    let angle = null,
      shutter = 0
    const rows = []
    window.takeFrameLog = () => {
      const values = rows.splice(0)
      return values
    }
    for (const name of ['uniformMatrix3fv', 'uniform1f']) {
      const original = proto[name]
      proto[name] = function (at, ...args) {
        const key = names.get(at)
        if (key === 'eyeToWorld') angle = Array.from(args[1])
        if (key === 'shutter') shutter = args[0]
        return original.call(this, at, ...args)
      }
    }
    function frame(t) {
      if (angle) rows.push({ t, angle, shutter })
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  return page
}
async function record(page, label, callback, moving = true) {
  await page.evaluate(() => window.takeFrameLog())
  await callback()
  const rows = await page.evaluate(() => window.takeFrameLog())
  assert.ok(rows.length > 12, label + ' GPU frames ' + rows.length)
  const first = rows[0].angle
  const gap = (row) => Math.max(...row.angle.map((n, k) => Math.abs(n - first[k])))
  const delta = Math.max(...rows.map(gap)),
    end = gap(rows.at(-1)),
    active = rows.filter((r) => r.shutter > 0).length
  console.log(JSON.stringify({ label, frames: rows.length, delta, end, active }))
  assert.equal(rows.at(-1).shutter, 0, label + ' shutter did not clear')
  if (moving) {
    assert.ok(delta > 0.003 && delta < 0.074, label + ' unexpected peak ' + delta)
    assert.ok(active > 4, label + ' movement missing')
  } else {
    assert.ok(delta < 0.00001, label + ' motion disabled')
    assert.equal(active, 0)
  }
  assert.ok(end < 0.00008, label + ' view offset remained ' + end)
}
async function exercise(page, label, moving = true) {
  const key = (k) => page.keyboard.press(k)
  const wait = (t) => page.waitForTimeout(t)
  const ammoOpacity = () => page.locator('#hud .ammo').evaluate((n) => getComputedStyle(n).opacity)
  const mapWidth = () => page.locator('#mini').evaluate((n) => n.getBoundingClientRect().width)
  const normalMap = await mapWidth()
  const count = () => page.locator('#amount').evaluate((n) => parseInt(n.textContent))
  await wait(960)
  await record(
    page,
    label + ' inspect',
    async () => {
      await key('i')
      await page.waitForFunction(() => document.querySelector('#cross').style.opacity === '0')
      await wait(450)
      assert.equal(await ammoOpacity(), '0')
      if (label === 'network') {
        const size = await mapWidth()
        assert.ok(size > 0 && size < normalMap * 0.7)
      }
      await page.screenshot({ path: join(out, label + '-hold.jpg'), quality: 91 })
      await wait(1860)
      if (moving) await page.screenshot({ path: join(out, label + '-turn.jpg'), quality: 91 })
      await page.waitForFunction(() => document.querySelector('#cross').style.opacity === '1')
      await wait(260)
    },
    moving,
  )
  assert.equal(await ammoOpacity(), '1')
  assert.equal(await mapWidth(), normalMap)
  const initial = await count()
  for (let attempt = 0; attempt < 2 && (await count()) === initial; attempt++) {
    await page.mouse.down()
    await wait(90)
    await page.mouse.up()
    await wait(690)
  }
  assert.ok((await count()) < initial, label + ' trial event')
  await wait(660)
  if (moving) {
    const partial = await count()
    await record(page, label + ' interrupted', async () => {
      await key('i')
      await wait(2460)
      await key('r')
      await page.waitForFunction(() => document.querySelector('#hint').textContent.includes('更换'))
      await wait(760)
      await key('2')
      await page.waitForFunction(() => document.querySelector('#amount').textContent.trim() === '∞')
      await wait(380)
      await key('1')
      await page.waitForFunction(
        (n) => parseInt(document.querySelector('#amount').textContent) === n,
        partial,
      )
      await wait(680)
      assert.equal(await count(), partial)
      assert.equal(await ammoOpacity(), '1')
      assert.equal(await mapWidth(), normalMap)
      assert.ok(!(await page.locator('#hint').textContent()).includes('更换'))
    })
  }
  await record(
    page,
    label + ' reload',
    async () => {
      await key('r')
      await page.waitForFunction(() => document.querySelector('#cross').style.opacity === '0')
      await wait(1120)
      await page.screenshot({ path: join(out, label + '-contact.jpg'), quality: 91 })
      await page.waitForFunction(
        (num) => parseInt(document.querySelector('#amount').textContent) === num,
        initial,
      )
      await wait(470)
    },
    moving,
  )
  assert.equal(await count(), initial)
}
async function local() {
  const page = await openPage(true)
  await page.goto(pathToFileURL(resolve('随时随地搜打撤.html')).href, { timeout: 65000 })
  await page.waitForFunction(() => window.ready, null, { timeout: 65000 })
  await page.keyboard.press('t')
  await page.locator('.trial-score').waitFor()
  await exercise(page, 'offline')
  await page.setViewportSize({ width: 390, height: 844 })
  await record(page, 'narrow cancellation', async () => {
    await page.keyboard.press('i')
    await page.waitForFunction(() => document.querySelector('#cross').style.opacity === '0')
    await page.waitForTimeout(420)
    await page.screenshot({ path: join(out, 'narrow-hold.jpg'), quality: 92 })
    await page.waitForTimeout(1760)
    await page.keyboard.press('i')
    await page.waitForFunction(() => document.querySelector('#cross').style.opacity === '1', null, {
      timeout: 700,
    })
    await page.waitForTimeout(380)
  })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.keyboard.press('p')
  const setting = page.locator('[data-setting=motion]')
  await setting.waitFor()
  await setting.fill('0')
  assert.equal(await setting.inputValue(), '0')
  await setting.blur()
  await page.keyboard.press('Escape')
  await page.locator('.trial-score').waitFor()
  await exercise(page, 'motion-off', false)
  await page.keyboard.press('Escape')
  await page.close()
}
async function network() {
  const world = spillwayWorld(),
    tickets = new Map([
      [randomUUID(), 'player-1'],
      [randomUUID(), 'player-2'],
    ])
  const room = createRoom({ id: randomUUID(), world, seed: 1, capacity: 2 })
  const plan = planSpawns(world, 2)
  let i = 0
  for (const actor of tickets.values()) {
    const { entry, spawn } = plan[i++]
    room.admit(actor, loadProfile().profile, entry, spawn)
  }
  const web = serveGame()
  let host
  try {
    await once(web, 'listening')
    host = await openGateway(room, tickets)
    const pages = await Promise.all(
      [...tickets].map(async ([ticket, seat]) => {
        const page = await openPage(false)
        const params = new URLSearchParams({ room: 1, ticket, seat, count: 2, port: new URL(host.url).port })
        await page.goto('http://127.0.0.1:' + web.address().port + '/#' + params, { timeout: 60000 })
        await page.locator('[data-room-action=play]').waitFor({ timeout: 65000 })
        return page
      }),
    )
    for (const page of pages) await page.locator('[data-room-action=play]').first().click()
    for (const page of pages) await page.locator('#hud').waitFor()
    await exercise(pages[1], 'network')
    assert.equal(room.active, 2)
    for (const page of pages) {
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), PROFILE_KEY), null)
      await page.close()
    }
    console.log('Two temporary network seats verified at tick', room.tick)
  } finally {
    await host?.close()
    web.close()
  }
}
try {
  if (!process.argv.includes('--network')) await local()
  if (!process.argv.includes('--offline')) await network()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
