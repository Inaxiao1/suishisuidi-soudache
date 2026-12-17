import { icon } from '../icons.js'
import { actions } from './controls.js'

// Centres are percentages of the usable area. The two orientations have
// independent layouts and share exactly the same projection in play and edit.
const pad = {
  Stick: ['移动', 14, 69, 19, 73, 110],
  KeyP: ['菜单', 96, 9, 92, 6, 39],
  KeyM: ['地图', 21, 9, 35, 6, 40, 'pin'],
  Tab: ['背包', 89, 9, 78, 6, 43, 'bag'],
  KeyI: ['检视', 82, 9, 64, 6, 37],
  KeyX: ['变倍', 75, 9, 50, 6, 37],
  KeyL: ['设备', 28, 9, 92, 15, 37],
  ShiftLeft: ['屏息', 7, 42, 10, 48, 41],
  KeyH: ['急救', 23, 42, 26, 48, 43, 'heal'],
  KeyF: ['搜索', 69, 49, 64, 51, 51, 'crate'],
  KeyG: ['全收', 69, 30, 64, 41, 41],
  KeyQ: ['左探', 33, 33, 31, 39, 40],
  KeyE: ['右探', 40, 33, 46, 39, 40],
  Aim: ['瞄准', 91, 36, 88, 43, 55],
  Fire: ['开火', 85, 56, 82, 61, 72],
  Space: ['跳跃', 95, 70, 92, 75, 48],
  KeyC: ['下蹲', 86, 81, 75, 79, 46],
  KeyR: ['换弹', 76, 72, 57, 72, 48],
  Digit1: ['主枪', 36, 88, 12, 91, 45, 'rifle'],
  Digit4: ['副枪', 43, 88, 29, 91, 45, 'rifle'],
  Digit3: ['手枪', 50, 88, 46, 91, 45, 'sidearm'],
  Digit2: ['近战', 57, 88, 63, 91, 45, 'blade'],
}
const paths = {
  Fire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  Aim: '<circle cx="12" cy="12" r="8"/><path d="M12 1v7m0 8v7M1 12h7m8 0h7"/>',
  Space: '<circle cx="13" cy="4" r="2"/><path d="M5 8l6-1 5 4 5-6M12 8l-3 7-6 4m6-4 6-1 3 7"/>',
  KeyC: '<circle cx="15" cy="5" r="2"/><path d="M13 8l-6 6 8 1-2 6m-6-7 3 6H3m8-10 4 2 6-2"/>',
  KeyR: '<path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7"/><path d="M10 9h2v7h-2z"/>',
  KeyP: '<path d="M4 6h16M4 12h16M4 18h16"/>',
}
export const pads = Object.keys(pad)
export const padName = (k) => pad[k][0]
export const orientation = () => (innerWidth >= innerHeight ? 'landscape' : 'portrait')
const layoutKey = (side) => 'spillway17.pad.v1.' + side
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
export function positions(side, values) {
  const result = {}
  const i = side === 'landscape' ? 1 : 3
  for (const [k, row] of Object.entries(pad)) {
    const v = values?.[k]
    function number(prop, initial, min, max) {
      return Number.isFinite(v?.[prop]) ? clamp(v[prop], min, max) : initial
    }
    result[k] = {
      x: number('x', row[i], 0, 100),
      y: number('y', row[i + 1], 0, 100),
      size: number('size', 100, 75, 150),
      opacity: number('opacity', 85, 35, 100),
    }
  }
  return result
}
export function loadLayout(side) {
  let saved
  try {
    saved = JSON.parse(localStorage.getItem(layoutKey(side)))
  } catch {}
  return positions(side, saved)
}
export function saveLayout(side, layout) {
  localStorage.setItem(layoutKey(side), JSON.stringify(positions(side, layout)))
}
export function projectPad(key, value, w, h) {
  const scale = clamp(Math.min(Math.max(w, h) / 800, Math.min(w, h) / 388), 0.76, 1.55)
  const size = Math.min(w, h, Math.max(34, Math.round((pad[key][5] * value.size * scale) / 100)))
  const edge = size / 2
  return {
    size,
    x: clamp((w * value.x) / 100, edge, w - edge),
    y: clamp((h * value.y) / 100, edge, h - edge),
  }
}
export function place(button, layout, width, height) {
  const k = button.dataset.pad
  const { x, y, size } = projectPad(k, layout[k], width, height)
  Object.assign(button.style, {
    left: x + 'px',
    top: y + 'px',
    width: size + 'px',
    height: size + 'px',
    opacity: layout[k].opacity / 100,
  })
}
export function renderPads(root, layout, trial = false) {
  root.innerHTML = pads
    .map((k) => {
      const [label, , , , , , picture] = pad[k]
      if (trial && ['KeyP', 'KeyM', 'Tab', 'KeyH', 'KeyF'].includes(k)) return ''
      const svg = paths[k]
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">' +
          paths[k] +
          '</svg>'
        : picture
          ? icon(picture)
          : ''
      const text = trial && k === 'KeyG' ? '重置' : label
      return (
        '<button type="button" data-pad="' +
        k +
        '" aria-label="' +
        (trial && k === 'KeyG' ? '重置靶场' : (actions[k] ?? label)) +
        '">' +
        (k === 'Stick' ? '<i></i>' : svg + (!paths[k] ? '<span>' + text + '</span>' : '')) +
        '</button>'
      )
    })
    .join('')
  const w = root.clientWidth,
    h = root.clientHeight
  for (const b of root.children) place(b, layout, w, h)
}
export function stickInput(x, y, radius) {
  const length = Math.hypot(x, y)
  const ratio = length / Math.max(1, radius)
  if (ratio <= 0.14) return { dx: 0, dz: 0, run: false }
  const turn = Math.min(1, (ratio - 0.14) / 0.86) / length
  return {
    dx: Math.round(x * turn * 100) / 100,
    dz: Math.round(-y * turn * 100) / 100,
    run: ratio >= 1.12 && -y / length > 0.68,
  }
}
