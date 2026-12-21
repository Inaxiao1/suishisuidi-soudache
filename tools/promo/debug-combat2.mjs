// Probe: does aiming down the sight make director shots land, and what does
// the weapon actually do at the firing distance?
import { startHost, launchBrowser, openPage, register, createMatch, enterMatch, leaveMatch, captureGolden, sleep } from './lib.mjs'
import { mouseDown, mouseUp, aimAt } from './controls.mjs'
import { clearLine } from '../../src/simulation/geometry.js'
import { spillwayWorld } from '../../server/map.js'
import { gameStats } from '../../src/simulation/gameStats.js'
import { seedFitting } from '../fitting-fixture.mjs'

const world = spillwayWorld()
const dist = Number(process.argv[2] ?? 10)
const { host, origin, dataDir } = await startHost()
const browser = await launchBrowser()
try {
  const { page } = await openPage(browser, origin)
  const user = await register(page, origin, '山岚')
  seedFitting(dataDir, user.id)
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  const golden = captureGolden(dataDir, user.id)
  golden.levels = [3, 3, 3, 3]
  const spawn = { x: -120, z: 157, yaw: -1.5708, pitch: 0.04 }
  const foeSpawn = { x: -120 + dist, z: 158.5, yaw: 1.5708 }
  const match = await createMatch({ dataDir, account: user.id, name: user.name, seed: 21, spawn, raiders: [foeSpawn], golden })
  await enterMatch(page, origin, match)
  await sleep(600)
  const me0 = match.seen.latest?.self
  const stats = gameStats(me0.gear, me0.moduleOn, me0.slot)
  console.log('weapon stats', JSON.stringify({ slot: me0.slot, speed: stats.speed, spread: stats.spread, movingSpread: stats.movingSpread, maxSpread: stats.maxSpread, sway: stats.sway, holdSway: stats.holdSway, damage: stats.damage, range: stats.range, kickV: stats.kickV, kickH: stats.kickH, rpm: stats.rpm, beat: stats.beat }))
  console.log('me', JSON.stringify({ y: me0.y, height: me0.height, hp: me0.hp, armor: me0.armor, maxArmor: me0.maxArmor, ammo: me0.ammo, magSize: me0.magSize }))
  const foe0 = (match.seen.latest?.players ?? []).find((p) => p.raider || p.bot)
  console.log('foe', JSON.stringify(foe0))
  for (let round = 0; round < 8; round++) {
    const snap = match.seen.latest
    const foe = (snap?.players ?? []).find((p) => p.raider || p.bot)
    if (!foe || !snap?.self) {
      console.log('round', round, 'no foe / ended', JSON.stringify(match.seen.latest?.result ?? null))
      break
    }
    const target = { x: foe.x, y: foe.y + 1.15 - 0.35 * (foe.crouch ?? 0), z: foe.z }
    await mouseDown(page, 2)
    await sleep(700)
    const ads = match.seen.latest.self.aim
    const ok = await aimAt(page, match, target, { maxMs: 800, tolerance: 0.004 })
    const before = match.seen.latest.self
    const dx = target.x - before.x, dz = target.z - before.z
    const want = Math.atan2(-dx, dz)
    const err = Math.atan2(Math.sin(want - before.yaw), Math.cos(want - before.yaw))
    const los = clearLine({ x: before.x, y: before.y + before.height, z: before.z }, target, world.solids, true)
    for (let i = 0; i < 3; i++) {
      await mouseDown(page, 0)
      await sleep(90)
      await mouseUp(page, 0)
      await sleep(160)
    }
    const now = match.seen.latest.self ?? {}
    console.log('round', round, 'aim', ads, 'aimed', ok, 'dist', Math.hypot(dx, dz).toFixed(1), 'yawErr', err.toFixed(4), 'los', los, 'foeCrouch', foe.crouch, 'foeMoved', Math.hypot(foe.x - foeSpawn.x, foe.z - foeSpawn.z).toFixed(1), 'hits', now.hits, 'shots', now.shotsFired, 'kills', now.kills, 'hp', now.hp, 'ammo', now.ammo, 'finished', JSON.stringify(match.seen.latest?.result ?? null))
    await mouseUp(page, 2)
    await sleep(300)
  }
  await leaveMatch(page, match)
} finally {
  await browser.close()
  await host.close()
}
