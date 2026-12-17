// Real Chrome, the production page and two isolated, temporary WebSocket seats.
// Use a controlled first spawn so this test never depends on a cross-map route.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { serveGame, fixtureRoom } from './server.mjs'
import { spillwayWorld } from '../server/map.js'
import { createRoom } from '../server/room.js'
import { planSpawns } from '../server/placements.js'
import { loadProfile, PROFILE_KEY } from '../src/application/profile.js'
import { applyKit, kitQuote, outfit } from '../src/kit.js'
import { EXIT_SECONDS, TICK_HZ } from '../src/simulation/timing.js'

const world = spillwayWorld()
const gate = world.map.exits.find((e) => e.id === 'A')
const tickets = new Map([
  [randomUUID(), 'player-1'],
  [randomUUID(), 'player-2'],
])
const profiles = []
const worn = []
const names = ['野渡', '北辰']
function round(first) {
  // This seed has exactly one industrial battery in the shared supply crate.
  const room = createRoom({ id: randomUUID(), world, seed: 1, capacity: tickets.size })
  const placements = planSpawns(world, tickets.size)
  let i = 0
  for (const actor of tickets.values()) {
    const { entry, spawn } = placements[i]
    const { profile } = loadProfile()
    if (first) {
      const plan = outfit(profile)
      plan.gear.mag = 1
      assert.ok(applyKit(profile, plan, kitQuote(profile, plan)))
      worn.push({ ...profile.gearUids })
      profiles.push(profile)
    }
    const squad = first ? { name: names[i], squadId: 'pair' } : undefined
    room.admit(actor, profile, entry, first ? { x: gate.x + i * 0.8, z: gate.z } : spawn, squad)
    i++
  }
  return room
}

const initial = round(true)
const errors = []
const web = serveGame()
let host, browser
try {
  await once(web, 'listening')
  host = fixtureRoom(web, initial, tickets, () => round(false))
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const pages = await Promise.all(
    [...tickets].map(async ([ticket]) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
      })
      await host.enter(page, ticket)
      page.setDefaultTimeout(15000)
      return page
    }),
  )
  const both = (fn) => Promise.all(pages.map(fn))
  const action = (page, name) =>
    page
      .locator('[data-room-action="' + name + '"]')
      .first()
      .click()
  await both((p) => p.locator('.rp-results').waitFor({timeout: 45000}))
  assert.equal(initial.tick, EXIT_SECONDS * TICK_HZ)
  assert.ok(profiles.every((q) => q.wins === 1 && q.runs === 1))
  assert.deepEqual(
    profiles.map((q) => q.gearUids),
    worn,
  )
  assert.equal(new Set(worn.flatMap((items) => Object.values(items))).size, 4)
  const reports = await both((p) => p.locator('.rp-together').innerText())
  for (const report of reports) {
    assert.match(report, /2 人同撤/)
    for (const name of names) assert.ok(report.includes(name))
  }
  await mkdir('output/online-test', { recursive: true })
  await pages[0].screenshot({ path: 'output/online-test/together.jpg', quality: 93 })
  console.log('双席同时撤离，双方名单一致，分别结算一次，时步', initial.tick)
  await action(pages[0], 'again')
  await pages[0].locator('[data-room-action=again]').filter({ hasText: '等候 1 名干员' }).waitFor()
  await action(pages[1], 'again')
  await both((p) => p.locator('#hint').filter({ hasText: '补给箱' }).waitFor())
  assert.deepEqual(await both((p) => p.locator('.squad-member').count()), [0, 0])

  await both((p) => p.keyboard.press('f'))
  // Target the same copy by label. A stale click must not take the next cell.
  const cell = (p) => p.getByRole('button', { name: '收取 工业蓄电池', exact: true })
  const bag = (p) => p.locator('[data-room-action=pick][aria-label="工业蓄电池"]')
  await pages[0].locator('.wh-room [data-dress=safe][data-ready]').waitFor({ state: 'attached' })
  await pages[0].locator('[data-rp=progress]').filter({ hasText: '搜索完毕' }).waitFor()
  await pages[0].screenshot({ path: 'output/online-test/room-search.jpg', quality: 93 })
  const buttons = await both((p) => cell(p).elementHandle())
  await Promise.all(buttons.map((target) => target.evaluate((button) => { button.click(); button.click() })))
  await both((p) => cell(p).waitFor({ state: 'detached' }))
  const counts = await both((p) => bag(p).count())
  assert.deepEqual([...counts].sort(), [0, 1])
  const winner = pages[counts.indexOf(1)]
  await bag(winner).click()
  await action(winner, 'secure')
  const safe = winner.locator('[data-zone=safe] [aria-label="工业蓄电池"]')
  await safe.waitFor()
  await safe.click({ button: 'right' })
  await winner.locator('[data-key=bag][aria-label="工业蓄电池"]').waitFor()
  const gear = winner.locator('[data-key=contents][aria-label="收取 精密齿轮组"]')
  const drop = (source, zone, x, y) =>
    source.dragTo(winner.locator('.wh-carried [data-zone="' + zone + '"]'), {
      sourcePosition: { x: 10, y: 11 },
      targetPosition: { x, y },
    })
  const position = (item) =>
    item.evaluate(({ style }) => [
      style.gridRowStart,
      style.gridColumnStart,
      style.getPropertyValue('--tilt'),
    ])
  await drop(gear, 'pocket', 12, 14)
  assert.equal(await gear.count(), 1)
  await drop(gear, 'pack', 101, 59)
  const packed = winner.locator('[data-zone=pack] [aria-label="精密齿轮组"]')
  assert.deepEqual(await position(packed), ['2', '3', '0deg'])
  await winner.keyboard.down('Shift')
  await drop(packed, 'rig', 150, 13)
  await winner.keyboard.up('Shift')
  const rotated = winner.locator('[data-zone=rig] [aria-label="精密齿轮组"]')
  assert.deepEqual(await position(rotated), ['1', '4', '90deg'])
  await winner.keyboard.press('g')
  await winner.locator('[data-rp=progress]').filter({ hasText: '容器已空' }).waitFor()
  assert.equal(await winner.locator('[data-room-action=pick]').count(), 5)
  await action(winner, 'close')
  await winner.locator('.rp-map').waitFor()
  await winner.keyboard.press('Tab')
  await winner.locator('#hud').waitFor()
  await winner.keyboard.press('p')
  await action(winner, 'reconnect')
  await winner.locator('#hud').waitFor()
  await winner.keyboard.press('Tab')
  await bag(winner).waitFor()
  assert.deepEqual(await position(rotated), ['1', '4', '90deg'])
  assert.deepEqual(await both((p) => p.evaluate((key) => localStorage.getItem(key), PROFILE_KEY)), [
    null,
    null,
  ])
  assert.deepEqual(errors, [])
  console.log('双席再开、物资唯一归属、定格拾取、旋转、全部收取、重连后格位与旧存档隔离均通过')
} finally {
  await browser?.close()
  await host?.close()
  web.close()
}
