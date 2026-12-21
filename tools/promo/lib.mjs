// Shared plumbing for the promo shoot: an in-process game host, director
// rooms with chosen spawns and AI operators, and frame + game-audio capture.
import { chromium } from 'playwright-core'
import { openWeb } from '../../server/web.js'
import { createRoom } from '../../server/room.js'
import { attachGateway } from '../../server/gateway.js'
import { spillwayWorld } from '../../server/map.js'
import { openProfiles } from '../../server/profiles.js'
import { raiderProfile } from '../../server/raiderProfile.js'
import { floorAt } from '../../src/simulation/geometry.js'
import { TICK_HZ } from '../../src/simulation/timing.js'
import { randomUUID } from 'node:crypto'
import http from 'node:http'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export const W = 1920
export const H = 1080
export const PUBLIC = resolve('output/online-test/promo/output/online/public')
export const OUT = resolve('output/promo')
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

export async function startHost() {
  const dataDir = await mkdtemp(join(tmpdir(), 'spillway-promo-'))
  const host = await openWeb({ fixtureAccounts: true, host: '127.0.0.1', port: 0, dataDir, publicDir: PUBLIC })
  return { host, origin: host.origin, dataDir }
}

export async function launchBrowser() {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--no-proxy-server',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
}

// The page talks to the real lobby for accounts and menus. Only the raid
// seat and its socket are redirected to a director room.
export async function openPage(browser, origin) {
  // The director room listens on its own port, which the page's connect-src
  // policy would otherwise refuse.
  const context = await browser.newContext({ viewport: { width: W, height: H }, bypassCSP: true })
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('PAGEERROR', e.message)
  })
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)))
  await page.addInitScript(() => {
    try {
      const prefs = { volume: 55, sens: 50, zoom: 65, fov: 68, motion: 45, quality: 100 }
      localStorage.setItem('spillway17.display.v1', JSON.stringify(prefs))
    } catch {}
    HTMLCanvasElement.prototype.requestPointerLock = undefined
    const RealWS = window.WebSocket
    window.WebSocket = function (url, protocols) {
      const u = new URL(url, location.href)
      if (u.pathname.startsWith('/play/') && window.__promo) u.host = window.__promo.ws
      return protocols === undefined ? new RealWS(u.toString()) : new RealWS(u.toString(), protocols)
    }
    window.WebSocket.prototype = RealWS.prototype
    for (const k of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) window.WebSocket[k] = RealWS[k]
    const old = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...args) {
      const ok = old.call(this, target, ...args)
      if (target === this.context.destination && !window.clipBus) {
        const mirror = this.context.createMediaStreamDestination()
        old.call(this, mirror)
        window.clipBus = mirror
      }
      return ok
    }
    const style = () => {
      const s = document.createElement('style')
      s.textContent = '#toast{display:none!important}'
      document.head.appendChild(s)
    }
    if (document.head) style()
    else document.addEventListener('DOMContentLoaded', style)
  })
  return { page, errors }
}

export const el = (page, s) => page.locator(s).first()
export const clickLobby = (page, k) => el(page, '[data-lobby="' + k + '"]:visible').click()
export const clickFit = (page, k) => el(page, '[data-fit="' + k + '"]:visible').click()

export async function register(page, origin, name) {
  await page.goto(origin)
  await el(page, '[name=name]').fill(name)
  const res = page.waitForResponse((r) => r.url().endsWith('/api/register'))
  await clickLobby(page, 'register')
  const { user } = await (await res).json()
  await clickLobby(page, 'saved')
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  return user
}

// Ground height at a spot, so a director spawn stands on the floor.
export function groundAt(x, z, y = 0) {
  const world = spillwayWorld()
  return floorAt({ x, y, z, ground: true }, world.solids)
}

// A raid closed without a result counts as an interrupted run and costs the
// deployed gear. Snapshot the loadout once and put it back before every
// director room, leaving the run counters alone.
export function captureGolden(dataDir, account) {
  const db = openProfiles(join(dataDir, 'players.sqlite'))
  try {
    return structuredClone(db.visit(account).profile)
  } finally {
    db.close()
  }
}
export function restoreProfile(dataDir, account, golden) {
  const db = openProfiles(join(dataDir, 'players.sqlite'))
  try {
    db.visit(account, (q) => {
      const keep = { runs: q.runs, wins: q.wins, total: q.total, kills: q.kills }
      for (const key of Object.keys(q)) delete q[key]
      Object.assign(q, structuredClone(golden), keep)
    })
  } finally {
    db.close()
  }
}

export async function createMatch({ dataDir, account, name, seed = 7, entry = 0, spawn, patrols = false, raiders = [], golden = null, hold = false }) {
  console.log('[match] create', spawn.x, spawn.z, spawn.y)
  if (golden) restoreProfile(dataDir, account, golden)
  const world = spillwayWorld()
  const store = openProfiles(join(dataDir, 'players.sqlite'))
  const profile = store.acquire(account)
  const room = createRoom({
    world,
    id: randomUUID(),
    seed,
    patrols,
    capacity: 1 + raiders.length,
    graceTicks: 45 * TICK_HZ,
    persist: (actor, p) => store.commit(account, p),
    persistAll: (entries) => store.commitAll(entries.map(([, p]) => [account, p])),
  })
  const place = (s) => ({ ...s, y: s.y == null ? groundAt(s.x, s.z) : groundAt(s.x, s.z, s.y) })
  room.admit('player-1', profile, entry, place(spawn))
  raiders.forEach((r, i) => {
    const profile = raiderProfile(seed, i + 1)
    // A staged fight needs an operator who loses: no armour training at all.
    if (r.weak !== false && Array.isArray(profile.levels)) profile.levels = [profile.levels[0], 0, profile.levels[2], profile.levels[3]]
    room.admit('raider-' + (i + 1), profile, entry, place(r), {
      squadId: r.squadId ?? 'ai-1',
      name: r.name ?? '模拟干员' + (i + 1),
      raider: true,
      // A hub on the spot keeps the squad looting this corner instead of
      // walking off to another district while the scene loads.
      ...(r.objective === false ? {} : { objective: r.objective ?? { x: r.x, z: r.z } }),
    })
  })
  const ticket = randomUUID()
  // The gateway drives the room through this proxy, which keeps a copy of
  // every snapshot the browser receives so the director can read positions.
  const seen = { latest: null }
  const proxy = {
    hello: room.hello,
    step: () => {
      if (budget > 0) budget--
      if (budget > 0 || budget === Infinity) room.step()
    },
    get active() {
      return room.active
    },
    get tick() {
      return room.tick
    },
    settled: (actor) => room.settled(actor),
    connect(actor) {
      const peer = room.connect(actor)
      return {
        hello: peer.hello,
        send: (msg) => peer.send(msg),
        close: () => peer.close(),
        read: (batch) => {
          const snap = peer.read(batch)
          if (snap) seen.latest = snap
          return snap
        },
      }
    },
  }
  // The gateway ticks the room as soon as the page connects, so a held room
  // would only replay the missing seconds as a catch-up burst. Holding is
  // therefore limited to the opening ticks, which is enough for the page to
  // receive its first snapshots.
  let budget = hold === false ? Infinity : Number(hold) || 12
  const gateway = attachGateway(proxy, new Map([[ticket, 'player-1']]), { persistent: true })
  const server = http.createServer((req, res) => {
    res.writeHead(404)
    res.end()
  })
  server.on('upgrade', (req, socket, head) => {
    const m = req.url.match(/^\/play\/([a-f0-9-]{36})$/)
    if (!m || m[1] !== room.hello.room) return socket.destroy()
    gateway.upgrade(req, socket, head, 'player-1')
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  console.log('[match] ready', room.hello.room, 'ws', server.address().port)
  const seat = {
    seat: 'player-1',
    ticket,
    practice: false,
    matchId: room.hello.room,
    code: 'PROMO',
    count: 1 + raiders.length,
    botTeams: 0,
    user: { id: account, name },
  }
  return {
    room,
    seen,
    seat,
    ws: '127.0.0.1:' + server.address().port,
    start: () => {
      budget = Infinity
    },
    async close() {
      await gateway.close()
      await new Promise((done) => server.close(done))
      store.close()
    },
  }
}

export async function enterMatch(page, origin, match) {
  await page.route('**/api/seat', (route) => route.fulfill({ json: match.seat }))
  await page.addInitScript((ws) => {
    window.__promo = { ws }
  }, match.ws)
  await page.goto('about:blank')
  console.log('[match] loading page')
  await page.goto(origin + '/#match=' + match.seat.matchId)
  console.log('[match] waiting for hud')
  await el(page, '#hud').waitFor({ state: 'visible', timeout: 120000 })
  console.log('[match] hud visible')
  // Mouse look without pointer lock, the same path a browser without it uses.
  await page.evaluate(() => document.dispatchEvent(new Event('pointerlockerror')))
  await sleep(600)
}

// The stylesheet already carries a HUD-free variant for clean plates.
export const setHud = (page, clean) =>
  page.evaluate((on) => document.querySelector('#hud').classList.toggle('clean', on), clean)

// Close a finished room without navigating away from the page.
export async function closeMatch(match) {
  await match.close()
  console.log('[match] closed')
}

export async function leaveMatch(page, match) {
  await page.unroute('**/api/seat').catch(() => {})
  await page.goto('about:blank')
  await match.close()
  console.log('[match] closed')
}

// Camera and movement helpers. All of them drive the real input path.
export function look(page, dx, dy = 0) {
  return page.evaluate(
    ([x, y]) =>
      document.querySelector('#world').dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y, bubbles: true })),
    [dx, dy],
  )
}
export async function pan(page, dx, dy, ms) {
  await page.evaluate(
    ([dx, dy, ms]) =>
      new Promise((done) => {
        const canvas = document.querySelector('#world')
        const start = performance.now()
        let sx = 0,
          sy = 0
        const tick = (now) => {
          const t = Math.min(1, (now - start) / ms)
          const ease = t * t * (3 - 2 * t)
          const nx = dx * ease,
            ny = dy * ease
          canvas.dispatchEvent(new MouseEvent('mousemove', { movementX: nx - sx, movementY: ny - sy, bubbles: true }))
          sx = nx
          sy = ny
          if (t < 1) requestAnimationFrame(tick)
          else done()
        }
        requestAnimationFrame(tick)
      }),
    [dx, dy, ms],
  )
}
export const fire = async (page, ms) => {
  await page.mouse.move(W / 2, H / 2)
  await page.mouse.down()
  await sleep(ms)
  await page.mouse.up()
}
export const aim = async (page, ms) => {
  await page.mouse.move(W / 2, H / 2)
  await page.mouse.down({ button: 'right' })
  await sleep(ms)
  await page.mouse.up({ button: 'right' })
}

// Frame capture through the DevTools screencast plus the game's own audio bus.
export async function attachRecorder(page, root) {
  const cdp = await page.context().newCDPSession(page)
  let frames = null
  let begin = 0
  let dir = ''
  cdp.on('Page.screencastFrame', (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
    if (!frames) return
    const file = String(frames.length).padStart(5, '0') + '.jpg'
    frames.push({ file, time: f.metadata.timestamp * 1000 })
    writeFile(join(dir, file), Buffer.from(f.data, 'base64'))
  })
  return {
    async start(id) {
      dir = join(root, id)
      await mkdir(dir, { recursive: true })
      frames = []
      begin = await page.evaluate(async () => {
        // A page that never reached the game's audio bus still films; the
        // clip then carries silence instead of the interface sounds.
        if (!window.clipBus) return performance.timeOrigin + performance.now()
        const recorder = new MediaRecorder(window.clipBus.stream, {
          mimeType: 'audio/webm;codecs=opus',
          audioBitsPerSecond: 192000,
        })
        const data = []
        recorder.ondataavailable = (e) => data.push(e.data)
        window.clipEnd = async () => {
          const final = new Promise((done) => (recorder.onstop = done))
          recorder.stop()
          await final
          const pcm = await window.clipBus.context.decodeAudioData(await new Blob(data).arrayBuffer())
          const left = pcm.getChannelData(0),
            right = pcm.getChannelData(Math.min(1, pcm.numberOfChannels - 1))
          const arr = new Int16Array(pcm.length * 2)
          for (let i = 0; i < pcm.length; i++) {
            arr[2 * i] = Math.max(-32767, Math.min(32767, Math.round(left[i] * 32767)))
            arr[2 * i + 1] = Math.max(-32767, Math.min(32767, Math.round(right[i] * 32767)))
          }
          let binary = ''
          const bytes = new Uint8Array(arr.buffer)
          for (let j = 0; j < bytes.length; j += 24576)
            binary += String.fromCharCode(...bytes.subarray(j, j + 24576))
          return { encoded: btoa(binary), rate: pcm.sampleRate, duration: pcm.duration }
        }
        recorder.start(500)
        return performance.timeOrigin + performance.now()
      })
      await cdp.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 95,
        maxWidth: W,
        maxHeight: H,
        everyNthFrame: 1,
      })
      return begin
    },
    async stop() {
      await cdp.send('Page.stopScreencast')
      let encoded = '', rate = 48000, duration = 0
      try {
        ;({ encoded, rate, duration } = await page.evaluate(() => window.clipEnd()))
      } catch (error) {
        // A clip shorter than the recorder's first chunk decodes to nothing.
        console.log('audio unavailable for', dir, '-', String(error.message).split('\n')[0])
      }
      const pcm = Buffer.from(encoded, 'base64')
      const wav = Buffer.alloc(44)
      wav.write('RIFF', 0)
      wav.writeUInt32LE(36 + pcm.length, 4)
      wav.write('WAVEfmt ', 8)
      wav.writeUInt32LE(16, 16)
      wav.writeUInt16LE(1, 20)
      wav.writeUInt16LE(2, 22)
      wav.writeUInt32LE(rate, 24)
      wav.writeUInt32LE(rate * 4, 28)
      wav.writeUInt16LE(4, 32)
      wav.writeUInt16LE(16, 34)
      wav.write('data', 36)
      wav.writeUInt32LE(pcm.length, 40)
      await writeFile(join(dir, 'audio.wav'), Buffer.concat([wav, pcm]))
      const list = frames.slice().sort((a, b) => a.time - b.time)
      const end = list.at(-1).time
      await writeFile(
        join(dir, 'frames.csv'),
        list.map(({ file, time }) => [file, ((time - begin) / 1000).toFixed(4)].join(',')).join('\n'),
      )
      const gaps = list.slice(1).map(({ time }, i) => time - list[i].time).sort((a, b) => a - b)
      const info = {
        id: dir.split('/').pop(),
        frames: list.length,
        seconds: +((end - begin) / 1000).toFixed(3),
        fps: +(list.length / ((end - begin) / 1000)).toFixed(1),
        medianGapMs: +gaps[Math.floor(gaps.length / 2)].toFixed(1),
        p95GapMs: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1),
        audioSeconds: +duration.toFixed(3),
        audioRate: rate,
      }
      await writeFile(join(dir, 'clip.json'), JSON.stringify(info, null, 2))
      frames = null
      return info
    },
  }
}
