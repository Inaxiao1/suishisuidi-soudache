import { junctions } from './junctions.js'
import { surveyTeams } from './markers.js'
import { westWard,embankment } from './clinic.js'
import { floodArchive } from './records.js'
import { districtsOutside } from './outskirts.js'
import { landmarks } from './landmarks.js'
import { streets } from './street.js'
import {
  inner as bounds,
  blocks,
  canal,
  bridges,
  lines,
  depth,
  shafts,
  courtyardShafts,
  relays,
  roadsX,
  roadsZ,
} from './basin.js'
import { campuses } from './campus.js'
import { canalDistrict } from './canalDistrict.js'
import { northWorks } from './northWorks.js'

// Cut true openings. Rendering, floor sampling and visibility all consume the same rectangles.
export function tile(x1, x2, z1, z2, holes, emit) {
  const cuts = [z1, z2, ...holes.flatMap((h) => [h[2], h[3]])]
    .filter((n) => n >= z1 && n <= z2)
    .sort((a, b) => a - b)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i]
    if (b <= a) continue
    let l = x1
    for (const [x, r, s, t] of [...holes].sort((u, v) => u[0] - v[0])) {
      if (s >= b || t <= a || r <= x1 || x >= x2) continue
      if (x > l) emit(l, x, a, b)
      l = Math.max(l, r)
    }
    if (l < x2) emit(l, x2, a, b)
  }
}

export function landscape(draw, add) {
  const { B, C, L } = draw
  const steps = [],
    decks = []
  function S(x, y, z, w, h, d, m, kind = 1) {
    if (m) B(x, y + h / 2, z, w, h, d, m)
    return add(x, z, w, d, h, y, kind)
  }
  function floor(x1, x2, z1, z2, y, m, holes = [], thick = 0.26) {
    tile(x1, x2, z1, z2, holes, (l, r, t, b) => {
      const rect = S((l + r) / 2, y - thick, (t + b) / 2, r - l, thick, b - t, m, 0)
      rect.deck = true
      decks.push(rect)
    })
  }
  function rail(x, y, z, len, across = true, tone = 'gold', tall = 1.06) {
    S(x, y, z, across ? len : 0.11, tall, across ? 0.11 : len, null, 0)
    const n = Math.ceil(len / 2.5)
    for (let j = 0; j <= n; j++) {
      const u = len * (j / n - 0.5)
      B(x + (across ? u : 0), y + tall / 2, z + (across ? 0 : u), 0.075, tall, 0.075, 'steel')
    }
    for (const h of [0.45, 1]) B(x, y + tall * h, z, across ? len : 0.07, 0.061, across ? 0.07 : len, tone)
  }
  function stair(x, y, z, dir, rise, length, width) {
    const count = Math.ceil(rise / 0.2),
      run = length / count
    for (let i = 0; i < count; i++) {
      const h = (rise * (i + 1)) / count,
        a = z + dir * run * (i + 0.5)
      const thick = y > 0 ? Math.min(h, 0.32) : h
      S(x, y + h - thick, a, width, thick, run + 0.0001, 'floor', 0).stairs = true
      B(x, y + h - 0.014, a - dir * (run * 0.5 - 0.015), width, 0.04, 0.05, i % 4 ? 'steel' : 'gold')
      if (i % 4 === 0)
        for (const s of [-1, 1]) B(x + s * width * 0.5, y + h + 0.48, a, 0.055, 0.96, 0.055, 'steel')
    }
    for (const s of [-1, 1]) {
      const cx = x + s * (width / 2 + 0.035)
      for (const h of [0.5, 1.04])
        B(
          cx,
          y + rise / 2 + h,
          z + (dir * length) / 2,
          0.066,
          0.064,
          Math.hypot(length, rise),
          'gold',
          0,
          -dir * Math.atan2(rise, length),
        )
      for (let k = 0; k < 6; k++) {
        const h = ((k + 1) * rise) / 6 + 0.92
        add(cx, z + (dir * length * (k + 0.5)) / 6, 0.09, length / 6, h, y, 0)
      }
    }
    steps.push({ x, z, y, dir, length, rise, width })
  }
  const cutouts = shafts.map(({ x, top, foot }) => [x - 1.9, x + 1.9, Math.min(top, foot), Math.max(top, foot)])
  const canalCut = [-bounds.x - 1, bounds.x + 1, canal.z - canal.half, canal.z + canal.half]
  tile(-bounds.x, bounds.x, -bounds.z, bounds.z, [...cutouts, canalCut], (l, r, t, b) => {
    const x = (l + r) / 2,
      z = (t + b) / 2
    B(x, -0.214, z, r - l, 0.36, b - t, 'gravel')
    add(x, z, r - l, b - t, 0.36, -0.36, 0).ground = true
  })
  for (const side of [-1, 1]) {
    for (const [start, end] of side < 0
      ? [
          [-153, -108],
          [-73, -35],
          [14, 47],
          [96, 111],
        ]
      : [
          [-127, -118],
          [-78, -44],
          [-39, -25],
          [8, 50],
          [72, 125],
          [143, 151],
        ]) {
      S(180 * side, 0, (start + end) / 2, 0.8, 4.4, end - start, 'slab')
      for (let i = start + 1; i < end; i += 9) B(179.5 * side, 2.3, i, 0.97, 4.8, 0.95, 'cement')
    }
    for (const [start, end] of side < 0
      ? [
          [-180, -125],
          [-105, -71.5],
          [-60.5, -9],
          [9, 105],
          [125, 180],
        ]
      : [
          [-137, -127],
          [-79, -48],
          [27, 57],
          [136, 155],
        ]) {
      S((start + end) / 2, 0, 156 * side, end - start, side < 0 ? 4 : 3, 0.8, 'cement')
    }
  }
  // Service roads intersect in full-width junctions. No geometry crosses a stair opening.
  for (const x of roadsX) {
    for (const [a, b] of [
      [-156, -73],
      [-53, 156],
    ]) {
      B(x, -0.049, (a + b) / 2, 11, 0.1, b - a, 'road')
      for (const s of [-1, 1]) B(x + s * 5.02, 0.013, (a + b) / 2, 0.113, 0.018, b - a, 'cream')
      for (let z = a + 3; z < b - 2; z += 6) {
        if ((!x && Math.abs(z) < 44) || roadsZ.some((r) => Math.abs(z - r) < 7)) continue
        B(x, 0.011, z, 0.14, 0.022, 3, 'gold')
      }
    }
  }
  for (const z of roadsZ) {
    const width = z === -7 ? 9 : 8
    tile(-180, 180, z - width / 2, z + width / 2, cutouts, (a, b, t, u) => {
      B((a + b) / 2, -0.04, (t + u) / 2, b - a, 0.09, u - t, 'road')
    })
    for (let x = -177; x <= 177; x += 6) {
      if (roadsX.some((r) => Math.abs(x - r) < 7) || (Math.abs(z + 97) < 1 && Math.abs(Math.abs(x) - 65) < 6))
        continue
      B(x, 0.015, z, 2.9, 0.016, 0.13, 'cream')
      for (const s of [-1, 1]) B(x, 0.015, z + s * (width * 0.5 - 0.45), 6, 0.015, 0.105, 'gold')
    }
  }
  // The aqueduct is interrupted only by three vehicle decks and two footbridges.
  B(0, -2.45, -63, 360, 0.18, 20, 'water')
  floor(-180, 180, -73, -53, -3, 'cement')
  const gaps = bridges.map(([x, w]) => [x - w / 2, x + w / 2, -74, -52])
  tile(-180, 180, -73, -53, gaps, (a, b) => {
    const x = (a + b) / 2,
      w = b - a
    // A non-walkable water volume below the visible lip.
    add(x, -63, w, 20, 1.2, -0.25, 0).water = true
    for (const side of [-1, 1]) {
      S(x, -2.98, -63 + side * 9.83, w, 3.62, 0.36, 'slab')
      B(x, 0.665, -63 + side * 9.83, w, 0.113, 0.45, 'gold')
      rail(x, 0.7, -63 + side * 9.83, w, true, 'steel', 0.51)
      for (let pos = a + 2; pos < b; pos += 6) {
        B(pos, -1, -63 + side * 9.44, 0.76, 3.8, 0.75, 'cement')
        B(pos, 0.72, -63 + side * 9.44, 0.8, 0.32, 0.8, 'steel')
        B(pos, 1, -63 + side * 9.44, 0.38, 0.28, 0.38, 'aqua')
        C(pos, -1.1, -63 + side * 9, 0.43, 1.2, 'rust', 'z')
      }
    }
  })
  for (const [x, w] of bridges) {
    floor(x - w / 2, x + w / 2, -73, -53, 0, 'checker', [], 0.62)
    for (const s of [-1, 1]) {
      const h = x + s * (w / 2 - 0.18)
      rail(h, 0, -63, 20, false)
      B(h, 0.012, -63, 0.34, 0.018, 20, 'gold')
      if (w > 6)
        for (let j = 0; j < 4; j++) {
          const z = -72.5 + j * 6.3
          S(h, 0, z, 0.45, 5.6, 0.41, 'teal')
          B(h, 4.75, z, 0.52, 0.48, 0.45, 'light')
          if (j < 3) B(h, 2.76, z + 3.15, 0.23, 0.28, 8, 'teal', 0, j % 2 ? 0.68 : -0.68)
        }
      if (w > 6) {
        B(h, 5.67, -63, 0.65, 0.5, 20, 'teal')
        B(x, 5.72, -63 + 9 * s, w, 0.52, 0.55, 'teal')
        S(x + s * (w * 0.5 - 2.3), 0, -63 + s * 4, 3.6, 1.08, 1.3, 'slab')
        for (let j = -2; j <= 2; j++)
          B(x + s * (w * 0.5 - 2.3) + j * 0.63, 0.7, -63 + s * 4 + 0.66, 0.32, 0.41, 0.02, 'gold', 0, 0, -0.33)
      }
    }
    L(
      x,
      5.67,
      -53.68,
      Math.min(6, w),
      0.79,
      x === 0 ? '中桥   /   01   CONTROL' : x < 0 ? '西岸   /   WEST' : '东岸   /   EAST',
      'teal',
    )
  }
  const api = { ...draw, add, S, rail, stair, floor }
  surveyTeams(api)
  tunnels(api)
  floodArchive(api)
  campuses(api)
  northWorks(api)
  canalDistrict(api)
  outside(api)
  streets(api)
  landmarks(api)
  junctions(api)
  districtsOutside(api)
  return { steps, decks, valley: true }
}

function tunnels({ S, B, C, L, stair, floor, rail }) {
  const D = depth
  // Two longitudinal galleries with three cross passages. Junction walls have real gaps.
  for (const s of [-1, 1]) {
    const x = s * 82
    floor(x - 4, x + 4, -89, 91, D, 'floor')
    S(x + s * 3.9, D, 1, 0.2, 5.65, 180, 'cement')
    for (const [a, b] of [
      [-81, 17],
      [25, 83],
    ])
      S(x - s * 3.9, D, (a + b) / 2, 0.2, 5.65, b - a, 'cement')
    for (const z of [-89, 91]) S(x, D, z, 8, 5.65, 0.25, 'slab')
    for (let z = -78; z < 84; z += 10) {
      if (Math.abs(z - 21) < 6) continue
      bay(x, z, false, z < -46 && z > -80)
    }
    for (const z of [-85, 21, 87])
      L(x, -3.6, z + 3.75, 5, 0.89, (s < 0 ? '西' : '东') + '线    /    B1   →', 'teal', Math.PI)
  }
  for (const z of lines) {
    floor(-78, 78, z - 4, z + 4, D, 'checker')
    const side = z < 0 ? -1 : 1
    // Recessed equipment rooms provide a second path around each main corridor.
    const north = z < 0,
      south = z === 87,
      center = north || south ? 0 : -24
    const back = north ? -73.5 : south ? 68 : 5
    const threshold = z - 4 * side
    const d = Math.abs(back - threshold),
      mid = (threshold + back) / 2
    const color = north ? 'rust' : south ? 'teal' : 'gold'
    const title = north ? '北区   /   增压泵房' : south ? 'E    /    货运升降台' : '中央   /   通信机房'
    for (const [a, b] of [
      [-78, center - 12],
      [center - 8, center + 8],
      [center + 12, 78],
    ]) {
      S((a + b) / 2, D, z - 3.9 * side, b - a, 5.65, 0.2, 'cement')
    }
    floor(center - 16, center + 16, Math.min(back, threshold), Math.max(back, threshold), D, 'checker')
    S(center, D, back, 32, 5.65, 0.3, 'slab')
    B(center, -4.67, back + 0.16 * side, 32, 0.67, 0.06, color)
    L(center, -2.02, back + 0.18 * side, 8.16, 1.12, title, color, north ? Math.PI : 0)
    L(center, -3.82, threshold + 0.23 * side, 6.3, 0.94, title, color, north ? Math.PI : 0)
    for (const s of [-1, 1]) {
      S(center + 16 * s, D, mid, 0.3, 5.65, d, 'cement')
      const x = center + 10 * s
      B(x, -1.68, threshold, 4.32, 1.98, 0.52, color)
      for (const a of [-1, 1]) {
        B(x + 2.09 * a, -4.34, threshold, 0.21, 3.32, 0.59, 'steel')
        B(x + 2.09 * a, -3.63, threshold + 0.3 * side, 0.21, 1.47, 0.08, 'aqua')
        C(center + 15 * s, -2.15, mid + 0.56 * a, 0.18, 3.15, 'rust')
      }
      L(
        x,
        -2.09,
        threshold + 0.28 * side,
        3.7,
        0.63,
        south ? '↗   E    LIFT' : '▼    B1    ' + (north ? '01' : '02'),
        color,
        north ? Math.PI : 0,
      )
      for (let i = 0; i < 6; i++) {
        B(x - 1.75 + 0.68 * i, D + 0.021, threshold, 0.3, 0.034, 1.1, 'gold', 0.54)
      }
      S(center + s * 6, D, mid, 0.77, 5.69, 0.88, 'slab')
      B(center + s * 6, -4.39, mid, 0.84, 0.82, 0.94, color)
      B(center + s * 7, -1.13, mid, 11, 0.42, 0.55, 'steel')
      B(center + s * 7, -1.38, mid, 6.75, 0.096, 0.48, 'light')
      if (north) {
        for (const a of [3, 10, 13]) {
          const cx = center + s * a
          C(cx, -4.57, back - 2.23, 1.21, 2.5, 'teal')
          S(cx, D, back - 2.23, 2.28, 2.75, 2.28, null)
          for (const y of [-5.6, -4.65, -3.39]) C(cx, y, back - 2.23, 1.27, 0.144, 'gold')
          C(cx, -2.61, back - 2.23, 0.49, 1.6, 'steel')
          C(cx, -1.91, back - 1.3, 0.49, 2.5, 'rust', 'z')
        }
      } else if (south) {
        for (let j = 0; j < 5; j++) {
          B(s * 3.61, -3.5, 74.2 + j * 1.09, 0.18, 4.6, 0.14, 'steel')
          B(s * 3.61, -3.5, 74.2 + j * 1.09, 0.14, 3.23, 0.13, 'gold', 0.34)
        }
        S(s * 3.62, D, 76.38, 0.18, 4.62, 4.82, 'steel')
        B(s * 3.49, -3.84, 76.38, 0.14, 0.62, 4.92, 'gold')
        B(s * 1.56, -4.09, 71.73, 3.07, 3.77, 0.16, 'steel')
        S(s * 1.56, D, 71.73, 3.07, 3.77, 0.16, null)
        B(s * 1.6, -3.71, 71.83, 2.4, 0.23, 0.08, 'aqua')
        B(s * 3.21, -3.19, 72.2, 0.4, 5.51, 0.4, 'gold')
        for (let j = 0; j < 3; j++) B(s * 2.6, -1.77, 73 + j * 2, 0.24, 0.11, 1.67, 'light')
        S(s * 11, D, 71.61, 5, 1.46, 1.87, 'sage')
      } else {
        for (let j = 0; j < 5; j++) {
          const cx = center + s * (j * 1.65 + 5)
          S(cx, D, 7.1, 1.51, 3.38, 1.02, 'black')
          for (let h = 0; h < 8; h++) {
            B(cx, -5.58 + h * 0.36, 7.62, 1.36, 0.254, 0.05, 'steel')
            B(cx + s * 0.47, -5.57 + h * 0.36, 7.66, 0.17, 0.07, 0.04, h % 3 ? 'aqua' : 'beacon')
          }
        }
        S(center + s * 2, D, 13.5, 2.85, 1.02, 1.34, 'teal')
        B(center + s * 2, -4.45, 13.5, 1.57, 0.92, 0.16, 'black')
        B(center + s * 2, -4.45, 13.59, 1.44, 0.78, 0.04, 'screen')
      }
    }
    if (south) {
      B(0, -5.979, 75.3, 7.1, 0.04, 7.14, 'checker')
      B(0, -1.58, 75.3, 7.1, 0.39, 7.14, 'teal')
    }

    for (const [a, b] of [
      [-78, -67],
      ...(north ? [[-63,-10],[-6,6],[10,63]] : [[-63,63]]),
      [67, 78],
    ])
      S((a + b) / 2, D, z + 3.9 * side, b - a, 5.65, 0.2, 'slab')
    for (let x = -75; x <= 75; x += 10) {
      if (Math.abs(x) === 65 || Math.abs(x - center) < 14) continue
      bay(x, z, true, false)
    }
    for (const x of [-57, -30, 30, 57])
      L(
        x,
        -3.43,
        z + side * 3.77,
        5.3,
        1,
        z === 87 ? '◆   E    /    升降台' : z < 0 ? 'B1    /    北线引水' : 'B1    /    中央检修',
        'teal',
        side > 0 ? Math.PI : 0,
      )
  }
  for (const { x, top, foot, dir, z } of courtyardShafts) {
    floor(x - 2, x + 2, Math.min(foot, z + 4 * dir), Math.max(foot, z + 4 * dir), D, 'floor')
    stair(x, D, foot, dir, 6, 12, 3.8)
    for (const s of [-1, 1]) {
      S(x + s * 1.99, D, z + 13 * dir, 0.19, 7, 18, 'slab')
      B(x + s * 1.99, 1, z + 16 * dir, 0.27, 0.2, 12, 'gold')
      B(x + s * 2.08, 2, top, 0.29, 4, 0.36, 'teal')
      C(x + s * 1.76, -2.85, z + 6.8 * dir, 0.085, 5.5, 'gold', 'z')
    }
    S(x, 0, foot, 4, 1.2, 0.24, 'slab')
    B(x, 1.27, foot, 4.18, 0.12, 0.29, 'gold')
    B(x, 3.68, top, 4.7, 1, 0.5, 'teal')
    for (const s of [-1, 1])
      L(x, 3.68, top + s * 0.26, 4.4, 0.76, 'B1    ↓    检修隧道', 'teal', s < 0 ? Math.PI : 0)
    B(x, 3.14, top, 3.2, 0.075, 0.26, 'light')
    L(x, -3.05, foot - dir * 0.29, 3, 0.72, '↑   地面    /    1F', 'green', dir > 0 ? Math.PI : 0)
    B(x, -3.05, foot, 3.8, 0.8, 0.44, 'teal')
    B(x, -0.32, z + 7 * dir, 2.8, 0.14, 0.25, 'light')
  }
  for (const [i, { x, z }] of relays.entries()) {
    S(x, D, z, 1.1, 2.2, 1.4, 'teal')
    const s = i ? -1 : 1
    B(x + s * 0.56, D + 1.4, z, 0.02, 0.64, 0.86, 'aqua')
    L(x + s * 0.58, D + 1.43, z, 0.79, 0.42, 'F  /  供电', 'green', (s * Math.PI) / 2)
    L(x + s * 0.58, D + 1.88, z, 1.1, 0.21, 'E    POWER', 'gold', (s * Math.PI) / 2)
  }
  function bay(x, z, across, low) {
    const h = low ? -3.35 : -0.61
    function part(u, y, v, w, dy, d, m) {
      B(x + (across ? u : v), y, z + (across ? v : u), across ? w : d, dy, across ? d : w, m)
    }
    for (const s of [-1, 1]) {
      part(0, (D + h) * 0.5, 3.59 * s, 0.4, h - D, 0.43, 'steel')
      part(0, D + 0.52, 3.7 * s, 10, 0.17, 0.1, 'gold')
      part(0, D + 0.06, s * 2.49, 9.5, 0.035, 0.12, 'cream')
      part(0, D + 1.69, s * 3.31, 0.22, 0.17, 0.18, 'aqua')
      for (let k = 0; k < 3; k++)
        C(
          x + (across ? 0 : s * (2.55 + k * 0.34)),
          h - 0.22,
          z + (across ? s * (2.55 + k * 0.34) : 0),
          0.135,
          10,
          k ? 'steel' : 'rust',
          across ? 'x' : 'z',
        )
    }
    part(0, h, 0, 0.42, 0.26, 7.64, 'steel')
    part(0, h - 0.155, 0, 0.35, 0.061, 2.95, 'light')
    if (!low) {
      const dir = (x + z) % 4 < 0 ? -1 : 1
      const cx = x + (across ? 1.75 : dir * 2.59),
        cz = z + (across ? dir * 2.59 : 1.75)
      S(cx, D, cz, 1.27, 1.42, 1.36, 'sage')
      for (const h of [-5.86, -4.66]) B(cx, h, cz, 1.34, 0.13, 1.43, 'steel')
      for (const s of [-1, 1]) B(cx + s * 0.41, D + 0.69, cz, 0.084, 1.37, 1.39, 'gold')
      B(cx, -5.27, cz + 0.695, 0.42, 0.26, 0.03, 'cream')
      if ((x + z) % 3 === 0) {
        part(-0.97, -3.96, 3.31 * dir, 1.7, 2.11, 0.57, 'teal')
        for (let i = -2; i <= 2; i++) part(-0.97, -4 + i * 0.26, 2.99 * dir, 1.35, 0.11, 0.081, 'steel')
        part(-0.97, -3.03, 2.98 * dir, 1.25, 0.13, 0.08, 'beacon')
      }
    }
  }
}
function outside(api) {
  const { B,S,C,L,asset,rail,floor }=api
  const pi = Math.PI
  let seed = 839
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Trains and sidings at the south wall.
  for (const z of [143, 150]) {
    for (const a of [-0.85, 0.85]) B(-20, 0.095, z + a, 266, 0.13, 0.094, 'steel')
    for (let x = -153; x < 112; x += 1.25) B(x, 0.023, z, 0.22, 0.07, 2.76, 'wood')
    for (let x = -135; x <= 111; x += 16) {
      if (r() < 0.36 || Math.abs(x) < 10) continue
      S(x, 0.04, z, 14.5, 1.24, 3.04, 'black')
      B(x, 1.165, z, 14.8, 0.17, 3.34, 'gold')
      for (const u of [-6, -4, 4, 6])
        for (const s of [-1, 1]) C(x + u, 0.51, z + s * 1.5, 0.46, 0.36, 'steel', 'z')
      if (r() < 0.5) freight(x, z, 1.3, true, r() > 0.5 ? 'rust' : 'blue')
      else {
        C(x, 2.79, z, 1.51, 13.8, 'cream', 'x')
        addTank(x, 1.28, z)
        for (const u of [-5, 0, 5]) C(x + u, 2.79, z, 1.56, 0.25, 'teal', 'x')
        C(x, 4.39, z, 0.65, 0.37, 'steel')
        L(x - 2, 2.8, z - 1.515, 2.7, 0.69, 'HYDRA', 'teal', pi)
      }
    }
  }
  function addTank(x, y, z) {
    S(x, y, z, 13.8, 2.87, 2.9, null, 0)
  }
  function freight(x, z, y, wide, tone) {
    const piece = (u, h, v, l, dy, w, m) =>
      B(x + (wide ? u : v), y + h, z + (wide ? v : u), wide ? l : w, dy, wide ? w : l, m)
    S(x, y, z, wide ? 11.9 : 2.85, 2.77, wide ? 2.85 : 11.9, tone)
    for (const s of [-1, 1]) {
      for (let j = 0; j < 27; j++) piece(j * 0.428 - 5.56, 1.41, s * 1.436, 0.129, 2.47, 0.068, tone)
      for (const h of [0.088, 2.69]) piece(0, h, s * 1.423, 12, 0.175, 0.13, 'steel')
      for (let k = -1; k <= 1; k += 2) {
        piece(5.96 * s, 1.38, k * 0.68, 0.071, 2.58, 1.27, tone)
        piece(6.038 * s, 1.37, k * 0.63, 0.052, 2.49, 0.048, 'cream')
        piece(6.05 * s, 1.21, k * 0.72, 0.055, 0.05, 0.54, 'cream')
        piece(5.88 * k, 1.4, 1.41 * s, 0.132, 2.8, 0.167, 'steel')
      }
      if (wide) L(x + 2.7, y + 1.65, z + 1.487 * s, 4.2, 0.9, 'R / 17   HYDRA', null, s > 0 ? 0 : pi)
      else L(x + s * 1.487, y + 1.65, z + 2.7, 4.2, 0.9, 'R / 17   HYDRA', null, (s * pi) / 2)
    }
  }
  for (const [x, z, k, n] of [
    [60, 55, 1, 1],
    [74, 49, 1, 2],
    [88, 54, 1, 1],
    [104, 39, 0, 2],
    [100, 52, 1, 1],
    [130, 45, 0, 2],
    [135, 45, 0, 1],
    [152, 52, 1, 2],
    [166, 43, 0, 1],
    [129, 107, 1, 2],
    [145, 107, 1, 2],
    [139, 117, 0, 1],
    [154, 117, 0, 1],
    [132, 126, 1, 1],
    [-89, 77, 1, 1],
    [-71, 77, 1, 2],
    [-126, 120, 0, 1],
    [-164, 90, 0, 2],
    [-130, 69, 1, 1],
    [-91, 126, 1, 2],
    [-95, -82, 1, 1],
    [86, -85, 1, 2],
    [134, -83, 1, 1],
    [-39, -85, 1, 1],
    [40, -85, 1, 2],
    [155, -49, 1, 1],
    [-101, -47, 1, 1],
    [55, 8, 0, 1],
    [-55, -23, 0, 1],
    [-55, 18, 0, 2],
    [-74, 47, 1, 1],
    [-126, 31, 0, 1],
    [30, 50, 1, 1],
    [-26, 51, 1, 1],
  ])
    for (let j = 0; j < n; j++)
      freight(x, z, 2.78 * j, k, ['rust', 'sage', 'blue', 'gold'][Math.floor(r() * 4)])
  // Portal crane straddling the eastern apron.
  for (const x of [128, 159])
    for (const z of [99, 121]) {
      S(x, 0, z, 1.6, 15, 1.8, 'gold')
      B(x, 1.3, z, 1.86, 1.76, 2, 'black')
      B(x, 14.4, 110, 1.95, 1.25, 27, 'gold')
      B(x, 13.7, z + (110 - z) * 0.23, 1.08, 0.69, 7.85, 'gold', 0, z < 110 ? -0.7 : 0.7)
    }
  for (const z of [106, 114]) {
    B(143.5, 16, z, 38, 1.95, 1.82, 'gold')
    for (let x = 127; x <= 158; x += 4) B(x, 16, z, 0.38, 3.85, 1.95, 'steel', 0, 0, 0.96)
  }
  B(145, 15.3, 110, 5, 1.4, 11, 'steel')
  for (const x of [143.6, 146.4]) C(x, 11, 110, 0.057, 8, 'black')
  B(145, 7, 110, 4.4, 0.81, 1.4, 'gold')
  L(144, 16, 105, 8, 1.35, '62  /  PORT', 'teal', pi)
  // Pressure vessels, finned transformers and labelled service lanes.
  for (const [x, z, h] of [
    [-166, -34, 10],
    [-57, -136, 14],
    [54, -135, 17],
    [-132, -139, 11],
    [164, -29, 14],
    [164, -16, 9],
    [-167, 15, 11],
    [-54, 116, 8],
    [60, 72, 8],
    [166, 75, 10],
  ]) {
    C(x, h / 2, z, 4.42, h, 'cement')
    S(x, 0, z, 7.92, h, 7.92, null)
    for (const y of [0.34, h * 0.5, h - 0.63]) C(x, y, z, 4.5, 0.45, 'rust')
    C(x, h + 0.1, z, 4.51, 0.21, 'steel')
    for (let j = 0; j < 16; j++)
      B(x + Math.sin((j * pi) / 8) * 4.28, h + 0.72, z + Math.cos((j * pi) / 8) * 4.28, 0.073, 1, 0.073, 'gold')
    L(x, h * 0.61, z + 4.44, 3.1, 1.1, 'R ' + Math.abs(x), 'teal')
    C(x + 4.6, h * 0.5, z, 0.25, h + 0.8, 'rust')
  }
  for (const [x, z] of [
    [-102, -139],
    [65, -132],
    [125, -49],
    [77, -49],
    [61, -15],
    [59, 9],
    [-102, 39],
    [-157, 35],
    [-69, -140],
    [167, 18],
    [-164, -7],
  ]) {
    S(x, 0, z, 5, 3.5, 4, 'sage')
    for (let j = -6; j <= 6; j++)
      for (const s of [-1, 1]) B(x + j * 0.33, 1.63, z + s * 2.15, 0.086, 2.7, 0.55, 'teal')
    for (let j = -1; j <= 1; j++) {
      C(x + j * 1.66, 4.28, z, 0.145, 1.77, 'black')
      for (let k = 0; k < 6; k++) C(x + j * 1.66, 3.7 + k * 0.218, z, 0.36, 0.086, 'cream')
    }
    L(x, 2, z + 2.44, 1.5, 0.79, '⚡  10 kV', 'gold')
  }
  // Covered market and bus shelters around the middle ring.
  for (const [x, z] of [
    [-38, 80],
    [31, 77],
    [59, -36],
    [104, 8],
    [-104, -15],
    [-134, 41],
    [-35, -137],
    [34, -139],
    [-84, 55],
    [25, 124],
  ]) {
    const col = r() > 0.4 ? 'rust' : 'mint'
    if(x===-35&&z===-137)continue
    if(x===-134&&z===41){westWard(api);continue}
    for (let s of [-1, 1]) for (let a of [-1, 1]) S(x + 5.5 * s, 0, z + 2 * a, 0.16, 3.45, 0.16, 'steel')
    B(x, 3.47, z, 12, 0.18, 5, col)
    for (let j = 0; j < 11; j++) B(x - 5.5 + j * 1.1, 3.58, z, 0.55, 0.052, 5, 'cream')
    S(x - 2, 0, z, 5, 1.12, 1.09, 'wood')
    B(x - 2, 1.15, z, 5.3, 0.11, 1.3, 'steel')
    for (let i = 0; i < 6; i++) B(x - 4 + i * 0.75, 1.36, z, 0.63, 0.38, 0.85, i % 2 ? 'wood' : 'sage')
    asset('wooden_crate_01', x + 3, 0, z, 1.45, 0.11)
    S(x + 3, 0, z, 1.33, 1.36, 1.33, null)
  }
  // Barrier islands, lighting columns, staged deliveries and local vegetation.
  for (const x of roadsX)
    for (let z = -142; z < 144; z += 16) {
      if ((Math.abs(z) < 46 && x === 0) || Math.abs(z + 63) < 12 || roadsZ.some((v) => Math.abs(v - z) < 6))
        continue
      const dir = r() > 0.5 ? 1 : -1,
        px = x + dir * 6.36
      C(px, 4.32, z, 0.112, 8.64, 'steel')
      B(px - dir, 8.57, z, 2.12, 0.12, 0.15, 'steel')
      B(px - dir * 1.92, 8.47, z, 1.06, 0.17, 0.49, 'light')
      if (r() < 0.74) {
        S(px - dir * 3, 0, z, 3.67, 0.94, 0.58, 'slab')
        for (let i = -2; i <= 2; i++) B(px - dir * 3 + i * 0.68, 0.64, z + 0.296, 0.32, 0.24, 0.02, 'gold')
      }
    }
  for (const [x, z] of [
    [-50, 6],
    [52, -14],
    [100, -2],
    [-103, 8],
    [31, 67],
    [-48, 123],
    [-150, 64],
    [87, 42],
    [166, 88],
    [166, 8],
    [135, -46],
    [-6, -109],
    [12, -84],
    [88, -139],
    [-99, 130],
    [-162, -50],
    [123, -119],
    [149, 130],
    [-32, 91],
  ]) {
    S(x, 0, z, 3.65, 1.45, 1.45, null, 1)
    for (const s of [-1, 1]) {
      asset('wooden_military_crate', x + s * 0.91, 0, z, 1.84, 0)
      if (s > 0) asset('wooden_military_crate', x + s * 0.91, 0.88, z, 1.71, 0.09)
    }
  }
  for (const [x, z] of [
    [-60, 59],
    [58, 67],
    [120, 126],
    [45, -115],
    [-95, -98],
    [121, -90],
    [-126, 3],
    [95, 0],
    [-13, 120],
    [24, 69],
    [-84, -45],
    [126, -41],
  ]) {
    asset('portable_generator', x, 0, z, 2.82, 0)
    S(x, 0, z, 2.72, 1.53, 1.34, null)
  }
  for (let i = 0; i < 132; i++) {
    const x = (i % 2 ? 1 : -1) * (170 + r() * 8),
      z = r() * 292 - 146
    if (
      roadsZ.some((a) => Math.abs(a - z) < 7) ||
      Math.abs(z + 63) < 13 ||
      Math.abs(z + 129) < 8 ||
      Math.abs(z - 112) < 6
    )
      continue
    embankment(api,x,z,8+r()*26,r()*6)
    if (i % 3) asset('shrub_03', x - 2, 0.03, z + 1, 2 + r() * 2, r() * 6, i % 4)
  }
  for (const x of [-157, -124, -105, -55, 55, 106, 124, 158]) {
    for (let z = -138; z < 139; z += 13) {
      if (
        Math.abs(z + 63) < 13 ||
        Math.abs(z + 97) < 7 ||
        blocks.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + 2 && Math.abs(z - b) < d / 2 + 2)
      )
        continue
      if (shafts.some((h) => Math.abs(h.x - x) < 5 && Math.abs(h.top - z) < 16)) continue
      for (let j = 0; j < 3; j++)
        asset('grass_medium_02', x + r() * 2, 0, z + r() * 3, 1 + r() * 1.7, r() * 6, j % 4)
      if (r() > 0.47) asset('shrub_03', x, 0, z, 1.3 + r() * 1.7, r() * 6, 1)
    }
  }
}
