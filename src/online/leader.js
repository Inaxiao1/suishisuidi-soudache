import { Vector3 } from 'three'
import { artwork } from '../longArt.js'
import { variantArt } from '../collectionArt.js'
import { rigId } from '../content/armoryExpansion.js'
import { library } from '../armory.js'

// Position controls in two arcs around the live preview. Anchors stay attached
// as the camera moves. The artwork coordinates here are in model space.
const upper = ['barrel', 'guard', 'leftRail', 'device', 'topRail', 'mount', 'optic', 'sideSight']
const lower = ['support', 'leftPanel', 'rightPanel', 'rightRail', 'frontGrip', 'mag', 'magwell', 'rearGrip']

function place(card, x, y) {
  card.style.left = x + '%'
  card.style.top = y + '%'
}
function layout(cards, detail) {
  if (detail) return place(cards[0], 71, 21)
  for (const [keys, top] of [
    [upper, true],
    [lower, false],
  ]) {
    const row = keys.map((key) => cards.find((c) => c.dataset.part === key)).filter(Boolean)
    row.forEach((card, i) => {
      const t = (i + 1) / (row.length + 1)
      const arc = Math.sin(t * Math.PI)
      place(card, 17.5 + 72 * t, top ? 35 - 14 * arc : 61 + 15 * arc)
    })
  }
  for (const card of cards) {
    if (card.dataset.part === 'muzzle') place(card, 18.9, 46)
    if (card.dataset.part === 'stock') place(card, 89, 51)
  }
}
export function makeLeader(root, display) {
  const surface = root.querySelector('.sw-ports')
  if (!surface) return
  const cards = [...surface.querySelectorAll('button:not([hidden])')]
  if (!cards.length) return
  layout(cards, display.detail)
  surface.insertAdjacentHTML(
    'afterbegin',
    `<svg class="sw-leader" aria-hidden="true">${cards.map(() => '<g><path/><rect width="10" height="10" x="-5" y="-5"/><circle r="1.5"/></g>').join('')}</svg>`,
  )
  const nodes = cards.map((card, i) => {
    const g = surface.firstElementChild.children[i]
    const highlight = () => g.classList.toggle('ws-focus', card.matches(':hover,:focus-visible'))
    for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur'])
      card.addEventListener(event, highlight)
    return {
      card,
      g,
      line: g.firstElementChild,
      dot: g.lastElementChild,
      box: g.children[1],
      p: new Vector3(),
    }
  })
  let style, points, previousWidth, previousHeight
  return (camera, model, glide) => {
    if (style !== model.style) {
      style = model.style
      const a = variantArt(artwork(library[rigId(style.id)] ?? style), display.gear)
      points = {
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
    }
    const width = innerWidth,
      height = innerHeight
    if (width !== previousWidth || height !== previousHeight) {
      previousWidth = width
      previousHeight = height
      for (const node of nodes) {
        const r = node.card.getBoundingClientRect()
        node.startX = r.left + r.width / 2
        node.startY = r.top + r.height / 2
        node.radius = r.width / 2
        node.last = ''
      }
    }
    camera.updateMatrixWorld()
    model.root.updateWorldMatrix(true, false)
    const project = ({ card, p }) => {
      const at = model.root.userData.partCenters?.[card.dataset.part] ?? points[card.dataset.part]
      if (!at) return
      return p
        .set(...at)
        .multiplyScalar(0.001)
        .applyMatrix4(model.root.matrixWorld)
        .project(camera)
    }
    if (display.detail || glide) {
      const focus = display.detail && project(nodes[0])
      let { offsetX: x, offsetY: y } = camera.view
      if (focus) {
        x += ((focus.x + 1) * width) / 2 - width * (width > height ? 0.71 : 0.5)
        y += ((1 - focus.y) * height) / 2 - height * (width > height ? 0.49 : 0.28)
      }
      if (glide) {
        x = glide.x + (x - glide.x) * glide.mix
        y = glide.y + (y - glide.y) * glide.mix
      }
      camera.setViewOffset(width, height, x, y, width, height)
    }
    for (const node of nodes) {
      const { card, p, line, dot, box, g, startX, startY, radius } = node
      if (!project(node)) continue
      const x = Math.round(((p.x + 1) * width) / 2)
      const y = Math.round(((1 - p.y) * height) / 2)
      const extent = Math.max(Math.abs(x - startX), Math.abs(y - startY))
      const edge = Math.min(1, radius / (extent || 1))
      const sx = startX + (x - startX) * edge
      const sy = startY + (y - startY) * edge
      const d = `M${Math.round(sx)} ${Math.round(sy)} L${x} ${y}`
      if (node.last === d) continue
      node.last = d
      g.style.visibility = extent <= radius || x < 0 || x > width || y < 0 || y > height ? 'hidden' : ''
      line.setAttribute('d', d)
      dot.setAttribute('transform', `translate(${x},${y})`)
      box.setAttribute('transform', `translate(${x},${y})`)
    }
  }
}
