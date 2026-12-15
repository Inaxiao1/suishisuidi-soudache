import { Vector3 } from 'three'
import { artwork } from '../longArt.js'
import { variantArt } from '../collectionArt.js'

// Each label is tracked in screen space after the turntable, its view offset
// and the camera have updated. Only the focused label needs a leader.
export function makeLeader(root, display) {
  const viewport = display.viewport
  const card = root.querySelector('.sw-ports button[aria-pressed=true]')
  if (!viewport || !card) return
  const svg = viewport.querySelector('svg'),
    line = svg.querySelector('path'),
    dot = svg.querySelector('circle')
  const p = new Vector3()
  const slot = card.dataset.part
  let last = ''
  return (camera, model, frame) => {
    const a = variantArt(artwork(model.style), display.gear)
    const points = {
      stock: [0, -34, a.tail - 60],
      optic: [0, 112, -15],
      barrel: [0, 0, -a.span - 20],
      muzzle: [0, 0, -a.nose],
      guard: [0, 0, -a.span + 36],
      mag: [0, -165, -108],
      support: [0, -50, -a.span + 44],
      device: [0, 65, -250],
      magwell: [0, -65, -98],
      frontGrip: [0, -72, -255],
      rearGrip: [0, -110, 62],
      sideSight: [-46, 74, 25],
      leftRail: [-42, 15, -230],
      rightRail: [42, 15, -230],
      topRail: [0, 55, -142],
      leftPanel: [-43, 3, -366],
      rightPanel: [43, 3, -366],
      mount: [0, 68, -12],
    }
    p.set(...points[slot]).multiplyScalar(0.001)
    camera.updateMatrixWorld()
    model.root.localToWorld(p).project(camera)
    const x = Math.round((p.x + 1) * innerWidth * 0.5 - frame.left),
      y = Math.round((1 - p.y) * innerHeight * 0.5 - frame.top)
    const tab = card.getBoundingClientRect(),
      start = Math.round(tab.left + tab.width / 2 - frame.left)
    const top = tab.top < frame.top,
      base = top ? 0 : frame.height
    const path = `M${start} ${base} V${base + (top ? 16 : -16)} L${x} ${y}`
    if (last === path) return
    last = path
    svg.style.visibility = x < 0 || x > frame.width || y < 0 || y > frame.height ? 'hidden' : ''
    line.setAttribute('d', path)
    dot.setAttribute('cx', x)
    dot.setAttribute('cy', y)
  }
}
