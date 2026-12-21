import { slotSkin } from './content/weaponSkins.js'
import { itemForDesign } from './kitCatalog.js'
import * as T from 'three'
import { finishes, finishRig } from './finish.js'
import { createVX, addStudioOverlays } from './vx.js'
import { mountGallery } from './galleryArt.js'
import { collectibleArt } from './collectibleArt.js'

let shared
// Each instance receives distinct shader uniforms, while textures are common
// to all views. Three clones preserve the underlying maps by reference.
export function artMaterials() {
  if (!shared) {
    shared = finishes()
    for (const [name, foil] of Object.entries({
      slate: 1,
      sand: 2,
      tan: 1.3,
      oxide: 3,
      bronze: 2.2,
      dark: 3.2,
    }))
      shared[name].userData.foil = foil
  }
  return shared
}
export function releaseModel(root) {
  const surfaces = new Set(),
    materials = new Set()
  root.traverse((o) => {
    if (o.isMesh) {
      surfaces.add(o.geometry)
      materials.add(o.material)
    }
  })
  root.removeFromParent()
  for (const geo of surfaces) geo.dispose()
  for (const m of materials) m.dispose()
}
export function exhibition(style, near = false, gear, posed = false) {
  const root = new T.Group()
  const m = artMaterials()
  const art = posed ? null : mountGallery(root, m, style, gear)
  if (art) addStudioOverlays(root, m, style, gear, art.frame)
  else if (style.slot === 'primary') {
    const { dot } = createVX(root, m, style, gear)
    dot.visible = false
  } else collectibleArt(root, m, style)
  const prism = { value: 0 }
  const setLivery = finishRig(root, prism, near)
  const weapon = style.slot === 'primary' ? itemForDesign(style)?.id : null
  const paint = (look, time = 0, allowPrism = true, slot = 'weapon') => {
    const skin = weapon && slotSkin(look, weapon, slot)
    prism.value = Number(!skin && allowPrism && look?.finish === 'prism')
    setLivery(skin ? null : look?.livery, skin, time)
    return skin
  }
  return { root, prism, setLivery, paint, style }
}
export function centerModel(model) {
  const bounds = new T.Box3().setFromObject(model.root)
  model.extent = bounds.getSize(new T.Vector3())
  model.root.position.sub(bounds.getCenter(new T.Vector3()))
  return model
}

// One shaded pass per requested silhouette. The canvas displays flipped
// pixels as WebGL's readback starts at the lower left.
export function thumbnails(render, w = 420, h = 160, portrait = false, light) {
  const { renderer } = render,
    cache = new Map()
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  camera.position.z = 2
  const anchor = new T.Group()
  if (!portrait) anchor.rotation.set(-0.089, -Math.PI / 2 + 0.068, 0, 'ZXY')
  const key = new T.DirectionalLight(0xfff6e6, 2.22)
  key.position.set(-0.1, 1, 1.2)
  if (portrait) {
    key.position.set(-0.78, 1.08, 0.82)
    key.intensity = 3.32
  }
  const edge = new T.DirectionalLight(0xb1eaff, 1.45)
  edge.position.set(0.7, 0.65, -1)
  scene.environment = light || render.scene.environment
  scene.environmentIntensity = light ? 0.64 : 0.54
  scene.add(anchor, key, edge, new T.HemisphereLight(0xf0fcff, 0xaeb8bb, 0.7))
  const target = new T.WebGLRenderTarget(w, h, { colorSpace: T.SRGBColorSpace, samples: light ? 4 : 0 })
  return (canvas, id, construct) => {
    if (!cache.has(id)) {
      const model = construct(),
        size = model.extent
      const half = Math.max((portrait ? size.x : size.z) * 0.52, ((size.y * w) / h) * 0.549)
      Object.assign(camera, { left: -half, right: half, top: (half * h) / w, bottom: (-half * h) / w })
      camera.updateProjectionMatrix()
      // Pixel readback starts at the bottom row. Keep curved collectibles
      // facing the same way as the full-sized workbench view.
      if (!portrait) anchor.rotation.z = model.style?.slot === 'melee' ? Math.PI : 0
      anchor.add(model.root.clone())
      const prev = renderer.getRenderTarget(),
        alpha = renderer.getClearAlpha()
      const data = new Uint8Array(w * h * 4)
      try {
        renderer.setRenderTarget(target)
        renderer.setClearAlpha(0)
        renderer.clear()
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(target, 0, 0, w, h, data)
      } finally {
        renderer.setRenderTarget(prev)
        renderer.setClearAlpha(alpha)
        anchor.clear()
      }
      if (cache.size >= 48) cache.delete(cache.keys().next().value)
      cache.set(id, new ImageData(new Uint8ClampedArray(data.buffer), w, h))
    }
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').putImageData(cache.get(id), 0, 0)
    canvas.dataset.ready = 'true'
  }
}
