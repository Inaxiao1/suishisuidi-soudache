import { randomInt } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { validatePrograms, rollTicket as roll, redeem as apply } from '../src/application/career.js'
export { reject, validatePrograms, summary, settleCareer, offerings, matchesSocial } from '../src/application/career.js'

export function redeem(q, user, cfg, data, now, random = randomInt) {
  return apply(q, user, cfg, data, now, random)
}
export function rollTicket(seat, box, percent, random = randomInt) {
  return roll(seat, box, percent, random)
}
export function programs(path) {
  let last, settings
  return () => {
    if (!path) return (settings ??= validatePrograms())
    let stamp
    try {
      stamp = statSync(path).mtimeMs
    } catch (e) {
      if (!settings) throw e
      if (last !== null) console.warn('运营配置暂时不可读，保留上一版')
      last = null
      return settings
    }
    if (last !== stamp) {
      try {
        settings = validatePrograms(JSON.parse(readFileSync(path, 'utf8')))
      } catch (e) {
        if (!settings) throw e
        console.warn('运营配置无效，保留上一版', e.message)
      }
      last = stamp
    }
    return settings
  }
}
