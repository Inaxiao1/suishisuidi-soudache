import * as T from 'three'

// Both panels use one WebGL context and one orthographic camera. All transforms
// are in unit-image space. The old and new pigment data never cross over.
function study(shape) {
  const count = shape.layers.reduce((s, l) => s + l.indices.length, 0)
  const p = new Float32Array(count * 3)
  const c = new Uint8Array(count * 3)
  let i = 0
  for (const { points, indices } of shape.layers) {
    for (const j of indices) {
      const k = j * 4
      p[i] = points[k] / 65535 - 0.5
      p[i + 1] = (points[k + 1] / 65535 - 0.5) * shape.h
      p[i + 2] = (points[k + 2] / 65535 - 0.5) * shape.depth
      const tone = Math.round((0.21 + (0.79 * points[k + 3]) / 65535) * 255)
      c[i] = c[i + 1] = c[i + 2] = tone
      i += 3
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('color', new T.BufferAttribute(c, 3, true))
  g.computeVertexNormals()
  return g
}

// One shared pointer implementation for the screenshot lightbox and turntable.
export function gestures(target, { pan, zoom, orbit, reset }) {
  const open = new Map()
  let dist = 0
  function separation() {
    const [a, b] = [...open.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const position = (e) => ({ x: e.clientX, y: e.clientY })
  target.addEventListener('contextmenu', (e) => e.preventDefault())
  target.addEventListener('pointerdown', (e) => {
    if (e.button > 2) return
    open.set(e.pointerId, position(e))
    target.setPointerCapture(e.pointerId)
    if (open.size === 2) dist = separation()
  })
  target.addEventListener('pointermove', (e) => {
    const prev = open.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y
    open.set(e.pointerId, position(e))
    if (open.size > 2) return
    if (open.size === 2) {
      const next = separation()
      if (next > 2 && dist > 2) zoom(next / dist)
      dist = next
      pan(dx * 0.5, dy * 0.5)
    } else if (!orbit || e.shiftKey || e.buttons !== 1) pan(dx, dy)
    else orbit(dx, dy)
  })
  for (const k of ['pointercancel', 'lostpointercapture', 'pointerup'])
    target.addEventListener(k, (e) => open.delete(e.pointerId))
  target.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const k = e.deltaMode === 1 ? 15 : 1
      zoom(Math.exp(T.MathUtils.clamp(-e.deltaY * k * 0.00165, -0.65, 0.65)), e.clientX, e.clientY)
    },
    { passive: false },
  )
  target.addEventListener('dblclick', reset)
}

export function turntable(canvas, records, publish, failed) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  renderer.autoClear = false
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 6)
  camera.position.z = 2.4
  const light = (hex, power, ...position) => {
    const lamp = new T.DirectionalLight(hex, power)
    lamp.position.set(...position)
    scene.add(lamp)
  }
  light(0xfff1d9, 2.38, -2, 4, 2.2)
  light(0xb0e5ff, 2.48, 2, 1, -1.4)
  light(0xdbe9ff, 0.36, 0, -0.6, 1)
  scene.add(new T.HemisphereLight(0xe9f5ff, 0xaca59e, 1.12))
  const materials = {
    gray: new T.MeshStandardMaterial({
      color: 0x939c9e,
      roughness: 0.65,
      metalness: 0.08,
      vertexColors: true,
      side: T.DoubleSide,
    }),
    flat: new T.MeshBasicMaterial({ color: 0xd2eee8, side: T.DoubleSide, toneMapped: false }),
    wire: new T.MeshBasicMaterial({
      color: 0x90d5be,
      wireframe: true,
      transparent: true,
      opacity: 0.49,
      toneMapped: false,
    }),
  }
  const clamp = T.MathUtils.clamp
  let id = -1,
    mesh = [],
    visible = false,
    mode = 'gray',
    spin = false,
    request = 0,
    prior = 0
  let yaw = 0,
    pitch = 0,
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    layout,
    dirty = true
  const reset = () => {
    scale = 1
    offsetX = offsetY = 0
    yaw = -0.19
    pitch = 0.12
    spin = false
    prior = 0
    notify()
  }
  const stop = () => {
    spin = false
    prior = 0
  }
  function notify() {
    publish({ mode, spin, scale })
    schedule()
  }
  function resize() {
    const { width: w, height: h } = canvas.getBoundingClientRect()
    if (!w || !h || !mesh.length) return null
    if (dirty || !layout) {
      const vertical = matchMedia('(max-width:680px)').matches
      const ratio = Math.min(devicePixelRatio || 1, 2)
      const width = 2 * Math.round((w * ratio) / 2),
        height = 2 * Math.round((h * ratio) / 2)
      renderer.setSize(width, height, false)
      const panelW = vertical ? width : width * 0.5,
        panelH = vertical ? height * 0.5 : height
      const maxHeight = Math.max(...records.map((map) => map.get(id).h))
      layout = { vertical, panelW, panelH, ratio, unit: Math.min(panelW * 0.9, (panelH * 0.77) / maxHeight) }
      dirty = false
    }
    return layout
  }
  function draw(time) {
    request = 0
    if (!visible || document.hidden || !mesh.length || context.isContextLost()) return
    const bounds = resize()
    if (!bounds) return
    const { panelW: w, panelH: h, vertical, unit } = bounds
    if (spin && prior) yaw += Math.min(64, time - prior) * 0.00062
    prior = time
    const rx = w / (2 * scale * unit),
      ry = h / (2 * scale * unit)
    Object.assign(camera, { left: -rx, right: rx, top: ry, bottom: -ry })
    camera.updateProjectionMatrix()
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    for (let i = 0; i < 2; i++) {
      const x = vertical ? 0 : i * w,
        y = vertical ? (1 - i) * h : 0
      renderer.setScissor(x, y, w, h)
      renderer.setViewport(x, y, w, h)
      const obj = mesh[i]
      obj.position.set(offsetX, offsetY, 0)
      obj.rotation.set(pitch, yaw, 0, 'XYZ')
      obj.material = materials[mode]
      scene.add(obj)
      renderer.render(scene, camera)
      scene.remove(obj)
    }
    canvas.dataset.pair = String(id)
    canvas.dataset.angle = yaw.toFixed(3) + ' ' + pitch.toFixed(3)
    if (spin) schedule()
  }
  function schedule() {
    if (!request && visible && !document.hidden) request = requestAnimationFrame(draw)
  }
  function scaleBy(f, cx, cy) {
    const before = scale
    scale = clamp(scale * f, 0.65, 4.5)
    if (cx != null && layout) {
      const b = canvas.getBoundingClientRect()
      const { ratio, panelW, panelH, unit } = layout
      const x = ((((cx - b.x) * ratio) % panelW) - panelW * 0.5) / unit
      const y = ((((cy - b.y) * ratio) % panelH) - panelH * 0.5) / unit
      offsetX = clamp(offsetX + x * (1 / scale - 1 / before), -0.65, 0.65)
      offsetY = clamp(offsetY - y * (1 / scale - 1 / before), -0.5, 0.5)
    }
    notify()
  }
  gestures(canvas, {
    zoom: scaleBy,
    reset,
    pan(dx, dy) {
      if (!layout) return
      const k = layout.ratio / (layout.unit * scale)
      offsetX = clamp(offsetX + dx * k, -0.65, 0.65)
      offsetY = clamp(offsetY - dy * k, -0.5, 0.5)
      notify()
    },
    orbit(dx, dy) {
      stop()
      yaw += dx * 0.008
      pitch = clamp(pitch + dy * 0.008, -1.55, 1.55)
      notify()
    },
  })
  new ResizeObserver(() => {
    dirty = true
    schedule()
  }).observe(canvas)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    visible = false
    stop()
    failed()
  })
  document.addEventListener('visibilitychange', () => {
    prior = 0
    schedule()
  })
  return {
    open(next) {
      visible = true
      if (id !== next) {
        for (const old of mesh) old.geometry.dispose()
        id = next
        mesh = records.map((map) => new T.Mesh(study(map.get(id)), materials[mode]))
        dirty = true
        reset()
      } else notify()
    },
    hide() {
      visible = false
      stop()
    },
    action(key) {
      if (key in materials) mode = key
      if (key === 'spin') {
        spin = !spin
        prior = 0
      }
      if (key === 'reset') return reset()
      if (key === 'front' || key === 'back') {
        stop()
        yaw = key === 'back' ? Math.PI : 0
        pitch = 0
      }
      if (key === 'in' || key === 'out') return scaleBy(key === 'in' ? 1.25 : 0.8)
      notify()
    },
  }
}
