import { LatheGeometry, Vector2 } from 'three'
import { batch, box, cyl, group, mesh, project } from './render.js'
import { ramp } from './reload.js'

// The same small cosmetic mesh is seen both under the feed lips and
// between the fingertips. The parent supplies its pose in either shot.
export function inspectionRound(parent, m) {
  const skin = (mat, points) => {
    const curve = new LatheGeometry(
      points.map(([r, h]) => new Vector2(r, h)),
      24,
    )
    curve.scale(0.001, 0.001, 0.001)
    project(curve, 0.047)
    mesh(parent, curve, mat)
  }
  skin(m.bronze, [
    [0, -19.5],
    [6.5, -19.5],
    [6.85, -19.2],
    [6.85, -17.8],
    [5.65, -17.2],
    [5.65, -16.1],
    [6.78, -15.5],
    [6.04, 16.5],
    [5.93, 17.5],
    [4.77, 20.3],
    [4.58, 21],
    [4.58, 24],
    [4.42, 24.3],
    [0, 24.3],
  ])
  skin(m.oxide, [
    [4.29, 24.1],
    [4.23, 28],
    [3.96, 31],
    [3.4, 34],
    [2.51, 37],
    [1.24, 40.4],
    [0.43, 41.9],
    [0, 42],
  ])
  cyl(parent, 0, -0.01952, 0, 0.00355, 0.00032, m.dark, 'y', 24)
  cyl(parent, 0, -0.01972, 0, 0.0028, 0.00031, m.steel, 'y', 24)
  cyl(parent, 0, -0.0166, 0, 0.00582, 0.00094, m.dark, 'y', 24)
  cyl(parent, 0, 0.024, 0, 0.00466, 0.00049, m.bronze, 'y', 24)
}

// One tapered continuous silhouette when the handle sweeps past the camera.
function handle(slide, m) {
  const profile = [
    [0, 0],
    [0.009, 0],
    [0.009, 0.003],
    [0.006, 0.008],
    [0.0046, 0.015],
    [0.0048, 0.02],
    [0.006, 0.023],
    [0.0075, 0.026],
    [0.0076, 0.029],
    [0.006, 0.031],
    [0.003, 0.032],
    [0, 0.032],
  ]
  const geo = new LatheGeometry(
    profile.map(([r, h]) => new Vector2(r, h)),
    24,
  )
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 0.032
    pos.setXYZ(
      i,
      pos.getY(i),
      -pos.getX(i) * 0.78 + 0.002 * t,
      pos.getZ(i) * 1.22 + 0.009 * t * t * t - 0.003 * t,
    )
  }
  geo.computeVertexNormals()
  project(geo, 0.11)
  mesh(slide, geo, m.dark, 0.019, 0.014, -0.042)
}
// Local gallery coordinates. The small moving pieces have their own
// parent so neither the housing nor mounted sights reciprocate with them.
export function receiverArt(parent, frame, m) {
  const wood = frame.rig.id === 1
  if (!wood && ![0, 2, 12].includes(frame.rig.id)) return
  const mount = group(parent, 0, 0, frame.x - frame.base.tail * 0.001 * frame.stretch)
  mount.scale.set(1, frame.stretch, frame.stretch)
  const shell = group(mount),
    slide = group(mount)
  if (wood) {
    // The cover, seams and selector belong to the baked drawing. Only
    // this recessed surface and its curved handle travel under the lip.
    box(slide, 0.0158, 0.014, -0.045, 0.0033, 0.019, 0.064, m.dark, 0.0016)
    box(slide, 0.0179, 0.015, -0.052, 0.0027, 0.014, 0.043, m.slate, 0.0013)
    handle(slide, m)
  } else if (frame.rig.id === 0) {
    // The lip and hinge are part of the gallery now. Keep this strip
    // inside the recessed opening instead of covering the casting.
    box(slide, 0.0179, 0.007, -0.077, 0.0025, 0.017, 0.066, m.dark, 0.001)
    box(slide, 0.0191, 0.007, -0.062, 0.0012, 0.015, 0.021, m.slate, 0.0007)
    cyl(slide, 0.0198, 0.007, -0.062, 0.0045, 0.0012, m.black, 'x', 24)
    for (let i = 0; i < 3; i++)
      box(slide, 0.0191, 0.007, -0.09 - i * 0.005, 0.001, 0.014, 0.0012, m.black, 0.00032)
  } else {
    const x = 0.027,
      y = 0.01,
      z = -0.051
    const part = (at, dx, dy, dz, w, h, d, mat, r = 0.001) => box(at, x + dx, y + dy, z + dz, w, h, d, mat, r)
    part(shell, -0.001, 0, 0, 0.0055, 0.024, 0.112, m.black, 0.002)
    part(shell, 0.002, 0, 0, 0.0015, 0.019, 0.102, m.inner)
    for (const dir of [-1, 1]) {
      part(shell, 0.001, dir * 0.012, 0, 0.003, 0.0028, 0.111, m.slate)
      part(shell, 0.001, 0, dir * 0.055, 0.003, 0.022, 0.003, m.dark)
    }
    part(slide, 0.0026, 0, -0.022, 0.0019, 0.018, 0.059, m.steel)
    for (let i = 0; i < 3; i++) part(slide, 0.0036, 0, -0.034 + 0.007 * i, 0.001, 0.017, 0.0013, m.dark)
    // Rear plate, centre latch and stock collar visible at shoulder height.
    box(shell, 0, 0.038, 0.102, 0.065, 0.014, 0.019, m.dark, 0.002)
    cyl(shell, 0, 0.038, 0.102, 0.032, 0.014, m.dark, 'y', 12).scale.z = 0.49
    box(shell, 0, 0.046, 0.088, 0.018, 0.004, 0.035, m.slate, 0.001)
    cyl(shell, 0, 0.047, 0.104, 0.009, 0.003, m.dark, 'y', 24)
    for (const side of [-1, 1]) {
      box(shell, 0.026 * side, 0.045, 0.104, 0.012, 0.002, 0.012, m.black, 0.0006)
      for (let j = 0; j < 4; j++)
        box(shell, 0.026 * side, 0.046, 0.1 + 0.0023 * j, 0.011, 0.0006, 0.00075, m.slate)
    }
    cyl(shell, 0, -0.003, 0.123, 0.023, 0.014, m.dark, 'z', 10)
    cyl(shell, 0, -0.003, 0.131, 0.02, 0.003, m.slate, 'z', 32)
    part(shell, 0.004, -0.022, 0, 0.005, 0.019, 0.099, m.dark, 0.001)
    part(shell, 0.007, -0.022, 0, 0.002, 0.013, 0.079, m.slate, 0.001)
    cyl(shell, x + 0.005, y - 0.012, z, 0.0025, 0.11, m.steel, 'z', 12)
    part(shell, 0.009, -0.025, 0, 0.004, 0.009, 0.017, m.black)
    for (let i = 0; i < 4; i++) part(shell, 0.01, -0.025, -0.006 + i * 0.004, 0.002, 0.007, 0.001, m.slate)
  }
  batch(shell)
  batch(slide)
  return (p) => {
    const elapsed = Math.max(0, p.viewTime - p.lastShot)
    const shot = ramp(elapsed, 0, 0.026) - ramp(elapsed, 0.027, 0.078)
    const t = p.inspectAge || 0
    const pull =
      (wood ? ramp(t, 3.55, 3.91) - ramp(t, 7.36, 7.56) : ramp(t, 2.82, 3.06) - ramp(t, 3.71, 3.99)) *
      (p.inspectWeight || 0)
    slide.position.z = 0.047 * Math.max(pull, Number.isFinite(shot) ? shot : 0)
  }
}
