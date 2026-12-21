// Run against a disposable release process. Even the reconnect check uses
// the rendered page and normal login flow, never a direct database write.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { setTimeout as pause } from 'node:timers/promises'

const workspace = await mkdtemp(join(tmpdir(), 'spillway-web-test-'))
const save = 'output/online-test'
await mkdir(save, { recursive: true })
const invitation = randomUUID()
const inviteFile = join(workspace, 'registration')
await writeFile(inviteFile, invitation, { mode: 0o600 })
const host = spawn(
  process.execPath,
  ['output/online/app.mjs', '--fixture-accounts', ...(process.argv.includes('--lan') ? ['--lan'] : [])],
  {
    env: {
      ...process.env,
      SPILLWAY_DATA: workspace,
      SPILLWAY_INVITE_FILE: inviteFile,
      SPILLWAY_HOST: '',
      SPILLWAY_ORIGIN: '',
      PORT: '0',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  },
)
const errors = []
const pages = []
let browser
const click = (p, name) =>
  p
    .locator('[data-lobby="' + name + '"]')
    .first()
    .click()
const field = (p, name) => p.locator('input[name="' + name + '"]')
const action = (p, name) =>
  p
    .locator('[data-room-action="' + name + '"]')
    .first()
    .click()
const both = (fn) => Promise.all(pages.map(fn))
const shot = async (p, name) => {
  await pause(450)
  await p.screenshot({ path: join(save, name + '.jpg'), quality: 93 })
}
const hud = (p) => p.locator('#hud').waitFor({ timeout: 75000 })
const logs = createInterface({ input: host.stdout })
try {
  let origin
  for await (const line of logs) {
    if (line.includes('行动大厅')) {
      origin = line.split(' ').at(-1)
      break
    }
  }
  assert.ok(origin)
  console.log('临时独立大厅', origin)
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--autoplay-policy=no-user-gesture-required',
      '--no-proxy-server',
    ],
  })
  async function open() {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 810 },
      ignoreHTTPSErrors: !!process.env.SPILLWAY_CERT,
    })
    page.setDefaultTimeout(18000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 250))
    })
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
    })
    return page
  }
  async function register(page, name, url) {
    await page.goto(url)
    await field(page, 'name').fill(name)
    await field(page, 'registrationKey').fill(invitation)
    await click(page, 'register')
    const key = await field(page, 'personal').inputValue()
    assert.ok(key.startsWith('SW17-'))
    await click(page, 'saved')
    await page.waitForFunction(() => window.ready, null, { timeout: 50000 })
    return key
  }
  if (process.argv.includes('--copies')) {
    const { checkCopies } = await import('./copy-browser.mjs')
    await checkCopies({ page: await open(), workspace, register, origin, click, shot })
  }
  const a = await open()
  pages.push(a)
  const key = await register(a, '山岚', origin)
  console.log('注册并加载大厅')
  await shot(a, 'lobby')
  await click(a, 'kit')
  const fit = (k) =>
    a
      .locator('[data-fit="' + k + '"]')
      .first()
      .click()
  await fit('plans')
  await fit('codes')
  await field(a, 'kitCode').fill('DL2-01-10001001')
  await fit('import')
  const tile = (slot) => a.locator('.ft-slot [data-fit=inspect][data-slot='+slot+']')
  const photos = async () => Promise.all(['helmet','pack'].map((slot) =>
    a.locator('[data-dress='+slot+'] image').first().getAttribute('href')))
  const first = await photos()
  assert.ok(first.every((src) => src.startsWith('data:image/webp;base64,')))
  await tile('secondary').click()
  await a.locator('.ft-products [data-tier="5"]').first().click()
  await shot(a, 'secondary-picker')
  await fit('equip')
  assert.match(await tile('secondary').innerText(), /MP5/)
  assert.match(await tile('weapon').innerText(), /M4A1/)
  await a.locator('.ft-quick-edit[data-gun=secondary]').click()
  await a.locator('[data-part=optic]').click()
  await a.locator('[data-uid="buy:modoptic1"]').click()
  await click(a, 'editInstall')
  await shot(a, 'secondary-editor')
  await click(a, 'editSave')
  assert.match(await tile('secondary').getAttribute('title'), /含 1 件配件/)
  assert.match(await tile('weapon').getAttribute('title'), /含 0 件配件/)
  await shot(a, 'kit')
  assert.deepEqual(await photos(),first)
  await fit('review')
  await fit('confirm')
  await a.locator('.ft-dialog').waitFor({ state: 'detached' })
  await a.locator('.bf-check').waitFor()
  await fit('back')
  await a.locator('.sw-wallet').first().waitFor()
  await click(a, 'stash')
  await shot(a, 'stock')
  assert.deepEqual(await photos(),first)
  assert.match(await a.locator('.wh-wear[data-slot=secondary]').innerText(), /MP5/)
  await click(a, 'home')
  await a.locator('.sw-party > summary').click()
  await a.locator('.sw-custom summary').click()
  await field(a, 'spread').uncheck()
  await field(a, 'patrols').uncheck()
  await click(a, 'create')
  const code = await a.locator('[data-room-code]').textContent()
  assert.equal(code.length, 6)
  console.log('购入配装并建房')
  const b = await open()
  pages.push(b)
  await register(b, '青川', origin + '/#join=' + code)
  assert.equal(await field(b, 'code').inputValue(), code)
  await click(b, 'join')
  await b.locator('[data-room-code]').waitFor()
  await a.locator('.sw-players').filter({ hasText: '青川' }).waitFor()
  await both((p) => click(p, 'ready'))
  await both((p) => p.locator('[data-fit=acceptKit]').click())
  await a.locator('[data-lobby=start]:enabled').waitFor()
  await shot(a, 'party')
  await click(a, 'start')
  await both(hud)
  await both((p) => p.locator('#hint').filter({ hasText: '补给箱' }).waitFor())
  console.log('两席已进入同一场景')
  await shot(a, 'field')
  await a.keyboard.press('4')
  await a.locator('#weapon').filter({hasText:'MP5'}).waitFor()
  await a.locator('#amount').filter({hasText:/^25/}).waitFor()
  await shot(a,'secondary')
  console.log('副武器从选枪、确认到仓库和局内切枪通过')
  await a.keyboard.press('3')
  const sidearm = a.locator('#weapon').filter({ hasText: 'Glock 17' })
  await sidearm.waitFor()
  await a.locator('#amount').filter({ hasText: /^17/ }).waitFor()
  await shot(a, 'sidearm')
  await a.bringToFront()
  // The first click captures the pointer. Only the next press fires.
  if (!await a.evaluate(() => !!document.pointerLockElement)) {
    await a.mouse.click(500, 300)
    await pause(300)
  }
  if ((await a.locator('#amount').textContent()).startsWith('17')) await a.mouse.click(500, 300)
  await a.locator('#amount').filter({ hasText: /^16/ }).waitFor()
  await a.keyboard.press('1')
  await a.locator('#weapon').filter({ hasNotText: 'Glock 17' }).waitFor()
  await pause(420)
  await a.keyboard.press('3')
  await sidearm.waitFor()
  await a.locator('#amount').filter({ hasText: /^16/ }).waitFor()
  await pause(450)
  await a.keyboard.press('r')
  await a.locator('#amount').filter({ hasText: /^17/ }).waitFor()
  console.log('手枪开火、切回主武器、保留余弹和换弹通过')
  await a.keyboard.press('Tab')
  await a.locator('[data-rp=source]').waitFor()
  await both((p) => p.keyboard.press('f'))
  await both((p) => p.locator('[data-room-action=take]').first().waitFor())
  await shot(a, 'search')
  await both((p) => p.keyboard.press('Tab'))
  await a.keyboard.press('p')
  await action(a, 'reconnect')
  await hud(a)
  await sidearm.waitFor()
  console.log('重连成功')
  for (const p of pages) {
    await p.keyboard.press('p')
    await action(p, 'abandon')
    await action(p, 'confirm')
    await p.locator('.rp-results').filter({ hasText: '训练物资不带出' }).waitFor()
  }
  await shot(a, 'result')
  await action(a, 'kit')
  await a.locator('[data-fit=acceptKit]').waitFor()
  await a.keyboard.press('Escape')
  await action(b, 'lobby')
  await both((p) => p.locator('[data-lobby=ready]').waitFor())
  assert.equal(await a.locator('[data-room-code]').textContent(), code)
  console.log('分别结算并回到原房间')
  const c = await open()
  await c.goto(origin)
  await click(c, 'showLogin')
  await field(c, 'key').fill(key)
  await click(c, 'login')
  await c.locator('[data-lobby=ready]').waitFor()
  assert.equal(await c.locator('[data-room-code]').textContent(), code)
  const state = await c.evaluate(async () =>
    (
      await fetch('/api/state', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
    ).json(),
  )
  assert.equal(state.profile.runs, 0)
  assert.equal(state.profile.gear.weapon, 1)
  assert.equal(state.user.name, '山岚')
  assert.equal(state.profile.gear.sidearm, 1)
  assert.equal(state.profile.gear.secondary, 5)
  assert.equal(state.profile.gear['secondary.optic'], 1)
  assert.equal(state.profile.gear.optic, 0)
  assert.equal(state.profile.credits, 1469)
  assert.deepEqual(errors, [])
  console.log('第三个浏览器会话登录原账号，房间、训练前战绩、装备和余额一致')
} finally {
  if (errors.length) console.log(errors.slice(0, 6))
  if (browser) await browser.close()
  logs.close()
  if (host.exitCode === null && host.signalCode === null) {
    const end = once(host, 'exit')
    host.kill('SIGTERM')
    await end
  }
  await rm(workspace, { recursive: true, force: true })
}
