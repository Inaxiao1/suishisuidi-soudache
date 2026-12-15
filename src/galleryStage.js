import * as T from 'three'
import { studioLight } from './catalogLighting.js'
import { clamp, damp } from './render.js'
import { bindGallerySearch } from './gallerySearch.js'
import { library } from './armory.js'
import { centerModel, exhibition, releaseModel, thumbnails } from './modelArt.js'

import { lightStudio } from './studioScene.js'
export { studioPaper } from './studioScene.js'

export function createGallery(render, s) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(22, 1, 0.01, 50)
  const surface = document.getElementById('ops')
  bindGallerySearch(surface, s)
  const cache = new Map()
  const booth = { renderer: render.renderer }
  const preview = thumbnails(booth, 432, 198, false, studioLight())
  const previewCompact = thumbnails(booth, 272, 216, false, studioLight())
  const duo = [new T.Group(), new T.Group()]
  scene.add(...duo)
  lightStudio(scene)
  const stage = { scene, camera, focus: 7 }
  camera.position.z = stage.focus
  function model(id) {
    if (!cache.has(id)) {
      const a = centerModel(exhibition(library[id]))
      cache.set(id, a)
    }
    return cache.get(id)
  }
  function trim() {
    if (cache.size <= 6) return
    const protect = new Set([s.gallery.id, s.gallery.compare])
    for (const node of surface.querySelectorAll('[data-design]')) protect.add(+node.dataset.design)
    for (const [id, item] of cache) {
      if (!protect.has(id)) {
        releaseModel(item.root)
        cache.delete(id)
        if (cache.size <= 6) break
      }
    }
  }
  let angle = 0,
    yaw = 0,
    tilt = 0,
    pitch = 0,
    scale = 1,
    target = 1,
    drag = null,
    reverse = false,
    revision = -1,
    previous
  function reset() {
    reverse = !!s.gallery.reverse
    yaw = angle = (s.gallery.flat ? 0 : 0.186) + (reverse ? Math.PI : 0)
    tilt = pitch = s.gallery.flat ? 0 : 0.145
    scale = target = 1
    drag = null
  }
  surface.addEventListener('pointerdown', (e) => {
    const v = e.target.closest('[data-ar-orbit]')
    if (!v || e.button !== 0) return
    drag = { x: e.clientX, y: e.clientY, yaw, tilt }
    v.setPointerCapture(e.pointerId)
    e.preventDefault()
  })
  surface.addEventListener('pointermove', (e) => {
    if (!drag || s.page !== 'armory') return
    if (s.gallery.auto || s.gallery.flat) {
      s.gallery.auto = false
      s.gallery.flat = false
      for (const [k, t] of [
        ['arSpin', '自动旋转'],
        ['arFlat', '正侧视图'],
      ]) {
        const button = surface.querySelector('[data-action="' + k + '"]')
        if (button) {
          button.textContent = t
          button.classList.remove('sel')
        }
      }
    }
    yaw = drag.yaw + (e.clientX - drag.x) * 0.009
    tilt = clamp(drag.tilt + (e.clientY - drag.y) * 0.004, -1.49, 1.49)
  })
  surface.addEventListener('lostpointercapture', () => (drag = null))
  surface.addEventListener('dblclick', (e) => {
    if (e.target.closest('[data-ar-orbit]')) surface.querySelector('[data-action="arReset"]')?.click()
  })
  surface.addEventListener(
    'wheel',
    (e) => {
      if (!e.target.closest('[data-ar-orbit]')) return
      e.preventDefault()
      target = clamp(target * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.058 : 0.00135)), 0.55, 2.15)
    },
    { passive: false },
  )
  let activeTab, layoutWidth
  function draw(dt) {
    const g = s.gallery
    const tab = surface.querySelector('.ar-aside button.sel')
    // Rendering a new item replaces all buttons, including the scroller.
    if (tab && (activeTab !== tab || layoutWidth !== innerWidth)) {
      activeTab = tab
      layoutWidth = innerWidth
      const scroller = tab.closest('.ar-aside')
      if (scroller.scrollWidth > scroller.clientWidth) {
        const box = tab.getBoundingClientRect(),
          visible = scroller.getBoundingClientRect()
        scroller.scrollLeft += box.left - visible.left + (box.width - visible.width) / 2
      }
    }
    if (previous !== g || revision !== g.revision) {
      reset()
      revision = g.revision
      previous = g
    } else if (reverse !== !!g.reverse) {
      reverse = !!g.reverse
      // Turn the current camera over the model while retaining zoom and pitch.
      yaw += reverse ? Math.PI : -Math.PI
      if (drag) drag.yaw += reverse ? Math.PI : -Math.PI
    }
    const view = surface.querySelector('[data-ar-orbit]')
    if (!view) return
    const rect = view.getBoundingClientRect(),
      w = innerWidth,
      h = innerHeight
    const cx = rect.left + rect.width / 2,
      cy = rect.top + rect.height / 2
    if (g.auto) yaw += dt * 0.72
    angle = damp(angle, yaw, drag ? 36 : 13, dt)
    pitch = damp(pitch, tilt, 21, dt)
    scale = damp(scale, target, 14, dt)
    const compare = g.compare != null && g.compare !== g.id
    const ids = compare ? [g.compare, g.id] : [g.id]
    const per = rect.height / ids.length
    const units = (2 * stage.focus * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5))) / h
    const models = ids.map(model)
    const sizes = models.map(({ extent: e }) =>
      Math.min(
        (rect.width * 0.88) / e.z,
        (per * 0.85) / (e.y + e.z * 0.047),
        (rect.width * 0.89) / Math.max(e.x, e.y),
      ),
    )
    for (const [i, anchor] of duo.entries()) {
      const m = models[i]
      anchor.visible = !!m
      if (!m) {
        anchor.clear()
        continue
      }
      if (anchor.children[0] !== m.root) {
        anchor.clear()
        anchor.add(m.root)
      }
      m.paint(g.painted ? s.raid.profile : null)
      const size = compare ? Math.min(...sizes) : sizes[i]
      anchor.scale.setScalar(units * size * scale)
      anchor.position.y = ((ids.length - 1) * 0.5 - i) * per * units
      anchor.rotation.set(-pitch, angle - Math.PI / 2, g.flat || compare ? 0 : -0.054, 'ZXY')
    }
    camera.setViewOffset(w, h, w * 0.5 - cx, h * 0.5 - cy, w, h)
    render.draw(stage)
    // Avoid compiling every asset on the first frame. Icons are cached by
    // design, independently of the temporary paint preview.
    const node = surface.querySelector('canvas[data-design]:not([data-ready])')
    if (node) {
      const id = Number(node.dataset.design)
      const drawIcon = library[id].slot === 'sidearm' ? previewCompact : preview
      drawIcon(node, id, () => {
        const a = model(id)
        a.paint(null)
        return a
      })
    }
    trim()
  }
  return { draw }
}
