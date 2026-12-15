import * as T from 'three'
import { canvasTex, plane } from './render.js'
import { berthTime } from './coast.js'

// The two faces of a gantry share a single emissive panel. The gate logic
// supplies its state even if another destination is selected in the atlas.
export function gateReadout(exit, p, reason) {
  if (reason) {
    if (exit.mode === 'ferry' && Number.isFinite(p.clock)) {
      const s = Math.ceil(p.clock - berthTime)
      return '靠岸 ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
    }
    if (exit.mode === 'light' && p.bag) return '超重 · 限12kg'
    return reason.replace(' 秒后就绪', ' 秒后开启')
  }
  if (p.escape > 0 && p.atExit === exit.id) return '撤离 ' + Math.ceil(Math.max(0, 5 - p.escape)) + ' s'
  if (p.dispatch?.destination === exit.id && p.shipments === 3) return '交接 +' + p.dispatch.premium
  return '开放   5 s'
}

export function gatePanel(parent, exit) {
  let c,
    last = ''
  const texture = canvasTex(960, 152, (ctx) => {
    c = ctx
  })
  const m = new T.MeshBasicMaterial({ map: texture, toneMapped: false })
  for (const s of [-1, 1]) plane(parent, 0, 3.1, s * 0.145, 5.7, 0.91, m, s > 0 ? 0 : Math.PI)
  function update(p, reason) {
    const status = gateReadout(exit, p, reason)
    if (status === last) return
    last = status
    const text = (str, x, y, size, col, max = 900) => {
      c.fillStyle = col
      c.font = '800 ' + size + 'px "Arial","PingFang SC",sans-serif'
      c.fillText(str, x, y, max)
    }
    const hue = reason ? '#ffbc4e' : '#79ffd6'
    c.textBaseline = 'middle'
    const gradient = c.createLinearGradient(0, 0, 960, 61)
    gradient.addColorStop(0, reason ? '#995729' : '#107966')
    gradient.addColorStop(0.63, reason ? '#63391e' : '#0d5349')
    gradient.addColorStop(0.634, '#0b2028')
    gradient.addColorStop(1, '#122f39')
    c.fillStyle = gradient
    c.fillRect(0, 0, 960, 152)
    c.textAlign = 'center'
    text(exit.id, 80, 84, 130, '#effdfd')
    c.fillStyle = '#e8fff897'
    c.fillRect(150, 26, 3, 100)
    c.textAlign = 'left'
    text(exit.name, 185, 88, 77, '#f5fff8', 391)
    c.textAlign = 'center'
    text(status, 785, 82, 65, hue, 303)
    c.fillStyle = hue
    c.fillRect(624, 133, 316, 4)
    c.fillStyle = '#06101722'
    for (let y = 1; y < 152; y += 4) c.fillRect(0, y, 960, 1)
    texture.needsUpdate = true
  }
  update({}, exit.mode ? '待确认' : '')
  return update
}
