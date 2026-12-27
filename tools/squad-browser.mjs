// Exercise the published browser build without fixtures in the game or
// database. Two Chrome players and four protocol clients form two trios.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { chromium } from 'playwright-core'
import { openWeb } from '../server/web.js'
import { connectRoom } from '../src/adapters/roomClient.js'

const output = 'output/online-test/squads'
await mkdir(output, { recursive: true })
const dataDir = await mkdtemp(join(tmpdir(), 'spillway-squad-test-'))
const registrationKey = randomUUID()
const service = await openWeb({
  fixtureAccounts: true,
  dataDir,
  registrationKey,
  publicDir: 'output/online/public',
  queueMs: 1000,
  botWaitMs: 60000,
  maxPlayers: 6,
})
const { origin } = service
const deadline = 110000
const start = performance.now()
const log = (...args) => console.log(Math.round((performance.now() - start) / 100) / 10, ...args)
const errors = [],
  peers = [],
  pages = []
const browsers = []
const chromeDir = await mkdtemp(join(tmpdir(), 'spillway-squad-chrome-'))
const click = (page, op) =>
  page
    .locator('[data-lobby="' + op + '"]')
    .first()
    .click()
const action = (page, op) =>
  page
    .locator('[data-room-action="' + op + '"]')
    .first()
    .click()
const screenshot = async (page, name) => {
  await pause(400)
  await page.screenshot({ path: join(output, name + '.jpg'), quality: 93 })
}
async function register(name, code = '') {
  const browser = await chromium.launchPersistentContext(join(chromeDir, String(pages.length)), chromeOptions)
  browsers.push(browser)
  const p = browser.pages()[0]
  pages.push(p)
  p.setDefaultTimeout(deadline)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    log(e.message)
  })
  p.on('response', (r) => {
    if (r.status() >= 400) {
      errors.push([r.status(), new URL(r.url()).pathname])
      log(errors.at(-1))
    }
  })
  await p.goto(origin + (code ? '/#join=' + code : ''))
  await p.locator('[name=name]').fill(name)
  await p.locator('[name=registrationKey]').fill(registrationKey)
  await click(p, 'register')
  await click(p, 'saved')
  if (code) await click(p, 'join')
  await p.waitForFunction(() => window.ready)
  return p
}
async function runner(name) {
  let cookie, id, room
  async function post(op, data = {}) {
    const res = await fetch(origin + '/api/' + op, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie, 'X-Player': id } : {}),
      },
      body: JSON.stringify(data),
    })
    assert.equal(res.status, 200, op + ' ' + res.status)
    const state = await res.json()
    if (!cookie) {
      cookie = res.headers.get('set-cookie').split(';')[0]
      id = state.user.id
    }
    if (state.room) room = state.room
    return state
  }
  await post('register', { name, registrationKey })
  return {
    post,
    async ready() {
      const { revision } = await post('state')
      return post('ready', { ready: true, stamp: room.stamp, revision })
    },
    async connect(matchId) {
      const { ticket } = await post('seat', { matchId })
      class Socket extends WebSocket {
        constructor(url) {
          super(url, { headers: { Origin: origin, Cookie: cookie } })
        }
      }
      const client = await connectRoom(origin.replace(/^http/, 'ws') + '/play/' + matchId, ticket, { Socket })
      peers.push(client)
      return client
    },
  }
}
const chromeOptions = {
  channel: 'chrome',
  viewport: { width: 1440, height: 810 },
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
    '--no-proxy-server',
  ],
}
try {
  const a = await register('野渡')
  log('大厅就绪')
  await screenshot(a, 'home')
  const preload = a.locator('[data-preload]')
  await preload.click()
  await a.waitForFunction(() => document.querySelector('[data-preload]')?.disabled === true)
  log('地图预载完成')
  await a.locator('.sw-party > summary').click()
  await a.locator('[data-lobby=squad][data-size="3"]').click()
  const code = await a.locator('[data-room-code]').textContent()
  const b = await register('北辰', code)
  const c = await runner('千屿')
  await c.post('join', { code })
  await c.ready()
  await Promise.all(pages.map((p) => p.locator('.sw-formation [data-stand]').nth(2).waitFor()))
  assert.equal(await a.locator('.sw-players').count(), 0)
  assert.equal(await a.locator('[data-lobby=copyInvite]').count(), 0)
  assert.match(await a.locator('.sw-plates').innerText(), /千屿/)
  await click(a, 'ready')
  await click(b, 'ready')
  await Promise.all([a, b].map((p) => p.locator('[data-fit=acceptKit]').click()))
  await a.locator('[data-lobby=queue]:enabled').waitFor()
  await screenshot(a, 'team')
  log('三人小队已准备')
  await click(a, 'queue')
  await a.locator('[data-queue-time]').waitFor()
  await screenshot(a, 'queue')
  await click(b, 'stash')
  await b.locator('.sw-queue [data-queue-time]').waitFor()
  await click(b, 'dequeue')
  await b.locator('.sw-queue').waitFor({ state: 'detached' })
  assert.equal(await b.locator('#ops').getAttribute('data-sw'), 'stash')
  await a.locator('[data-lobby=queue]:enabled').waitFor()
  await click(a, 'queue')
  await b.locator('.sw-queue [data-queue-time]').waitFor()
  assert.equal(await b.locator('#ops').getAttribute('data-sw'), 'stash')
  await click(a, 'market')
  await a.locator('[data-mx=buy]:enabled').click()
  await a.locator('[data-lobby=confirm]').waitFor()
  let purchases = 0
  a.on('request', (request) => {
    if (/\/api\/(inventory|trade)$/.test(request.url())) purchases++
  })
  const rivals = await Promise.all(['西洲', '云杉', '海盐'].map(runner))
  const other = (await rivals[0].post('create', { mode: 'squad', capacity: 3 })).room.code
  for (const q of rivals.slice(1)) await q.post('join', { code: other })
  await Promise.all(rivals.map((q) => q.ready()))
  const cap = await rivals[0].post('state')
  await rivals[0].post('queue', { stamp: cap.room.stamp })
  let next
  for (let i = 0; i < 20; i++) {
    await pause(500)
    next = await c.post('state')
    if (next.room.matchId) break
  }
  assert.equal(next.room.phase, 'loading')
  assert.equal(next.room.matchTeams, 2)
  assert.equal(next.room.matchPlayers, 6)
  assert.equal(next.room.botTeams, 0)
  assert.equal(next.room.botPlayers, 0)
  const before = performance.now()
  const [ally, ...others] = await Promise.all([c, ...rivals].map((q) => q.connect(next.room.matchId)))
  assert.deepEqual(
    ally.read().squad.map((m) => m.name),
    ['野渡', '北辰', '千屿'],
  )
  assert.deepEqual(
    others[0].read().squad.map((m) => m.name),
    ['西洲', '云杉', '海盐'],
  )
  await Promise.all(pages.map((p) => p.locator('#hud .squad-member').nth(1).waitFor()))
  assert.equal(purchases, 0, '匹配成功不得确认交易')
  await a.locator('.room-signal').filter({ hasText: 'ms' }).waitFor()
  log('双方入场耗时', Math.round(performance.now() - before), 'ms')
  assert.match(await a.locator('.squad-roster').innerText(), /千屿/)
  assert.doesNotMatch(await a.locator('.squad-roster').innerText(), /云杉/)
  const loaded = await a.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter((r) => r.name.includes('/assets/'))
      .map((r) => r.transferSize),
  )
  log(
    '首席资源数',
    loaded.length,
    '入局网络字节',
    loaded.reduce((x, y) => x + y, 0),
  )
  assert.ok(loaded.length > 30 && loaded.filter((v) => !v).length >= 30)
  await pause(1300)
  await screenshot(a, 'field')
  await a.keyboard.press('m')
  await screenshot(a, 'map')
  await a.keyboard.press('m')
  await a.keyboard.press('p')
  await action(a, 'reconnect')
  await a.locator('#hud .squad-member').nth(1).waitFor()
  assert.equal(ally.send('abandon'), 1)
  await a.locator('.squad-member').filter({ hasText: '已放弃' }).waitFor({ timeout: 6000 })
  await screenshot(a, 'mate')
  for (const [index, p] of pages.entries()) {
    await p.keyboard.press('p')
    await p.locator('[data-room-action=abandon], .rp-results').first().waitFor({ timeout: 8000 })
    if (await p.locator('.rp-results').isVisible()) {
      // Patrols are live. A player eliminated during a reconnect has already settled.
      assert.match(await p.locator('.rp-results h1').innerText(), /行动失利/)
    } else {
      await action(p, 'abandon')
      await action(p, 'confirm')
    }
    await p.locator('.rp-results').waitFor({ timeout: 10000 })
    log('成员结算', index, await p.locator('.rp-results h1').innerText())
  }
  await screenshot(a, 'result')
  await pause(1250)
  const home = await c.post('state')
  assert.equal(home.room.code, code)
  assert.equal(home.room.phase, 'lobby')
  assert.equal(home.room.members.length, 3)
  assert.equal(home.profile.runs, 1)
  assert.equal((await rivals[0].post('state')).room.phase, 'playing')
  for (const peer of others) assert.equal(peer.send('abandon'), 1)
  await pause(500)
  await Promise.all(pages.map((p) => action(p, 'lobby')))
  await a.locator('[data-lobby=ready]').waitFor()
  assert.equal(await b.locator('[data-room-code]').textContent(), code)
  assert.equal((await rivals[0].post('state')).room.code, other)
  assert.deepEqual(errors, [])
  log('整队匹配、取消、队友识别、重连、分别结算和原队返回通过')
} catch (error) {
  for (const [index, p] of pages.entries()) {
    log('所在界面', index, await p.locator('#online-panel').getAttribute('data-mode'))
    if ((await p.locator('[name=personal]').count()) === 0) await screenshot(p, 'error-' + index)
  }
  throw error
} finally {
  for (const p of peers) p.close()
  await Promise.all(browsers.map((b) => b.close()))
  await rm(chromeDir, { recursive: true, force: true })
  await service.close()
  await rm(dataDir, { recursive: true, force: true })
}
