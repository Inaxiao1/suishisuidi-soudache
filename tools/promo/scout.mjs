// Preview stills from candidate camera spots, one director room each.
import sharp from 'sharp'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost, launchBrowser, openPage, register, createMatch, enterMatch, leaveMatch, groundAt, captureGolden, OUT, sleep } from './lib.mjs'
import { spillwayWorld } from '../../server/map.js'
import { seedFitting } from '../fitting-fixture.mjs'

const world = spillwayWorld()
const targets = [
  ['falls', '叠泉瀑布', -234, -43],
  ['dam', '坝体检修门', -66, -172],
  ['civic', '行政中心', 0, -112],
  ['aqueduct', '北岭引水桥', -66, -257],
  ['hotspring', '松林温泉', 57, -369],
  ['port', '集装箱港', 112, 58],
  ['mine', '山口矿场', -393, -231],
  ['wind', '风电基地', 258, -315],
  ['pump', '东湖泵站', 389, -180],
  ['ferry', '南湾客运站', 380, 352],
  ['town', '枫溪小镇', 252, -178],
  ['depot', '西岭油库', -366, 20],
  ['relay', '峡谷中继台', -418, -106],
  ['plaza', '水位广场', -21, -83],
  ['gate', '西闸启闭机廊', -164, -63],
  ['pier', '海角码头', 372, 500],
]
const only = process.argv.slice(2)
const shots = []
// Hand-picked spots win over the automatic ring around each landmark.
const picked = JSON.parse(await readFile(new URL('./candidates.json', import.meta.url), 'utf8').catch(() => 'null'))
if (picked && only.length && only.some((o) => picked.some((p) => p.id.startsWith(o)))) {
  for (const s of picked) {
    if (!only.some((o) => s.id.startsWith(o))) continue
    if (!world.inside(s.x, s.z)) {
      console.log('skip outside', s.id)
      continue
    }
    const y = s.y == null ? groundAt(s.x, s.z) : groundAt(s.x, s.z, s.y)
    if (y < -0.5) {
      console.log('skip low', s.id, y)
      continue
    }
    shots.push({ ...s, y: +y.toFixed(2) })
  }
} else
for (const [id, label, tx, tz] of targets) {
  for (const [tag, dist, deg] of [['a', 26, 0], ['b', 26, 100]]) {
    const a = (deg * Math.PI) / 180
    const x = tx + Math.sin(a) * dist
    const z = tz + Math.cos(a) * dist
    const yaw = Math.atan2(-(tx - x), tz - z)
    const name = id + '-' + tag
    if (only.length && !only.some((o) => name.startsWith(o))) continue
    if (!world.inside(x, z)) {
      console.log('skip outside', name)
      continue
    }
    const y = groundAt(x, z)
    if (y < -0.5) {
      console.log('skip low', name, y)
      continue
    }
    shots.push({ id: name, label, x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(2), yaw: +yaw.toFixed(3), pitch: 0.06 })
  }
}
const dir = join(OUT, 'scout')
await mkdir(dir, { recursive: true })
const { host, origin, dataDir } = await startHost()
const browser = await launchBrowser()
try {
  const { page } = await openPage(browser, origin)
  const user = await register(page, origin, '宣传片')
  seedFitting(dataDir, user.id)
  const golden = captureGolden(dataDir, user.id)
  for (const s of shots) {
    const match = await createMatch({ dataDir, account: user.id, name: user.name, seed: 11, spawn: s, golden })
    try {
      await enterMatch(page, origin, match)
      await sleep(2600)
      const file = join(dir, s.id + '.jpg')
      await page.screenshot({ path: file, quality: 88 })
      const zone = await page.evaluate(() => document.querySelector('#zone')?.textContent)
      const me = match.seen.latest?.self
      console.log('shot', s.id, s.label, 'zone', zone, 'y', s.y, 'self', me && [me.x, me.z, me.yaw, me.pitch].join(' '), 'bearing', await page.evaluate(() => document.querySelector('#bearing')?.getAttribute('data-bearing') ?? ''))
      s.zone = zone
      s.file = file
    } catch (error) {
      console.log('FAILED', s.id, error.message.split('\n')[0])
    } finally {
      await leaveMatch(page, match)
    }
  }
  await writeFile(join(dir, 'shots.json'), JSON.stringify(shots, null, 2))
  // Contact sheets, four columns, labelled.
  const done = shots.filter((s) => s.file)
  const per = 16
  for (let i = 0; i < done.length; i += per) {
    const group = done.slice(i, i + per)
    const cells = await Promise.all(
      group.map(async (s, n) => ({
        input: await sharp(s.file).resize(480, 270).toBuffer(),
        left: (n % 4) * 480,
        top: Math.floor(n / 4) * 300,
        label: s.id + ' ' + s.label + ' @' + s.x + ',' + s.z,
      })),
    )
    const svg = cells
      .map((c) => '<text x="' + (c.left + 8) + '" y="' + (c.top + 290) + '" fill="#fff" font-size="18" font-family="PingFang SC">' + c.label + '</text>')
      .join('')
    const sheet = join(dir, 'sheet-' + (i / per + 1) + '.jpg')
    await sharp({
      create: { width: 1920, height: Math.ceil(group.length / 4) * 300, channels: 3, background: '#111' },
    })
      .composite([...cells.map(({ input, left, top }) => ({ input, left, top })), { input: Buffer.from('<svg width="1920" height="' + Math.ceil(group.length / 4) * 300 + '">' + svg + '</svg>'), left: 0, top: 0 }])
      .jpeg({ quality: 85 })
      .toFile(sheet)
    console.log('sheet', sheet)
  }
} finally {
  await browser.close()
  await host.close()
}
