import * as T from 'three'
import { lightStudio } from '../studioScene.js'

const { clamp, damp } = T.MathUtils
const buttons = [
  ['flip', '另一侧'],
  ['spin', '自动旋转'],
  ['reset', '复位'],
]
// Separate camera, shared model. Opening or closing this view never commits
// an edit or changes the orbit in the regular workshop.
export function workshopInspection(root, available) {
  let page, stage, anchor, model, origin
  let yaw, pitch, spin, x, y, scale, rotation, elevation
  const touch = new Map()
  const canOpen = () =>
    available() &&
    !document.querySelector('dialog[open]') &&
    root.querySelector('[data-art-open]')?.getClientRects().length
  function reset() {
    spin = false
    page.querySelector('[data-art-spin]').textContent = '自动旋转'
    page.querySelector('[data-art-spin]').setAttribute('aria-pressed', 'false')
    rotation = yaw = 0.245
    elevation = pitch = 0.174
    x = y = 0
    scale = 1
    page.querySelector('output').textContent = '100%'
  }
  function zoom(r, cx = 0, cy = 0) {
    const before = scale
    scale = clamp(scale * r, 0.72, 3.2)
    x = cx + ((x - cx) * scale) / before
    y = cy + ((y - cy) * scale) / before
    if (scale <= 1) x = y = 0
    page.querySelector('output').textContent = Math.round(100 * scale) + '%'
  }
  function stop() {
    if (!spin) return
    spin = false
    const b = page.querySelector('[data-art-spin]')
    b.textContent = '自动旋转'
    b.setAttribute('aria-pressed', 'false')
  }
  function close() {
    if (!page) return
    touch.clear()
    if (page.open) page.close()
    page.remove()
    page = null
    model = null
    anchor?.clear()
    if (origin?.isConnected) origin.focus({ preventScroll: true })
    origin = null
  }
  function open() {
    if (!canOpen()) return
    origin = root.querySelector('[data-art-open]')
    page = document.createElement('dialog')
    page.className = 'art-inspect'
    page.setAttribute('aria-label', '全屏检视')
    page.innerHTML = `<header><strong></strong><button type="button" data-art-close autofocus>退出检视 <kbd>Esc</kbd></button></header>
  <div class="art-orbit" aria-label="拖动旋转，滚轮缩放，按住 Shift 拖动平移，双击复位"></div>
  <footer>
   <small>拖动旋转　·　滚轮缩放　·　Shift 拖动平移</small>
   <nav><button type="button" data-art-less aria-label="缩小">−</button><output>100%</output><button type="button" data-art-more aria-label="放大">＋</button></nav>
   <nav>${buttons.map(([key, title]) => `<button type="button" data-art-${key}>${title}</button>`).join('')}</nav>
  </footer>`
    root.append(page)
    reset()
    page.addEventListener('cancel', (e) => {
      e.preventDefault()
      close()
    })
    page.querySelector('[data-art-close]').onclick = close
    page.querySelector('[data-art-reset]').onclick = reset
    page.querySelector('[data-art-spin]').onclick = (e) => {
      if (spin) return stop()
      spin = true
      e.currentTarget.setAttribute('aria-pressed', 'true')
      e.currentTarget.textContent = '停止旋转'
    }
    const flip = page.querySelector('[data-art-flip]')
    flip.setAttribute('aria-keyshortcuts', 'F')
    flip.title = '查看另一侧 (F)'
    flip.onclick = () => {
      stop()
      yaw += Math.PI
    }
    page.querySelector('[data-art-less]').onclick = () => zoom(0.8)
    page.querySelector('[data-art-more]').onclick = () => zoom(1.25)
    const pane = page.querySelector('.art-orbit')
    pane.ondblclick = reset
    pane.oncontextmenu = (e) => e.preventDefault()
    pane.onwheel = (e) => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 14 : e.deltaMode === 2 ? innerHeight : 1)
      zoom(Math.exp(-delta * 0.00165), e.clientX - innerWidth / 2, e.clientY - innerHeight / 2)
    }
    const point = (e) => ({ x: e.clientX, y: e.clientY })
    pane.onpointerdown = (e) => {
      if (e.button !== 0 && e.button !== 2) return
      stop()
      touch.set(e.pointerId, point(e))
      pane.setPointerCapture(e.pointerId)
      pane.classList.add('dragging')
      e.preventDefault()
    }
    pane.onpointermove = (e) => {
      const old = touch.get(e.pointerId)
      if (!old) return
      const dx = e.clientX - old.x,
        dy = e.clientY - old.y
      if (touch.size > 1) {
        const p = [...touch.values()].find((v) => v !== old)
        const dist = (a) => Math.max(6, Math.hypot(p.x - a.x, p.y - a.y))
        zoom(dist(point(e)) / dist(old), (old.x + p.x - innerWidth) * 0.5, (old.y + p.y - innerHeight) * 0.5)
        x += dx * 0.5
        y += dy * 0.5
      } else if (e.shiftKey || e.buttons === 2) {
        x += dx
        y += dy
      } else {
        yaw += (dx * 6.8) / innerHeight
        pitch = clamp(pitch + (dy * 3.6) / innerHeight, -1.55, 1.55)
      }
      touch.set(e.pointerId, point(e))
    }
    pane.onpointerup =
      pane.onpointercancel =
      pane.onlostpointercapture =
        (e) => {
          touch.delete(e.pointerId)
          if (!touch.size) pane.classList.remove('dragging')
        }
    page.showModal()
  }
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-art-open]')) open()
  })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return
      if (page?.open && page.isConnected) {
        e.stopImmediatePropagation()
        if (e.code === 'Escape' || e.code === 'KeyV') {
          e.preventDefault()
          if (!e.repeat) close()
        } else if (e.code === 'KeyR' && !e.repeat) reset()
        else if (e.code === 'KeyF' && !e.repeat) {
          e.preventDefault()
          page.querySelector('[data-art-flip]').click()
        }
      } else if (
        e.code === 'KeyV' &&
        !e.repeat &&
        !e.target.closest?.('input,textarea,select,[contenteditable]') &&
        canOpen()
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        open()
      }
    },
    true,
  )
  return (dt, render, item) => {
    if (!page) return false
    if (!page.open || !page.isConnected || !available()) {
      close()
      return false
    }
    if (!stage) {
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(22, 1, 0.01, 50)
      lightStudio(scene)
      anchor = new T.Group()
      scene.add(anchor)
      camera.position.z = 7
      stage = { scene, camera, focus: 7 }
    }
    if (model !== item) {
      model = item
      anchor.clear()
      // Material and geometry references still belong to the live draft.
      anchor.add(item.root.clone())
      page.querySelector('strong').textContent = item.style.code
    }
    const w = innerWidth,
      h = innerHeight,
      e = item.extent
    const safe = Math.min((w * 0.89) / e.z, (h * 0.77) / (e.y + 0.043 * e.z))
    const factor = (2 * stage.focus * Math.tan(T.MathUtils.degToRad(stage.camera.fov * 0.5))) / h
    const limitX = 0.29 * w + 0.5 * safe * e.z * Math.max(0, scale - 1)
    const limitY = 0.25 * h + 0.5 * safe * e.y * Math.max(0, scale - 1)
    x = clamp(x, -limitX, limitX)
    y = clamp(y, -limitY, limitY)
    if (spin) yaw += dt * 0.56
    rotation = damp(rotation, yaw, touch.size ? 44 : 12, dt)
    elevation = damp(elevation, pitch, touch.size ? 44 : 12, dt)
    anchor.rotation.set(-elevation, rotation - Math.PI / 2, -0.044, 'ZXY')
    anchor.scale.setScalar(safe * factor * scale)
    stage.camera.setViewOffset(w, h, -x, -y, w, h)
    render.draw(stage)
    return true
  }
}
