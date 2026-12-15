import * as T from 'three'
import { bar, batch, box, cyl, group, label, mat, mesh } from '../render.js'
import { garmentTrims } from '../couture.js'
import { headgear, rucksack } from '../wardrobe.js'
import { centerModel, thumbnails } from '../modelArt.js'

// Small presentation forms. The full-sized versions share their backing
// cloth with the skinned operator, and their buckles and trims with these.
function cap(g, m) {
  headgear(g, { ...m, cover: m.panel }, true, 0)
  const shell = mesh(
    g,
    new T.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.61),
    m.cloth,
    0,
    1.587,
    -0.008,
  )
  shell.scale.set(0.112, 0.109, 0.126)
  box(g, 0, 1.585, 0.096, 0.174, 0.016, 0.069, m.edge, 0.011)
  box(g, 0, 1.59, 0.101, 0.162, 0.012, 0.063, m.panel, 0.007)
  box(g, 0, 1.646, 0.104, 0.053, 0.031, 0.008, m.panel, 0.003).rotation.x = -0.38
  for (const s of [-1, 1]) {
    box(g, s * 0.071, 1.625, 0.079, 0.07, 0.029, 0.011, m.edge, 0.004).rotation.y = s * 0.72
    box(g, s * 0.066, 1.629, 0.091, 0.05, 0.014, 0.011, m.panel, 0.004).rotation.y = s * 0.72
    bar(g, [s * 0.098, 1.571, 0.059], [s * 0.047, 1.439, 0.085], 0.005, m.edge)
    bar(g, [s * 0.08, 1.516, -0.061], [s * 0.047, 1.439, 0.085], 0.004, m.buckle)
  }
  box(g, 0, 1.443, 0.082, 0.1, 0.018, 0.024, m.buckle, 0.006)
}
function carrier(g, m) {
  const { cloth, panel, edge, id } = m
  for (const sign of [-1, 1]) {
    const pad = group(g, 0, 1.114, 0.085 * sign)
    pad.scale.x = 0.93 + id * 0.025
    box(pad, 0, 0, 0, 0.288, 0.277, 0.05, edge, 0.023)
    box(pad, 0, 0.003, sign * 0.019, 0.276, 0.262, 0.034, cloth, 0.018)
    box(pad, 0, 0.112, sign * 0.011, 0.215, 0.129, 0.03, panel, 0.014)
    for (let j = 0; j < 4; j++) {
      box(pad, 0, j * 0.038 - 0.101, sign * 0.04, 0.255, 0.022, 0.008, panel, 0.003)
      for (let i = -3; i < 4; i++)
        box(pad, i * 0.033, j * 0.038 - 0.101, sign * 0.046, 0.003, 0.023, 0.004, cloth)
    }
    box(g, sign * 0.132, 1.061, 0, 0.04, 0.124, 0.182, edge, 0.013)
    box(g, sign * 0.143, 1.056, 0, 0.033, 0.11, 0.158, cloth, 0.009)
    for (let i = 0; i < 3; i++) box(g, sign * 0.156, 1.019 + i * 0.036, 0, 0.011, 0.018, 0.165, panel, 0.004)
  }
  box(g, 0, 1.224, 0.135, 0.154, 0.035, 0.014, edge, 0.004)
  label(g, 0, 1.223, 0.143, 0.126, 0.018, 'F A L C O N', '#d7d6c6')
}
function webbing(g, m) {
  box(g, 0, 1.107, 0.109, 0.212, 0.15, 0.027, m.panel, 0.009)
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      const brace = group(g, s * 0.079, 1.24, 0.039)
      brace.rotation.x = -side * 0.59
      brace.rotation.z = s * 0.18
      box(brace, 0, 0, 0, 0.042, 0.255, 0.018, m.cloth, 0.008)
      box(brace, 0, -0.029, 0.009 * side, 0.047, 0.044, 0.011, m.edge, 0.004)
      box(brace, 0, -0.03, 0.015 * side, 0.035, 0.016, 0.007, m.panel, 0.004)
      box(g, 0.1 * s, 1.337, 0.046, 0.044, 0.027, 0.072, m.cloth, 0.007)
    }
    box(g, s * 0.117, 1.082, 0.021, 0.053, 0.082, 0.133, m.edge, 0.009)
    box(g, s * 0.123, 1.092, 0.01, 0.059, 0.056, 0.164, m.cloth, 0.011)
    box(g, s * 0.055, 1.151, 0.139, 0.073, 0.099, 0.045, m.cloth, 0.009)
    box(g, s * 0.055, 1.16, 0.161, 0.066, 0.071, 0.008, m.panel, 0.005)
  }
  box(g, 0, 1.08, -0.032, 0.252, 0.076, 0.024, m.cloth, 0.009)
}
function caseModel(g, m) {
  const shell = mat(0x788034, 0.26, 0.58)
  const frame = mat(0x434826, 0.31, 0.56)
  const rail = mat(0x6d715f, 0.57, 0.5)
  const metal = mat(0xa2a28e, 0.74, 0.39)
  box(g, 0, 0, 0, 0.41, 0.205, 0.302, frame, 0.028)
  box(g, 0, 0.048, 0, 0.415, 0.084, 0.309, shell, 0.019)
  box(g, 0, 0.092, 0, 0.372, 0.019, 0.259, shell, 0.012)
  for (const y of [-0.077, -0.016, 0.007, 0.081]) {
    box(g, 0, y, 0, 0.428, 0.012, 0.316, y === 0.007 ? m.buckle : rail, 0.005)
    box(g, 0, y + 0.007, 0, 0.424, 0.005, 0.314, y === 0.007 ? m.edge : metal, 0.002)
  }
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      const x = s * 0.183,
        z = v * 0.134
      box(g, x, -0.016, z, 0.056, 0.164, 0.048, m.buckle, 0.009)
      for (const y of [-0.082, 0.076]) {
        box(g, x, y, z, 0.066, 0.045, 0.055, rail, 0.009)
        cyl(g, x, y + 0.024, z, 0.006, 0.005, metal)
        cyl(g, x, y, z + v * 0.028, 0.005, 0.003, m.buckle, 'z')
      }
      box(g, s * 0.124, 0.093, 0.012 * v, 0.029, 0.017, 0.273, rail, 0.004)
    }
    box(g, s * 0.126, 0.005, 0.16, 0.05, 0.082, 0.019, m.edge, 0.005)
    box(g, s * 0.126, 0.022, 0.169, 0.033, 0.055, 0.013, metal, 0.004)
    box(g, s * 0.126, 0.022, 0.176, 0.023, 0.026, 0.008, m.metal, 0.002)
    box(g, s * 0.055, -0.024, 0.161, 0.025, 0.046, 0.034, m.metal, 0.005)
    box(g, s * 0.055, -0.035, 0.182, 0.021, 0.023, 0.042, metal, 0.005)
    for (let j = 0; j < 4; j++) box(g, s * 0.209, -0.018, 0.077 - j * 0.052, 0.012, 0.13, 0.015, frame, 0.003)
  }
  box(g, 0, -0.035, 0.204, 0.12, 0.024, 0.02, m.buckle, 0.006)
  box(g, 0, 0.106, 0.066, 0.113, 0.004, 0.038, frame)
  label(g, 0.002, 0.109, 0.065, 0.092, 0.019, 'S W  /  17', '#d5d2bf', null, 0, true)
}
const orient = {
  safe: [0.59, -0.67, -0.11],
  vest: [0.19, -0.62, -0.05],
  pack: [0.26, Math.PI + 0.56, 0.05],
  rig: [0.22, -0.47, 0.04],
  helmet: [0.26, -0.93, -0.08],
}
export function garmentIcons(render, materials) {
  const stamp = thumbnails(render, 192, 192, true)
  const trim = garmentTrims(materials)
  const seen = new Set()
  return (root) => {
    let frames = 0
    for (const tile of root.querySelectorAll('canvas[data-dress]:not([data-ready])')) {
      const { dress: slot, styleId } = tile.dataset
      const key = slot + '/' + styleId
      if (frames >= 2 && !seen.has(key)) continue
      let surface
      stamp(tile, key, () => {
        const node = (surface = new T.Group())
        if (slot === 'safe') caseModel(node, materials)
        else {
          const m = trim(node, slot, Number(styleId))
          if (slot === 'helmet') cap(node, m)
          if (slot === 'vest') carrier(node, m)
          if (slot === 'rig') webbing(node, m)
          if (slot === 'pack') rucksack(node, { ...m, web: m.panel, bag: m.cloth, stripe: m.trim }, true)
        }
        batch(node)
        node.rotation.set(...orient[slot], 'XYZ')
        seen.add(key)
        frames++
        return centerModel({ root: node })
      })
      // The render target is cached as pixels, all mesh materials are shared.
      surface?.traverse((o) => o.geometry?.dispose())
    }
  }
}
