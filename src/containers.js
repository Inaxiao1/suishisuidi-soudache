import { box, cyl, bar, label, pbr, mat } from './render.js'
import { lipHeight } from './content/maps/furnishing.js'

// The two duffels share a rear flap and fabric construction.
export function softContainer(body, lid, name, materials) {
  const { steel, black, bronze, cream, safety, red, teal } = materials
  const field = name === '勘测包'
  const shell = pbr('fabric_leather_02', field ? 0xa7bc8a : 0x75b4d1, 0.73, 0.75, 0.04, 0.767)
  shell.color.multiplyScalar(2)
  const thread = mat(field ? 0x796648 : 0x253744, 0.11, 0.871)
  const belt = field ? safety : teal
  box(body, 0, 0.214, 0, 1.164, 0.41, 0.616, shell, 0.139)
  box(body, 0, 0.046, 0, 1.081, 0.079, 0.545, black, 0.036)
  for (const s of [-1, 1]) {
    box(body, s * 0.565, 0.226, 0, 0.138, 0.259, 0.479, thread, 0.055)
    box(body, s * 0.558, 0.337, 0, 0.165, 0.088, 0.492, shell, 0.039)
    for (const k of [-1, 1]) {
      box(body, s * 0.344, 0.219, k * 0.294, 0.086, 0.371, 0.055, belt, 0.013)
      box(body, s * 0.344, 0.228, k * 0.33, 0.097, 0.12, 0.033, black, 0.009)
      box(body, s * 0.344, 0.223, k * 0.352, 0.081, 0.046, 0.011, steel)
    }
    box(body, 0, 0.212, s * 0.302, 0.51, 0.227, 0.077, thread, 0.036)
    box(body, 0, 0.268, s * 0.341, 0.481, 0.118, 0.037, shell, 0.016)
    box(body, 0, 0.193, s * 0.351, 0.208, 0.073, 0.019, cream, 0.008)
    box(body, -0.132, 0.193, s * 0.351, 0.034, 0.073, 0.019, red)
    box(body, 0.11, 0.276, s * 0.37, 0.17, 0.018, 0.012, black)
  }
  box(body, 0, 0.41, 0, 1.031, 0.042, 0.541, black, 0.017)
  for (let i = -2; i <= 2; i++)
    box(body, i * 0.201, 0.419, 0, 0.172, 0.049, 0.407, i % 2 ? steel : thread, 0.018)
  box(lid, 0, 0.048, 0.332, 1.102, 0.139, 0.597, shell, 0.067)
  for (const s of [-1, 1]) {
    box(lid, s * 0.344, 0.107, 0.329, 0.093, 0.033, 0.531, belt, 0.01)
    bar(lid, [s * 0.293, 0.117, 0.337], [s * 0.164, 0.194, 0.337], 0.023, thread)
  }
  cyl(lid, 0, 0.196, 0.337, 0.027, 0.36, thread, 'x')
  if (field) {
    cyl(lid, 0, 0.14, 0.148, 0.079, 0.962, bronze, 'x')
    for (const s of [-1, 1]) cyl(lid, s * 0.331, 0.14, 0.148, 0.086, 0.078, thread, 'x')
    label(lid, 0, 0.123, 0.501, 0.392, 0.089, 'SURVEY  17', '#efe7c8', null, 0, true)
  }
}
// Model the support in the same local frame as its lid and interaction outline.
// Cloned bodies share the material batches, even on different storeys.
export function caseFurniture(body, name, rise, { steel, black, cream, wood, teal, bronze }) {
  if (!rise) return
  const low = name === '随行包' || name === '行李箱'
  const medical = name === '医疗箱'
  const lab = name === '数据终端' || name === '保险箱'
  const top = medical ? cream : low || lab ? wood : steel
  box(body, 0, -0.038, 0, 1.3, 0.076, 0.69, rise < 0.2 ? wood : top, 0.018)
  if (rise <= 0.39) {
    for (const k of [-1, 0, 1]) {
      box(body, k * 0.548, -(rise + 0.062) / 2, 0, 0.114, rise - 0.05, 0.638, low ? bronze : steel)
    }
    if (rise > 0.2) box(body, 0, -rise + 0.044, 0, 1.28, 0.06, 0.632, wood)
    return
  }
  box(body, 0, -rise * 0.53, 0, 1.25, rise - 0.09, 0.653, lab ? wood : black)
  box(body, 0, -rise + 0.039, 0, 1.16, 0.096, 0.574, black)
  const n = lab ? 2 : medical ? 3 : 1
  for (const s of [-1, 1]) {
    for (let j = 0; j < n; j++) {
      const h = (rise - 0.146) / n,
        x = s * 0.306,
        y = -0.078 - h * (j + 0.5)
      box(body, x, y, 0.327, 0.596, h - 0.014, 0.032, medical ? cream : lab ? teal : steel, 0.008)
      box(body, x, y + h * 0.22, 0.36, 0.196, 0.025, 0.044, lab ? bronze : black, 0.005)
    }
    if (medical)
      for (const k of [-1, 1]) cyl(body, s * 0.533, -rise + 0.071, k * 0.271, 0.07, 0.068, black, 'x')
  }
}

// The cavities and lid liners remain visible after a search. Hardware and
// partitions differ by use, while the common shell is built once per variant.
export function hardCase(body, lid, m, spec) {
  const { kind, footprint: [w, d, h] } = spec
  const med = kind === 'medicine',
    tool = kind === 'tool',
    travel = kind === 'travel',
    cargo = kind === 'cargo'
  const shell = med ? m.paper : tool ? m.medical : travel ? m.canvas : cargo ? m.sage : m.black
  const trim = travel ? m.tan : med ? m.medical : tool ? m.dark : m.silver
  const cut = lipHeight(spec)
  const top = h - cut,
    r = travel ? 0.035 : 0.012
  lid.position.set(0, cut, -d / 2)
  box(body, 0, 0.032, 0, w, 0.064, d, shell, 0.022)
  box(body, 0, 0.071, 0, w - 0.055, 0.022, d - 0.058, m.dark, 0.005)
  for (const s of [-1, 1]) {
    box(body, 0, cut / 2, s * (d / 2 - 0.02), w - 0.026, cut, 0.04, shell, r)
    box(body, s * (w / 2 - 0.021), cut / 2, 0, 0.042, cut, d - 0.024, shell, r)
    box(body, 0, cut - 0.018, s * (d / 2 - 0.015), w, 0.03, 0.036, trim, 0.004)
    box(body, s * (w / 2 - 0.015), cut - 0.018, 0, 0.035, 0.03, d, trim, 0.004)
    box(lid, 0, top / 2, d / 2 + s * (d / 2 - 0.024), w - 0.017, top, 0.048, shell, r)
    box(lid, s * (w / 2 - 0.023), top / 2, d / 2, 0.046, top, d - 0.024, shell, r)
    box(lid, s * w * 0.32, 0.017, d + 0.004, 0.067, 0.055, 0.024, m.black, 0.006)
    box(lid, s * w * 0.32, 0.021, d + 0.019, 0.051, 0.027, 0.008, m.silver, 0.003)
    box(body, s * w * 0.32, cut - 0.047, d * 0.5 + 0.009, 0.065, 0.063, 0.018, m.black, 0.006)
    box(body, s * w * 0.32, cut - 0.042, d * 0.5 + 0.024, 0.048, 0.056, 0.019, trim, 0.006)
    cyl(body, w * 0.28 * s, cut, -d / 2, 0.018, 0.127, m.steel, 'x', 10)
  }
  box(lid, 0, top - 0.028, d / 2, w - 0.039, 0.056, d - 0.043, shell, 0.016)
  box(lid, 0, top - 0.057, d / 2, w - 0.099, 0.018, d - 0.093, m.ink, 0.006)
  if (med) {
    for (const s of [-1, 1]) {
      box(lid, 0, top + 0.001, d / 2, s < 0 ? 0.23 : 0.071, 0.01, s < 0 ? 0.071 : 0.23, m.medical)
      box(body, s * 0.125, 0.154, 0, 0.013, 0.148, d - 0.076, m.paper)
      for (let j = -1; j <= 1; j++) cyl(body, s * 0.239, 0.138, 0.132 * j, 0.051, 0.098, m.cream, 'x', 14)
    }
    box(body, 0, 0.13, d * 0.5, 0.21, 0.046, 0.038, trim, 0.012)
    box(lid, 0, 0.021, 0.054, w - 0.12, 0.024, 0.028, trim)
  } else if (tool) {
    for (let j = -2; j <= 2; j++) box(body, j * 0.168, 0.155, 0, 0.012, 0.17, d - 0.078, m.steel)
    box(lid, 0, top - 0.007, d / 2, 0.42, 0.025, 0.138, m.black, 0.011)
    for (const s of [-1, 1]) {
      box(lid, s * 0.146, top + 0.023, d / 2, 0.038, 0.064, 0.038, m.steel, 0.005)
      box(lid, s * 0.343, top + 0.004, d / 2, 0.171, 0.022, d * 0.7, m.dark, 0.006)
      for (let i = -2; i <= 2; i++)
        box(lid, s * 0.343, top + 0.018, d / 2 + 0.068 * i, 0.132, 0.009, 0.024, m.steel)
    }
    cyl(lid, 0, top + 0.057, d / 2, 0.023, 0.317, m.dark, 'x', 14)
  } else if (travel) {
    for (const s of [-1, 1]) {
      box(lid, s * 0.254, top / 2, d / 2, 0.062, top + 0.012, d + 0.012, trim, 0.008)
      box(body, s * 0.254, cut / 2, 0, 0.062, cut, d + 0.013, trim, 0.007)
      box(body, s * 0.127, 0.082, d / 2 + 0.022, 0.024, 0.033, 0.052, trim)
      box(lid, 0, top - 0.068, d / 2, 0.819, 0.016, 0.036, m.canvas).rotation.y = s * 0.492
    }
    box(body, 0, 0.083, d / 2 + 0.054, 0.267, 0.033, 0.022, m.dark, 0.01)
    box(lid, 0.08, top + 0.004, d * 0.38, 0.173, 0.009, 0.086, m.paper, 0.003).rotation.y = 0.3
  } else {
    const lip = cargo ? 0.067 : 0.094
    for (let i = -2; i <= 2; i++) {
      box(lid, i * w * 0.159, top - 0.067, d * 0.5, 0.084, 0.019, d * 0.76, m.dark, 0.006)
      box(lid, i * w * 0.159, top + 0.005, d * 0.5, lip, 0.021, d * 0.811, cargo ? m.sage : m.steel, 0.009)
    }
    for (const s of [-1, 1]) {
      box(body, s * w * 0.49, cut * 0.52, 0, 0.062, 0.118, 0.236, m.dark, 0.018)
      box(body, s * w * 0.496, cut * 0.52, 0, 0.057, 0.036, 0.166, trim, 0.009)
      for (const t of [-1, 1]) {
        for (const [node, y, v, span] of [
          [body, cut / 2, t * d * 0.464, cut],
          [lid, top / 2, d / 2 + t * d * 0.464, top],
        ]) {
          box(node, s * w * 0.468, y, v, 0.091, span, 0.079, trim, 0.012)
          cyl(node, s * w * 0.471, y, v + t * 0.04, 0.009, 0.008, m.dark, 'z', 8)
        }
      }
    }
    box(body, 0, cut * 0.53, d / 2, 0.252, 0.109, 0.023, m.ink, 0.006)
    box(body, 0, cut * 0.53, d / 2 + 0.015, 0.207, 0.069, 0.008, m.cream)
    for (let j = 0; j < 16; j++)
      box(body, -0.071 + j * 0.009, cut * 0.53, d / 2 + 0.02, 0.002 + (j % 3) * 0.001, 0.042, 0.003, m.dark)
    if (!cargo)
      for (let i = -1; i <= 1; i++) box(body, i * 0.246, cut * 0.44, 0, 0.037, 0.186, d - 0.089, m.ink)
  }
}
