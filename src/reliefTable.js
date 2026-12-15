import * as T from 'three'
import { canvasTex } from './render.js'
import { blocks } from './basin.js'
import { channels, channelAt, elevation, inside, perimeter, trails } from './valley.js'

// The miniature and the map both face north. A fivefold vertical exaggeration
// makes the relief legible at the table's physical scale. Clip to its border.
const size = 1100,
  h = 620,
  scale = 0.00519,
  centre = -232
export function reliefTable(parent, api) {
  const surface = new T.PlaneGeometry(size * scale, h * scale, 220, 124)
  surface.rotateX(-Math.PI / 2)
  const pos = surface.getAttribute('position')
  const colors = [],
    color = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / scale,
      z = pos.getZ(i) / scale + centre
    const water =
      channels.some(({ rows }) => {
        const p = channelAt(rows, z)
        return p && p[0] < x && p[1] > x
      }) ||
      (z < -53 && z > -73 && Math.abs(x) < 180)
    const land = inside(x, z),
      a = land ? elevation(x, z) : 0
    const band = Math.floor(a / 3)
    const y = land && !water ? 0.066 + Math.min(0.563, band * 0.038) : 0
    const edge = 1 - Math.max(0, Math.max(Math.abs(x) - 528, Math.abs(z - centre) - 288)) / 22
    pos.setY(i, 0.012 + Math.max(0, edge) * y)
    color.setHex(
      !land
        ? 0x234655
        : water
          ? 0x20cccc
          : band <= 0
            ? 0xe5d7b3
            : [0x8aaf83, 0x5e9375, 0x567769, 0x96885e, 0xc39555, 0xd6b476, 0xf7dab7][
                Math.min(6, Math.floor(band * 0.54))
              ],
    )
    colors.push(color.r, color.g, color.b)
  }
  surface.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  surface.computeVertexNormals()
  const ink = canvasTex(1536, 870, (c, w, d) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, w, d)
    c.scale(w / size, d / h)
    c.translate(size / 2, h / 2 - centre)
    const path = (list, col, width) => {
      c.strokeStyle = col
      c.lineWidth = width
      c.beginPath()
      for (const [x, z] of list) c.lineTo(x, z)
      c.stroke()
    }
    for (let i = -500; i <= 500; i += 50) {
      path(
        [
          [i, -550],
          [i, 90],
        ],
        '#c4d5d9',
        0.68,
      )
      path(
        [
          [-550, i],
          [550, i],
        ],
        '#c4d5d9',
        0.68,
      )
    }
    path([...perimeter, perimeter[0]], '#9e886e', 1.65)
    for (const line of trails) path(line, '#655853', 3.6)
    for (const i of [-115, 0, 115])
      path(
        [
          [i, 76],
          [i, -148],
        ],
        '#7d695b',
        4,
      )
    for (const z of [-97, -7, 60])
      path(
        [
          [-180, z],
          [180, z],
        ],
        '#7d695b',
        4,
      )
    for (const [x, z, name] of [
      [0, -243, '北 部 水 库'],
      [-232, -232, '西　溪'],
      [291, -414, '04   /   EAST'],
      [-396, -414, '01   /   WEST'],
    ]) {
      c.fillStyle = '#233333'
      c.textAlign = 'center'
      c.font = 'bold 17px sans-serif'
      c.fillText(name, x, z)
    }
  })
  const face = new T.MeshStandardMaterial({
    map: ink,
    vertexColors: true,
    metalness: 0.16,
    roughness: 0.59,
    emissiveMap: ink,
    emissive: 0x0a1b1c,
  })
  face.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight+=diffuseColor.rgb*.41;
      #include <opaque_fragment>
    `,
    )
  }
  const base = -4.81
  const mini = new T.Mesh(surface, face)
  mini.position.set(0, base, -119)
  parent.add(mini)
  const place = (x, z, w, h, d, t, y = 0.079) =>
    api.B(x * scale, base + y + h * 0.5, (z - centre) * scale - 119, w * scale, h, d * scale, t)
  for (const [x, z, w, d, , , n] of blocks)
    if (z + d * 0.5 < 75) {
      place(x, z, w, n * 0.042, d, 'ivory')
      place(x, z, w, 0.021, d, 'bronze', 0.079 + n * 0.042)
    }
  place(0, -169, 318, 0.162, 17, 'ivory')
  place(0, -169, 320, 0.041, 19, 'teal', 0.24)
  for (let n = -6; n <= 6; n++) place(n * 22, -171, 4.7, 0.228, 24, 'pearl')
  place(-66, -264, 13, 0.028, 165, 'bronze', 0.158)
  for (let n = 0; n < 2; n++) place(-66, -214 - 80 * n, 9, 0.216, 6, 'ivory')
  for (const [x, z] of [
    [-394, -232],
    [-225, -339],
    [258, -315],
    [252, -178],
    [19, -409],
    [389, -180],
    [-418, -106],
    [0, -119],
  ]) {
    const top = 0.18 + elevation(x, z) * 0.009
    place(x, z, 2.1, top, 2.1, 'bronze')
    place(x, z, 6.8, 0.035, 6.8, x ? 'aqua' : 'beacon', top + 0.079)
  }
}
