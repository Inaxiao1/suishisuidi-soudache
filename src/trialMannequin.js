import * as T from 'three'
import { group, bar, batch, box, cyl, mat, mesh } from './render.js'

// All poses share the same ankle pivot. Bake a pair of static forms per
// visit and reuse the geometry instead of animating every piece separately.
function form(parent, armored, s) {
  const o = group(parent)
  function shell(rows, depth, m, x = 0, z = 0) {
    const curve = rows.map(([y, r]) => new T.Vector2(r, y))
    const obj = mesh(o, new T.LatheGeometry(curve, 20), m, x, 0, z)
    obj.scale.z = depth
    return obj
  }
  function ball(x, y, z, r, m, w = 1, h = 1, d = 1) {
    const joint = mesh(o, new T.SphereGeometry(r, 12, 8), m, x, y, z)
    joint.scale.set(w, h, d)
  }
  const { gold, dark, joint, sand, ivory } = s
  cyl(o, 0, 1.03, 0, 0.087, 0.25, joint)
  for (let j = 0; j < 4; j++) cyl(o, 0, 1.008 + j * 0.039, 0, 0.13, 0.027, j % 2 ? dark : gold).scale.z = 0.66
  shell(
    [
      [0.837, 0.045],
      [0.887, 0.143],
      [0.94, 0.16],
      [0.99, 0.152],
      [1, 0.075],
    ],
    0.64,
    gold,
  )
  shell(
    [
      [1.108, 0.093],
      [1.15, 0.144],
      [1.302, 0.208],
      [1.374, 0.193],
      [1.43, 0.125],
      [1.444, 0.072],
    ],
    0.65,
    gold,
  )
  cyl(o, 0, 1.49, 0, 0.066, 0.142, joint)
  cyl(o, 0, 1.456, 0, 0.093, 0.036, dark)
  shell(
    [
      [1.514, 0.024],
      [1.532, 0.071],
      [1.608, 0.097],
      [1.676, 0.098],
      [1.728, 0.077],
      [1.761, 0.034],
      [1.764, 0],
    ],
    1.09,
    ivory,
    0,
    0.009,
  )
  if (armored) {
    shell(
      [
        [1.617, 0.104],
        [1.698, 0.112],
        [1.757, 0.088],
        [1.79, 0.042],
        [1.795, 0],
      ],
      1.13,
      sand,
    )
    cyl(o, 0, 1.665, 0.004, 0.117, 0.018, dark).scale.z = 1.16
    box(o, 0, 1.62, 0.094, 0.173, 0.059, 0.065, dark, 0.026)
    box(o, 0, 1.635, 0.127, 0.149, 0.012, 0.009, joint, 0.004)
    box(o, 0, 1.736, 0.104, 0.039, 0.047, 0.023, joint, 0.007)
    for (let j = 0; j < 3; j++) box(o, 0, 1.551 + j * 0.017, 0.115, 0.079, 0.007, 0.009, dark)
    for (let j = 0; j < 3; j++) box(o, 0, 1.211 + j * 0.053, 0.193, 0.19, 0.008, 0.012, joint)
    box(o, 0, 1.313, 0.197, 0.028, 0.011, 0.011, ivory)
    box(o, 0, 1.56, 0.086, 0.106, 0.055, 0.053, joint, 0.024)
    box(o, 0, 1.27, 0.088, 0.315, 0.323, 0.129, sand, 0.047)
    box(o, 0, 1.272, 0.155, 0.248, 0.202, 0.036, gold, 0.018)
    for (let j = 0; j < 4; j++) box(o, 0, 1.2 + j * 0.045, 0.178, 0.213, 0.024, 0.019, sand, 0.005)
    for (const k of [-1, 1]) {
      box(o, 0.133 * k, 1.39, 0.083, 0.049, 0.156, 0.124, sand, 0.019).rotation.z = k * 0.245
      cyl(o, 0.109 * k, 1.61, 0, 0.048, 0.04, dark, 'x')
      bar(o, [k * 0.124, 1.355, 0.18], [k * 0.027, 1.28, 0.19], 0.007, joint)
      bar(o, [k * 0.027, 1.28, 0.19], [k * 0.124, 1.17, 0.18], 0.007, joint)
    }
  } else {
    for (const y of [1.185, 1.357]) cyl(o, 0, y, 0, y < 1.2 ? 0.168 : 0.2, 0.014, dark).scale.z = 0.66
    cyl(o, 0, 1.632, 0.005, 0.099, 0.012, joint).scale.z = 1.128
  }
  for (const k of [-1, 1]) {
    const x = k * 0.116
    ball(x, 0.892, 0, 0.075, joint)
    shell(
      [
        [0.531, 0.044],
        [0.567, 0.066],
        [0.791, 0.083],
        [0.852, 0.062],
      ],
      1.16,
      gold,
      x,
    )
    ball(x, 0.505, 0.008, 0.07, dark)
    cyl(o, x, 0.747, 0, 0.084, 0.019, sand).scale.z = 1.14
    box(o, x, 0.667, 0.078, 0.081, 0.122, 0.025, sand, 0.012)
    box(o, x, 0.502, 0.075, 0.083, 0.065, 0.023, joint, 0.011)
    cyl(o, x, 0.506, 0.011, 0.042, 0.154, joint, 'x')
    shell(
      [
        [0.151, 0.036],
        [0.22, 0.041],
        [0.381, 0.061],
        [0.456, 0.055],
      ],
      1.17,
      gold,
      x,
    )
    box(o, x, 0.348, 0.048, 0.079, 0.171, 0.027, sand, 0.012)
    cyl(o, x, 0.143, 0, 0.048, 0.075, dark)
    box(o, x, 0.108, 0.031, 0.116, 0.094, 0.227, gold, 0.036)
    box(o, x, 0.066, 0.031, 0.121, 0.026, 0.236, dark, 0.009)
    ball(k * 0.203, 1.354, 0, 0.083, dark)
    const shoulder = [k * 0.217, 1.356, 0],
      elbow = [k * 0.393, 1.211, 0.011],
      wrist = [k * 0.576, 1.06, 0.063]
    bar(o, shoulder, elbow, 0.06, gold, 14)
    ball(k * 0.255, 1.334, 0, 0.078, armored ? sand : gold, 1, 1, 1.05)
    ball(...elbow, 0.061, dark)
    cyl(o, ...elbow, 0.031, 0.127, joint, 'z')
    bar(o, elbow, wrist, 0.025, joint)
    bar(o, [k * 0.42, 1.184, 0.018], [k * 0.544, 1.082, 0.055], 0.043, gold, 12)
    ball(...wrist, 0.04, dark)
    box(o, k * 0.59, 1.01, 0.076, 0.062, 0.102, 0.075, gold, 0.018).rotation.z = k * 0.287
    for (let j = 0; j < 4; j++)
      bar(o, [k * 0.605, 0.978, 0.053 + j * 0.016], [k * 0.61, 0.919, 0.068 + j * 0.016], 0.009, joint, 6)
    bar(o, [k * 0.57, 1.028, 0.105], [k * 0.563, 0.977, 0.133], 0.014, gold)
  }
  batch(o)
  return o
}

export function mannequins(parent, targets) {
  const surfaces = {
    gold: mat(0xba9b62, 0.35, 0.51, { emissive: 0x442f16 }),
    sand: mat(0x927f57, 0.21, 0.59, { emissive: 0x37260e }),
    ivory: mat(0xffe9b5, 0.21, 0.51, { emissive: 0x5d4e39 }),
    dark: mat(0x2a2520, 0.41, 0.53),
    joint: mat(0x736555, 0.58, 0.47),
  }
  const models = new Map()
  return targets.map((target) => {
    const root = group(parent, target.x, target.y, target.z)
    root.rotation.y = target.yaw
    box(root, 0, 0.038, 0, 0.51, 0.052, 0.32, surfaces.dark, 0.019)
    const armored = target.maxArmor > 0
    let pivot = models.get(armored)?.clone()
    if (pivot) root.add(pivot)
    else {
      pivot = form(root, armored, surfaces)
      models.set(armored, pivot)
    }
    const indicator = new T.MeshBasicMaterial({ color: 0xff955c })
    cyl(root, 0, 0.04, 0.162, 0.013, 0.006, indicator, 'z', 8)
    return (fold, flash) => {
      pivot.rotation.x = -1.47 * T.MathUtils.smoothstep(fold, 0, 1)
      pivot.position.z = -0.054 * Math.sin(pivot.rotation.x)
      indicator.color.setHex(flash ? 0xfff2bc : fold ? 0xea4831 : 0x98bcac)
    }
  })
}
