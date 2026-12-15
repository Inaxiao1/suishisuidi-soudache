import { archiveShafts, entryOffset, hallVoid, openWard, planOf } from './blueprints.js'
import { interior } from './interiors.js'
import { blocks, level, links } from './basin.js'
import { crown, districtMaterials, windowTrim } from './facades.js'

const pi = Math.PI
const clockEnd = (id, side) => (id === '01' && side === 1) || (id === '03' && side === -1)
const labels = {
  office: ['接待大厅', '财务档案', '运行指挥'],
  lab: ['采样室', '仪器分析', '技术档案'],
  ward: ['急诊分诊', '住院病区', '医药储备'],
  home: ['前台', '客房', '套间'],
  market: ['生鲜区', '餐厅'],
  shop: ['收货区', '备件库'],
  power: ['配电室', '主控室', '数据中心'],
}
export function campuses(api) {
  const { B, C, S, L, rail, stair, floor, asset } = api
  // Local north/south and east/west façades share a pier grid but vary by use.
  for (const building of blocks) {
    const [x, z, w, d, id, name, n, use, tone, roof] = building
    const { B, S } = districtMaterials(api, id)
    const a = w / 2,
      b = d / 2,
      top = n * level
    const join = links.find(([u, v]) => u === id || v === id)
    const spans = roof ? n : n - 1
    const stairs = [-1, ...(n === 3 || roof ? [1] : [])]
    const cuts = stairs.map((s) => [x + s * (a - 2.35) - 1.47, x + s * (a - 2.35) + 1.47, z - 4.2, z + 4.2])
    const hatch = archiveShafts.find((q) => q.id === id)
    // Do not bridge an indoor B1 flight with the decorative floor skin.
    if (hatch) {
      const l = hatch.x - 1.9,
        r = hatch.x + 1.9
      for (const [a1, a2, b1, b2] of [
        [x - a - 0.48, l, z - b - 0.48, z + b + 0.48],
        [r, x + a + 0.48, z - b - 0.48, z + b + 0.48],
        [l, r, z - b - 0.48, z - 6],
        [l, r, z + 6, z + b + 0.48],
      ])
        B((a1 + a2) / 2, -0.069, (b1 + b2) / 2, a2 - a1, 0.16, b2 - b1, 'interior')
    } else B(x, -0.069, z, w + 0.96, 0.16, d + 0.96, 'interior')
    for (let f = 0; f < n; f++) {
      const y = f * level,
        h = level - 0.26
      if (f) floor(x - a, x + a, z - b, z + b, y, 'interior', cuts.concat(hallVoid(id, x, z, f)))
      const plan = planOf(id, use, f)
      for (const s of [-1, 1]) {
        wall(false, s, a, b)
        wall(true, s, b, a)
      }
      function wall(ew, s, half, off) {
        const terrace = f === 1 && id === '01' && !ew && s === -1
        const high = f === 2 && ew && clockEnd(id, s)
        const door =
          terrace ||
          high ||
          f === 0 ||
          (f === 1 && join && (join[2] === 'x') === ew && s === (join[0] === id ? 1 : -1))
        const pivot = high ? -7.65 : door ? entryOffset(ew, s, f, stairs, b) : 0
        const edge = (u, Y, l, H, m, th = 0.32, shift = 0, solid = true) => {
          u += pivot
          const X = x + (ew ? s * (off + shift) : u),
            Z = z + (ew ? u : s * (off + shift)),
            W = ew ? th : l,
            D = ew ? l : th
          if (solid) S(X, y + Y, Z, W, H, D, m)
          else B(X, y + Y + H / 2, Z, W, H, D, m)
        }
        const inset = (...p) => edge(...p, false)
        const gap = door ? 2.21 : 0
        if (door) {
          edge(0, 2.96, 4.42, h - 2.96, tone)
          for (const k of [-1, 1]) inset(2.16 * k, 0, 0.13, 3, 'steel', 0.54, 0)
          inset(0, 2.91, 4.35, 0.08, 'light', 0.19, 0.36)
          inset(0, 3.74, 5.91, 0.16, tone, 2.13, 0.7)
          if (f === 0 && !ew)
            L(
              x,
              y + 3.35,
              z + s * (off + 0.194),
              4.2,
              0.56,
              '0' + (f + 1) + '    ' + labels[use][f],
              'teal',
              s > 0 ? 0 : pi,
            )
        }

        for (let k of [-1, 1]) {
          const extent = half - pivot * k
          const len = extent - gap
          const bays = Math.max(1, Math.round(len / 4.8)),
            width = len / bays
          edge((k * (extent + gap)) / 2, 0, len, 1.03, f ? 'slab' : 'cement')
          edge((k * (extent + gap)) / 2, 3.02, len, h - 3.02, f === 1 ? tone : 'slab')
          inset((k * (extent + gap)) / 2, 0.94, len, 0.13, 'steel', 0.51, 0)
          inset((k * (extent + gap)) / 2, 2.98, len, 0.089, 'steel', 0.5, 0)
          for (let j = 0; j < bays; j++) {
            const u = k * (gap + width * (j + 0.5))
            // Recesses, closed shutters and open sight-lines across the courtyards.
            const closed = (Number(id) + j + f + (ew ? 1 : 0) + (s === 1 ? 1 : 0)) % 4 === 0
            windowTrim(api, x, z, y, u + pivot, width, off, ew, s, f, id, closed)
            if (closed) {
              edge(u, 1.03, width, 1.99, 'teal', 0.13, 0)
              for (let i = 0; i < 6; i++) inset(u, 1.08 + i * 0.31, width, 0.083, 'steel', 0.11, 0.15)
            } else {
              inset(u, 1.03, 0.07, 1.98, 'steel', 0.12, 0)
              inset(u, 2.54, width, 0.073, 'steel', 0.12, 0)
              if ((j + f) % 2 === 0) inset(u, 3.1, width, 0.105, tone, 0.84, 0.29)
            }
            const col = k * (gap + width * (j + 1) - 0.31)
            edge(col, 1.03, 0.62, 1.99, 'cement')
            inset(col, 0, 0.39, h, 'slab', 0.23, 0.19)
            if (!f) inset(col, 0.16, 0.43, 0.52, tone, 0.25, 0.21)
          }
          if (door) edge(k * (gap + 0.21), 1.03, 0.43, 1.99, 'cement')
        }
        inset(-pivot, h, 2 * half + 0.68, 0.26, 'cement', 0.77, 0)
        inset(-pivot, h - 0.18, 2 * half + 0.8, 0.13, tone, 0.11, 0.43)
      }
      // Stair cores with a bypass aisle outside both upper landings.
      for (const s of stairs) {
        const tx = x + s * (a - 2.35)
        if (f < spans) stair(tx, y, z + s * 4.2, -s, level, 8.4, 2.94)
        if (f > 0) {
          for (const k of [-1, 1]) rail(tx + 1.51 * k, y, z, 8.4, false, 'steel')
          if (f >= spans) rail(tx, y, z + s * 4.14, 2.96, true, 'steel')
        }
        const front = z + s * 6.24
        L(
          tx,
          y + 0.037,
          front,
          2.42,
          1.06,
          f + 1 + 'F   ↑   ' + (f === n - 1 ? (roof ? 'RF' : '楼梯') : f + 2 + 'F'),
          'teal',
          s < 0 ? pi : 0,
          true,
        )
      }
      // A side entrance, gallery, ward and closed suite have different walls.
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          const rx = x + s * w * 0.25,
            rz = z + (t * (b + 4.7)) / 2
          const sideGate = (!f && s === t && stairs.includes(s)) || (f === 2 && t === -1 && clockEnd(id, s))
          const open = openWard(plan, s, t, f) || (!f && hatch && s === Math.sign(hatch.x))
          if (!open) {
            const inner = 2.5,
              outer = a - (stairs.includes(s) ? 4.32 : 0.18)
            const hole = w * 0.25
            for (const [u, v] of [
              [inner, hole - 1.37],
              [hole + 1.37, outer],
            ]) {
              if (v <= u) continue
              S(x + (s * (u + v)) / 2, y, z + t * 4.7, v - u, h, 0.18, 'cement')
              B(x + (s * (u + v)) / 2, y + 1.2, z + t * 4.7, v - u, 0.19, 0.213, tone)
              B(x + (s * (u + v)) / 2, y + 0.12, z + t * 4.7, v - u, 0.24, 0.23, 'steel')
            }
            S(rx, y + 2.78, z + t * 4.7, 2.74, h - 2.78, 0.18, tone)
            L(
              rx,
              y + 3.19,
              z + t * 4.59,
              2.46,
              0.51,
              labels[use][f] + '   ' + (f + 1) + '0' + (t < 0 ? (s < 0 ? 1 : 2) : s < 0 ? 3 : 4),
              'teal',
              t < 0 ? 0 : pi,
            )
            // Partial divider leaves a second door toward the main aisle.
            S(x + s * inner, y, z + t * (b - 1.51), 0.18, h, 3.02, 'slab')
            S(x + s * inner, y, z + t * 5.18, 0.18, h, 1.13, 'slab')
          } else {
            B(rx, y + 3.773, z + t * 4.7, a - 0.4, 0.343, 0.401, tone)
          }
          B(rx, y + h - 0.08, rz, 2.65, 0.12, 0.38, 'light')
          B(rx, y + h - 0.16, rz + 1.46, a - 2.3, 0.16, 0.18, 'steel')
          if (!sideGate && !(join?.[2] === 'x' && f === 1 && t === 1 && s === (join[0] === id ? 1 : -1)))
            room(rx, rz, y, s, t, use, f, tone, a, b)
        }
      interior(api, building, f)
    }
    floor(x - a - 0.23, x + a + 0.23, z - b - 0.23, z + b + 0.23, top, 'interior', roof ? cuts : [])
    for (const s of [-1, 1]) {
      S(x, top, z + s * b, w, 0.83, 0.31, 'slab')
      S(x + s * a, top, z, 0.31, 0.83, d, 'slab')
      B(x, top + 0.85, z + s * b, w + 0.49, 0.115, 0.45, tone)
      B(x + s * a, top + 0.85, z, 0.45, 0.115, d, tone)
      B(x, top - 0.72, z + s * (b + 0.55), Math.min(w * 0.64, id === '79' ? 12.94 : 16.9), 1.74, 0.52, tone)
      L(
        x,
        top - 0.73,
        z + s * (b + 0.827),
        Math.min(w * 0.57, id === '79' ? 12.57 : 16),
        1.26,
        id + '    /    ' + name + '     ' + n + 'F',
        id === '79' ? 'teal' : tone,
        s > 0 ? 0 : pi,
      )
      L(x + s * (a + 0.44), top - 1, z - 3.5, 4.3, 1.66, id, 'teal', (s * pi) / 2)
      for (let t of [-1, 1]) {
        C(x + s * (a - 0.21), top / 2, z + t * (b + 0.35), 0.112, top, 'steel')
        for (let j = 0; j < n; j++)
          B(x + s * (a - 0.21), j * level + 1.44, z + t * (b + 0.317), 0.28, 0.14, 0.26, 'black')
      }
      if (roof) {
        const tx = x + s * (a - 2.35)
        rail(tx, top, z + s * 4.18, 2.94)
        for (const t of [-1, 1]) {
          rail(tx + t * 1.51, top, z, 8.4, false)
          // Keep the supporting frame in the same distance tier as the canopy.
          for (const o of [-3.98, 3.98]) B(tx + t * 1.51, top + 1.49, z + o, 0.206, 3, 0.206, 'steel')
        }
        B(tx, top + 2.98, z, 3.44, 0.22, 9.07, tone)
      }
      const ax = x + s * 4.8
      S(ax, top, z - 3, 4.42, 1.84, 2.79, 'steel')
      for (let j = -4; j <= 4; j++) B(ax, top + 0.96 + j * 0.155, z - 1.58, 4.11, 0.057, 0.12, 'black')
      for (const j of [-1, 1]) C(ax + j * 1.12, top + 1.89, z - 3, 0.73, 0.17, 'black')
      C(ax, top + 0.26, z, 0.21, 3.3, 'steel', 'z')
    }
    crown(api, x, z, w, d, top, id)
    if (n === 3) {
      const m = x - 6.6
      C(m, top + 4, z + 6, 0.16, 8.25, 'steel')
      for (let j = 0; j < 6; j++) B(m, top + 3 + j * 0.73, z + 6, 3.2 - j * 0.38, 0.085, 0.136, 'cream')
      C(m, top + 8.26, z + 6, 0.17, 0.32, 'beacon')
      L(x, top + 0.024, z, 5.2, 4.5, id, 'teal', 0, true)
    }
    if (use === 'ward')
      for (const t of [-1, 1])
        for (const [w, h] of [
          [1.5, 0.42],
          [0.42, 1.5],
        ])
          B(x + 5, 2.47, z + t * (b + 0.57), w, h, 0.18, 'beacon')
  }
  for (const [a, b, dir] of links) {
    const A = blocks.find((m) => m[4] === a),
      D = blocks.find((m) => m[4] === b),
      ew = dir === 'x'
    const start = ew ? A[0] + A[2] / 2 : A[1] + A[3] / 2,
      end = ew ? D[0] - D[2] / 2 : D[1] - D[3] / 2
    const center = (start + end) / 2,
      len = end - start,
      x = ew ? center : A[0],
      z = ew ? A[1] + 7.65 : center
    floor(
      x - (ew ? len / 2 : 2.24),
      x + (ew ? len / 2 : 2.24),
      z - (ew ? 2.24 : len / 2),
      z + (ew ? 2.24 : len / 2),
      level,
      'checker',
    )
    B(x, level + 3.6, z, ew ? len : 4.7, 0.26, ew ? 4.7 : len, 'teal')
    for (const s of [-1, 1]) {
      const cx = x + (ew ? 0 : 2.2 * s),
        cz = z + (ew ? 2.2 * s : 0)
      rail(cx, level, cz, len, ew)
      B(cx, level - 0.33, cz, ew ? len : 0.28, 0.54, ew ? 0.28 : len, 'teal')
      for (let v = start + 1; v < end; v += 3) {
        B(ew ? v : cx, level + 1.77, ew ? cz : v, 0.14, 3.55, 0.14, 'gold')
        B(
          ew ? v : cx,
          level + 1.73,
          ew ? cz : v,
          ew ? 3.9 : 0.11,
          0.18,
          ew ? 0.11 : 3.9,
          'teal',
          0,
          ew ? 0 : 0.86,
          ew ? 0.86 : 0,
        )
      }
    }
  }
  function screen(x, y, z) {
    B(x, y + 0.23, z, 0.092, 0.42, 0.14, 'steel')
    B(x, y + 0.53, z, 0.94, 0.59, 0.1, 'black')
    B(x, y + 0.54, z + 0.054, 0.87, 0.5, 0.02, 'screen')
    B(x, y + 0.015, z + 0.25, 0.66, 0.038, 0.19, 'black')
  }
  function room(x, z, y, s, t, use, f, tone, a, b) {
    const tx = x + s * (a * 0.5 - 1.62),
      tz = z + t * 0.48
    // Use the outer aisle for furniture so both room doors remain clear.
    if (use === 'ward' || (use === 'home' && f)) {
      for (const offset of [-1.18, 1.18]) {
        const u = x + s * (a * 0.5 - 2.14),
          v = z + offset + t * 0.86
        S(u, y, v, 2.98, 0.54, 1.37, 'steel')
        B(u, y + 0.67, v, 2.96, 0.29, 1.38, 'cream')
        B(u - s * 0.5, y + 0.845, v, 1.72, 0.097, 1.4, tone)
        B(u + s * 1.04, y + 0.86, v, 0.64, 0.18, 1.04, 'floor')
        B(u + s * 1.58, y + 0.78, v, 0.13, 1.52, 1.52, 'wood')
        if (use === 'ward') {
          C(u + s * 0.86, y + 1.41, v + 0.83, 0.031, 2.79, 'steel')
          B(u + s * 0.86, y + 2.41, v + 0.83, 0.32, 0.49, 0.13, 'aqua')
        }
      }
    } else if (use === 'power' || use === 'shop' || use === 'market') {
      S(tx, y, tz, 1.68, 2.62, 3.79, use === 'power' ? 'teal' : 'steel')
      for (let j = -1; j <= 1; j++) {
        B(tx, y + 1.25, tz + j * 1.18, 1.75, 2.39, 1.08, use === 'power' ? 'black' : 'wood')
        for (let k = 0; k < 6; k++) {
          B(tx - s * 0.89, y + 0.35 + k * 0.35, tz + j * 1.18, 0.06, 0.131, 0.95, 'steel')
          if (use === 'power')
            B(
              tx - s * 0.921,
              y + 0.4 + k * 0.35,
              tz + j * 1.18 + 0.28,
              0.03,
              0.064,
              0.195,
              k === 1 ? 'beacon' : 'aqua',
            )
        }
      }
      if (use === 'shop') asset('wooden_military_crate', x - s * 2.2, y, z + 1, 1.34, 0)
    } else {
      S(tx - s * 0.46, y, tz, 1.36, 0.85, 3.89, 'cream')
      B(tx - s * 0.46, y + 0.885, tz, 1.44, 0.11, 4.07, use === 'lab' ? 'steel' : 'wood')
      screen(tx - s * 0.5, y + 0.95, tz - 0.65)
      for (let j = 0; j < 4; j++)
        B(tx - s * 0.61, y + 1.05 + j * 0.075, tz + 0.71, 0.57, 0.071, 0.46, j % 2 ? 'cream' : tone)
      if (use === 'lab')
        for (let j = 0; j < 3; j++) C(tx - s * 0.34, y + 1.22, tz + 0.11 + j * 0.212, 0.083, 0.53, 'aqua')
      else {
        S(tx - s * 2, y, tz, 0.71, 0.58, 0.78, 'teal')
        B(tx - s * 2.31, y + 0.89, tz, 0.13, 0.85, 0.75, 'black')
      }
    }
  }
}
