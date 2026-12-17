import { outlets, depth } from './basin.js'

// The last stretch belongs to the level, not to the interaction radius.
// The two galleries run under the existing freight yard and meet three times.
function freightLink({ S, B, C, floor }, end) {
  const y = depth,
    from = 91,
    to = end.z + 7
  const mid = (from + to) / 2
  floor(-9, 9, from, to, y, 'checker')
  S(0, y + 5.35, mid, 18, 0.21, to - from, 'slab', 0)
  S(0, y, to, 18, 5.35, 0.35, 'cement')
  for (const s of [-1, 1]) {
    S(8.91 * s, y, mid, 0.24, 5.35, to - from, 'cement')
    B(8.76 * s, y + 1.27, mid, 0.08, 0.48, to - from, s < 0 ? 'teal' : 'gold')
    C(7.85 * s, y + 4.57, mid, 0.21, to - from, 'steel', 'z')
    for (let z = 94; z < to; z += 9) {
      B(8.57 * s, y + 2.63, z, 0.47, 5.26, 0.52, 'slab')
      B(4.36 * s, y + 5.12, z, 8.46, 0.46, 0.56, 'steel')
      B(4.72 * s, y + 4.84, z, 3.1, 0.09, 0.23, 'light')
      B(4.72 * s, y + 0.014, z, 0.1, 0.018, 5.1, s < 0 ? 'aqua' : 'gold')
    }
    for (let z = 101; z < 172; z += 18) {
      const side = ((z - 101) % 36 === 0) === s < 0
      const x = (side ? 7.27 : 2.48) * s
      S(x, y, z, 2.51, side ? 1.53 : 2.16, 1.52, side ? 'teal' : 'steel')
      B(x, y + 1.05, z - 0.78, 2.36, 0.13, 0.07, 'gold')
    }
  }
  for (const [a, b] of [
    [91, 112],
    [118, 138],
    [145, 166],
    [171, 180],
  ]) {
    S(0, y, (a + b) / 2, 2.22, 5.35, b - a, 'slab')
    for (const s of [-1, 1]) {
      B(s * 1.14, y + 1.24, (a + b) / 2, 0.094, 0.42, b - a, 'teal')
      for (let z = a + 1; z < b; z += 3) B(s * 1.18, y + 3.8, z, 0.1, 0.115, 1.65, 'aqua')
    }
  }
  B(0, y + 0.014, end.z, 7.28, 0.026, 7.28, 'steel')
  for (const s of [-1, 1]) {
    S(4.26 * s, y, end.z + 1, 0.52, 5.35, 6.84, 'teal')
    B(3.94 * s, y + 2.34, end.z - 2.27, 0.19, 4.65, 0.14, 'gold')
    for (let i = 0; i < 5; i++) B(4.26 * s, y + 0.4 + i * 0.84, end.z - 2.46, 0.49, 0.26, 0.11, 'rubber')
  }
}

// The line terminates on the west bank. Leave the river side of the road open.
function siding({ B, S, L, C }, x, z) {
  const railX = x - 13.4
  for (const k of [-1, 1]) B(railX + k * 0.78, 0.092, z, 0.136, 0.182, 29, 'steel')
  for (let k = -14; k <= 14; k++) B(railX, 0.046, z + k, 2.85, 0.115, 0.34, 'teak')
  const mid = z - 3.5
  S(railX, 0, mid, 3.28, 4.12, 14.44, null)
  B(railX, 2.59, mid, 3.25, 2.91, 14.23, 'rust')
  B(railX, 4.09, mid, 3.34, 0.22, 14.5, 'steel')
  B(railX, 0.98, mid, 3.17, 0.44, 14.4, 'steel')
  for (const s of [-1, 1]) {
    const edge = railX + s * 1.63
    for (let j = -8; j <= 8; j++) B(edge, 2.59, mid + j * 0.857, 0.13, 2.89, 0.103, 'rust')
    for (let j = -2; j <= 2; j++) B(edge + s * 0.115, 2.59, mid + j * 0.669, 0.133, 2.81, 0.056, 'steel')
    B(edge + s * 0.083, 2.58, mid, 0.106, 2.76, 3.44, 'bronze')
    B(edge, 1.48, mid, 0.178, 0.114, 14.24, 'gold')
    for (const j of [-5.9, -4.61, 4.61, 5.9]) {
      C(railX + s * 0.79, 0.59, mid + j, 0.427, 0.28, 'rubber', 'x')
      C(railX + s * 1.08, 0.59, mid + j, 0.199, 0.59, 'steel', 'x')
    }
    for (let k = -4; k <= 4; k++) B(railX + k * 0.36, 2.54, mid + s * 7.16, 0.1, 2.89, 0.11, 'steel')
    for (const t of [-1, 1]) B(railX + t * 0.91, 0.89, mid + s * 7.32, 0.49, 0.36, 0.34, 'rubber')
  }
  L(railX + 1.78, 3.24, mid - 4.21, 3.6, 0.71, 'SR  17    · 货运', 'teal', Math.PI / 2)
  L(railX, 2.75, mid - 7.24, 2.82, 0.72, 'D     南线列车', 'teal', Math.PI)
}

export function extractionWorks(api) {
  const { B, S, C } = api
  const gate = (id) => outlets.find((e) => e.id === id)
  freightLink(api, gate('E'))
  for (const id of ['A', 'B', 'C', 'D']) {
    const { x, z } = gate(id)
    const boothZ = id === 'D' ? z + 6 : z
    const curb = id === 'A' || id === 'B' ? 12.4 : 5.62
    const accent = id === 'C' ? 'gold' : id === 'D' ? 'rust' : 'teal'
    // Raised utility booth, striped curb and a road limit line, leaving the ring clear.
    const a = x - 8.4
    S(a, 0, boothZ, 4.1, 3.42, 5.8, 'slab')
    B(a, 3.58, boothZ, 5.26, 0.36, 6.95, accent)
    B(a, 3.77, boothZ, 5.32, 0.085, 7.03, 'aluminum')
    B(a + 2.072, 1.89, boothZ, 0.11, 1.17, 5.12, 'glass')
    for (let j = -2; j <= 2; j++) B(a + 2.14, 1.89, boothZ + j * 1.19, 0.12, 1.27, 0.063, 'steel')
    for (const t of [-1, 1]) {
      B(a, 1.91, boothZ + t * 2.93, 3.52, 1.14, 0.14, 'glass')
      B(x, 0.02, z + t * 4, 5.92, 0.028, 0.19, 'ivory')
      C(a, 4.15, boothZ + t * 2.42, 0.095, 0.71, 'steel')
      C(a, 4.58, boothZ + t * 2.42, 0.185, 0.24, 'aqua')
      if (id === 'D') continue
      S(x + curb, 0, z + t * 6, 1, 1.1, 4.2, 'slab')
      B(x + curb, 1.14, z + t * 6, 1.09, 0.12, 4.26, accent)
      for (let j = 0; j < 3; j++) B(x + curb, 1.208, z + t * 6 + j - 1, 1.06, 0.023, 0.27, 'gold')
    }
    if (id === 'D') siding(api, x, z)
  }
}
