import { fitRoom } from './roomFit.js'
import { rackRoom } from './officeProps.js'
import { archiveShafts, entryOffset, hallVoid, openWard, planOf } from './blueprints.js'
import { civicWall, civicWing } from './civicFacade.js'
import { officeConcourse, officePartition } from './administration.js'
import { interior } from './interiors.js'
import { blocks, level, links } from './basin.js'
import { crown, districtMaterials, windowTrim } from './facades.js'

const pi = Math.PI
const clockEnd = (id, side) => (id === '01' && side === 1) || (id === '03' && side === -1)
export function campuses(api) {
  const { B, C, S, rail, stair, floor } = api
  // Local north/south and east/west façades share a pier grid but vary by use.
  for (const building of blocks) {
    const [x, z, w, d, id, , n, use, tone, roof] = building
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
        if (ew && clockEnd(id, s)) return officePartition(api, x + s * off, y, z, f)
        const terrace = f === 1 && id === '01' && !ew && s === -1
        const door =
          terrace || f === 0 || (f === 1 && join && (join[2] === 'x') === ew && s === (join[0] === id ? 1 : -1))
        const pivot = door ? entryOffset(ew, s, f, stairs, b) : 0
        if (civicWing(id)) return civicWall(api, building, f, ew, s, door, pivot)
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
              edge(u, 2.68, width, 0.34, 'daylightPane', 0.066)
              inset(u, 2.68, 0.07, 0.34, 'steel', 0.12, 0)
              inset(u, 2.68, width, 0.073, 'steel', 0.12, 0)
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
      }
      // A side entrance, gallery, ward and closed suite have different walls.
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          const sideGate = (!f && s === t && stairs.includes(s)) || (f === 2 && t === -1 && clockEnd(id, s))
          const open = openWard(plan, s, t, f) || (!f && hatch && s === Math.sign(hatch.x))
          const passage = join?.[2] === 'x' && f === 1 && t === 1 && s === (join[0] === id ? 1 : -1)
          const bridge = clockEnd(id, s)
          fitRoom(api, building, f, s, t, stairs.includes(s), sideGate || passage || bridge, open)
        }
      interior(api, building, f)
      if (id === '03' && f === 1) rackRoom(api, x, y, z)
    }
    floor(x - a - 0.23, x + a + 0.23, z - b - 0.23, z + b + 0.23, top, 'interior', roof ? cuts : [])
    for (const s of [-1, 1]) {
      S(x, top, z + s * b, w, 0.83, 0.31, 'slab')
      S(x + s * a, top, z, 0.31, 0.83, d, 'slab')
      if (!civicWing(id)) B(x, top + 0.85, z + s * b, w + 0.49, 0.115, 0.45, tone)
      if (!civicWing(id) || clockEnd(id, s)) B(x + s * a, top + 0.85, z, 0.45, 0.115, d, tone)
      if (!civicWing(id))
        for (const t of [-1, 1]) {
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
        B(tx, top + 2.98, z, 3.44, 0.22, 9.07, civicWing(id) ? 'steel' : tone)
        if (civicWing(id)) {
          B(tx, top + 3.14, z, 3.62, 0.135, 9.24, 'limestone')
          for (const k of [-1, 1]) {
            S(tx + k * 1.512, top + 0.975, z, 0.118, 1.854, 8.042, 'smokedPane')
            B(tx + k * 1.512, top + 2.726, z, 0.204, 0.269, 8.23, 'teal')
            for (let j = -2; j <= 2; j++)
              B(tx + k * 1.512, top + 1.942, z + j * 1.358, 0.13, 1.981, 0.071, 'steel')
          }
        }
      }
      const ax = x + s * 4.8
      S(ax, top, z - 3, 4.42, 1.84, 2.79, 'steel')
      for (let j = -4; j <= 4; j++) B(ax, top + 0.96 + j * 0.155, z - 1.58, 4.11, 0.057, 0.12, 'black')
      for (const j of [-1, 1]) C(ax + j * 1.12, top + 1.89, z - 3, 0.73, 0.17, 'black')
      C(ax, top + 0.26, z, 0.21, 3.3, 'steel', 'z')
    }
    crown(api, x, z, w, d, top, id)
    if (n === 3 && !civicWing(id)) {
      const m = x - 6.6
      C(m, top + 4, z + 6, 0.16, 8.25, 'steel')
      for (let j = 0; j < 6; j++) B(m, top + 3 + j * 0.73, z + 6, 3.2 - j * 0.38, 0.085, 0.136, 'cream')
      C(m, top + 8.26, z + 6, 0.17, 0.32, 'beacon')
    }
    if (use === 'ward')
      for (const t of [-1, 1])
        for (const [w, h] of [
          [1.5, 0.42],
          [0.42, 1.5],
        ])
          B(x + 5, 2.47, z + t * (b + 0.57), w, h, 0.18, 'beacon')
  }
  officeConcourse(api)
  for (const [a, b, dir] of links) {
    if (a === '01' && b === '03') continue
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
}
