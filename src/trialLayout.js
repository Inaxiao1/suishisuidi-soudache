// The workshop preview has its own local coordinates. It never shares the
// extraction map's spawns, terrain, boxes, patrols or navigation graph.
export const entrance = Object.freeze({ x: -0.424, z: 1.55, yaw: -0.027, pitch: -0.019 })
export const bayWidth = 2.16
export const lanes = [0, bayWidth, 2 * bayWidth, 3 * bayWidth]
export const deskZ = -3.86
export const farEnd = -56
export const lobby = { left: -4.47, right: 8.28, back: 3.56, height: 4.12 }
export const positions = [
  [0, -14.1, 0],
  [bayWidth, -30, 65],
  [2 * bayWidth, -17.6, 40],
  [3 * bayWidth, -25, 0],
  [0.3, -42, 0],
  [3.52, -46, 40],
  [6.1, -38, 0],
  // The inspection dummy beside the return aisle faces the first booth.
  [5.95, 2.05, 65, -1.83],
]
export function hallSolids() {
  const result = []
  const wall = (left, right, top, bottom, h = lobby.height, y = 0) =>
    result.push({
      left,
      right,
      top,
      bottom,
      y,
      h,
      x: (left + right) / 2,
      z: (top + bottom) / 2,
      w: right - left,
      d: bottom - top,
    })
  const { left, right, back, height } = lobby
  wall(left - 0.3, left, farEnd, back)
  wall(right, right + 0.3, farEnd, back)
  wall(left, right, back, back + 0.25)
  wall(left, right, farEnd - 0.25, farEnd)
  wall(left, right, farEnd, back, 0.2, height)
  wall(left, -1.08, -4.74, -4.33)
  wall(7.56, right, -4, -2.9)
  wall(-1.08, 7.56, deskZ - 0.28, deskZ + 0.28, 1.06)
  for (let i = 0; i <= lanes.length; i++) {
    const x = (i - 0.5) * bayWidth
    wall(x - 0.09, x + 0.09, -4.73, -2.88, 2.8)
  }
  wall(-1.18, 7.66, -4.8, -2.78, 1.32, 2.8)
  wall(-1.17, -1.075, -11.2, -4.12, 2.76)
  wall(-3.48, -1.21, -4.38, -1.78, 1.27, 2.89)
  wall(left, -3.26, -2.77, -2.35)
  wall(-3.46, -2.94, -4.39, -2.12)
  wall(-2.77, -1.72, -4.34, -3.32, 1.06)
  wall(right - 0.24, right, -2.91, 1.96)
  wall(right - 0.4, right, 1.96, 2.47)
  wall(-3.93, -3.23, -2.42, -1.99, 0.66)
  wall(left, right, 3.23, back)
  wall(4.21, 5.32, 2.62, 3.26, 0.69)
  wall(6.95, 7.96, 2.64, 3.27, 0.72)
  // Only the base is solid. The animated body must remain visible to the
  // shared intersection test and can fold away independently.
  wall(5.71, 6.19, 1.82, 2.28, 0.09)
  return result
}
