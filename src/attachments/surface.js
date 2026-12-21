// Shared prop-space drawing tools. +Y is up, -Z faces the front of the
// gallery. Keep the artwork independent of inventory and action rules.
import * as T from 'three'
import { box, cyl, group, mesh, project } from '../render.js'

const cache = new WeakMap()
export function finishes(m) {
  if (cache.has(m)) return cache.get(m)
  function coat(base, color, metalness, roughness) {
    const mat = base.clone()
    mat.color.setHex(color)
    mat.metalness = metalness
    mat.roughness = roughness
    mat.roughnessMap = null
    mat.bumpScale = metalness < 0.3 ? 0.000095 : 0.000048
    mat.userData.tile = metalness < 0.3 ? 0.16 : 0.125
    mat.userData.machined = true
    delete mat.userData.foil
    return mat
  }
  const glass = (color) => {
    const g = new T.MeshStandardMaterial({
      color,
      metalness: 0.59,
      roughness: 0.16,
      side: T.DoubleSide,
      envMapIntensity: 0.88,
    })
    g.userData.optical = true
    return g
  }
  const shades = Object.assign(Object.create(m), {
    liner: new T.MeshBasicMaterial({ color: 0x111318, side: T.DoubleSide }),
    shell: coat(m.dark, 0x303031, 0.42, 0.55),
    rail: coat(m.slate, 0x2c2c2d, 0.55, 0.51),
    lip: coat(m.steel, 0x505051, 0.57, 0.43),
    padSkin: coat(m.black, 0x2d2c2b, 0.05, 0.87),
    polymer: coat(m.black, 0x393837, 0.12, 0.77),
    green: coat(m.rubber, 0x535442, 0.12, 0.91),
    safety: coat(m.black, 0x943932, 0.19, 0.62),
    amber: glass(0x925332),
    blue: glass(0x131b22),
  })
  cache.set(m, shades)
  return shades
}

// One atlas per session for compact monochrome witness marks. No type
// textures are created during a weapon switch or inventory repaint.
const codes = ['1×', '3×', '2–4×', '8×', 'HOLO', '▲', '35', '40', '50', 'R', 'L', '+', '−', '1', '2', '3']
let ink
function marking() {
  if (typeof document === 'undefined') return
  if (!ink) {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 256
    const ctx = c.getContext('2d')
    if (!ctx?.beginPath) return
    ctx.fillStyle = '#93928a'
    ctx.font = 'bold 37px Arial, sans-serif'
    ctx.textBaseline = 'middle'
    for (const [index, code] of codes.entries()) {
      const x = (index % 4) * 256,
        y = (index >> 2) * 64
      ctx.fillText(code, x + 76, y + 34)
      ctx.beginPath()
      for (const [u, v] of [
        [13, 16],
        [52, 16],
        [59, 24],
        [25, 24],
        [25, 31],
        [51, 31],
        [44, 40],
        [25, 40],
        [25, 49],
        [13, 49],
      ])
        ctx.lineTo(x + u, y + v)
      ctx.fill()
      for (let n = 0; n < 11; n++) ctx.fillRect(x + 185 + 5 * n, y + 21, (n % 3) + 1, 22)
    }
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    ink = new T.MeshStandardMaterial({ map, roughness: 0.74, metalness: 0.13, alphaTest: 0.41 })
  }
  return ink
}
export function tools(root, m) {
  const B = (...args) => box(root, ...args)
  const C = (...args) => cyl(root, ...args)
  const G = (x, y, z) => tools(group(root, x, y, z), m)
  const stamp = (s, x, y, z, w, code) => {
    const i = codes.indexOf(code)
    if (i < 0 || !marking()) return
    const geo = new T.PlaneGeometry(w, w / 4),
      uv = geo.attributes.uv
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, ((i % 4) + uv.getX(j)) / 4, (3 - (i >> 2) + uv.getY(j)) / 4)
    mesh(root, geo, ink, s * x, y, z).rotation.y = (s * Math.PI) / 2
  }
  // XY and ZY extrusions with bevels, including actual openings.
  function plate(offset, depth, outline, mat, bevel = 0.65, holes = [], front = false) {
    const points = (loop) => loop.map(([a, b]) => new T.Vector2(front ? a : -a, b))
    const shape = new T.Shape(points(outline))
    shape.holes = holes.map((loop) => new T.Path(points(loop)))
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: !!bevel,
      bevelSegments: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: 8,
    })
    if (!front) geo.rotateY(Math.PI / 2)
    if (holes.length && !front) {
      // The extrusion runs from 0 to depth before centring. Shade its
      // walls by face orientation so both visible sides get the same light.
      const g = geo.attributes,
        colors = []
      for (let i = 0; i < g.position.count; i++) {
        const v = 0.34 + 0.66 * Math.abs(g.normal.getX(i))
        colors.push(v, v, v)
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      mat = mat.clone()
      mat.vertexColors = true
      mat.roughness = 0.79
      mat.metalness = 0.15
    }
    return mesh(root, geo, mat, front ? 0 : offset - depth / 2, 0, front ? offset - depth / 2 : 0)
  }
  function turned(profile, mat, n = 40, x = 0, y = 0) {
    const geo = new T.LatheGeometry(
      profile.map(([z, r]) => new T.Vector2(r, z)),
      n,
    )
    geo.rotateX(Math.PI / 2)
    return mesh(root, geo, mat, x, y, 0)
  }
  function sleeve(z, r, len, mat, hole = 0, edge = 0.7, n = 40, x = 0, y = 0) {
    const a = z - len / 2,
      b = z + len / 2,
      e = Math.min(edge, len * 0.34, (r - hole) * 0.43)
    return turned(
      [
        [a + e, hole],
        [a, hole + e],
        [a, r - e],
        [a + e, r],
        [b - e, r],
        [b, r - e],
        [b, hole + e],
        [b - e, hole],
        [a + e, hole],
      ],
      mat,
      n,
      x,
      y,
    )
  }
  function bolt(s, x, y, z, r = 3) {
    C(s * x, y, z, r, 0.85, m.inner, 'x', 14)
    C(s * (x + 0.52), y, z, r * 0.77, 0.8, m.lip, 'x', 14)
    C(s * (x + 1), y, z, r * 0.44, 0.3, m.inner, 'x', 6)
  }
  function flutes(z, r, len, n, mat, width = 2.8) {
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n
      B(Math.sin(a) * r, Math.cos(a) * r, z, width, 1.5, len, mat).rotation.z = -a
    }
  }
  return { root, m, B, C, G, stamp, plate, turned, sleeve, bolt, flutes }
}

export function surfaceUV(root) {
  root.traverse((o) => {
    if (o.material?.userData.optical) {
      const geo = o.geometry
      geo.computeBoundingBox()
      const { min, max } = geo.boundingBox
      const { uv, position } = geo.attributes
      for (let i = 0; i < uv.count; i++)
        uv.setXY(
          i,
          (position.getX(i) - min.x) / (max.x - min.x),
          (position.getY(i) - min.y) / (max.y - min.y),
        )
      return
    }
    const tile = o.material?.userData.tile
    if (!tile) return
    const { x, y, z } = o.position
    project(o.geometry, tile * 1000, x, y, z)
  })
}
