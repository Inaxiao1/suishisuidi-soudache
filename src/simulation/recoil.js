import { fireResponse } from '../content/fireResponse.js'
import { rigId } from '../content/armoryExpansion.js'

// Match and actor are already public. Neither the loot seed nor a fire
// command supplies a direction. Each channel is random-access so dropped
// render frames, sounds and movement prediction never consume a draw.
export function shotKey(room, actor) {
  let key = 2166136261
  const name = room + '\0' + actor
  for (let i = 0; i < name.length; i++) key = Math.imul(key ^ name.charCodeAt(i), 16777619)
  return key >>> 0
}
export function shotNoise(key, ordinal, lane) {
  let x = (key | 0) ^ Math.imul(ordinal, 0x9e3779b1) ^ Math.imul(lane + 1, 0x85ebca77)
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

const { paths, compact, support } = fireResponse
function pattern(id) {
  if (id >= 4 && id <= 7) return compact
  if (id >= 20 && id <= 23) return support
  return paths[id] ?? paths[0]
}

const sat = (v) => Math.max(0, Math.min(1, v))
const smooth = (v) => sat(v) ** 2 * (3 - 2 * sat(v))

// Evaluate the sustained displacement only. The brief backward impulse of
// the model is independent, so mechanical oscillation never resets the aim.
function recovery(e, age) {
  const t = Math.max(0, age - e.hold) / e.decay
  return (1 + t) * Math.exp(-t) * (1 - smooth((age - 0.65) / 0.19))
}
function bloom(e, age) {
  const rest = Math.max(0, age - e.hold)
  return e.bloom * (1 - smooth(rest / fireResponse.recovery.spread))
}

export function buildImpulse(p, shot, beat, ordinal) {
  const prev = p.shots.at(-1)
  const gap = prev ? shot.start - prev.start : Infinity
  const carry = prev ? recovery(prev, gap) : 0
  const n = p.burst
  const band = Math.floor((n - 1) / 5)
  const [up, across] = pattern(rigId(p.shotDesign))
  const rand = (channel) => shotNoise(p.shotKey, ordinal, channel) * 2 - 1
  const ads = shot.aim
  // The leading shot has a short, common take-up. Past thirty rounds the
  // lateral path reverses through the later bands, without a wraparound snap.
  const turn = (band - 6) % 8
  const direction = band < 6 ? across[band] : turn < 4 ? -across[5 - turn] : across[turn - 2]
  const vertical = n === 1 ? 7.3 : up[Math.min(band, 5)]
  const horizontal = n === 1 ? -1 : direction
  shot.side = Math.max(-1, Math.min(1, horizontal * 0.13 + rand(2) * 0.71))
  shot.baseY = carry * (prev?.endY ?? 0)
  shot.baseX = carry * (prev?.endX ?? 0)
  const dy = vertical * (1 + rand(3) * 0.13) * (1.11 - 0.11 * ads) * shot.vertical * 0.001
  const dx = (horizontal + rand(4) * 1.55) * (1.17 - 0.17 * ads) * shot.horizontal * 0.001
  shot.endY = shot.baseY + dy * (1 - smooth((shot.baseY - 0.32) / 0.31))
  shot.endX = shot.baseX + dx
  shot.hold = Math.min(0.127, Math.max(0.074, beat + 0.013))
  shot.decay = fireResponse.recovery.single + (fireResponse.recovery.sustained - fireResponse.recovery.single) * smooth((n - 1) / 27)
  shot.bloom = Math.min(1, (prev ? bloom(prev, gap) : 0) + fireResponse.spread.bloomPerShot * (1 - ads))
}

export function sampleImpulse(p, now) {
  const e = p.shots.at(-1)
  if (!e) {
    p.recoil = p.lateral = p.bloom = 0
    return
  }
  const age = Math.max(0, now - e.start)
  const mix = smooth(age / fireResponse.rise)
  const rest = recovery(e, age)
  p.recoil = (e.baseY + (e.endY - e.baseY) * mix) * rest
  p.lateral = (e.baseX + (e.endX - e.baseX) * mix) * rest
  p.bloom = bloom(e, age)
}
