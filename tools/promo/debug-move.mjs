// Minimal check: can the director walk the operator after a search panel?
import { join } from 'node:path'
import { startHost, launchBrowser, openPage, register, createMatch, enterMatch, leaveMatch, clickLobby, clickFit, el, sleep } from './lib.mjs'
import { seedFitting } from '../fitting-fixture.mjs'

const { host, origin, dataDir } = await startHost()
const browser = await launchBrowser()
try {
  const { page } = await openPage(browser, origin)
  await page.addInitScript(() => {
    const send = WebSocket.prototype.send
    WebSocket.prototype.send = function (data) {
      try {
        const msg = JSON.parse(data)
        window.__sent = window.__sent || {}
        window.__sent[msg.type] = (window.__sent[msg.type] || 0) + 1
        if (msg.type === 'move' && window.__lastMove !== JSON.stringify(msg)) {
          window.__lastMove = JSON.stringify(msg)
          window.__moves = (window.__moves || []).concat(JSON.stringify(msg)).slice(-4)
        }
      } catch {}
      return send.call(this, data)
    }
    window.addEventListener('keydown', (e) => {
      window.__keys = (window.__keys || []).concat(e.code + ':' + (e.defaultPrevented ? 'prevented' : 'ok') + ':' + (e.target.tagName || '?')).slice(-6)
    }, true)
  })
  const user = await register(page, origin, '山岚')
  seedFitting(dataDir, user.id)
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  const match = await createMatch({ dataDir, account: user.id, name: user.name, seed: 8, spawn: { x: 443.6, z: -40.3, yaw: 3.14159, pitch: -0.28 } })
  await enterMatch(page, origin, match)
  await sleep(1500)
  const pos = () => {
    const me = match.seen.latest?.self
    return me ? [me.x.toFixed(2), me.z.toFixed(2), me.yaw.toFixed(2)].join(' ') : 'none'
  }
  console.log('start', pos())
  await page.keyboard.down('KeyW')
  await sleep(1500)
  console.log('sent', JSON.stringify(await page.evaluate(() => window.__sent)), 'moves', JSON.stringify(await page.evaluate(() => window.__moves)), 'keys', JSON.stringify(await page.evaluate(() => window.__keys)))
  await page.keyboard.up('KeyW')
  console.log('after W 1.5s', pos())
  await page.keyboard.press('KeyF')
  await sleep(3000)
  console.log('panel visible', await el(page, '#online-panel').isVisible(), 'hint', await page.evaluate(() => document.querySelector('#hint')?.textContent))
  await page.keyboard.down('KeyW')
  await sleep(1500)
  await page.keyboard.up('KeyW')
  console.log('after W with panel', pos())
  await page.keyboard.press('Escape')
  await sleep(600)
  console.log('panel after esc', await el(page, '#online-panel').isVisible())
  await page.keyboard.down('KeyW')
  await sleep(1500)
  await page.keyboard.up('KeyW')
  console.log('after W post-esc', pos())
  await page.keyboard.press('Escape')
  await sleep(600)
  console.log('panel after 2nd esc', await el(page, '#online-panel').isVisible(), 'page', await page.evaluate(() => document.querySelector('#online-panel')?.className))
  await page.keyboard.down('KeyW')
  await sleep(1500)
  await page.keyboard.up('KeyW')
  console.log('after W post-2nd-esc', pos())
  await leaveMatch(page, match)
} finally {
  await browser.close()
  await host.close()
}
