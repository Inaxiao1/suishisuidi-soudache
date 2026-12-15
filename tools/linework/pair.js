import * as T from 'three'
import * as before from 'previous-art/modelArt.js'
import * as after from '../../src/modelArt.js'
import { installGallery as readBefore } from 'previous-art/galleryArchive.js'
import { installGallery as readAfter } from '../../src/galleryArchive.js'
import { library } from '../../src/armory.js'
import { studioLight } from '../../src/catalogLighting.js'
import { exhibitionLights } from '../catalog/source.js'

// Draw both editions with one camera. The shader program cache must not
// merge different editions of the finish even on the same pigment.
const decode = (text) => {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text).buffer
  const raw = atob(text),
    view = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i)
  return view.buffer
}
export function pairs(canvas, archives) {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  if (!context) throw Error('此浏览器无法打开 WebGL 2')
  const books = [readBefore, readAfter].map((install, i) => install(decode(archives[i])))
  const engine = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  engine.autoClear = false
  engine.toneMapping = T.ACESFilmicToneMapping
  engine.toneMappingExposure = 1.03
  engine.shadowMap.enabled = true
  engine.shadowMap.type = T.PCFShadowMap
  engine.setClearColor(0, 0)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  camera.position.z = 3.5
  const scene = new T.Scene(),
    pivot = new T.Group()
  exhibitionLights(scene, studioLight)
  // Face-on views need a grazing fill as the orthographic camera never
  // changes its reflection vector across a large planar island.
  const fill = new T.DirectionalLight(0xfff3e6, 1.07)
  fill.position.set(0.28, 0.32, 1.65)
  scene.add(fill)
  scene.add(pivot)
  const paint = {
    skin: null,
    clay: new T.MeshStandardMaterial({
      color: 0x8a9297,
      roughness: 0.77,
      metalness: 0.04,
      side: T.DoubleSide,
    }),
    ink: new T.MeshBasicMaterial({ color: 0xdce7ec, toneMapped: false, side: T.DoubleSide }),
  }
  const mask = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: false })
  const targets = [0, 1].map(
    () => new T.WebGLRenderTarget(2, 2, { samples: 4, minFilter: T.LinearFilter, magFilter: T.LinearFilter }),
  )
  const combine = new T.Scene(),
    plane = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  plane.position.z = 1
  combine.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        premultipliedAlpha: true,
        uniforms: { early: { value: targets[0].texture }, late: { value: targets[1].texture } },
        vertexShader: `varying vec2 st;
    void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `varying vec2 st;
    uniform sampler2D early,late;
    void main(){
      float a=texture2D(early,st).r,b=texture2D(late,st).r,same=min(a,b);
      vec3 color=same*vec3(.845,.877,.885)+(a-same)*vec3(.995,.566,.294)+(b-same)*vec3(.31,.92,.94);
      gl_FragColor=vec4(color,max(a,b));
    }`,
      }),
    ),
  )
  let id = -1,
    items = [],
    top = 0,
    bottom = 0
  function choose(key) {
    if (key === id) return
    for (const { model, api } of items) api.releaseModel(model.root)
    top = bottom = 0
    items = [before, after].map((api, i) => {
      const model = api.centerModel(api.exhibition(library[key]))
      model.paint(null)
      if (!model.root.getObjectByName('GalleryProp-' + key)) throw Error('没有读到展台模型')
      const used = new Set()
      model.root.traverse((o) => {
        if (!o.isMesh || used.has(o.material)) return
        used.add(o.material)
        const token = o.material.customProgramCacheKey()
        o.material.customProgramCacheKey = () => i + '/' + token
      })
      const { h, mark } = books[i].get(key)
      const centre = (0.5 - mark[0]) * h
      top = Math.max(top, centre + (model.extent.y * 0.5) / model.extent.z)
      bottom = Math.min(bottom, centre - (model.extent.y * 0.5) / model.extent.z)
      model.root.scale.setScalar(1 / model.extent.z)
      model.root.position.divideScalar(model.extent.z)
      return { api, model, centre }
    })
    // Register both versions to a single painted baseline. A smaller mesh
    // never expands to fill its own frame, even when moving between modes.
    for (const item of items) item.model.root.position.y += item.centre - (top + bottom) * 0.5
    id = key
  }
  function draw(state) {
    choose(state.item.id)
    const { pitch, yaw, layout, vertical, zoom, dx, dy } = state
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w <= 0 || h <= 0) return
    const density = Math.min(2.4, Math.max(1.55, devicePixelRatio), Math.sqrt(4700000 / (w * h)))
    const width = 2 * Math.ceil(w * density * 0.5),
      height = 2 * Math.ceil(h * density * 0.5)
    if (width !== canvas.width || height !== canvas.height) engine.setSize(width, height, false)
    const both = layout === 'pair',
      overlap = layout === 'layer'
    const x = both && !vertical ? width * 0.5 : width,
      y = both && vertical ? height * 0.5 : height
    const aspect = x / y,
      fit = Math.max((top - bottom) * 1.21, 1.116 / aspect)
    const r = (fit * 0.5) / zoom
    camera.left = -r * aspect
    camera.right = r * aspect
    camera.top = r
    camera.bottom = -r
    camera.updateProjectionMatrix()
    // Rotate the long axis last. The two ends cannot swing outside the
    // upper/lower viewport during the automatic turn.
    const tilt = both ? pitch * 0.19 : pitch * 0.72
    pivot.rotation.set(tilt * Math.cos(pitch), yaw + Math.PI / 2, pitch - tilt * Math.cos(pitch), 'XYZ')
    pivot.position.set((((dx * width) / w) * 2 * r * aspect) / x, (((-dy * height) / h) * 2 * r) / y, 0)
    engine.setScissorTest(false)
    engine.setViewport(0, 0, width, height)
    engine.clear()
    scene.overrideMaterial = overlap ? mask : paint[state.paint]
    engine.shadowMap.enabled = !overlap && state.paint !== 'ink'
    for (const [i, { model }] of items.entries()) {
      if (!i && layout === 'single') continue
      if (overlap) {
        targets[i].setSize(width, height)
        engine.setRenderTarget(targets[i])
        engine.clear()
      } else {
        const vx = both && !vertical ? x * i : 0,
          vy = both && vertical ? y * (1 - i) : 0
        engine.setViewport(vx, vy, x, y)
        engine.setScissor(vx, vy, x, y)
        engine.setScissorTest(both)
      }
      pivot.add(model.root)
      engine.render(scene, camera)
      model.root.removeFromParent()
    }
    engine.setScissorTest(false)
    if (overlap) {
      engine.setRenderTarget(null)
      engine.setViewport(0, 0, width, height)
      engine.render(combine, plane)
    } else {
      for (const target of targets) if (target.width > 2) target.setSize(2, 2)
    }
    canvas.dataset.item = id
  }
  return { draw }
}
