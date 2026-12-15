import * as T from 'three'
import * as after from '../../src/modelArt.js'
import { studioLight } from '../../src/catalogLighting.js'
import { installGallery } from '../../src/galleryArchive.js'
import { rawExhibit, exhibitionLights } from './source.js'
import { library } from '../../src/armory.js'

// The left side reads the imported file itself. Only the right side uses
// Spillway's normalized mesh archive, studio grade and cosmetic layers.
export function linkedScenes({ canvas, ports, archive, rows, toggle }) {
  const props = installGallery(Uint8Array.from(atob(archive), (v) => v.charCodeAt(0)).buffer)
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.setClearColor(0, 0)
  renderer.autoClear = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const sources = new Map(rows.map((r) => [r.id, r.glb]))
  let sequence = 0
  const scenes = ports.map((port) => {
    const scene = new T.Scene()
    exhibitionLights(scene, studioLight)
    const camera = new T.PerspectiveCamera(22, 1, 0.01, 40)
    camera.position.z = 7
    const anchor = new T.Group()
    scene.add(anchor)
    return { scene, anchor, camera, port, art: null }
  })
  const clamp = T.MathUtils.clamp
  let spin = false,
    flat = false,
    yaw = 0.186,
    pitch = 0.145,
    zoom = 1,
    selected = -1
  let last = 0,
    requested = 0,
    ratio = 0,
    width = 0,
    height = 0,
    enabled = true
  let regions
  function schedule() {
    if (enabled && !document.hidden && !requested) requested = requestAnimationFrame(draw)
  }
  function layout() {
    const bounds = canvas.getBoundingClientRect()
    const dpr = Math.min(
      devicePixelRatio || 1,
      2,
      Math.sqrt(3200000 / Math.max(1, bounds.width * bounds.height)),
    )
    if (width !== bounds.width || height !== bounds.height || ratio !== dpr) {
      width = bounds.width
      height = bounds.height
      ratio = dpr
      renderer.setPixelRatio(dpr)
      renderer.setSize(width, height, false)
    }
    regions = scenes.map((s) => {
      const rect = s.port.getBoundingClientRect()
      const box = s.port.parentElement.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      const x = box.left - bounds.left,
        y = bounds.bottom - box.bottom,
        w = box.width,
        h = box.height
      return {
        x,
        y,
        w,
        h,
        usableWidth: rect.width,
        usableHeight: rect.height,
        offset: (rect.top + rect.bottom - box.top - box.bottom) * 0.5,
      }
    })
  }
  function draw(now) {
    requested = 0
    if (!enabled || document.hidden || selected < 0) return
    if (!regions) layout()
    if (!width || !height) return
    const step = last ? Math.min((now - last) * 0.001, 0.06) : 0
    last = now
    if (spin) yaw += step * 0.63
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    for (const [index, { scene, art, camera, anchor }] of scenes.entries()) {
      const area = regions[index]
      if (!area) continue
      const { x, y, w, h, usableWidth, usableHeight, offset } = area
      renderer.setViewport(x, y, w, h)
      renderer.setScissor(x, y, w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const units = (2 * camera.position.z * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5))) / h
      const e = art.extent
      const size = Math.min(
        (usableWidth * 0.948) / e.z,
        (usableHeight * 0.84) / (e.y + e.z * 0.056),
        (usableWidth * 0.96) / Math.max(e.x, e.y),
      )
      anchor.rotation.set(-pitch, yaw - Math.PI / 2, flat ? 0 : -0.054, 'ZXY')
      anchor.position.y = -offset * units
      anchor.scale.setScalar(size * units * zoom)
      renderer.render(scene, camera)
    }
    renderer.setScissorTest(false)
    canvas.dataset.model = String(selected)
    canvas.dataset.cameras = regions.filter(Boolean).length
    if (spin) schedule()
  }
  function invalidate() {
    regions = null
    schedule()
  }
  async function setModel(id) {
    if (!props.has(id)) return
    const ticket = ++sequence
    if (id === selected) {
      canvas.dataset.model = String(selected)
      return
    }
    canvas.removeAttribute('data-model')
    const left = await rawExhibit(sources.get(id))
    if (ticket !== sequence) {
      after.releaseModel(left.root)
      return
    }
    const right = after.centerModel(after.exhibition(library[id]))
    right.paint(null)
    for (const [i, s] of scenes.entries()) {
      if (s.art) after.releaseModel(s.art.root)
      s.art = i === 0 ? left : right
      s.anchor.add(s.art.root)
    }
    selected = id
    zoom = 1
    invalidate()
  }
  function state(auto, side) {
    spin = auto
    flat = side
    last = 0
    toggle(spin, flat)
    schedule()
  }
  const reset = () => {
    yaw = 0.186
    pitch = 0.145
    zoom = 1
    state(false, false)
  }
  const pointers = new Map()
  const distance = () => {
    const [a, b] = [...pointers.values()]
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (spin) state(false, false)
  })
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId)
    if (!last) return
    const d = distance()
    const dx = e.clientX - last.x,
      dy = e.clientY - last.y
    last.x = e.clientX
    last.y = e.clientY
    if (d > 0) zoom = clamp((zoom * distance()) / d, 0.54, 2.5)
    else {
      yaw += dx * 0.0092
      pitch = clamp(pitch + dy * 0.006, -1.51, 1.51)
      if (flat) state(false, false)
    }
    schedule()
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, (e) => pointers.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom = clamp(zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.055 : 0.00148)), 0.54, 2.5)
      schedule()
    },
    { passive: false },
  )
  canvas.addEventListener('dblclick', reset)
  const observer = new ResizeObserver(invalidate)
  for (const node of [canvas, ...ports]) observer.observe(node)
  window.addEventListener('resize', invalidate)
  document.addEventListener('visibilitychange', invalidate)
  canvas.addEventListener('webglcontextrestored', invalidate)
  return {
    setModel,
    reset,
    invalidate,
    show(visible) {
      enabled = visible
      invalidate()
    },
    auto() {
      state(!spin, false)
    },
    side() {
      if (flat) reset()
      else {
        yaw = pitch = 0
        zoom = 1
        state(false, true)
      }
    },
  }
}
