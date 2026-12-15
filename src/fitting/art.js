import { partIcon } from '../kitIcon.js'
import { items } from '../cargo.js'
import { parts } from '../kitCatalog.js'
import { kitArt } from '../kitArt.js'

const symbols = {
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
export const coin = '<i class="ft-coin" aria-hidden="true"></i>'
const safety = `<svg viewBox="0 0 96 80" class="ft-case" aria-hidden="true">
<defs><linearGradient id="ftCase" x1="0" y1="0" x2="0.68" y2="1"><stop stop-color="#b7bc5a"/><stop offset="1" stop-color="#666e1f"/></linearGradient></defs>
<g transform="translate(11 4) rotate(19 40 36)" stroke="#171c19" stroke-width="1.7" stroke-linejoin="round">
<path d="M4 18L17 6H73L80 13V48L62 64H7Q1 62 1 54V22Z" fill="#4c5032"/>
<path d="M5 30L6 58H61L77 44V24Z" fill="#222523"/>
<path d="M6 26L21 10H71L76 14L60 33H9Z" fill="url(#ftCase)"/>
<path d="M3 25L19 8H74L79 14L61 34H7Z" fill="none" stroke="#808461" stroke-width="4"/>
<path d="M5 34L61 41L78 22V29L61 48L4 42Z" fill="#878c4c"/>
<path d="M6 52L61 56L78 39V46L62 63L5 59Z" fill="#42472e"/>
<path d="M8 22l17-15h9L16 27v31H7ZM48 30L67 8l7 3-17 22v27H47Z" fill="#393d32"/>
<path d="M8 30h10v18H9ZM48 35h10v15H48Z" fill="#939482"/>
<path d="M23 44v9h18v-8" fill="none" stroke="#0c151b" stroke-width="5"/>
<path d="M26 20h25M28 16h27" stroke="#d8d488" opacity=".45"/></g></svg>`
export function imageFor(slot, tier) {
  if (['helmet', 'vest', 'rig', 'pack', 'safe'].includes(slot)) {
    const fallback = slot === 'safe' ? safety : kitArt(slot, tier || 1)
    return `<i class="kt-art ft-tailoring"><canvas data-dress="${slot}" data-style-id="${tier || 1}" width="192" height="192" aria-hidden="true"></canvas>${fallback}</i>`
  }
  if (slot === 'special' || slot === 'melee')
    return `<canvas width="240" height="108" data-mini="${slot}" aria-hidden="true"></canvas>`
  return `<i class="kt-art">${kitArt(slot, tier || 1)}</i>`
}
export function supplyArt(id) {
  const item = items[id]
  if (!item) return ''
  const tile = item[5]
  const part = parts[id]
  if (part && ['helmet', 'vest', 'rig', 'pack'].includes(part.k)) return imageFor(part.k, part.t)
  return (
    partIcon(id) ||
    `<i class="atlas" style="--u:${((tile % 4) * 100) / 3}%;--v:${(Math.floor(tile / 4) * 100) / 3}%"></i>`
  )
}
