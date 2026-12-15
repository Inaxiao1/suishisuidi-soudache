import { solidShelves } from './shelves.js'
// The western arm connects the pump road to the foothills. The towpath
// crosses under the caprock. Only the shallow riffle is a walkable ford.
export const ford = [9, 23]
export const falls = { x: -247.4, z: -42 }
export const lookouts = [
  [-201, 11],
  [-193, -236],
]
export const benches = [
  // centre, width, height, depth, top elevation
  [-200, -115, 12, 6.5, 14, 5.5],
  [-198, -125, 11, 8, 12, 7],
  [-231, 93, 9, 5, 11, 4],
  [-234, 105, 14, 8, 16, 7],
  [-289, 104, 15, 7, 12, 6],
]
export const canopy = [
  [-246, -65, 8],
  [-260, -73, 6],
  [-253, -16, 8],
  [-249, -7, 6],
  [-241, 5, 8],
  [-209, -25, 8.8],
  [-204, -12, 6],
  [-215, -35, 7.9],
  [-211, -65, 10],
  [-207, -61, 6],
  [-199, -73, 8],
  [-209, -34, 11],
  [-214, -11, 8],
  [-205, -22, 7.4],
  [-222, -12, 8.1],
  [-219, -30, 9.4],
  [-194, -42, 9],
  [-207, -38, 5],
  [-219, 3, 7],
  [-212, 22, 9],
  [-247, 24, 8],
  [-241, 33, 10],
  [-258, 45, 8],
  [-206, 36, 9],
  [-199, 44, 7],
  [-266, -90, 8],
  [-257, -107, 6],
  [-200, -88, 10],
  [-190, -33, 7],
]
export const outcrops = [
  [-243, -52.7, 6, 3.2],
  [-246, -32, 5.6, 2.4],
  [-219, -66, 5, 3],
  [-223, -58, 3.6, 1.5],
  [-236, -68, 6.1, 3.4],
  [-227, -32, 5, 2.2],
  [-219, -5, 5, 2.7],
  [-216, 4, 4.4, 2.1],
  [-242, -2, 6.1, 3.8],
  [-247, 2, 3.4, 2],
  [-238, 29, 4.2, 2],
  [-236, 34, 7, 3.1],
  [-253, -85, 6, 2.8],
  [-211, 41, 5.2, 2.8],
  [-207, -15, 3.4, 1.9],
  [-197, 34, 4, 2.4],
]
export function gorge(api, height) {
  const { B, C, S, L, stair, floor, rail } = api
  solidShelves(api)
  for (const [x, z, w, h, d, top] of benches) {
    const base = top - h
    const q = S(x, base, z, w * 0.91, h, d * 0.93, null)
    q.slope = base < 1
  }
  for (const [x, z, w, h] of outcrops)
    S(x, height(x, z) - 2, z, w * 0.77, h + 1.69, w * 0.71, null).slope = true
  for (const [x, z, h] of canopy) S(x, height(x, z) - 1, z, 0.59, h + 1, 0.59, null).slope = true
  // Galvanised water gauges, a timber-roofed landing and an open lower floor.
  for (const [x, z] of lookouts) {
    floor(x - 5, x + 5, z - 5, z + 5, 4.2, 'wood')
    stair(x + 2.5, 0, z + 13.4, -1, 4.2, 8.4, 2.94)
    for (const s of [-1, 1]) {
      rail(x + s * 4.91, 4.2, z, 10, false, 'wood')
      for (const t of [-1, 1]) {
        S(x + s * 4.5, 0, z + t * 4.5, 0.41, 8.8, 0.41, 'wood')
        B(x + s * 4.5, 1.12, z + t * 4.5, 0.49, 1.9, 0.49, 'steel')
        B(x + s * 4.5, 3.55, z + t * 3, 0.24, 0.26, 3.2, 'wood', 0, 0.37 * t)
        B(x + s * 3, 3.55, z + t * 4.5, 3.2, 0.26, 0.24, 'wood', 0, 0, -0.37 * s)
      }
      B(x + s * 2.76, 9.3, z, 6.02, 0.21, 11.73, 'teal', 0, 0, -s * 0.32)
      B(x + s * 4.5, 8.36, z, 0.61, 0.49, 10.83, 'wood')
      B(x, 8.4, z + s * 4.5, 10.56, 0.48, 0.41, 'wood')
      B(x, 4.13, z + s * 5.04, 10.14, 0.55, 0.28, 'wood')
      for (let j = -4; j <= 4; j++) B(x + s * 2.81, 9.46, z + j * 1.36, 6, 0.09, 0.17, 'steel', 0, 0, -s * 0.32)
    }
    rail(x, 4.2, z - 4.95, 10, true, 'wood')
    rail(x - 2, 4.2, z + 4.95, 6, true, 'wood')
    rail(x + 4.5, 4.2, z + 4.95, 1, true, 'wood')
    S(x + 2, 4.2, z - 2, 3.5, 1.09, 1.22, 'wood')
    B(x + 2, 5.32, z - 2, 3.63, 0.12, 1.28, 'steel')
    S(x - 3.4, 0, z + 2.1, 2.4, 1.35, 2, 'wood')
    B(x, 8.12, z, 3.6, 0.14, 0.44, 'light')
    L(x - 5.12, 4.05, z, 6.6, 1.19, 'W  /  水位观测台', 'teal', -Math.PI / 2)
    for (let j = 0; j < 20; j++)
      B(x - 4.78, 0.18 + 0.182 * j, z - 4.51, 0.14, 0.098, 0.33, j % 5 ? 'cream' : 'rust')
  }
}
