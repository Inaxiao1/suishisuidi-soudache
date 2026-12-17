import { supplyIcon } from '../supplyIcon.js'
import { partIcon } from '../kitIcon.js'
import { items } from '../cargo.js'
import { parts } from '../kitCatalog.js'
import { kitArt } from '../kitArt.js'

const symbols = {
  med: 'M4 6h16v14H4zM9 6V3h6v3M12 9v8M8 13h8',
  cart: 'M1 3h3l2.7 12.2h12.8L22 7H5M8 19a1.6 1.6 0 1 0 .02.01M18 19a1.6 1.6 0 1 0 .02.01',
  scale: 'M10 7a3 3 0 1 1 4 0M8 8h8l4 12H4z',
  armor: 'M4 5l8-3 8 3v6q-2 7-8 11-6-4-8-11zM12 4v14',
  rounds: 'M5 4l1-2 1 2v16H5zM11 4l1-2 1 2v16h-2zM17 4l1-2 1 2v16h-2z',
  chart: 'M3 3v18h18M8 16v-5m5 5V5m5 11V8',
  cases: 'M5 6l12-3 3 14-11 3zM4 9l-2 2 5 10M8 10l8-2',
  people: 'M8 3a4 4 0 1 1-.01 0M1 19q1-6 7-6t7 6zM15 4q7 4 0 7m2 2q5 0 6 6h-5',
  plus: 'M12 4v16M4 12h16',
  close: 'M4 4l16 16M20 4 4 20',
  down: 'M5 7l7 4 7-4M5 13l7 4 7-4',
  pack: 'M7 5V3h10v2M4 12Q4 5 12 5t8 7v9H4zM7 19v-6h10v6M2 12v7M22 12v7',
  reset: 'M4 10a8 8 0 1 1 1 6M4 4v6h6',
  settings: 'M2 7h7m4 0h9M2 17h12m4 0h4M9 4v6m9 4v6',
  edit: 'M14 5l5 5M3 21l5-1L22 6l-4-4L4 16z',
  check: 'M3 12l6 6L21 5',
  stock: 'M2 6l10-4 10 4v12l-10 4-10-4zM2 6l10 4 10-4M12 10v12',
  lock: 'M6 10V8a6 6 0 0 1 12 0v2M4 10h16v11H4zM12 14v3',
  copy: 'M8 8h13v13H8zM4 16H2V3h13v2',
}
export function icon(k) {
  return `<svg class="ft-symbol" aria-hidden="true" viewBox="0 0 24 24"><path d="${symbols[k]}" stroke="currentColor" stroke-linejoin="round" stroke-width="1.9" fill="${['cart', 'scale', 'people'].includes(k) ? 'currentColor' : 'none'}" /></svg>`
}
export { coin } from '../currency.js'
export function imageFor(slot, tier) {
  if (['helmet', 'vest', 'rig', 'pack', 'safe'].includes(slot)) {
    return `<i class="kt-art ft-tailoring" data-dress="${slot}" data-style-id="${tier || 1}" data-ready>${kitArt(slot, tier || 1)}</i>`
  }
  if (slot === 'melee')
    return `<canvas width="240" height="108" data-mini="${slot}" aria-hidden="true"></canvas>`
  return `<i class="kt-art">${kitArt(slot, tier || 1)}</i>`
}
export function supplyArt(id) {
  const item = items[id]
  if (!item) return ''
  const tile = item[5]
  const part = parts[id]
  if (part && ['helmet', 'vest', 'rig', 'pack'].includes(part.k)) return imageFor(part.k, part.t)
  return partIcon(id) || supplyIcon(id, tile)
}
