import { Vector3, Matrix4, MathUtils } from 'three'
import { digits } from './handRig.js'
import { gripStation } from './collectionArt.js'
import { walls } from './reloadContact.js'

// Cross-section landmarks at the support hand in gallery millimetres.
// Distance forward, distance below the reference line, half width.
const seats = [
  [290, 39, 38],
  [235, 33, 25],
  [267, 29, 25],
  [285, 198, 34],
  [235, 24, 22],
  [240, 32, 24],
  [212, 36, 25],
  [210, 150, 25],
  [280, 30, 30],
  [262, 31, 30],
  [305, 40, 33],
  [302, 38, 32],
  [260, 30, 29],
  [231, 23, 25],
  [249, 31, 26],
  [246, 25, 26],
  [295, 40, 26],
  [276, 33, 24],
  [270, 39, 31],
  [297, 42, 28],
  [300, 47, 33],
  [265, 34, 29],
  [309, 47, 42],
  [260, 31, 18],
]
// Wrist yaw, roll and lateral correction for wrapped grips.
const supportAngle = {
  M4A1: [0.6, 0.31, -0.005],
  'AK-47': [0.5, 0.185, 0.003],
}
// Tall integrated grips, lower cylinders and wide receiver covers have
// distinct seats even when sharing the same wrist animation.
const customSeats = {
  62: [297, 41, 28],
  63: [260, 45, 29],
  41: [355, 63, 28],
  43: [355, 63, 28],
  59: [355, 63, 28],
  60: [355, 63, 28],
  64: [215, 107, 41],
  82: [273, 40, 34],
}
export function forePose(frame, scale, rise, gear, assembly) {
  const vertical = !!gear?.frontGrip
  const [z, depth, w] = vertical
    ? [gripStation(frame.base, gear) + 18, gear.frontGrip === 3 ? 92 : 97, 22]
    : (customSeats[frame.style.id] ?? seats[frame.rig.id])
  const forward = vertical ? -z * 0.001 : frame.x - (frame.base.tail + z) * frame.stretch * 0.001
  const center = new Vector3(0, rise - (depth * scale) / 1000, forward * scale)
  // Angle the wrist along the fore-end rather than straight across it.
  // Centre the palm on the wood and keep the index behind its front band.
  const sideMount = gear?.leftRail || gear?.leftPanel
  const angled = [0, 1, 40].includes(frame.style.id)
  const wrap = !vertical && !sideMount && angled && supportAngle[frame.rig.code]
  const wideRail = !vertical && !wrap && (frame.rig.id === 0 || (sideMount && [2, 12].includes(frame.rig.id)))
  const wood = wrap && frame.rig.id === 1
  if (wrap) center.z += wood ? 0.009 : -0.007
  // Pivot about the guard's cross section. Rotating at the wrist alone
  // moves the fingers through the wood as the forearm comes into view.
  const cant = wrap ? -0.44 : 0
  const pivot = wrap ? 0.038 : 0
  center.y += pivot
  const delta = w * scale - 24
  const heel = new Vector3(-0.083 + delta * 0.00037, -0.026 - pivot, 0)
  // A forward reach comes from thumb abduction, not from twisting
  // the opposition joint past 90 degrees. Fit the first angle on each
  // digit so the distal joints keep their natural curl as the width varies.
  const fore = wood ? [
    [21, 49, 0.48, 1, 1],
    [39, 50, 0.50, 0, 0],
    [41, 52, 0.49, -1, -1],
    [28, 53, 0.45, -2, -1],
    [53, 32, 44, 15, 9],
  ] : [
    [wrap ? 13 : 45, 45, 0.39, 4, 4],
    [wrap ? 35 : 50, 45, 0.42, 1, 1],
    [wrap ? 40 : 44, 47, 0.45, -1, -1],
    [wrap ? 32 : 29, 48, 0.44, -5, -3],
    wrap ? [59, 34, 34, 14, 8] : [70 + delta * 0.75, 37, 35, 14, 8],
  ]
  for (let i = 0; i < 4; i++) fore[i][0] -= delta * 0.65
  if (wrap) heel.x += wrap[2]
  // The short integrated AUG handle has no rail ahead of the first knuckle.
  if (!vertical && frame.rig.id === 3) fore[4] = [69, 57, 53, 13, 8]
  if (sideMount && !vertical && [2, 12].includes(frame.rig.id)) fore[4][0] += 7
  return {
    center,
    heel,
    fore,
    yaw: wrap ? wrap[0] : wideRail ? 0.16 : 0.08,
    roll: wrap ? wrap[1] : wideRail ? 0.06 : 0,
    weight: 0,
    assembly,
    cant,
    asymmetric: !!(cant || gear?.leftRail || gear?.rightRail || gear?.leftPanel || gear?.rightPanel),
    tilt: vertical ? Math.PI / 2 : 0,
  }
}

// Settle the glove against the actual dressed fore-end once per build.
// Work in palm coordinates, so a vertical handle uses the same solver.
export function settleFore(fit, support) {
  const { assembly, center, tilt, heel, fore } = fit
  const samples = []
  const v = new Vector3()
  const basis = new Matrix4()
    .makeRotationX(-tilt)
    .premultiply(new Matrix4().makeRotationZ(-fit.cant))
    .multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z))
  const local = new Matrix4()
  assembly.updateWorldMatrix(true, true)
  basis.multiply(assembly.parent.matrixWorld.clone().invert())
  assembly.traverseVisible((node) => {
    if (!node.isMesh) return
    local.multiplyMatrices(basis, node.matrixWorld)
    const {
      index,
      attributes: { position },
    } = node.geometry
    for (let i = 0, n = index?.count ?? position.count; i < n; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(local)
      samples.push(v.x, v.y, v.z)
    }
  })
  const origin = new Vector3(0, 0, 0.066)
  const gapAt = walls(samples, origin, fit.asymmetric)
  // A thumb can pass between teeth in the canted palm projection while
  // crossing a side rail in the view along the weapon. Check both axes.
  const roll = new Matrix4().makeRotationZ(fit.cant)
  let lateral
  if (fit.cant) {
    for (let j = 0; j < samples.length; j += 3) v.fromArray(samples, j).applyMatrix4(roll).toArray(samples, j)
    lateral = walls(samples, origin, true)
  }
  const { surface } = support
  const indices = surface.geometry.attributes.skinIndex
  const digit = surface.skeleton.bones.map((b) => digits.findIndex((d) => b.name.startsWith(d.name)) + 1)
  const gap = new Float32Array(6)
  const reach = [0, 0.0011, 0.0012, 0.0011, 0.0009, -0.001]
  const angles = fore.map(([angle]) => angle)
  for (let pass = 0; pass < 6; pass++) {
    support.flex(0, 0, 0)
    surface.updateMatrixWorld(true)
    gap.fill(Infinity)
    for (let j = 0; j < indices.count; j++) {
      const i = digit[indices.getX(j)]
      surface.getVertexPosition(j, v).applyMatrix4(surface.matrix)
      if (!i && pass) continue
      gap[i] = Math.min(gap[i], gapAt(v, false, !i))
      if (lateral && i) gap[i] = Math.min(gap[i], lateral(v.applyMatrix4(roll), false))
    }
    if (pass === 0 && Number.isFinite(gap[0])) {
      heel.y += MathUtils.clamp(gap[0] - 0.00225, -0.032, 0.009)
      continue
    }
    for (let i = 1; i <= 5; i++) {
      if (!Number.isFinite(gap[i])) continue
      const joint = fore[i - 1]
      const angle = angles[i - 1]
      const change = (0.8 * (gap[i] - 0.0014)) / reach[i]
      joint[0] = MathUtils.clamp(joint[0] + change, angle - (i === 5 ? 28 : 16), angle + (i === 5 ? 29 : 15))
    }
  }
}

// Unseat the curled fingers below the guard before crossing its axis.
export function clearGuard(hand, mount, phase, amount = 1) {
  const peel = amount * (phase / (phase + 0.014)) * (1 - MathUtils.smoothstep(phase, 0.16, 0.54))
  // Lead toward the muzzle as the palm lowers. A purely downward
  // sweep catches the little finger on long curved magazines.
  const clearance = 0.078 * peel
  hand.position.y -= clearance
  hand.position.z -= clearance
  // A rolled grip needs extra clearance on the thumb side.
  hand.position.x += (0.006 + 0.015 * Math.sin(mount.cant ?? 0)) * peel
}
