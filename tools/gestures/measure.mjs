// Track two fixed scenery patches in the real browser capture. Opposite
// edges let us separate the average nod from the difference due to roll.
import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const series = process.argv.slice(2)
const base = resolve('output/online-test/gesture-review')
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--allow-file-access-from-files'],
})
try {
  const page = await browser.newPage({ offline: true })
  for (const folder of series)
    for (const part of ['inspect', 'return', 'empty']) {
      const dir = join(base, folder, 'capture', part)
      const { lead } = JSON.parse(readFileSync(join(dir, 'clip.json')))
      const rows = readFileSync(join(dir, 'frames.csv'), 'utf8')
        .trim()
        .split('\n')
        .map((line) => {
          const [name, stamp] = line.split(',')
          return [name, +stamp - lead]
        })
        .filter(([, stamp]) => stamp >= -111)
      await page.goto(pathToFileURL(join(dir, rows[0][0])).href)
      const motion = await page.evaluate(async (frames) => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        const reference = []
        function region(img, cx, cy) {
          ctx.drawImage(img, cx - 80, cy - 80, size, size, 0, 0, size, size)
          const rgb = ctx.getImageData(0, 0, size, size).data
          const values = new Uint8Array(size * size)
          for (let i = 0; i < values.length; i++)
            values[i] = (rgb[4 * i] + 2 * rgb[4 * i + 1] + rgb[4 * i + 2]) / 4
          return values
        }
        function find(a, b) {
          function cost(dx, dy, step) {
            const delta = dx + dy * size
            let sum = 0
            for (let y = 46; y < 114; y += step)
              for (let x = 46; x < 114; x += step) {
                const k = y * size + x
                sum += Math.abs(a[k] - b[k + delta])
              }
            return sum
          }
          let u = 0,
            v = 0,
            c = Infinity
          for (let i = -40; i <= 40; i += 2)
            for (let j = -40; j <= 40; j += 2) {
              const s = cost(i, j, 5)
              if (s < c) {
                u = i
                v = j
                c = s
              }
            }
          const x = u,
            y = v
          c = Infinity
          for (let i = x - 4; i <= x + 4; i++)
            for (let j = y - 4; j <= y + 4; j++) {
              const s = cost(i, j, 2)
              if (s < c) {
                u = i
                v = j
                c = s
              }
            }
          const shift = (a, b) => (c <= Math.min(a, b) ? (a - b) / Math.max(1, 2 * (a + b - 2 * c)) : 0)
          return [
            u + shift(cost(u - 1, v, 2), cost(u + 1, v, 2)),
            v + shift(cost(u, v - 1, 2), cost(u, v + 1, 2)),
            c / (34 * 34),
          ]
        }
        const output = []
        for (const [file, t] of frames) {
          const img = new Image()
          img.src = file
          await img.decode()
          const left = region(img, 245, 224),
            right = region(img, 1368, 197)
          if (!reference.length) reference.push(left, right)
          const l = find(reference[0], left),
            r = find(reference[1], right)
          output.push([t, (l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (r[1] - l[1]) / 2, l[2], r[2]])
        }
        return output
      }, rows)
      writeFileSync(
        join(dir, 'motion.csv'),
        'timeMs,horizontal,vertical,roll,leftResidual,rightResidual\n' +
          motion.map((row) => row.map((n) => n.toFixed(3)).join(',')).join('\n'),
      )
      const abbr = (n) => Number(n.toFixed(2))
      const range = (arr, k) => abbr(Math.max(...arr.map((r) => r[k])) - Math.min(...arr.map((r) => r[k])))
      const curve = motion.map(([t, x, y, roll], i) => [
        t,
        Math.hypot(x, y),
        Math.hypot(x - (motion[i - 1]?.[1] || 0), y - (motion[i - 1]?.[2] || 0)),
        roll,
      ])
      const mx = (a, k) => abbr(Math.max(...a.map((r) => Math.abs(r[k]))))
      const last = curve.slice(-14)
      console.log(
        folder,
        part,
        JSON.stringify({
          rangeXY: [range(motion, 1), range(motion, 2)],
          peakCenter: mx(curve, 1),
          peakPerFrame: mx(curve, 2),
          peakRoll: mx(curve, 3),
          end: mx(last, 1),
          residual: [mx(motion, 4), mx(motion, 5)],
        }),
      )
      const peak = part === 'return' ? 1229 : 1343
      if (part !== 'inspect') {
        const audio = readFileSync(join(dir, 'capture.wav'))
        const sr = audio.readUInt32LE(24)
        let energy = 0,
          high = 0,
          at = 0,
          low = 0,
          maxLow = 0,
          s0 = 0
        for (
          let i = Math.round(((lead + peak - 100) * sr) / 1000);
          i < Math.round(((lead + peak + 130) * sr) / 1000);
          i++
        ) {
          const val = (audio.readInt16LE(44 + i * 4) + audio.readInt16LE(46 + i * 4)) / 65536
          low += (val - low) * (1 - Math.exp((-Math.PI * 2 * 178) / sr))
          energy += val * val
          s0 += low * low
          if (Math.abs(val) > high) {
            high = Math.abs(val)
            at = (i / sr) * 1000 - lead
          }
          maxLow = Math.max(maxLow, Math.abs(low))
        }
        const area = motion.filter((r) => r[0] >= peak - 55 && r[0] <= peak + 155)
        console.log(
          JSON.stringify({
            peak,
            at: abbr(at),
            audio: abbr(high),
            low: abbr(maxLow),
            lowEnergy: abbr(s0),
            energy: abbr(energy),
            pitch: area.map(([t, , y]) => [Math.round(t), abbr(y)]),
          }),
        )
      }
    }
} finally {
  await browser.close()
}
