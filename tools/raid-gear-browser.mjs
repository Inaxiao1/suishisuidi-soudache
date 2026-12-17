// Two disposable WebSocket seats. Drive the actual drop targets and validate
// ownership through the room's private projection, never the browser's model.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { serveGame, fixtureRoom } from './server.mjs'
import { spillwayWorld } from '../server/map.js'
import { createRoom } from '../server/room.js'
import { loadProfile } from '../src/application/profile.js'
import { applyKit, kitQuote, outfit } from '../src/kit.js'

const tickets = new Map([
  [randomUUID(), 'alpha'],
  [randomUUID(), 'bravo'],
])
const room = createRoom({ id: randomUUID(), world: spillwayWorld(), seed: 12, capacity: 2 })
const profiles = Array.from(tickets.values(), (_, i) => {
  const { profile } = loadProfile()
  profile.credits = 1000000
  const plan = outfit(profile)
  Object.assign(
    plan.gear,
    i
      ? {
          weapon: 2,
          mag: 1,
          muzzle: 1,
          optic: 1,
          helmet: 1,
          vest: 2,
          pack: 1,
          rig: 1,
          secondary: 5,
          sidearm: 1,
        }
      : { mag: 2 },
  )
  assert.ok(applyKit(profile, plan, kitQuote(profile, plan)))
  profile.prepared = i ? ['ammo', 'aid', 'plate', 'wire', 'aid'] : ['kit', 'ammo']
  return profile
})
const uids = profiles.map((p) => ({ ...p.gearUids }))
let a
room.admit('alpha', profiles[0], 0, { x: 0, z: 34.7, y: 6, yaw: 0 })
room.admit('bravo', profiles[1], 1, { x: 0, z: 32.9, yaw: Math.PI })
const errors = []
const output = 'output/online-test/loot-details'
await mkdir(output, { recursive: true })
const web = serveGame()
let host, browser, player
try {
  await once(web, 'listening')
  host = fixtureRoom(
    web,
    {
      hello: room.hello,
      settled: room.settled,
      step: room.step,
      get active() {
        return room.active
      },
      get tick() {
        return room.tick
      },
      connect(actor) {
        const peer = room.connect(actor)
        if (actor === 'alpha') a = peer
        return peer
      },
    },
    tickets,
  )
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--no-proxy-server',
    ],
  })
  const pages = await Promise.all(
    Array.from(tickets.keys(), async (ticket) => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(15000)
      page.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 200))
      })
      await host.enter(page, ticket)
      console.log('进入行动', tickets.get(ticket))
      await page.locator('#hud').waitFor()
      return page
    }),
  )
  const [p, enemy] = pages
  player = p
  const shot = async (name) => {
    await p.waitForFunction(
      () => !document.querySelector('#online-panel canvas[data-mini]:not([data-ready])'),
    )
    await p.screenshot({ path: output + '/raid-' + name + '.jpg', quality: 96 })
  }
  const find = (selector) => p.locator(selector)
  const worn = (key) => find('.wh-wear[data-slot=' + key + ']')
  const part = (from, k) => find('.rp-part[data-from=' + from + '][data-part=' + k + ']')
  const found = (name) => find('[data-room-action=take][aria-label*="' + name + '"]')
  const action = (page, key) =>
    page
      .locator('[data-room-action=' + key + ']')
      .first()
      .click()
  for (let i = 0; i < 80 && !a.read().self.ground; i++)
    await new Promise((resolve) => setTimeout(resolve, 40))
  const ownKit = '[data-room-action=pick][aria-label="野战医疗箱"]'
  const kit = find(ownKit)
  await p.keyboard.press('Tab')
  await kit.dblclick()
  await found('野战医疗箱').waitFor()
  await enemy.locator('#hint').filter({ hasText: '地面物资' }).waitFor()
  await enemy.keyboard.press('f')
  // Pause the drag between events while the second tab takes the last shared item.
  const transfer = await p.evaluateHandle(() => new DataTransfer())
  const loose = find('[data-room-action=pick]').first()
  const shared = found('野战医疗箱')
  await loose.dispatchEvent('dragstart', { dataTransfer: transfer })
  await shared.dispatchEvent('dragover', { dataTransfer: transfer })
  await find('.wh-drop').waitFor()
  await enemy.locator('[data-room-action=take][aria-label*="野战医疗箱"]').dblclick()
  await find('.rp-map').waitFor()
  await find('.wh-drop').waitFor({ state: 'detached' })
  await find('.rp-tour').dispatchEvent('drop', { dataTransfer: transfer })
  await loose.dispatchEvent('dragend', { dataTransfer: transfer })
  await transfer.dispose()
  await found('野战医疗箱').waitFor({ state: 'detached' })
  assert.deepEqual(a.read().self.bag, ['ammo'])
  await enemy.locator(ownKit).dblclick()
  await action(p, 'ground')
  await found('野战医疗箱').dragTo(find('[data-room-action=pick]').first())
  await kit.waitFor()
  assert.deepEqual(a.read().self.bag, ['kit'])
  assert.deepEqual(a.read().search.items, ['ammo'])
  await find('[data-room-action=take]').first().dblclick()
  await find('.rp-map').waitFor()
  await action(p, 'play')
  await action(enemy, 'play')
  console.log('甲丢弃，乙拾取并放回，甲在原格换物并取回余物')
  await enemy.keyboard.press('p')
  await action(enemy, 'abandon')
  await action(enemy, 'confirm')
  await enemy.locator('.rp-results').waitFor()
  await find('#hint').filter({ hasText: '干员背包' }).waitFor()
  console.log('落地生命', a.read().self.hp)
  assert.equal(a.read().self.hp, 64)
  await p.keyboard.press('f')
  await find('[data-rp=progress]').filter({ hasText: '搜索完毕' }).waitFor()
  await find('.rp-loot-card canvas[data-ready]').first().waitFor()
  await shot('search')
  for (const [width, height] of [
    [844, 390],
    [1280, 720],
    [1920, 1080],
    [1024, 768],
    [1440, 810],
  ]) {
    await p.setViewportSize({ width, height })
    const clip = await find('.wh-scroll,.rp-box,.rp-bins').evaluateAll((nodes) =>
      nodes.map((n) => n.scrollWidth - n.clientWidth),
    )
    assert.ok(
      clip.every((n) => n <= 1),
      width + 'px ' + JSON.stringify(clip),
    )
    const cells = await find('.wh-room .sw-grid').evaluateAll((nodes) =>
      nodes.map((n) => parseFloat(getComputedStyle(n).gridTemplateColumns)),
    )
    assert.ok(cells.length >= 5 && cells.every((n) => Math.abs(n - cells[0]) < 0.1))
  }
  assert.equal(await find('[data-rp=worth]').textContent(), '0')
  assert.equal(await find('.rp-rack .rp-stand').count(), 6)
  assert.equal(await find('.rp-fallen [data-loot-zone]').count(), 3)
  assert.equal(await find('[data-stand=secondary] .rp-loot-card').count(), 1)
  const detail = find('[data-rp=inspector]')
  const port = (k) => detail.locator('.rp-part[data-part=' + k + ']')
  const pocket = find('[data-zone=pocket] .sw-cell').first()
  const closeDetail = async () => {
    await p.keyboard.press('Escape')
    await detail.waitFor({ state: 'hidden' })
    await find('[data-rp=personal]').waitFor()
  }
  await found('AK-47').click()
  await part('contents', 'mag').waitFor()
  await detail.locator('canvas[data-ready]').waitFor()
  await shot('weapon')
  const before = await detail.boundingBox()
  await p.mouse.move(before.x + 45, before.y + 12)
  await p.mouse.down()
  await p.mouse.move(before.x - 60, before.y + 12, { steps: 4 })
  await p.mouse.up()
  assert.ok((await detail.boundingBox()).x < before.x - 90)
  await action(p, 'dismiss')
  await found('AK-47').click()
  await detail.locator('canvas[data-ready]').waitFor()
  const initial = await detail.locator('canvas').evaluate((c) => c.toDataURL())
  const touch = await p.context().newCDPSession(p)
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await p.setViewportSize({ width: 844, height: 390 })
  const pressDrag = async (source, target, corner = false) => {
    const start = await source.boundingBox(),
      end = await target.boundingBox()
    const tap = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints })
    await tap('touchStart', [{ x: start.x + start.width / 2, y: start.y + start.height / 2 }])
    await source.evaluate(
      (node) =>
        new Promise((resolve, reject) => {
          if (node.classList.contains('tc-grab')) return resolve()
          const timer = setTimeout(() => {
            observer.disconnect()
            reject(Error('long press'))
          }, 2000)
          const observer = new MutationObserver(() => {
            if (node.classList.contains('tc-grab')) {
              clearTimeout(timer)
              observer.disconnect()
              resolve()
            }
          })
          observer.observe(node, { attributes: true, attributeFilter: ['class'] })
        }),
    )
    await tap('touchMove', [
      { x: end.x + (corner ? 8 : end.width / 2), y: end.y + (corner ? 8 : end.height / 2) },
    ])
    await tap('touchEnd', [])
  }
  await pressDrag(part('contents', 'optic'), find('.sw-grid[data-zone=pocket]'), true)
  await pocket.waitFor()
  await detail.locator('canvas[data-ready]').waitFor()
  await shot('touch')
  assert.notEqual(await detail.locator('canvas').evaluate((c) => c.toDataURL()), initial)
  await pressDrag(pocket, port('optic'))
  await part('contents', 'optic').waitFor()
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false })
  await touch.detach()
  await p.setViewportSize({ width: 1440, height: 810 })
  console.log('横屏触控长按拆装、武器预览更新通过')
  await closeDetail()
  await worn('weapon').click()
  const pocketGrid = find('.sw-grid[data-zone=pocket]')
  await part('equipped', 'mag').dragTo(pocketGrid, { targetPosition: { x: 8, y: 9 } })
  await pocket.waitFor()
  await closeDetail()
  await found('AK-47').click()
  const exchangeMag = async (capacity, uid) => {
    await pocket.dragTo(port('mag'))
    await detail
      .locator('.rp-feed')
      .filter({ hasText: '容量 ' + capacity + ' 发' })
      .waitFor()
    assert.equal(a.read().self.layout.bag.find((it) => it.zone === 'pocket').uid, uid)
  }
  await exchangeMag(40, uids[1].mag)
  await exchangeMag(35, uids[0].mag)
  await pocket.dragTo(worn('weapon'))
  await pocket.waitFor({ state: 'detached' })
  await part('contents', 'mag').dragTo(worn('weapon'))
  await detail.locator('.rp-feed').filter({ hasText: '容量 40 发' }).waitFor()
  assert.equal(a.read().self.gear.mag, 1)
  assert.ok(a.read().search.layout.some((it) => it.attached?.mag))
  assert.ok(!a.read().self.layout.bag.some((it) => it.uid === uids[0].mag))
  await part('contents', 'optic').dragTo(find('.sw-grid[data-zone=pocket]'), {
    targetPosition: { x: 9, y: 10 },
  })
  await part('contents', 'optic').waitFor({ state: 'detached' })
  assert.ok(a.read().self.layout.bag.some((it) => it.uid === uids[1].optic))
  const rev = a.read().search.revision
  await detail.locator('canvas[data-ready]').waitFor()
  await shot('detached')
  const drag = await p.evaluateHandle(() => new DataTransfer())
  await pocket.dispatchEvent('dragstart', { dataTransfer: drag })
  await port('optic').dispatchEvent('dragover', { dataTransfer: drag })
  await port('optic').locator('.wh-drop:not(.wh-invalid)').waitFor()
  await shot('drag')
  await port('optic').dispatchEvent('drop', { dataTransfer: drag })
  await drag.dispose()
  await part('contents', 'optic').waitFor()
  await detail.locator('canvas[data-ready]').waitFor()
  await shot('installed')
  assert.equal(a.read().search.revision, rev + 1)
  assert.ok(!a.read().self.layout.bag.some((it) => it.uid === uids[1].optic))
  await part('contents', 'optic').dragTo(find('.sw-grid[data-zone=pocket]'), {
    targetPosition: { x: 9, y: 10 },
  })
  await pocket.waitFor()
  const invalid = await p.evaluateHandle(() => new DataTransfer())
  await pocket.dispatchEvent('dragstart', { dataTransfer: invalid })
  await detail.locator('[data-part=optic][data-compatible]').waitFor()
  await port('muzzle').dispatchEvent('dragover', { dataTransfer: invalid })
  await port('muzzle').locator('.wh-invalid').waitFor()
  await port('muzzle').dispatchEvent('drop', { dataTransfer: invalid })
  await invalid.dispose()
  await find('[data-rp=hint].rp-alert').waitFor()
  assert.equal(a.read().search.revision, rev + 2)
  await closeDetail()
  await worn('weapon').click()
  await port('optic').waitFor()
  await pocket.dragTo(port('optic'))
  await part('equipped', 'optic').waitFor()
  assert.equal(a.read().self.gear.optic, 1)
  await closeDetail()
  const pistol = find('[data-stand=sidearm] [data-from=contents]')
  await pistol.click()
  await detail.locator('canvas[data-ready]').waitFor()
  assert.equal(await detail.locator('.rp-part').count(), 0)
  await closeDetail()
  await pistol.dblclick()
  await pistol.waitFor({ state: 'detached' })
  const pistolCopy = a.read().self.layout.bag.findIndex((it) => it.uid === uids[1].sidearm)
  assert.ok(pistolCopy >= 0)
  await find('[data-room-action=pick][data-index="' + pistolCopy + '"]').dragTo(worn('sidearm'))
  await worn('sidearm').locator('canvas[data-ready]').waitFor()
  assert.equal(a.read().self.gear.sidearm, 1)
  await found('AK-47').dragTo(worn('secondary'))
  await found('AK-47').waitFor({ state: 'detached' })
  assert.equal(a.read().self.gear.secondary, 2)
  await worn('secondary').click()
  await part('equipped', 'muzzle').dragTo(worn('weapon'))
  await part('equipped', 'muzzle').waitFor({ state: 'detached' })
  assert.equal(a.read().self.gear.muzzle, 1)
  await closeDetail()
  await shot('equipped')
  await kit.click()
  await action(p, 'use')
  await kit.waitFor({ state: 'detached' })
  await find('[data-rp=vitals]').filter({ hasText: '治疗中' }).waitFor()
  await shot('medical')
  await find('[data-rp=vitals]').filter({ hasText: '急救包' }).waitFor()
  assert.equal(a.read().self.hp, 100)
  assert.equal(a.read().self.meds, 4)
  await found('头盔').dragTo(worn('helmet'))
  await found('头盔').waitFor({ state: 'detached' })
  assert.equal(a.read().self.gear.helmet, 1)
  await worn('secondary').dragTo(find('.sw-grid[data-zone=pack]'), {
    sourcePosition: { x: 10, y: 10 },
    targetPosition: { x: 11, y: 11 },
  })
  const stored = find('.sw-grid[data-zone=pack] .sw-cell[aria-label*="AK-47"]')
  await stored.waitFor()
  assert.equal(a.read().self.gear.secondary, 0)
  assert.ok(a.read().self.layout.bag.some((it) => it.uid === uids[1].weapon))
  await stored.click()
  await part('pack', 'mag').waitFor()
  await part('pack', 'mag').dragTo(find('.sw-grid[data-zone=pocket]'), { targetPosition: { x: 8, y: 8 } })
  await pocket.waitFor()
  await pocket.dragTo(port('mag'))
  await part('pack', 'mag').waitFor()
  assert.equal(a.read().self.layout.bag.find((it) => it.uid === uids[1].weapon).attached.mag.uid, uids[0].mag)
  await closeDetail()
  await stored.dragTo(worn('secondary'))
  await stored.waitFor({ state: 'detached' })
  assert.equal(a.read().self.gear.secondary, 2)
  await shot('restored')
  await worn('secondary').dblclick({ position: { x: 11, y: 12 } })
  await find('[data-rp=hint]').filter({ hasText: '已丢到地面' }).waitFor()
  assert.equal(a.read().self.gear.secondary, 0)
  await action(p, 'ground')
  await found('AK-47').waitFor()
  await shot('ground')
  await found('AK-47').dblclick()
  await stored.waitFor()
  assert.equal(a.read().search, null)
  await stored.dragTo(find('.rp-drop'))
  await found('AK-47').waitFor()
  await found('AK-47').click()
  await action(p, 'equipPrimary')
  await find('[data-rp=hint]').filter({ hasText: '装备已更新' }).waitFor()
  assert.equal(a.read().self.gear.weapon, 2)
  assert.equal(a.read().search.items.length, 1)
  await find('[data-room-action=take]').first().dragTo(worn('weapon'))
  await found('AK-47').waitFor()
  await found('AK-47').dragTo(worn('secondary'))
  await found('AK-47').waitFor({ state: 'detached' })
  assert.equal(a.read().self.gear.secondary, 2)
  await worn('secondary').dragTo(worn('weapon'), { sourcePosition: { x: 11, y: 12 } })
  await find('.wh-wear[data-slot=weapon][aria-label*="AK-47"]').waitFor()
  assert.equal(a.read().self.gear.weapon, 2)
  assert.deepEqual(errors, [])
  console.log('双人真实拖放、换件、拆装、拾枪、治疗与格宽检查通过')
} finally {
  if (errors.length) console.log(errors.slice(0, 3))
  if (player) await player.screenshot({ path: output + '/raid-end.jpg' })
  await browser?.close()
  await host?.close()
  web.close()
}
