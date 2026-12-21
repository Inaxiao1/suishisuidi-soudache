// Shoot every promo clip against the real game: lobby, workshop, range,
// landmark walks, a firefight with AI operators, looting, extraction and the
// market. Clips land in output/promo/clips/<id>/ with frames, audio and meta.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  startHost, launchBrowser, openPage, register, createMatch, enterMatch, leaveMatch,
  attachRecorder, captureGolden, setHud, closeMatch, el, clickLobby, clickFit, look, pan, OUT, sleep, W, H,
} from './lib.mjs'
import { mouseDown, mouseUp, hold, aimAt, turnTo } from './controls.mjs'
import { route } from './nav.mjs'
import { seedFitting } from '../fitting-fixture.mjs'

const only = process.argv.slice(2)
const want = (name) => !only.length || only.includes(name)
const CLIPS = join(OUT, 'clips')
await mkdir(CLIPS, { recursive: true })

const { host, origin, dataDir } = await startHost()
const browser = await launchBrowser()
const log = (...a) => console.log(...a)
let golden = null

async function cursor(page, on) {
  await page.evaluate((v) => document.documentElement.classList.toggle('promo-cursor', v), on)
}

try {
  const { page } = await openPage(browser, origin)
  // A drawn pointer, because a headless screencast never shows the real one.
  await page.addInitScript(() => {
    const add = () => {
      const arrow = document.createElement('div')
      arrow.id = 'promo-cursor'
      arrow.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M4 2l16 9-7 2 4 9-3 1.4-4-9-5 5z" fill="#fff" stroke="#0a1e21" stroke-width="1.6" stroke-linejoin="round"/></svg>'
      document.body.appendChild(arrow)
      const style = document.createElement('style')
      style.textContent = '#promo-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5))}html.promo-cursor #promo-cursor{display:block}'
      document.head.appendChild(style)
      window.addEventListener('mousemove', (e) => {
        arrow.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'
      }, true)
    }
    if (document.body) add()
    else document.addEventListener('DOMContentLoaded', add)
  })
  const rec = await attachRecorder(page, CLIPS)
  const user = await register(page, origin, '山岚')
  seedFitting(dataDir, user.id)
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })

  // Put on the rifle loadout the whole film uses.
  await clickLobby(page, 'kit')
  await el(page, '.bf-check').waitFor()
  await clickFit(page, 'plans')
  await el(page, '[data-plan="1"]').click()
  await sleep(700)
  await page.keyboard.press('Escape')
  await sleep(300)
  await clickFit(page, 'acceptKit')
  await sleep(600)
  const kitCall = page.waitForResponse((r) => r.url().endsWith('/api/kit'))
  await clickFit(page, 'confirm')
  log('kit', JSON.stringify((await (await kitCall).json()).error ?? 'ok'))

  const move = async (x, y, steps = 14) => {
    await page.mouse.move(x, y, { steps })
    await sleep(120)
  }
  const clickAt = async (selector, steps = 14) => {
    const box = await el(page, selector).boundingBox()
    await move(box.x + box.width / 2, box.y + box.height / 2, steps)
    await el(page, selector).click()
  }

  if (want('lobby')) {
    await clickLobby(page, 'home')
    await el(page, '.sw-create').waitFor()
    await cursor(page, true)
    await sleep(1200)
    await rec.start('lobby')
    await move(W * 0.62, H * 0.5)
    await sleep(900)
    await clickAt('[data-lobby=gesture]')
    await sleep(4200)
    log('clip', JSON.stringify(await rec.stop()))
    await cursor(page, false)
  }

  // ---- Workshop: film the edit and keep the parts on the rifle ----
  await clickLobby(page, 'bench')
  await el(page, '.bc-list').waitFor()
  await sleep(900)
  // The parts are always fitted, so every raid clip carries the same rifle;
  // only the filming is optional.
  const filmBench = want('bench')
  if (filmBench) {
    await cursor(page, true)
    await rec.start('bench')
  }
  await sleep(filmBench ? 1200 : 300)
  await clickAt('.bc-list [data-bc=pick][aria-pressed=true]')
  await sleep(900)
  if (filmBench) {
    // Turn the preview so the gun is not a static plate.
    const orbit = await el(page, '[data-orbit]').boundingBox()
    await move(orbit.x + orbit.width * 0.5, orbit.y + orbit.height * 0.45)
    await page.mouse.down()
    await page.mouse.move(orbit.x + orbit.width * 0.5 - 190, orbit.y + orbit.height * 0.45 + 20, { steps: 40 })
    await page.mouse.up()
    await sleep(700)
  }
  await clickAt('.bc-go')
  await el(page, '.sw-ports').waitFor()
  await sleep(filmBench ? 1600 : 500)
  for (const [slot, tier] of [['optic', 2], ['muzzle', 1], ['frontGrip', 1], ['mag', 2], ['stock', 2]]) {
    const port = '.sw-ports [data-part="' + slot + '"]'
    if (!(await el(page, port).isVisible())) {
      log('port not visible', slot)
      continue
    }
    await clickAt(port)
    await sleep(800)
    const offer = '[data-uid="buy:mod' + slot + tier + '"]'
    if (await el(page, offer).isVisible()) {
      await clickAt(offer)
      await sleep(600)
      await clickAt('[data-lobby=editInstall]')
      await sleep(900)
    } else log('no offer for', slot, tier)
    // Installing already closes the slot; only step back when it stays open.
    if (await el(page, '.ws-shelf').isVisible()) {
      await clickAt('.ws-top [data-lobby=editBack]')
      await sleep(600)
    }
  }
  await sleep(600)
  const paid = page.waitForResponse((r) => /\/api\/(kit|workshop)$/.test(r.url()), { timeout: 15000 })
  await clickAt('[data-lobby=editSave]')
  const result = await paid
  if (!result.ok()) throw new Error((await result.json()).error || '改装保存失败')
  await el(page, '#ops:not([aria-busy=true]) .ws-overview .sw-mod-tally').waitFor()
  await sleep(1200)
  if (filmBench) {
    log('clip', JSON.stringify(await rec.stop()))
    await cursor(page, false)
  }
  golden = captureGolden(dataDir, user.id)
  // A fully trained operator: more armour, capacity, meds and reserve, so a
  // staged firefight is survivable without changing any game rule.
  golden.levels = [3, 3, 3, 3]
  log('golden gear', JSON.stringify(golden.gear), 'levels', JSON.stringify(golden.levels))

  // ---- Range: fire, reload, inspect ----
  if (want('range')) {
    if (!(await el(page, '[data-lobby=editTrial]').isVisible())) {
      await el(page, '.bc-go').click()
      await el(page, '.sw-ports').waitFor()
      await sleep(800)
    }
    await clickAt('[data-lobby=editTrial]', 8)
    await el(page, '#hud.trial .trial-score').waitFor({ timeout: 60000 })
    await sleep(1800)
    // Targets sit down the aisle: walk up, then shoot a few bursts.
    await page.keyboard.down('KeyW')
    await sleep(700)
    await page.keyboard.up('KeyW')
    await sleep(400)
    await rec.start('range-fire')
    await look(page, 0, 0)
    for (const [dx, dy, ms] of [[0, 0, 420], [60, 0, 380], [-70, 0, 420], [10, 0, 300]]) {
      await look(page, dx, dy)
      await sleep(180)
      await hold(page, 0, ms)
      await sleep(260)
    }
    await sleep(500)
    log('clip', JSON.stringify(await rec.stop()))
    await rec.start('range-reload')
    await sleep(500)
    await page.keyboard.press('KeyR')
    await sleep(3600)
    log('clip', JSON.stringify(await rec.stop()))
    await rec.start('range-inspect')
    await sleep(500)
    await page.keyboard.press('KeyI')
    await sleep(6000)
    log('clip', JSON.stringify(await rec.stop()))
    await el(page, '.ws-range button').click()
    await el(page, '.sw-ports').waitFor()
    await page.keyboard.press('Escape')
    await sleep(600)
  }

  const raid = async (id, spawn, options = {}) => {
    const match = await createMatch({ dataDir, account: user.id, name: user.name, seed: options.seed ?? 21, spawn, raiders: options.raiders ?? [], golden, patrols: options.patrols ?? false, hold: options.hold ?? false })
    await enterMatch(page, origin, match)
    await sleep(options.settle ?? 1500)
    return match
  }
  const finish = async (match) => {
    await leaveMatch(page, match)
  }

  // ---- Landmarks: clean plates, slow pans ----
  const spots = [
    ['lm-falls', '叠泉瀑布', -208.4, -47.5, 1.397, 0.06, 150, 0],
    ['lm-reservoir', '水电站水库', -60, -172, 0, 0.02, -160, 0],
    ['lm-dam', '大坝', -60, -172, -1.5708, 0.05, 120, 0],
    ['lm-town', '枫溪小镇', 277.6, -182.5, 2.0, 0.06, 150, 0],
    ['lm-wind', '风电基地', 283.6, -319.5, 2.6, 0.1, 140, 0],
    ['lm-port', '集装箱港', 112, 84, 3.14159, 0.08, 150, 0],
    ['lm-relay', '峡谷中继台', -392.4, -110.5, 1.4, 0.12, 130, 0],
    ['lm-depot', '西岭油库', -340.4, 15.5, 2.2, 0.08, 140, 0],
    ['lm-plaza', '水位广场', 4.6, -87.5, 2.88, 0.06, 150, 0],
    ['lm-city', '中央厂区', 0, -40, 3.14159, 0.05, 150, 0],
  ]
  for (const [id, label, x, z, yaw, pitch, panPx, walk] of spots) {
    if (!want('landmarks') && !want(id)) continue
    const match = await raid(id, { x, z, yaw, pitch })
    await setHud(page, true)
    await sleep(900)
    await rec.start(id)
    if (walk) {
      await page.keyboard.down('KeyW')
      await sleep(walk)
      await page.keyboard.up('KeyW')
    }
    await pan(page, panPx, 0, 4200)
    await sleep(300)
    const info = await rec.stop()
    await setHud(page, false)
    log('clip', label, JSON.stringify(info))
    await finish(match)
  }

  // ---- Firefight: two simulated operators on the road ahead ----
  if (want('combat')) {
    const match = await raid('combat', { x: -120, z: 157, yaw: -1.5708, pitch: 0.04 }, {
      raiders: [
        { x: -106, z: 158.5, yaw: -1.5708 },
        { x: -96, z: 160.5, yaw: -1.5708 },
      ],
      settle: 400,
      hold: 12,
    })
    await rec.start('combat')
    await sleep(400)
    // The operators start with their backs to the director, so the seconds
    // the scene spends loading are not free fire for them. The first burst
    // wakes them up and the exchange starts on camera.
    match.start()
    const began = Date.now()
    let bursts = 0
    let strafe = 1
    const nearest = (snap) => {
      const foes = (snap?.players ?? []).filter((p) => p.raider || p.bot)
      if (!foes.length || !snap?.self) return null
      const me = snap.self
      foes.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))
      return foes[0]
    }
    const body = (foe) => ({ x: foe.x, y: foe.y + 1.15 - 0.35 * (foe.crouch ?? 0), z: foe.z })
    await mouseDown(page, 2)
    // Sweep the sight onto the nearest operator before the first round.
    await aimAt(page, match, body(nearest(match.seen.latest) ?? { x: -106, y: 0, z: 158.5, crouch: 0 }), { maxMs: 1500, tolerance: 0.012, gain: 0.16 })
    await sleep(350)
    while (Date.now() - began < 15000) {
      const snap = match.seen.latest
      const foe = nearest(snap)
      if (!foe || (snap?.self?.kills ?? 0) >= 2 || snap?.finished) break
      // Short bursts with a fresh aim between them: the rifle climbs, so a
      // long spray would walk off the target.
      const settled = await aimAt(page, match, body(foe), { maxMs: 380, tolerance: 0.005 })
      // Only spend rounds once the sight is on the target; a blocked or
      // running operator would otherwise eat the whole magazine.
      if (settled || bursts % 4 === 3) {
        await mouseDown(page, 0)
        await sleep(200)
        await mouseUp(page, 0)
        bursts++
      }
      const key = strafe > 0 ? 'KeyD' : 'KeyA'
      await page.keyboard.down(key)
      await sleep(150)
      await page.keyboard.up(key)
      strafe = -strafe
      await aimAt(page, match, body(nearest(match.seen.latest) ?? foe), { maxMs: 140, tolerance: 0.006, gain: 0.9 })
    }
    await mouseUp(page, 2)
    await sleep(2600)
    const me = match.seen.latest?.self
    log('combat bursts', bursts, 'hp', me?.hp, 'armor', me?.armor, 'kills', me?.kills, 'hits', me?.hits, 'shots', me?.shotsFired, 'ammo', me?.ammo, 'reserve', me?.reserve, 'finished', !!match.seen.latest?.finished)
    log('combat result', JSON.stringify(match.seen.latest?.result ?? null))
    log('clip', JSON.stringify(await rec.stop()))
    await finish(match)
  }

  // ---- Looting, extraction, warehouse and market in one real run: what
  //      the crate gives is carried out, so the market can list it later.
  if (want('loot') || want('extract') || want('stash') || want('market')) {
    const match = await raid('loot', { x: 445.1, z: -43.3, yaw: 2.07, pitch: -0.36 }, { seed: 8, settle: 1600 })
    await rec.start('loot')
    await sleep(500)
    log('hint', await page.evaluate(() => document.querySelector('#hint')?.textContent))
    await page.keyboard.press('KeyF')
    await sleep(3600)
    await page.keyboard.press('KeyG')
    await sleep(2800)
    log('clip', JSON.stringify(await rec.stop()))
    log('bag', JSON.stringify(match.seen.latest?.self?.bag))
    // Close the search panel, otherwise the operator cannot run.
    await page.keyboard.press('Escape')
    await sleep(500)
    if (await el(page, '#online-panel').isVisible()) {
      await page.keyboard.press('Escape')
      await sleep(400)
    }

    // Run for the east gate. The waypoints come from the collision data, so
    // the operator follows the levee instead of walking into the canal.
    const exit = { x: 459, z: -110 }
    const path = route({ x: 445.1, z: -43.3 }, exit).slice(1)
    log('route', JSON.stringify(path.map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)])))
    await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('KeyW')
    let last = null
    let stuck = 0
    let filming = false
    const run0 = Date.now()
    for (const point of path) {
      while (Date.now() - run0 < 45000) {
        const me = match.seen.latest?.self
        if (!me) break
        if (Math.hypot(me.x - point.x, me.z - point.z) < 2.2) break
        if (!filming && Math.hypot(me.x - exit.x, me.z - exit.z) < 28) {
          await rec.start('extract')
          filming = true
        }
        await aimAt(page, match, { x: point.x, y: me.y + me.height, z: point.z }, { maxMs: 260, tolerance: 0.05 })
        if (last && Math.hypot(me.x - last.x, me.z - last.z) < 0.06) {
          if (++stuck > 6) {
            await page.keyboard.down('KeyD')
            await sleep(700)
            await page.keyboard.up('KeyD')
            stuck = 0
          }
        } else stuck = 0
        last = { x: me.x, z: me.z }
        await sleep(110)
      }
    }
    if (!filming) await rec.start('extract')
    await page.keyboard.up('KeyW')
    await page.keyboard.up('ShiftLeft')
    log('at exit', JSON.stringify(match.seen.latest?.self && [match.seen.latest.self.x, match.seen.latest.self.z, match.seen.latest.self.escape]))
    // Stand in the zone until the five second countdown finishes.
    const hold0 = Date.now()
    while (Date.now() - hold0 < 15000) {
      const me = match.seen.latest?.self
      if (!me || match.seen.latest?.finished) break
      await sleep(200)
    }
    await sleep(2600)
    log('result', JSON.stringify(match.seen.latest?.result ?? null))
    await sleep(1800)
    log('clip', JSON.stringify(await rec.stop()))

    await el(page, '[data-room-action=stash]').click()
    await el(page, '.wh-room').waitFor({ timeout: 45000 })
    await sleep(1500)
    await cursor(page, true)
    if (want('stash')) {
      await rec.start('stash')
      await move(W * 0.5, H * 0.42)
      await sleep(2600)
      log('clip', JSON.stringify(await rec.stop()))
    }
    if (want('market')) {
      await clickLobby(page, 'market')
      await el(page, '[data-mx=tab]').first().waitFor()
      await sleep(1200)
      await rec.start('market-buy')
      await clickAt('[data-mx=group][data-value="补给"]')
      await sleep(900)
      await clickAt('[data-mx=item][data-value=aid]')
      await sleep(1200)
      await clickAt('[data-mx=amount][data-value="2"]')
      await sleep(700)
      await clickAt('[data-mx=buy]')
      await sleep(1200)
      if (await el(page, '[role=dialog] [data-lobby=confirm]').isVisible()) await clickAt('[role=dialog] [data-lobby=confirm]')
      await sleep(2000)
      log('clip', JSON.stringify(await rec.stop()))
      await rec.start('market-sell')
      await clickAt('[data-mx=tab][data-value=sell]')
      await sleep(1400)
      const row = page.locator('.mx-rows [data-mx=index]:not([disabled])').first()
      if (await row.count()) {
        await row.scrollIntoViewIfNeeded()
        const box = await row.boundingBox()
        await move(box.x + box.width * 0.3, box.y + box.height / 2)
        await row.click()
        await sleep(1500)
        const list = el(page, '[data-mx=list]')
        if (await list.isVisible()) {
          await clickAt('[data-mx=list]')
          await sleep(2200)
        }
      }
      log('clip', JSON.stringify(await rec.stop()))
    }
    await cursor(page, false)
    await closeMatch(match)
  }

  log('done')
} finally {
  await browser.close()
  await host.close()
}
