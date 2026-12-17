// Reproduce the internal listening bank from the supplied cut. No movie
// or full soundtrack is stored in the game. Write a separate file first.
import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { shotIds } from '../src/weaponPerformance.js'

const [source, output] = process.argv.slice(2)
if (!source || !output) throw Error('请依次指定参考视频和新的音频资产文件')
const rate = 32000
const raw = execFileSync(
  process.env.FFMPEG || 'ffmpeg',
  ['-loglevel', 'error', '-i', source, '-vn', '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'],
  { maxBuffer: 192 * 1024 * 1024 },
)
// Sample indices after mono resampling, with a short lead before attack.
// Keys are the stable gallery ids, not the physical item tiers.
const starts = {
  0: 7057268,
  1: 8182359,
  2: 12675616,
  3: 14622500,
  4: 34153276,
  6: 42699393,
  7: 35265656,
  9: 74908560,
  11: 78025596,
  12: 66115285,
  13: 62641062,
  14: 64782612,
  15: 63756022,
  16: 48856128,
  17: 46424883,
  20: 54764155,
  23: 53034223,
  28: 5293324,
  29: 6226458,
  31: 2263027,
}
// The inspection event tables address these cuts in order.
const contacts = [
  214.84, 215.782, 216.564, 216.772, 217.47, 218.395, 218.638, 219.218, 246.49, 247.85, 248.873, 249.595,
  250.45, 252.716, 253.548, 254.136, 254.696, 161.94, 163.52, 163.827, 1524.79, 1525.22, 2341.29, 2341.69,
  450.52, 453.01, 455.91, 1063.35, 1066.24, 1951.23, 1953.63, 1956.51, 1649.08, 1650.71, 1653.13, 1653.38,
  1655.29, 1655.77, 1520.12, 1520.585, 1521.78, 1522.39, 1523.68, 2332.96, 2335.75, 2339.56,
]
function cut(first, shot) {
  const [count, attack, tail, level] = shot ? [9600, 30, 1800, 0.78] : [5760, 400, 900, 0.68]
  if (!Number.isInteger(first) || first < 0 || (first + count) * 2 > raw.length)
    throw Error('原片时间轴不匹配')
  const frames = new Float64Array(count)
  let peak = 0
  for (let i = 0; i < count; i++) {
    const gain = i < attack ? i / (attack - 1) : i >= count - tail ? ((count - 1 - i) / (tail - 1)) ** 2 : 1
    frames[i] = raw.readInt16LE((first + i) * 2) * gain
    peak = Math.max(peak, Math.abs(frames[i]))
  }
  if (!peak) throw Error('录音片段为空')
  const dst = Buffer.alloc(count * 2)
  for (let i = 0; i < count; i++) dst.writeInt16LE(Math.trunc((frames[i] / peak) * level * 32767), i * 2)
  return dst
}
const clips = [
  ...shotIds.map((id) => cut(starts[id], true)),
  ...contacts.map((t) => cut(Math.round(t * rate), false)),
]
await writeFile(output, Buffer.concat(clips), { flag: 'wx' })
