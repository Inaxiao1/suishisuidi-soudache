import { Quaternion as Q, Vector3 as V, MathUtils } from 'three'
export const center = (o) => o.getWorldPosition(new V())

// Apply the change in world space so mirrored joint chains can share a solver.
export function turn(bone, child, target) {
  const origin = center(bone)
  const q = new Q().setFromUnitVectors(
    center(child).sub(origin).normalize(),
    target.clone().sub(origin).normalize(),
  )
  const parent = bone.parent.getWorldQuaternion(new Q())
  bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent))
  bone.updateWorldMatrix(true, false)
}

export function chain(a, b, c, pole) {
  const upper = center(a).distanceTo(center(b)),
    lower = center(b).distanceTo(center(c))
  const reach = upper + lower
  const basis = [a, b, c].map((o) => o.quaternion.clone())
  function solve(target) {
    a.quaternion.copy(basis[0])
    b.quaternion.copy(basis[1])
    c.quaternion.copy(basis[2])
    const origin = center(a),
      dir = target.clone().sub(origin)
    const distance = MathUtils.clamp(dir.length(), Math.abs(upper - lower) + 0.00001, reach - 0.00001)
    if (dir.lengthSq() < 1e-12) dir.set(0, -1, 0)
    dir.normalize()
    const along = (distance * distance + upper * upper - lower * lower) / (2 * distance)
    const height = Math.sqrt(Math.max(0, upper * upper - along * along))
    const bend = pole.clone().addScaledVector(dir, -pole.dot(dir))
    if (bend.lengthSq() < 1e-10)
      bend.set(0, Math.abs(dir.y) < 0.99 ? 1 : 0, Math.abs(dir.y) < 0.99 ? 0 : 1).cross(dir)
    const joint = origin.clone().addScaledVector(dir, along).addScaledVector(bend.normalize(), height)
    turn(a, b, joint)
    turn(b, c, origin.addScaledVector(dir, distance))
  }
  return { solve, reach }
}

// Lock the sole's orientation as well as its position while the pelvis moves.
export function plant(thigh, knee, foot, side) {
  const point = center(foot),
    rotation = foot.getWorldQuaternion(new Q())
  const { solve } = chain(thigh, knee, foot, new V(side * 0.195, 0, 1))
  return () => {
    solve(point)
    foot.quaternion.copy(knee.getWorldQuaternion(new Q()).invert().multiply(rotation))
  }
}

// Shoulder, head and eyes lead or follow each other by a few frames.
export function gesture(elapsed) {
  function envelope(a, b, c, d) {
    return MathUtils.smootherstep(elapsed, a, b) * (1 - MathUtils.smootherstep(elapsed, c, d))
  }
  return {
    lean: envelope(0, 0.8, 2.47, 3.66),
    nod: envelope(0.34, 1.02, 1.76, 2.58),
    lift: envelope(0.58, 1.32, 1.85, 2.85),
    glance: envelope(1.87, 2.78, 3.28, 4.21),
    relax: envelope(2.29, 2.97, 3.09, 3.76),
  }
}
