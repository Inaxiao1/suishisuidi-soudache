import { displayScale } from './grasp.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { cuffFabric } from './gloveFabric.js'
import {
  V,
  PI,
  group,
  mesh,
  box,
  cyl,
  label,
  mat,
  bar,
  batch,
  pbr,
  project,
  canvasTex,
  randomSequence,
} from './render.js'
import { exhibition } from './modelArt.js'
import { library } from './armory.js'
import { outfitSwitcher } from './couture.js'
import { patrolOutfit } from './guardOutfit.js'

function oval(parent, x, y, z, w, h, d, material) {
  const o = mesh(parent, new T.SphereGeometry(1, 24, 16), material, x, y, z)
  o.scale.set(w, h, d)
  return o
}
function line(parent, points, r, m, n = 8) {
  const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
  return mesh(parent, new T.TubeGeometry(path, points.length * 4, r, n), m)
}
// Bias the panels toward the centre, taper the sides and pinch the seams.
// Modelling the folds into the silhouette keeps a grazing view of the bag readable.
function stuffed(g, x, y, z, w, h, d, r, fabric, k = 1) {
  const geo = new RoundedBoxGeometry(w, h, d, 10, r)
  const p = geo.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      py = p.getY(i),
      pz = p.getZ(i)
    const u = px / (w * 0.5),
      v = py / (h * 0.5),
      n = pz / (d * 0.5)
    const edgeX = 1 - Math.abs(u),
      edgeY = 1 - Math.abs(v)
    const seam = edgeX < edgeY ? edgeX : edgeY
    const folds =
      (Math.sin(24 * v + 5 * u) + 0.38 * Math.sin(63 * v + u * 24)) * Math.exp(-edgeX * 8) +
      (0.8 * Math.sin(24 * u + 4 * v) + 0.42 * Math.sin(47 * u + 8 * v)) * Math.exp(-edgeY * 8)
    const billow = Math.max(0, (1 - u * u) * (1 - v * v))
    const dent = Math.exp(-((seam - 0.12) ** 2) * 250)
    p.setXYZ(
      i,
      px * (1 - 0.048 * v + 0.035 * Math.cos(v * 5.5)) + 0.002 * k * Math.cos(v * 17 + 2 * u),
      py * (0.996 + 0.018 * Math.cos(4.4 * u)),
      pz + n * k * (0.012 * billow - 0.0016 * dent + 0.002 * folds),
    )
  }
  geo.computeVertexNormals()
  project(geo, fabric.userData.tile || 0.21)
  return mesh(g, geo, fabric, x, y, z)
}
function stitch(g, points, width, thread, spacing = 0.005) {
  const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
  const count = Math.round(path.getLength() / spacing)
  for (let i = 0; i < count; i++)
    bar(
      g,
      path.getPointAt(i / count).toArray(),
      path.getPointAt((i + 0.59) / count).toArray(),
      width,
      thread,
      4,
    )
}
function zipper(g, path, m, r = 0.0028) {
  const rail = new T.CatmullRomCurve3(path.map((p) => new V(...p)))
  const count = Math.floor(rail.getLength() / 0.004)
  line(g, path, r * 1.45, m.edge, 10)
  for (let i = 0; i < count; i++) {
    const v = rail.getPointAt(i / count)
    const tooth = box(g, v.x, v.y, v.z - r * 1.31, 0.0045, 0.00195, 0.002, m.zip)
    tooth.rotation.z = -Math.atan2(rail.getTangentAt(i / count).x, rail.getTangentAt(i / count).y)
  }
}
function weave() {
  const rand = randomSequence(271)
  const tex = canvasTex(768, 768, (c, w, h) => {
    const noise = c.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const l =
          185 + rand() * 44 + (x % 4 === 0 || y % 4 === 0 ? -34 : 0) + (((x >> 2) + (y >> 2)) % 2 ? 17 : -6)
        noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = l
        noise.data[i + 3] = 255
      }
    c.putImageData(noise, 0, 0)
    for (let i = 0; i < 1900; i++) {
      c.fillStyle = rand() > 0.5 ? '#0c101512' : '#fafafa1a'
      c.fillRect(rand() * w, rand() * h, 0.4 + rand() * 2, rand() * 35)
    }
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
export function textiles() {
  const fibers = weave()
  const canvas = (color, size = 0.27) => {
    const fabric = pbr('fabric_leather_02', color, size, 0.53, 0.04, 0.74)
    fabric.map = fibers
    fabric.color.multiplyScalar(1.09)
    return fabric
  }
  return {
    thread: mat(0x8b8873, 0.1, 0.87),
    zip: mat(0x666a63, 0.65, 0.57),
    web: canvas(0x3c443f),
    bag: canvas(0x59605d, 0.29),
    vest: canvas(0x383b3b),
    edge: canvas(0x24292b),
    glove: canvas(0x181b1f, 0.19),
    palm: cuffFabric(),
    knuckle: mat(0x222321, 0.15, 0.65),
    stripe: canvas(0xc19058),
    buckle: mat(0x262a29, 0.24, 0.54),
    steel: mat(0x88897d, 0.7, 0.46),
    sand: canvas(0xb49b74),
    red: canvas(0xaa483a),
    metal: mat(0x363b39, 0.68, 0.42),
    led: new T.MeshStandardMaterial({ emissive: 0x3de6c7, emissiveIntensity: 1.6 }),
  }
}
export function headgear(g, m, female, index) {
  const { buckle, edge, sand, metal, steel } = m
  const cover = index === 0 ? m.cover : index === 1 ? m.web : buckle
  for (const s of [-1, 1]) {
    const cup = group(g, 0.079 * s, 1.527, -0.006)
    cup.rotation.set(-0.09, 0.058 * s, 0.088 * s)
    oval(cup, -0.001 * s, 0, 0, 0.024, 0.05, 0.042, edge)
    box(cup, 0.016 * s, 0, 0, 0.031, 0.092, 0.073, buckle, 0.015)
    box(cup, 0.027 * s, 0.001, 0, 0.026, 0.08, 0.064, cover, 0.012)
    cyl(cup, 0.04 * s, 0.006, 0, 0.022, 0.007, buckle, 'x', 28)
    cyl(cup, 0.043 * s, 0.006, 0, 0.018, 0.006, cover, 'x', 28)
    for (let i = -2; i < 3; i++)
      box(cup, 0.046 * s, 0.006 + i * 0.004, 0, 0.002, 0.0017, 0.019, buckle, 0.0006)
    for (let k of [-1, 1]) {
      line(
        cup,
        [
          [0.033 * s, 0.013, 0.034 * k],
          [0.04 * s, 0.047, 0.03 * k],
          [0.035 * s, 0.071, 0.008 * k],
          [0.031 * s, 0.073, 0.004 * k],
        ],
        0.002,
        metal,
      )
      cyl(cup, 0.034 * s, 0.011, 0.032 * k, 0.005, 0.005, steel, 'z')
    }
    box(cup, 0.03 * s, 0.069, 0, 0.013, 0.019, 0.03, buckle, 0.004)
    box(g, s * 0.092, 1.613, -0.06, 0.018, 0.022, 0.084, cover, 0.004).rotation.y = s * 0.31
    for (let k = 0; k < 4; k++)
      box(g, s * (0.097 + k * 0.003), 1.616, -0.087 + k * 0.011, 0.006, 0.009, 0.006, metal, 0.001)
  }
  line(
    g,
    [
      [-0.105, 1.515, 0.025],
      [-0.101, 1.487, 0.065],
      [-0.078, 1.476, 0.095],
      [-0.055, 1.48, 0.116],
    ],
    0.0024,
    buckle,
  )
  oval(g, -0.051, 1.48, 0.115, 0.014, 0.007, 0.007, edge).rotation.y = -0.25
  box(g, 0, 1.631, 0.117, 0.041, 0.047, 0.023, cover, 0.004)
  box(g, 0, 1.633, 0.129, 0.029, 0.03, 0.005, metal, 0.003)
  box(g, 0, 1.634, 0.132, 0.022, 0.016, 0.004, buckle, 0.002)
  for (const k of [-1, 1]) cyl(g, 0.015 * k, 1.616, 0.13, 0.0021, 0.003, steel, 'z')
  box(g, 0, 1.603, -0.131, 0.083, 0.044, 0.031, edge, 0.008)
  box(g, 0, 1.601, -0.148, 0.061, 0.024, 0.009, cover, 0.004)
  if (index === 2) {
    oval(g, 0, 1.515, 0.07, 0.088, 0.076, 0.054, edge)
    box(g, 0, 1.55, 0.102, 0.155, 0.056, 0.042, buckle, 0.018)
    for (let k of [-1, 1]) {
      const glass = mat(0x192b31, 0.48, 0.16, { envMapIntensity: 2 })
      const part = group(g, 0.041 * k, 1.55, 0.114)
      part.rotation.y = k * 0.33
      box(part, 0, 0, 0, 0.072, 0.049, 0.025, glass, 0.011)
    }
    for (let i = -2; i <= 2; i++)
      box(g, 0, 1.492 + i * 0.007, 0.125, 0.057 - i * i * 0.004, 0.0028, 0.004, metal)
  }
  if (!female) {
    g.position.set(0, 0.007, 0.036)
    g.scale.set(1.09, 1.06, 1.06)
  }
}
export function rucksack(g, m, main) {
  const { web, edge, bag, buckle, steel, zip, thread } = m
  stuffed(g, 0, 0.002, 0, 0.294, 0.427, 0.14, 0.046, bag)
  stuffed(g, 0, -0.013, -0.053, 0.291, 0.359, 0.078, 0.031, edge)
  stuffed(g, 0, -0.018, -0.074, 0.278, 0.353, 0.068, 0.028, web)
  stuffed(g, 0, 0.077, -0.111, 0.249, 0.144, 0.058, 0.021, bag, 0.46)
  stuffed(g, 0, -0.091, -0.116, 0.244, 0.144, 0.059, 0.024, bag, 0.47)
  const rim = [
    [-0.126, -0.145, -0.071],
    [-0.139, 0.095, -0.071],
    [-0.108, 0.177, -0.057],
    [-0.004, 0.19, -0.063],
    [0.098, 0.175, -0.059],
    [0.134, 0.098, -0.072],
    [0.126, -0.151, -0.074],
  ]
  line(g, rim, 0.0041, edge)
  if (main) {
    zipper(
      g,
      [
        [-0.115, 0.024, -0.133],
        [-0.118, 0.125, -0.128],
        [-0.092, 0.145, -0.124],
        [0.01, 0.15, -0.121],
        [0.092, 0.145, -0.124],
        [0.117, 0.118, -0.125],
        [0.115, 0.026, -0.132],
      ],
      m,
    )
    zipper(
      g,
      [
        [-0.114, -0.135, -0.131],
        [-0.113, -0.056, -0.143],
        [-0.099, -0.032, -0.139],
        [-0.071, -0.022, -0.133],
        [0.091, -0.024, -0.134],
        [0.112, -0.047, -0.139],
        [0.115, -0.142, -0.131],
      ],
      m,
    )
    stitch(g, rim, 0.00072, thread)
  }
  // ID patch stitched onto the upper pocket.
  box(g, 0, 0.079, -0.146, 0.172, 0.074, 0.008, edge, 0.003)
  label(g, 0, 0.082, -0.151, 0.143, 0.033, 'S   · 1 7', '#dddfcd', null, PI)
  if (main)
    for (let k of [-1, 1])
      stitch(
        g,
        [
          [-0.08, 0.079 + 0.032 * k, -0.151],
          [0.08, 0.079 + 0.032 * k, -0.151],
        ],
        0.00061,
        thread,
      )
  for (let j = 0; j < 3; j++) {
    const y = -0.131 + j * 0.036
    box(g, 0, y, -0.148, 0.221, 0.019, 0.005, web, 0.002)
    if (main)
      for (let k of [-1, 1])
        stitch(
          g,
          [
            [-0.108, y + 0.007 * k, -0.151],
            [0.108, y + 0.007 * k, -0.151],
          ],
          0.00047,
          thread,
        )
    for (let i = -2; i < 3; i++) box(g, i * 0.04, y, -0.151, 0.0028, 0.019, 0.0015, edge)
  }
  line(
    g,
    [
      [-0.065, 0.19, 0.013],
      [-0.045, 0.235, 0.005],
      [0.045, 0.235, 0.005],
      [0.065, 0.19, 0.013],
    ],
    0.008,
    edge,
  )
  line(
    g,
    [
      [-0.045, 0.235, 0.005],
      [0.045, 0.235, 0.005],
    ],
    0.012,
    web,
  )
  for (const k of [-1, 1]) {
    stuffed(g, k * 0.15, -0.048, -0.023, 0.049, 0.232, 0.104, 0.02, web, 0.48)
    for (const y of [-0.122, 0.015]) {
      box(g, 0.166 * k, y, -0.053, 0.024, 0.026, 0.124, edge, 0.005)
      box(g, 0.142 * k, y, -0.113, 0.073, 0.027, 0.014, buckle, 0.005)
      box(g, 0.145 * k, y, -0.121, 0.031, 0.016, 0.004, web, 0.002)
      box(g, 0.136 * k, y, -0.125, 0.005, 0.025, 0.004, zip)
    }
    for (const [y, z] of [
      [0.145, -0.131],
      [-0.023, -0.144],
    ]) {
      const x = 0.047 * k
      box(g, x, y, z, 0.012, 0.008, 0.012, steel, 0.002)
      line(
        g,
        [
          [x, y, z - 0.003],
          [x + 0.008 * k, y - 0.028, z - 0.024],
          [x - 0.002 * k, y - 0.04, z - 0.028],
          [x - 0.006 * k, y - 0.028, z - 0.027],
          [x - 0.005 * k, y, z],
        ],
        0.0016,
        buckle,
      )
      bar(g, [x + 0.001 * k, y - 0.031, z - 0.027], [x + 0.003 * k, y - 0.056, z - 0.03], 0.0035, m.stripe)
    }
    box(g, 0.112 * k, -0.179, -0.103, 0.032, 0.052, 0.014, buckle, 0.005)
    box(g, 0.111 * k, -0.179, -0.111, 0.018, 0.045, 0.005, bag, 0.002)
    line(
      g,
      [
        [0.144 * k, 0.067, 0.007],
        [0.151 * k, 0.121, -0.028],
        [0.128 * k, 0.168, -0.071],
        [0.091 * k, 0.196, -0.091],
        [0.071 * k, 0.189, -0.113],
      ],
      0.005,
      m.buckle,
    )
  }
}
function chest(g, m, index, rig = g) {
  const { web, edge, buckle, steel, bag } = m
  for (const k of [-1, 1]) {
    const shoulder = group(g, k * 0.076, 1.303, 0.084)
    shoulder.rotation.set(-0.67, 0, k * -0.39)
    box(shoulder, 0, 0, 0, 0.046, 0.138, 0.02, web, 0.008)
    for (let j = 0; j < 3; j++) box(shoulder, 0, 0.043 - j * 0.031, 0.013, 0.048, 0.015, 0.009, bag, 0.003)
    box(shoulder, 0, -0.041, 0.015, 0.052, 0.029, 0.013, buckle, 0.004)
    box(shoulder, 0, -0.041, 0.024, 0.032, 0.014, 0.006, web)
  }
  box(g, 0, 1.218, 0.134, 0.176, 0.052, 0.034, edge, 0.004)
  label(g, 0, 1.22, 0.152, 0.151, 0.028, ['F A L C O N', 'R A V E N', 'S A B L E'][index], '#cdcbb9')
  const unit = group(g, 0.048, 0, 0.047)
  box(unit, -0.162, 1.255, 0.065, 0.061, 0.117, 0.071, buckle, 0.008)
  for (let i = 0; i < 6; i++) box(unit, -0.162, 1.269 - i * 0.006, 0.102, 0.043, 0.0025, 0.004, edge)
  box(unit, -0.16, 1.292, 0.102, 0.04, 0.018, 0.004, m.metal)
  box(unit, -0.17, 1.294, 0.105, 0.008, 0.002, 0.002, m.led)
  cyl(unit, -0.181, 1.368, 0.068, 0.0033, 0.155, buckle)
  cyl(unit, -0.181, 1.333, 0.068, 0.006, 0.054, edge)

  for (const s of [-1, 1]) {
    const pouch = group(rig, s * 0.113, index === 1 ? 1.007 : 1.036, index === 1 ? 0.031 : 0.043)
    pouch.rotation.y = s * 0.64
    pouch.scale.set(0.86, 0.78, 0.8)
    box(pouch, 0, 0, 0, 0.069, 0.112, 0.078, bag, 0.009)
    box(pouch, 0, 0.022, 0.041, 0.069, 0.048, 0.012, web, 0.005)
    box(pouch, 0, -0.005, 0.049, 0.02, 0.042, 0.006, buckle, 0.001)
    box(pouch, 0, 0.005, 0.054, 0.015, 0.009, 0.005, steel)
  }
}
function thigh(g, m, s, x, y) {
  const pocket = group(g, s * x, y, 0.005)
  pocket.rotation.z = s * 0.101
  for (const h of [-0.056, 0.049]) {
    const strap = cyl(pocket, 0, h, 0, 0.099, 0.033, m.edge, 'y', 42)
    strap.scale.set(0.92, 1, 1.18)
    box(pocket, s * 0.04, h, 0.103, 0.047, 0.039, 0.012, m.buckle, 0.004).rotation.y = s * 0.3
  }
  box(pocket, 0.077 * s, 0.012, 0.051, 0.06, 0.178, 0.102, m.edge, 0.015).rotation.y = s * 0.49
  box(pocket, 0.091 * s, 0.018, 0.07, 0.05, 0.168, 0.097, m.web, 0.012).rotation.y = s * 0.49
  box(pocket, 0.09 * s, 0.067, 0.088, 0.056, 0.038, 0.087, m.bag, 0.01).rotation.y = s * 0.49
  box(pocket, 0.098 * s, 0.044, 0.111, 0.024, 0.03, 0.025, m.buckle, 0.004).rotation.y = s * 0.49
}
export function dress(model, bones, m, index, dyes) {
  const f = index === 0
  if (f) m = { ...m, cover: mat(0x9a896f, 0.18, 0.53) }
  function anchor(bone, func) {
    const g = group(model)
    func(g)
    batch(g)
    bone.attach(g)
    return g
  }
  const helmet = anchor(bones.Head, (g) => headgear(g, m, f, index))
  const rig = f ? group(model) : undefined
  const vest = anchor(bones.Spine, (g) => {
    chest(g, m, index, rig)
    if (!f) {
      g.position.set(0, 0.051, 0.027)
      g.scale.set(1.05, 1.033, 1.05)
    }
  })
  if (rig) {
    batch(rig)
    bones.Spine.attach(rig)
  }
  const pack = group(model, 0, f ? 1.168 : 1.24, f ? -0.179 : -0.175)
  rucksack(pack, m, f)
  batch(pack)
  bones.Spine01.attach(pack)
  for (const k of [-1, 1])
    anchor(bones[k < 0 ? 'RightUpLeg' : 'LeftUpLeg'], (g) => thigh(g, m, k, f ? 0.107 : 0.137, 0.695))
  const med = anchor(bones.Hips, (g) => {
    box(g, -0.18, 0.945, 0.047, 0.076, 0.098, 0.109, m.web, 0.014)
    box(g, -0.18, 0.956, 0.105, 0.059, 0.06, 0.011, m.edge, 0.004)
    box(g, -0.18, 0.956, 0.113, 0.042, 0.012, 0.005, m.red)
    box(g, -0.18, 0.956, 0.114, 0.012, 0.04, 0.005, m.red)
  })
  const plates = anchor(bones.Spine, (g) => {
    for (let k of [-1, 1]) box(g, k * 0.102, f ? 1.203 : 1.266, 0.132, 0.041, 0.115, 0.048, m.vest, 0.012)
  })
  const size = pack.scale.clone()
  const cable = group(model)
  const cord = Array.from({ length: 18 }, () => cyl(cable, 0, 0, 0, 0.0029, 1, m.edge, 'y', 8))
  const worldPoint = new V(),
    start = new V(),
    end = new V(),
    tangent = new V(),
    Y = new V(0, 1, 0)
  const radio = anchor(bones.Spine, (g) => g.position.set(-0.108, f ? 1.305 : 1.404, f ? 0.125 : 0.157))
  const jack = anchor(bones.Head, (g) => g.position.set(-0.102, f ? 1.502 : 1.597, f ? -0.023 : 0.019))
  function route() {
    radio.getWorldPosition(start)
    jack.getWorldPosition(end)
    const path = new T.CatmullRomCurve3([
      start,
      start.clone().add(new V(0.008, 0.064, -0.033)),
      end.clone().add(new V(-0.011, -0.083, -0.035)),
      end.clone().add(new V(-0.008, -0.043, -0.037)),
      end,
    ])
    path.getPoint(0, start)
    cord.forEach((part, i) => {
      path.getPoint((i + 1) / cord.length, worldPoint)
      tangent.subVectors(worldPoint, start)
      part.position.copy(start).lerp(worldPoint, 0.5)
      part.scale.y = tangent.length() + 0.0013
      part.quaternion.setFromUnitVectors(Y, tangent.normalize())
      start.copy(worldPoint)
    })
  }

  const update = (q) => {
    route()
    pack.scale.copy(size).multiply(new V(1, 1 + 0.044 * q.levels[0], 0.97 + 0.135 * q.levels[0]))
    med.visible = q.hasAid
    plates.visible = q.hasPlate
  }
  update.dressGear = f ? outfitSwitcher({ helmet, vest, rig, pack }, m, dyes)
    : index === 1 ? patrolOutfit(anchor, bones, m, dyes, { helmet, vest, pack, cable }) : () => {}
  return update
}
export function displayProp(style = library[0], gear, posed = true) {
  const art = exhibition(style, false, gear, posed)
  art.root.scale.setScalar(displayScale)
  art.root.name = 'StageProp'
  return art
}
export function wristBridge(root, m, side) {
  const cuff = group(root)
  // Y points from the wrist up the sleeve.
  // Contoured wrist gaiter with overlapping leather panels at the sleeve.
  const rings = [
    [0.0001, -0.034],
    [0.024, -0.033],
    [0.038, -0.029],
    [0.043, -0.024],
    [0.048, -0.021],
    [0.051, -0.019],
    [0.052, -0.016],
    [0.052, -0.012],
    [0.053, -0.008],
    [0.053, -0.006],
    [0.051, 0.003],
    [0.039, 0.02],
  ]
  const shell = new T.LatheGeometry(
    rings.map((p) => new T.Vector2(...p)),
    40,
  )
  project(shell, 0.142)
  mesh(cuff, shell, m.palm)
  for (const y of [-0.018, -0.009]) {
    const seam = mesh(cuff, new T.TorusGeometry(y < -0.01 ? 0.051 : 0.053, 0.00095, 7, 40), m.glove, 0, y, 0)
    seam.rotation.x = Math.PI / 2
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8
    box(
      cuff,
      0.052 * Math.sin(a),
      -0.014,
      0.052 * Math.cos(a),
      0.004,
      0.0012,
      0.0012,
      m.edge,
      0.0005,
    ).rotation.y = a
  }
  cyl(cuff, 0, 0.004, 0, 0.034, 0.046, m.palm, 'y', 24, 0.046)
  cyl(cuff, 0, 0.016, 0, 0.049, 0.044, m.edge, 'y', 24, 0.052)
  for (const y of [0.006, 0.029]) cyl(cuff, 0, y, 0, 0.052, 0.005, m.glove, 'y', 24)
  for (let i = 0; i < 32; i++) {
    const angle = (i * PI) / 16
    box(
      cuff,
      0.051 * Math.sin(angle),
      0.018,
      0.051 * Math.cos(angle),
      0.006,
      0.017,
      0.003,
      m.glove,
      0.001,
    ).rotation.y = angle
  }
  box(cuff, 0.044 * side, 0.019, 0, 0.023, 0.044, 0.053, m.buckle, 0.009)
  if (side > 0) {
    box(cuff, 0.056, 0.019, 0, 0.009, 0.036, 0.041, m.metal, 0.004)
    box(cuff, 0.061, 0.019, 0, 0.004, 0.028, 0.035, m.edge, 0.002)
    box(cuff, 0.064, 0.019, 0, 0.001, 0.004, 0.016, m.led)
  }
  batch(cuff)
  cuff.name = side > 0 ? 'LeftCuff' : 'RightCuff'
  cuff.scale.set(0.85, 0.76, 0.85)
  return cuff
}
