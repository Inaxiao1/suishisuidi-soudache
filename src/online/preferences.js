import { base } from '../rules.js'
import { LOW_QUALITY, HIGH_QUALITY, MINIMAL_QUALITY, displayKey } from '../graphics.js'
import { graphicsProfile } from '../device.js'
import { mobile } from './controls.js'

const key = () => displayKey(mobile())
export const controls = {
  volume: ['音量', 0, 100],
  sens: ['鼠标灵敏度', 5, 100],
  zoom: ['瞄准灵敏度', 10, 100],
  fov: ['视野', 55, 95],
  motion: ['镜头晃动', 0, 100],
}
export function controlName(k) {
  return k === 'sens' && mobile() ? '滑屏灵敏度' : controls[k][0]
}
// Device preferences contain no game state, currency or player identity.
export function preferences() {
  const values = base().settings
  if (mobile() || graphicsProfile.tier === 'low' || graphicsProfile.tier === 'medium') values.quality = LOW_QUALITY
  try {
    const saved = JSON.parse(localStorage.getItem(key()))
    if ([MINIMAL_QUALITY, LOW_QUALITY, HIGH_QUALITY].includes(saved?.quality)) values.quality = saved.quality
    for (const [k, [, min, max]] of Object.entries(controls))
      if (Number.isInteger(saved?.[k]) && saved[k] >= min && saved[k] <= max) values[k] = saved[k]
  } catch {}
  return values
}
export function savePreference(name, value) {
  if (!name) localStorage.removeItem(key())
  else localStorage.setItem(key(), JSON.stringify({ ...preferences(), [name]: value }))
  return preferences()
}

// Per-model camera overrides stay on this device. Unchanged controls keep
// following global preferences, including future changes in the settings menu.
export const cameraKeys = ['sens', 'zoom', 'fov', 'motion']
const cameraKey = (design) => key() + '.camera.' + design
export function cameraPreferences(design) {
  const values = preferences()
  if (!design) return values
  try {
    const saved = JSON.parse(localStorage.getItem(cameraKey(design)))
    for (const k of cameraKeys) {
      const [, min, max] = controls[k]
      if (Number.isInteger(saved?.[k]) && saved[k] >= min && saved[k] <= max) values[k] = saved[k]
    }
  } catch {}
  return values
}
export function saveCamera(design, name, value) {
  if (!design) return
  if (!name) {
    localStorage.removeItem(cameraKey(design))
    return
  }
  if (!cameraKeys.includes(name)) return
  const [, min, max] = controls[name]
  if (!Number.isInteger(value) || value < min || value > max) return
  const current = cameraPreferences(design)
  const base = preferences()
  current[name] = value
  const overrides = Object.fromEntries(
    cameraKeys.filter((k) => current[k] !== base[k]).map((k) => [k, current[k]]),
  )
  localStorage.setItem(cameraKey(design), JSON.stringify(overrides))
}
