import * as T from 'three'
import { clamp, damp } from './render.js'
import { library } from './armory.js'
import { centerModel, exhibition, releaseModel } from './modelArt.js'

import { lightStudio } from './studioScene.js'
export { studioPaper } from './studioScene.js'

export function createGallery(render, s) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(22, 1, 0.01, 50)
  const surface = document.getElementById('ops')
  const cache = new Map()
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
    if (!v || e.button !== 0 || e.target.closest('button')) return
    drag = { x: e.clientX, y: e.clientY, yaw, tilt }
    v.setPointerCapture(e.pointerId)
    e.preventDefault()
  })
  surface.addEventListener('pointermove', (e) => {
    if (!drag || !s.gallery) return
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
    if (!e.target.closest('button') && e.target.closest('[data-ar-orbit]'))
      surface.querySelector('[data-action="arReset"]')?.click()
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
  function draw(dt) {
    const g = s.gallery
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
    const inner = Math.max(1, rect.width - 2 * (view.querySelector('button')?.offsetWidth ?? 0))
    const sizes = models.map(({ extent: e }) =>
      Math.min((inner * 0.9) / e.z, (per * 0.85) / (e.y + e.z * 0.047), (inner * 0.91) / Math.max(e.x, e.y)),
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
    trim()
  }
  return { draw }
}
