// Turn the captured clips into the finished film: caption plates, the cut,
// the game's own audio under a music bed, and an H.264 encode.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { OUT, W, H } from './lib.mjs'

// The Swift front end intermittently traps while running a script in place,
// so the two helpers are compiled once and then used as plain binaries.
const binary = (name, source) => {
  const built = join(import.meta.dirname, '.build', name)
  if (!existsSync(built)) {
    mkdirSync(join(import.meta.dirname, '.build'), { recursive: true })
    execFileSync('swiftc', ['-O', join(import.meta.dirname, source), '-o', built], { stdio: 'ignore' })
  }
  return built
}
const editFile = process.argv[2] ?? './edit.mjs'
const { segments, captions, music, title } = await import(editFile)

const dir = OUT
const plates = join(dir, 'overlays')
await mkdir(plates, { recursive: true })

const mark = `<svg viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg"><rect width="44" height="44" rx="9" fill="#0a1e21"/><path d="M5 8h30L23 19h-9l6-6H10zm34 4L26 26H14l4-5h13zm-2 13L26 37h-4l-9-9h14z" fill="#5eeac6"/></svg>`
const base = `* { box-sizing: border-box }
html, body { margin: 0; width: ${W}px; height: ${H}px; background: transparent; color: #fff;
  font-family: "PingFang SC", "Helvetica Neue", Arial, sans-serif; overflow: hidden }
.scrim { position: absolute; left: 0; right: 0; bottom: 0; height: 460px;
  background: linear-gradient(to top, rgba(5, 14, 17, .86), rgba(5, 14, 17, .46) 46%, rgba(5, 14, 17, 0)) }
.bar { position: absolute; left: 96px; bottom: 196px; display: flex; gap: 28px; align-items: stretch;
  padding: 22px 44px 22px 26px; border-radius: 4px;
  background: linear-gradient(90deg, rgba(5, 14, 17, .78), rgba(5, 14, 17, .5) 72%, rgba(5, 14, 17, 0)) }
.bar i { width: 7px; border-radius: 3px; background: #5eeac6; box-shadow: 0 0 22px rgba(94, 234, 198, .65) }
.over { font-size: 25px; font-weight: 600; letter-spacing: .44em; color: #5eeac6; margin-bottom: 12px }
.title { font-size: 82px; font-weight: 800; letter-spacing: .07em; line-height: 1.06; text-shadow: 0 6px 30px rgba(0, 0, 0, .6) }
.sub { font-size: 29px; color: #d5e6ea; letter-spacing: .14em; margin-top: 16px; text-shadow: 0 3px 14px rgba(0, 0, 0, .7) }
.center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center }
.veil { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(5, 14, 17, .52), rgba(5, 14, 17, .82)) }
.center svg { width: 132px; height: 132px; margin-bottom: 30px; filter: drop-shadow(0 10px 30px rgba(0, 0, 0, .6)) }
.center h1 { margin: 0; font-size: 128px; font-weight: 800; letter-spacing: .14em; text-shadow: 0 8px 40px rgba(0, 0, 0, .7) }
.center p { margin: 26px 0 0; font-size: 40px; letter-spacing: .5em; color: #5eeac6; font-weight: 600; padding-left: .5em }
.center small { margin-top: 44px; font-size: 30px; letter-spacing: .2em; color: #cfe0e5 }
.chip { position: absolute; right: 96px; top: 84px; display: flex; align-items: center; gap: 16px;
  padding: 12px 26px 12px 20px; background: rgba(5, 14, 17, .62); border-left: 5px solid #5eeac6; border-radius: 4px }
.chip b { font-size: 30px; letter-spacing: .2em; font-weight: 700 }
.chip span { font-size: 24px; color: #5eeac6; letter-spacing: .2em }`

const page = (body, extra = '') => `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>${base}${extra}</style><body>${body}</body></html>`
const platesHtml = {
  // The chapter number rides in the over line: a corner chip would sit on top
  // of the game's own mission panel and inventory grids.
  caption: (c) =>
    page(`<div class="scrim"></div><div class="bar"><i></i><div>
      <div class="over">${c.chip ? c.chip.tag + ' · ' : ''}${c.over}</div><div class="title">${c.title}</div>${c.sub ? `<div class="sub">${c.sub}</div>` : ''}
    </div></div>`),
  title: (c) =>
    page(`<div class="veil"></div><div class="center">${mark}<h1>${c.title}</h1><p>${c.tagline}</p><small>${c.note}</small></div>`),
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H } })
  for (const [name, c] of Object.entries(captions)) {
    await tab.setContent(platesHtml[c.kind ?? 'caption'](c))
    await tab.screenshot({ path: join(plates, name + '.png'), omitBackground: true })
    console.log('plate', name)
  }
} finally {
  await browser.close()
}

// ---- Timeline ----
let clock = 0
const timeline = []
const audio = []
const starts = []
for (const s of segments) {
  starts.push(clock)
  const seconds = s.card ? s.duration : (s.end - s.start) / (s.speed ?? 1)
  timeline.push({
    ...(s.clip ? { clip: 'clips/' + s.clip, start: s.start, end: s.end } : { card: s.card }),
    ...(s.speed ? { speed: s.speed } : {}),
    ...(s.card ? { duration: s.duration } : {}),
    ...(s.fadeIn ? { fadeIn: s.fadeIn } : {}),
    ...(s.fadeOut ? { fadeOut: s.fadeOut } : {}),
    ...(s.overlay ? { overlay: 'overlays/' + s.overlay + '.png', overlayIn: s.overlayIn ?? 0.25, overlayOut: s.overlayOut ?? seconds - 0.25, overlayFade: 0.3 } : {}),
    ...(s.zoomFrom ? { zoomFrom: s.zoomFrom, zoomTo: s.zoomTo } : {}),
  })
  if (s.clip) audio.push({ clip: s.clip, at: clock, start: s.start, end: s.end, gain: s.gain ?? 1 })
  clock += seconds
}
const total = clock
console.log('timeline seconds', total.toFixed(2))
await writeFile(join(dir, 'timeline.json'), JSON.stringify({ fps: 60, width: W, height: H, segments: timeline }, null, 2))

// ---- Audio ----
const pcm = async (file) => {
  const buf = await readFile(file)
  return { rate: buf.readUInt32LE(24), channels: buf.readUInt16LE(22), data: buf.subarray(44) }
}
let rate = 48000
for (const a of audio) rate = (await pcm(join(dir, 'clips', a.clip, 'audio.wav'))).rate
const frames = Math.ceil(total * rate)
const mix = new Float32Array(frames * 2)
const add = (data, at, gain, from = 0, to = Infinity, fade = 0.02) => {
  const start = Math.round(at * rate)
  const first = Math.round(from * rate)
  const last = Math.min(data.length / 4, Math.round(to * rate))
  const fadeFrames = Math.round(fade * rate)
  for (let i = first; i < last; i++) {
    const k = i - first
    const edge = Math.min(1, k / fadeFrames, (last - i) / fadeFrames)
    const o = (start + k) * 2
    if (o < 0 || o + 1 >= mix.length) continue
    mix[o] += data.readInt16LE(i * 4) * gain * edge / 32768
    mix[o + 1] += data.readInt16LE(i * 4 + 2) * gain * edge / 32768
  }
}
for (const a of audio) {
  const { data } = await pcm(join(dir, 'clips', a.clip, 'audio.wav'))
  add(data, a.at - a.start, a.gain, a.start, a.end)
}
for (const m of music) {
  // A cue may hang off a segment: atSegment 12 starts with segment 12.
  const at = m.atSegment != null ? starts[m.atSegment - 1] + (m.offset ?? 0) : m.at
  const wav = join(dir, 'bgm', m.file.replace(/\.mp3$/, '.wav'))
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@' + rate, join(dir, 'bgm', m.file), wav])
  const { data } = await pcm(wav)
  add(data, at, m.gain ?? 0.5, m.start ?? 0, m.end ?? Infinity, m.fade ?? 1.2)
  console.log('music', m.file, 'at', at.toFixed(2))
}
// Close the film on a fade rather than a cut.
for (let i = 0; i < Math.round(1.2 * rate); i++) {
  const k = 1 - i / Math.round(1.2 * rate)
  const o = (frames - 1 - i) * 2
  if (o >= 0) {
    mix[o] *= k
    mix[o + 1] *= k
  }
}
const out = Buffer.alloc(44 + frames * 4)
out.write('RIFF', 0)
out.writeUInt32LE(36 + frames * 4, 4)
out.write('WAVEfmt ', 8)
out.writeUInt32LE(16, 16)
out.writeUInt16LE(1, 20)
out.writeUInt16LE(2, 22)
out.writeUInt32LE(rate, 24)
out.writeUInt32LE(rate * 4, 28)
out.writeUInt16LE(4, 32)
out.writeUInt16LE(16, 34)
out.write('data', 36)
out.writeUInt32LE(frames * 4, 40)
let peak = 0
for (let i = 0; i < frames * 2; i++) {
  const v = Math.max(-1, Math.min(1, mix[i]))
  peak = Math.max(peak, Math.abs(v))
  out.writeInt16LE(Math.round(v * 32767), 44 + i * 2)
}
const wavFile = join(dir, 'mix.wav')
await writeFile(wavFile, out)
console.log('audio seconds', (frames / rate).toFixed(2), 'peak', peak.toFixed(3))

// ---- Encode and mux ----
const video = join(dir, 'promo-video.mp4')
const m4a = join(dir, 'mix.m4a')
const final = join(dir, title)
// Both writers refuse to overwrite an existing movie.
for (const stale of [video, final]) if (existsSync(stale)) rmSync(stale)
execFileSync(binary('encode', 'encode.swift'), [join(dir, 'timeline.json'), video], { stdio: 'inherit' })
execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '256000', wavFile, m4a], { stdio: 'inherit' })
execFileSync(binary('mix', '../gestures/mix.swift'), [video, m4a, final], { stdio: 'inherit' })
console.log('wrote', final)
