// Why do director shots miss? Log aim error, line of sight and hit counters.
import { startHost, launchBrowser, openPage, register, createMatch, enterMatch, leaveMatch, captureGolden, sleep } from './lib.mjs'
import { mouseDown, mouseUp, aimAt } from './controls.mjs'
import { clearLine } from '../../src/simulation/geometry.js'
import { spillwayWorld } from '../../server/map.js'
import { seedFitting } from '../fitting-fixture.mjs'

const world = spillwayWorld()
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
  const foeSpawn = { x: -101, z: 158.5, yaw: 1.5708 }
  const match = await createMatch({ dataDir, account: user.id, name: user.name, seed: 21, spawn, raiders: [foeSpawn], golden })
  await enterMatch(page, origin, match)
  await sleep(600)
  for (let round = 0; round < 10; round++) {
    const snap = match.seen.latest
    const foe = (snap?.players ?? []).find((p) => p.raider || p.bot)
    if (!foe || !snap?.self) {
      console.log('round', round, 'no foe', JSON.stringify(snap?.players?.length))
      break
    }
    const me = snap.self
    const target = { x: foe.x, y: foe.y + 1.15, z: foe.z }
    const ok = await aimAt(page, match, target, { maxMs: 700, tolerance: 0.004 })
    const after = match.seen.latest.self
    if (!after) {
      console.log('round', round, 'ended', JSON.stringify(match.seen.latest?.result ?? null))
      break
    }
    const dx = target.x - after.x, dz = target.z - after.z
    const want = Math.atan2(-dx, dz)
    const err = Math.atan2(Math.sin(want - after.yaw), Math.cos(want - after.yaw))
    const los = clearLine({ x: after.x, y: after.y + after.height, z: after.z }, { x: foe.x, y: foe.y + 1.15, z: foe.z }, world.solids, true)
    await mouseDown(page, 0)
    await sleep(220)
    await mouseUp(page, 0)
    await sleep(200)
    const now = match.seen.latest.self ?? {}
    console.log('round', round, 'aimed', ok, 'dist', Math.hypot(dx, dz).toFixed(1), 'yawErr', err.toFixed(4), 'los', los, 'foeY', foe.y.toFixed(2), 'meY', after.y.toFixed(2), 'hits', now.hits, 'shots', now.shotsFired, 'kills', now.kills, 'hp', now.hp, 'foeMoved', Math.hypot(foe.x - foeSpawn.x, foe.z - foeSpawn.z).toFixed(1), 'finished', JSON.stringify(match.seen.latest?.result ?? null))
  }
  await leaveMatch(page, match)
} finally {
  await browser.close()
  await host.close()
}
