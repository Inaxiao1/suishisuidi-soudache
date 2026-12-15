import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { installGallery } from '../../src/galleryArchive.js'
import { centerModel, exhibition, releaseModel } from '../../src/modelArt.js'
import { library } from '../../src/armory.js'
import { studioLight } from '../../src/catalogLighting.js'
import { exhibitionLights } from '../catalog/source.js'

// Only our own shipped game art enters the three.js scene. Publication images
// remain independent HTML links. Camera starts on the opposite side of the
// original gallery so the three views face the same way, without mirroring text.
export function makeTable(canvas, archive, changed, unavailable) {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  if (!context) throw Error('WebGL 2 unavailable')
  const models = installGallery(Uint8Array.from(atob(archive), (ch) => ch.charCodeAt(0)).buffer)
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  exhibitionLights(scene, studioLight)
  const camera = new T.PerspectiveCamera(22, 16 / 9, 0.01, 60)
  camera.position.set(0, 0, 7)
  const pivot = new T.Group()
  scene.add(pivot)
  pivot.rotation.y = Math.PI / 2
  const clay = new T.MeshStandardMaterial({ color: 0x929994, roughness: 0.82, metalness: 0 })
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 2.65
  controls.maxDistance = 10.5
  controls.minPolarAngle = 0.08
  controls.maxPolarAngle = Math.PI - 0.08
  controls.rotateSpeed = 0.74
  controls.zoomSpeed = 0.9
  controls.autoRotateSpeed = 4.6
  controls.saveState()
  let frame = 0,
    model,
    selected = -1,
    width = 0,
    height = 0,
    loaded = false,
    previous = 0,
    invalid = true,
    visible = false,
    failed = false
  const props = () => ({ spin: controls.autoRotate, clay: !!scene.overrideMaterial })
  function schedule() {
    if (!failed && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w === 0 || h === 0) return false
    if (width !== w || height !== h || invalid) {
      width = w
      height = h
      invalid = false
      renderer.setPixelRatio(Math.min(2.4, Math.max(1.5, devicePixelRatio), Math.sqrt(3200000 / (w * h))))
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const e = model.extent
      const y = 2 * 7 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))
      pivot.scale.setScalar(Math.min((0.932 * y * w) / h / e.z, (0.845 * y) / e.y, (0.932 * y * w) / h / e.x))
    }
    return true
  }
  function draw(now) {
    frame = 0
    if (!visible || document.hidden || !model || failed || !resize()) return
    if (controls.autoRotate) controls.update(previous ? Math.min(0.05, (now - previous) / 1000) : 0)
    previous = now
    renderer.render(scene, camera)
    if (!loaded) {
      loaded = true
      canvas.dataset.drawn = String(selected)
    }
    if (controls.autoRotate) schedule()
  }
  function reset() {
    controls.autoRotate = false
    controls.reset()
    previous = 0
    changed(props())
    schedule()
  }
  function select(id) {
    if (id === selected) {
      schedule()
      return
    }
    if (!models.has(id)) throw Error('Missing shipped model')
    const item = centerModel(exhibition(library[id]))
    if (!item.root.getObjectByName('GalleryProp-' + id)) throw Error('Unbound prop')
    if (model) releaseModel(model.root)
    item.paint(null)
    pivot.add(item.root)
    model = item
    selected = id
    invalid = true
    loaded = false
    delete canvas.dataset.drawn
    reset()
  }
  function show(value) {
    visible = value
    controls.enabled = value
    if (!visible) {
      controls.autoRotate = false
      changed(props())
      if (frame) cancelAnimationFrame(frame)
      frame = previous = 0
    } else {
      invalid = true
      schedule()
    }
  }
  function spin() {
    controls.autoRotate = !controls.autoRotate
    previous = 0
    changed(props())
    schedule()
  }
  function flat() {
    scene.overrideMaterial = scene.overrideMaterial ? null : clay
    changed(props())
    schedule()
  }
  controls.addEventListener('change', schedule)
  controls.addEventListener('start', () => {
    if (controls.autoRotate) spin()
  })
  canvas.addEventListener('dblclick', reset)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    failed = true
    show(false)
    unavailable()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    failed = false
    invalid = true
    loaded = false
    schedule()
  })
  new ResizeObserver(schedule).observe(canvas)
  document.addEventListener('visibilitychange', () => {
    previous = 0
    schedule()
  })
  return { select, show, reset, spin, flat, props }
}
