// Feasibility probe: can headless Chrome render and record a real raid smoothly?
import { chromium } from 'playwright-core'
import { openWeb } from '../../server/web.js'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { seedFitting } from '../fitting-fixture.mjs'

const shots = resolve('output/promo/feasibility')
await mkdir(shots, { recursive: true })
const dir = await mkdtemp(join(tmpdir(), 'spillway-promo-'))
const headed = !!process.env.HEADED
const host = await openWeb({
  fixtureAccounts: true,
  host: '127.0.0.1',
  port: 0,
  dataDir: dir,
  publicDir: resolve('output/online-test/promo/output/online/public'),
})
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: !headed,
    args: [
      '--no-proxy-server',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--autoplay-policy=no-user-gesture-required',
      ...(process.env.GPU ? ['--use-angle=metal', '--enable-gpu'] : []),
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)))
  const el = (s) => page.locator(s).first()
  const click = (k) => el('[data-lobby="' + k + '"]:visible').click()
  const fit = (k) => el('[data-fit="' + k + '"]:visible').click()
  await page.goto(host.origin)
  await el('[name=name]').fill('宣传片')
  const res = page.waitForResponse((r) => r.url().endsWith('/api/register'))
  await click('register')
  const { user } = await (await res).json()
  await click('saved')
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  seedFitting(dir, user.id)
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  console.log('GL', await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
  }))
  // Kit flow: apply preset plan 0, confirm, start a solo AI raid.
  const buttons = async (label) =>
    console.log(label, JSON.stringify(await page.evaluate(() =>
      [...document.querySelectorAll('[data-fit],[data-lobby],[data-plan]')]
        .filter((n) => n.offsetParent !== null)
        .map((n) => (n.dataset.fit || n.dataset.lobby || 'plan' + n.dataset.plan) + ':' + n.textContent.trim().slice(0, 12)))))
  await click('kit')
  await el('.bf-check').waitFor()
  await page.screenshot({ path: join(shots, 'kit.jpg'), quality: 90 })
  await buttons('kit page')
  await fit('plans')
  await buttons('plans open')
  await el('[data-plan="0"]').click()
  await page.waitForTimeout(800)
  await buttons('plan chosen')
  await page.screenshot({ path: join(shots, 'plan.jpg'), quality: 90 })
  await page.keyboard.press('Escape')
  await buttons('after esc')
  for (const k of ['acceptKit', 'confirm']) {
    if (await el('[data-fit=' + k + ']:visible').count()) {
      const resp = page.waitForResponse((r) => r.url().includes('/api/'), { timeout: 5000 }).catch(() => null)
      await fit(k)
      const r = await resp
      console.log('clicked', k, r ? new URL(r.url()).pathname + ' ' + (await r.json()).error : 'no request')
      await page.waitForTimeout(600)
      await buttons('after ' + k)
    } else console.log('missing', k)
  }
  await el('.sw-create').waitFor()
  await page.screenshot({ path: join(shots, 'lobby.jpg'), quality: 90 })
  const t0 = Date.now()
  await click('start')
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(5000)
    const info = await page.evaluate(() => ({
      url: location.href.slice(-40),
      hud: !document.querySelector('#hud').hidden,
      loading: document.querySelector('#loading')?.hidden ? null : document.querySelector('#loading').innerText.replace(/\s+/g, ' ').slice(0, 80),
      toast: document.querySelector('#toast')?.hidden ? null : document.querySelector('#toast').textContent,
      ops: document.querySelector('#ops')?.hidden ? null : document.querySelector('#ops').innerText.replace(/\s+/g, ' ').slice(0, 120),
    }))
    console.log('poll', i, (Date.now() - t0) / 1000, JSON.stringify(info))
    if (info.hud) break
    if (i === 3) await page.screenshot({ path: join(shots, 'loading.jpg'), quality: 80 })
  }
  await el('#hud').waitFor({ timeout: 60000 })
  console.log('raid load seconds', (Date.now() - t0) / 1000)
  await page.waitForTimeout(4000)
  await page.screenshot({ path: join(shots, 'raid.jpg'), quality: 90 })

  // Measure animation frame rate and screencast frame rate.
  const raf = await page.evaluate(
    () =>
      new Promise((done) => {
        let n = 0
        const start = performance.now()
        const tick = () => {
          n++
          if (performance.now() - start < 4000) requestAnimationFrame(tick)
          else done((n * 1000) / (performance.now() - start))
        }
        requestAnimationFrame(tick)
      }),
  )
  const cdp = await page.context().newCDPSession(page)
  let frames = 0
  const times = []
  cdp.on('Page.screencastFrame', (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
    frames++
    times.push(f.metadata.timestamp * 1000)
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 })
  await page.waitForTimeout(5000)
  await cdp.send('Page.stopScreencast')
  const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b)
  console.log('raf fps', raf.toFixed(1))
  console.log('screencast fps', (frames / 5).toFixed(1), 'median gap', gaps[Math.floor(gaps.length / 2)]?.toFixed(1), 'p95', gaps[Math.floor(gaps.length * 0.95)]?.toFixed(1))
  console.log('state', JSON.stringify(await page.evaluate(() => ({
    zone: document.querySelector('#zone')?.textContent,
    timer: document.querySelector('#timer')?.textContent,
    weapon: document.querySelector('#weapon')?.textContent,
    amount: document.querySelector('#amount')?.textContent,
  }))))
  await page.screenshot({ path: join(shots, 'raid2.jpg'), quality: 90 })
} finally {
  await browser?.close()
  await host.close()
  await rm(dir, { recursive: true, force: true })
}
