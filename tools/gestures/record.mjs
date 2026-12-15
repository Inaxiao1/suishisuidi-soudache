// Capture an unmodified offline build. A temporary browser profile keeps player data separate.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const target = process.argv[2] || 'after'
const art = process.env.LINEWORK ? await import('../linework/chapters.mjs') : null
const root = art?.root || 'output/online-test/gesture-review'
const src =
  process.env.GAME_HTML || (target === 'before' ? join(root, target, '断流行动.html') : '随时随地搜打撤.html')
const clips = process.argv.slice(3)
const hash = createHash('sha256')
for await (const chunk of createReadStream(src)) hash.update(chunk)
const sha256 = hash.digest('hex')
const desktop = { width: 1600, height: 900 }
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--no-proxy-server', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
const page = await browser.newPage({ viewport: desktop, offline: true })
const errors = []
page.setDefaultTimeout(9000)
page.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e.message)
})
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text().slice(0, 150))
})
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const press = (key) => page.keyboard.press(key)
const cdp = await page.context().newCDPSession(page)
let frames, shots, t0
await page.addInitScript(() => {
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'KeyI' || e.code === 'KeyR' || e.code === 'Space')
        window.lastAction = performance.timeOrigin + e.timeStamp
    },
    true,
  )
})
cdp.on('Page.screencastFrame', (f) => {
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
  if (!frames) return
  const time = f.metadata.timestamp * 1000
  const file = String(frames.length).padStart(4, '0') + '.jpg'
  frames.push({ file, time })
  writeFileSync(join(shots, file), Buffer.from(f.data, 'base64'))
})
// Record only the game's final Web Audio bus, on a parallel node in this test page.
await page.addInitScript(() => {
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
})
async function startSound() {
  return page.evaluate(async () => {
    const recorder = new MediaRecorder(window.clipBus.stream, {
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 192000,
    })
    const data = []
    recorder.ondataavailable = (e) => data.push(e.data)
    window.clipEnd = async () => {
      const final = new Promise((resolve) => (recorder.onstop = resolve))
      recorder.stop()
      await final
      const pcm = await window.clipBus.context.decodeAudioData(await new Blob(data).arrayBuffer())
      const left = pcm.getChannelData(0),
        right = pcm.getChannelData(Math.min(1, pcm.numberOfChannels - 1))
      const arr = new Int16Array(pcm.length * 2)
      let peak = 0,
        sq = 0
      for (let i = 0; i < pcm.length; i++) {
        arr[2 * i] = Math.max(-32767, Math.min(32767, Math.round(left[i] * 32767)))
        arr[2 * i + 1] = Math.max(-32767, Math.min(32767, Math.round(right[i] * 32767)))
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
        sq += left[i] ** 2
      }
      let binary = ''
      const bytes = new Uint8Array(arr.buffer)
      for (let j = 0; j < bytes.length; j += 24576)
        binary += String.fromCharCode(...bytes.subarray(j, j + 24576))
      return {
        encoded: btoa(binary),
        rate: pcm.sampleRate,
        duration: pcm.duration,
        peak,
        rms: Math.sqrt(sq / pcm.length),
      }
    }
    recorder.start(500)
    return performance.timeOrigin + performance.now()
  })
}
async function saveSound(begin, silentRoom = false) {
  const { encoded, rate, ...metadata } = await page.evaluate(() => window.clipEnd())
  console.log('Game mix', rate, metadata, 'sync difference', t0 - begin)
  if (!silentRoom) assert.ok(metadata.peak > 0.00001)
  const buf = Buffer.from(encoded, 'base64')
  const shift = 4 * Math.round(((t0 - begin) * rate) / 1e3)
  const samples = shift >= 0 ? buf.subarray(shift) : Buffer.concat([Buffer.alloc(-shift), buf])
  const wav = Buffer.alloc(44)
  wav.write('RIFF')
  wav.writeUInt32LE(36 + samples.length, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(2, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 4, 28)
  wav.writeUInt16LE(4, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(samples.length, 40)
  writeFileSync(join(shots, 'capture.wav'), Buffer.concat([wav, samples]))
}
async function take(id, key, duration, lead = 550) {
  if (clips.length && !clips.includes(id)) return
  shots = join(root, target, 'capture', id)
  mkdirSync(shots, { recursive: true })
  frames = []
  const begin = await startSound()
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 92,
    maxWidth: desktop.width,
    maxHeight: desktop.height,
    everyNthFrame: 1,
  })
  await wait(lead + 200)
  await press(key)
  t0 = (await page.evaluate(() => window.lastAction)) - lead
  if (key === 'r')
    await page.waitForFunction(() => document.querySelector('#hint')?.textContent.includes('更换'), null, {
      timeout: 1200,
    })
  await wait(duration - lead + 190)
  await cdp.send('Page.stopScreencast')
  await saveSound(begin, id === 'turn')
  frames.sort((a, b) => a.time - b.time)
  writeFileSync(
    join(shots, 'frames.csv'),
    frames.map(({ file, time }) => [file, (time - t0).toFixed(3)].join(',')).join('\n'),
  )
  const gaps = frames
    .slice(1)
    .map(({ time }, i) => time - frames[i].time)
    .sort((a, b) => a - b)
  const pct = (p) => Number(gaps[Math.floor((gaps.length - 1) * p)].toFixed(1))
  const info = {
    id,
    sha256,
    lead,
    duration,
    frameCount: frames.length,
    hz: Math.round((1000 * gaps.length) / (frames.at(-1).time - frames[0].time)),
    median: pct(0.5),
    p95: pct(0.95),
    max: pct(1),
  }
  console.log('video', JSON.stringify(info))
  writeFileSync(join(shots, 'clip.json'), JSON.stringify(info))
  frames = null
}
try {
  await page.goto(pathToFileURL(resolve(src)).href, { timeout: 60000 })
  await page.waitForFunction(() => window.ready, null, { timeout: 45000 })
  if (art && (!clips.length || clips.includes('turn'))) {
    await art.gallery(page)
    await take('turn', 'Space', art.chapters[0].duration)
    await page.goto('about:blank')
    await page.goto(pathToFileURL(resolve(src)).href, { timeout: 60000 })
    await page.waitForFunction(() => window.ready, null, { timeout: 45000 })
  }
  if (art) await art.draft(page)
  else await press('t')
  await page.locator('.trial-score').first().waitFor()
  await wait(1750)
  await press('v')
  await take('inspect', 'i', 5800)
  if (!clips.length || clips.includes('return') || clips.includes('empty')) {
    await page.mouse.down()
    await wait(150)
    await page.mouse.up()
    await wait(1350)
    console.log('status', await page.locator('#amount').textContent())
    await take('return', 'r', 3300)
    if (!clips.length || clips.includes('empty')) {
      await page.mouse.down()
      await page.waitForFunction(() => parseInt(document.querySelector('#amount').textContent) === 0)
      await page.mouse.up()
      await wait(1450)
      await take('empty', 'r', 3300)
    }
  }
  if (!clips.length || clips.includes('walk')) {
    await page.keyboard.down('a')
    await take('walk', 'i', 5800)
    await page.keyboard.up('a')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
