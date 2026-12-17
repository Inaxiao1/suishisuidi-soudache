import * as T from 'three'
import { batch, bar, box, cyl, group, mesh, plane, randomSequence } from './render.js'
import { entrance, bayWidth, lanes, deskZ, farEnd, lobby, positions, hallSolids } from './trialLayout.js'
import { rangeFinishes } from './trialSurfaces.js'
import { serviceAisle } from './trialProps.js'

const half = Math.PI / 2
function meshFence(g, s, x, y, z, w, h, a) {
  const wire = plane(g, x, y, z, w, h, s.net, a)
  const uv = wire.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 0.4, (uv.getY(i) * h) / 0.4)
}

function bay(g, s, x, i, light) {
  const z = deskZ,
    w = bayWidth
  const left = x - w / 2
  // Baffled canopy and back-lit information strip.
  const c = group(g, x, 2.85, z)
  box(c, 0, 0.045, 0.05, w, 0.095, 1.87, s.steel, 0.017)
  box(c, 0, -0.002, 0.05, w - 0.14, 0.018, 1.65, s.dark)
  for (let j = 0; j < 15; j++) box(c, 0, -0.027, j * 0.102 - 0.69, w - 0.42, 0.035, 0.043, s.plate)
  box(c, 0, 0.258, 0.938, w - 0.231, 0.39, 0.247, s.black, 0.015)
  plane(c, 0, 0.257, 1.078, w - 0.274, 0.335, s.info).rotation.x = 0.065
  box(c, 0, 0.974, 0.937, w - 0.038, 0.727, 0.884, s.rib, 0.01).rotation.x = 0.38
  box(c, 0, 1.16, 0.424, w - 0.045, 0.523, 1.334, s.base)
  box(c, -w / 2, 0.915, 0.859, 0.265, 1.2, 1.141, s.rib, 0.012).rotation.x = 0.38
  for (const k of [-1, 1]) {
    box(c, k * (w / 2 - 0.193), -0.025, 0.15, 0.08, 0.05, 1.46, s.lip)
    box(c, k * (w / 2 - 0.193), -0.055, 0.15, 0.036, 0.011, 1.43, s.strip)
  }
  light(0xcffdf8, 1.82, x, 2.46, z + 0.12, 3.41)
  // Work surface, tray, inspection terminal and the folded brace below it.
  box(g, x, 1.02, z, w, 0.079, 0.58, s.plate, 0.018)
  box(g, x, 1.064, z, w - 0.11, 0.014, 0.52, s.steel, 0.005)
  box(g, x, 1.081, z - 0.273, w, 0.054, 0.024, s.lip)
  box(g, x, 0.97, z + 0.238, w - 0.25, 0.058, 0.055, s.lip)
  box(g, x, 1.079, z + 0.075, 0.16, 0.009, 0.32, s.rubber)
  box(g, x - 0.625, 1.08, z, 0.56, 0.017, 0.34, s.rubber, 0.007)
  for (let j = 0; j < 3; j++) {
    box(
      g,
      x - 0.81 + 0.009 * j,
      1.11 + j * 0.045,
      z - 0.023,
      0.157,
      0.042,
      0.088,
      s.crate,
      0.004,
    ).rotation.y = 0.15 * j
    box(g, x - 0.81, 1.11 + j * 0.045, z + 0.022, 0.104, 0.017, 0.003, s.ivory)
  }
  for (let j = 0; j < 10; j++)
    cyl(
      g,
      x - 0.629 + 0.128 * Math.sin(8 * j),
      1.095,
      z + 0.097 * Math.cos(6.89 * j),
      0.005,
      0.036,
      s.gold,
      'x',
      6,
    ).rotation.y = j * 2.97
  const screen = group(g, x + 0.58, 1.17, z + 0.053)
  screen.rotation.x = -0.98
  box(screen, 0, 0, 0, 0.52, 0.325, 0.044, s.dark, 0.018)
  plane(screen, 0, 0, 0.023, 0.488, 0.28, s.console)
  box(g, x + 0.58, 1.114, z - 0.035, 0.16, 0.116, 0.123, s.plate)
  box(g, x, 0.094, z - 0.243, w, 0.128, 0.087, s.plate)
  box(g, x, 0.161, z - 0.243, w, 0.009, 0.086, s.lip)
  if (i === 1) plane(g, x - 0.86, 0.008, -2.93, 0.27, 0.415, s.paper, 0, true).rotation.z = -0.41
  // Both faces of each spine have inset sheet metal, fasteners and a sill.
  function divider(u) {
    box(g, u, 1.394, z + 0.054, 0.144, 2.79, 1.866, s.plate, 0.022)
    box(g, u, 1.414, z + 0.994, 0.115, 2.79, 0.031, s.steel, 0.009)
    if (i === 0) plane(g, u - 0.037, 1.452, z + 1.033, 2.07, 0.047, s.stripes).rotation.z = half
    for (let j = 0; j < 6; j++) cyl(g, u, 0.238 + 0.427 * j, z + 1.039, 0.015, 0.017, s.lip, 'z', 8)
    for (const k of [-1, 1]) {
      box(g, u + k * 0.076, 1.89, z, 0.018, 1.59, 1.654, s.steel, 0.007)
      box(g, u + k * 0.091, 1.98, z + 0.025, 0.016, 1.23, 1.4, s.plate, 0.005)
      box(g, u + k * 0.094, 1.065, z + 0.086, 0.037, 0.128, 1.748, s.lip, 0.01)
      box(g, u + k * 0.103, 2.575, z, 0.032, 0.164, 1.658, s.lip)
      box(g, u + k * 0.115, 2.568, z, 0.013, 0.099, 1.534, s.lip)
      box(g, u + k * 0.11, 1.284, z + 0.425, 0.036, 0.229, 0.174, s.black, 0.01)
      for (let j = 0; j < 6; j++)
        box(g, u + k * 0.103, 1.505 + j * 0.04, z + 0.076, 0.013, 0.018, 0.53, s.black)
      for (let j = 0; j < 5; j++)
        cyl(g, u + k * 0.1, 0.44 + j * 0.509, z + 0.797, 0.014, 0.027, s.lip, 'x', 8)
      box(g, u + k * 0.096, 1.815, z + 0.839, 0.031, 0.79, 0.043, s.steel)
      bar(g, [u + k * 0.091, 1.094, z + 0.73], [u + k * 0.091, 1.396, z + 0.84], 0.024, s.lip)
      box(g, u + k * 0.1, 0.723, z + 0.429, 0.036, 0.35, 0.51, s.steel, 0.014)
      if (i === 1) plane(g, u + k * 0.126, 0.699, z + 0.42, 0.255, 0.349, s.paper, k * half)
      for (const a of [-1, 1]) {
        for (let j = 0; j < 3; j++)
          box(g, u + k * 0.109, 2.069 - 0.031 * j, z + a * 0.539, 0.014, 0.009, 0.141, s.lip)
        cyl(g, u + k * 0.133, 1.34, z + 0.42 + a * 0.059, 0.037, 0.046, s.plate, 'x', 16)
        cyl(g, u + k * 0.166, 1.34, z + 0.42 + a * 0.059, 0.027, 0.055, s.rubber, 'x', 16)
      }
      bar(g, [u + k * 0.194, 1.34, z + 0.36], [u + k * 0.194, 1.34, z + 0.48], 0.017, s.rubber)
      plane(g, u + k * 0.113, 1.263, z + 0.03, 0.501, 0.073, s.stripes, k * half)
      box(g, u + k * 0.137, 0.992, z + 0.558, 0.085, 0.119, 0.622, s.plate, 0.011).rotation.x = 0.33
    }
    for (let j = 0; j < 4; j++) box(g, u, 0.6 + 0.496 * j, z + 1.017, 0.1, 0.033, 0.035, s.steel)
    plane(g, u, 0.006, z + 0.2, 0.68, 2.92, s.shade, 0, true)
  }
  divider(left)
  if (i === lanes.length - 1) divider(x + w / 2)
}

function tunnel(g, s, light, rng) {
  const center = 3.24,
    d = -farEnd - 3.2
  box(g, center, -0.13, -3.2 - d / 2, 14, 0.25, d, s.track)
  box(g, center, 3.61, -3.2 - d / 2, 14, 0.27, d, s.deep)
  box(g, center, 1.72, farEnd, 14, 3.6, 0.26, s.deep)
  for (const x of [-3.52, 8.35]) {
    const k = x < 0 ? 1 : -1
    box(g, x, 1.71, -3.2 - d / 2, 0.35, 3.6, d, s.base)
    box(g, x + k * 0.19, 1.12, -3.2 - d / 2, 0.06, 2.25, d, s.deep)
    for (let j = 0; j < 9; j++) {
      const z = -5.55 - 5.76 * j
      box(g, x + k * 0.215, 1.57, z, 0.29, 3.16, 0.38, s.base)
      box(g, x + k * 0.46, 3.15, z, 0.96, 0.57, 5.79, s.rib)
      box(g, x + k * 0.228, 2.45, z, 0.41, 0.69, 0.29, s.wall)
      box(g, x + k * 0.438, 2.49, z, 0.054, 0.51, 0.119, j % 2 ? s.skylight : s.lip)
      cyl(g, x + k * 0.58, 2.67, z, 0.062, 5.81, s.ochre, 'z')
      if (j === 1) light(0xffdeb3, 4.73, x + k * 0.77, 2.28, z, 3.98)
    }
  }
  for (let j = 0; j < 14; j++) {
    const z = -5.8 - j * 3.8
    box(g, 3, 3.33, z, 10.6, 0.35, 0.63, s.base)
    box(g, 3, 3.144, z, 10.6, 0.033, 0.42, s.deep)
    for (let k = 0; k < 6; k++) box(g, 3, 3.114, z + k * 0.062 - 0.146, 10.6, 0.02, 0.017, s.black)
  }
  for (const x of lanes) {
    box(g, x, 0.009, -3.99 - d / 2, 0.094, 0.018, d, s.rubber)
    for (const k of [-1, 1]) box(g, x + k * 0.05, 0.019, -3.99 - d / 2, 0.012, 0.025, d, s.lip)
  }
  for (let j = 0; j < 10; j++) {
    const z = -4.91 - j * 5.34
    box(g, 3, 0.001, z, 10.61, 0.018, 0.015, s.plate)
  }
  // Left service cage, tightly woven mesh with a painted steel perimeter.
  for (let i = 0; i < 2; i++) {
    const z = -5.7 - i * 3.66
    meshFence(g, s, -1.12, 1.39, z, 3.64, 2.68, half)
    for (const y of [0.13, 2.71]) box(g, -1.12, y, z, 0.09, 0.106, 3.7, s.ochre)
    box(g, -1.12, 1.42, z - 1.82, 0.088, 2.88, 0.089, s.ochre)
  }
  for (const y of [0.242, 2.613]) cyl(g, -1.117, y, -7.527, 0.032, 7.313, s.ochre, 'z')
  box(g, -0.993, 3.233, -8.524, 1.84, 0.865, 8.675, s.base)
  box(g, -1.91, 0.47, -5.38, 1.38, 0.92, 1.13, s.wood)
  box(g, -1.783, 0.47, -7.061, 1.112, 0.921, 1.91, s.wood)
  box(g, -1.823, 1.223, -7.226, 0.958, 0.569, 1.411, s.crate, 0.042)
  // The conduit turns behind the first return column.
  for (let j = 0; j < 4; j++) {
    const z = -10.34 - j * 0.318,
      y = 2.173 - j * 0.25,
      r = j < 2 ? 0.117 : 0.054,
      m = j < 2 ? s.ochre : s.lip
    cyl(g, 7.984, y * 0.5 - 0.09, z, r, y - 0.18, m, 'y')
    const bend = new T.TorusGeometry(0.18, r, 8, 10, Math.PI / 2)
    mesh(g, bend, m, 7.984, y - 0.18, z - 0.18).rotation.y = -half
    cyl(g, 7.984, y, z - 1.69, r, 3.035, m, 'z')
    for (const h of [0.4, 1.26]) cyl(g, 7.984, h, z, r + 0.016, 0.068, s.plate)
  }
  for (let j = 0; j < 2; j++) {
    box(g, 7.881, 1.72, -12.14 - j * 0.53, 0.009, 0.044, 2.031, s.lip)
    cyl(g, 7.91, 1.21, -12.14 - j * 0.53, 0.043, 1.061, s.lip)
  }
  box(g, -1.57, 1.134, -5.32, 0.63, 0.38, 0.95, s.crate, 0.03)
  function pile(x, z, layers) {
    plane(g, x, 0.033, z, 2.35, 1.66, s.shade, 0, true)
    for (let k = 0; k < layers; k++)
      for (let i = 0; i < 3 - (k % 2); i++) {
        const bag = group(g, x + (i - 1 + (k % 2) * 0.5) * 0.572, k * 0.174 + 0.102, z + rng() * 0.13)
        bag.rotation.set(rng() * 0.15 - 0.07, rng() * 0.28 - 0.14, rng() * 0.145 - 0.075)
        const o = box(bag, 0, 0, 0, 0.657, 0.234, 0.49, s.burlap, 0.113)
        const p = o.geometry.attributes.position
        for (let j = 0; j < p.count; j++) {
          const u = p.getX(j),
            v = p.getZ(j)
          p.setY(j, p.getY(j) + 0.018 * Math.sin(17 * u + 13 * v) + 0.011 * Math.cos(v * 32))
        }
        box(bag, 0, 0.009, 0, 0.657, 0.025, 0.495, s.burlap, 0.01)
      }
  }
  for (const args of [
    [-1.34, -13.6, 5],
    [6.93, -12.15, 2],
    [3.87, -20, 3],
    [-1.15, -23, 2],
    [6.9, -28, 4],
    [4.53, -39, 3],
  ])
    pile(...args)
}

export function createTrialHall(render) {
  const { scene, sun, ambient } = render
  scene.environmentIntensity = 0.085
  scene.fog = new T.FogExp2(0x151419, 0.028)
  sun.castShadow = false
  sun.visible = false
  ambient.color.setHex(0xf4f5f3)
  ambient.groundColor.setHex(0xaeaa9e)
  const g = group(scene)
  g.name = 'Workshop · Hall A'
  const s = rangeFinishes(),
    rng = randomSequence(7117)
  function light(color, power, x, y, z, limit) {
    const lamp = new T.PointLight(color, power, limit, 1.72)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  const key = new T.DirectionalLight(0xfff5e2, 0.66)
  key.position.set(-2, 6, 2)
  scene.add(key)
  const { left, right, back, height } = lobby
  const w = right - left,
    center = (left + right) * 0.5
  box(g, center, -0.16, -0.525, w, 0.32, back * 2 + 1.05, s.floor)
  box(g, center, height + 0.13, 0, w, 0.26, 9.7, s.rib)
  for (const [x, z] of positions) plane(g, x, 0.039, z, 1.31, 0.98, s.shade, 0, true)
  for (let i = 0; i < 4; i++) {
    const x = -2.49 + i * 3.02
    box(g, x, height - 0.136, 0, 0.24, 0.497, 7.29, s.rib, 0.014)
    for (let j = 0; j < 4; j++) {
      const z = -1.953 + 1.299 * j
      box(g, x + 1.51, height - 0.065, z, 2.97, 0.08, 1.28, s.plate)
      for (const k of [-1, 1])
        box(g, x + 1.51 + k * 0.732, height - 0.111, z, 1.422, 0.019, 1.203, s.skylight)
    }
    light(0xe2ebff, 12.35, x + 1.51, 3.31, 0.056, 6.4)
  }
  light(0xe6eeff, 7.26, 6.67, 3.34, -0.64, 4.22)
  light(0xdceeff, 2.13, -1.97, 2.36, -2.37, 3.75)
  light(0xffeed3, 1.4, 0.18, 2.59, -13.34, 3.61)
  light(0xffefdc, 1.89, -0.71, 1.738, -6.146, 3.339)
  for (let i = 0; i < lanes.length; i++) bay(g, s, lanes[i], i, light)
  tunnel(g, s, light, rng)
  serviceAisle(g, s, light, meshFence, rng)
  g.traverse((o) => {
    o.castShadow = false
  })
  batch(g)
  return {
    preview: true,
    entrance,
    solids: hallSolids(),
    cases: [],
    signals: [],
    dust: group(scene),
    terrain: { update() {} },
  }
}
