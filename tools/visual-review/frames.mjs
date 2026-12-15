// Capture the four requested reference frames locally, retaining source
// dimensions, HUD and watermarks. The videos themselves stay in place.
import { access, mkdir, writeFile, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import { scenes } from './critique.mjs'
const root = resolve(import.meta.dirname, '../..')
const dir = join(root, 'output/online-test/game-look/footage')
const provided = process.env.REVIEW_VIDEOS || join(homedir(), 'Downloads')
// Personal recording filenames live only on the local workstation.
const names = await readFile(new URL('./recordings.local', import.meta.url), 'utf8')
  .then(JSON.parse)
  .catch((error) => {
    if (error.code === 'ENOENT') return {}
    throw error
  })
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const frames = {}
try {
  for (const s of scenes) {
    const clip = names[s.clip] || s.clip
    let media = join(root, clip)
    try {
      await access(media)
    } catch {
      media = join(provided, clip)
      await access(media)
    }
    const t = Number(s.clock.split(':')[0]) * 60 + Number(s.clock.split(':')[1])
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    })
    await page.goto(pathToFileURL(media).href)
    await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
    const info = await page.evaluate(() => {
      const v = document.querySelector('video')
      v.controls = false
      v.pause()
      v.muted = true
      v.style.cssText =
        'position:fixed;inset:0;object-fit:contain;max-width:none;max-height:none;margin:0;width:100vw;height:100vh'
      return { width: v.videoWidth, height: v.videoHeight }
    })
    await page.setViewportSize(info)
    const time = await page.evaluate(
      (t) =>
        new Promise((resolve, reject) => {
          const v = document.querySelector('video')
          const limit = setTimeout(() => reject(new Error('Video seek timeout')), 8000)
          v.onseeked = () => {
            clearTimeout(limit)
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(v.currentTime)))
          }
          v.currentTime = t
        }),
      t,
    )
    if (Math.abs(time - t) > 0.05) throw Error('Frame seek did not reach review timestamp')
    const png = await page.screenshot({ path: join(dir, s.source + '.png'), type: 'png' })
    const hash = (b) => createHash('sha256').update(b).digest('hex')
    frames[s.source] = { file: s.clip, time, ...info, sha256: hash(png) }
    console.log(s.key, s.clock, info.width, info.height)
    await page.close()
  }
  await writeFile(join(dir, 'sources.json'), JSON.stringify(frames, null, 2))
} finally {
  await browser.close()
}
