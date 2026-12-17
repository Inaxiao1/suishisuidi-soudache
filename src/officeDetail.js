import * as T from 'three'
import { box, cyl, bar, mat, mesh, group, plane, canvasTex, batch, pbr, randomSequence } from './render.js'
import { throwBlanket } from './interiorTextiles.js'

const sides = [-1, 1]
function materials(p) {
  const hide = pbr('fabric_leather_02', 0x693e2c, 0.47, 0.49, 0.04, 0.52)
  hide.map = null
  const seat = hide.clone()
  seat.color.set(0x74695c)
  const fabric = hide.clone()
  fabric.color.set(0x324149)
  fabric.roughness = 0.84
  const ink = mat(0x192127, 0.22, 0.47)
  const oak = p.wood.clone()
  oak.color.set(0xc99767)
  oak.userData.tile = 2.35
  // The pile is woven across the whole rug. Direction and fibre value change
  // between carpet tiles. Light variations use the same seed on each visit.
  const yarn = canvasTex(512, 512, (c, w, h) => {
    const rand = randomSequence(792)
    c.fillStyle = '#626160'
    c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 128)
      for (let x = 0; x < w; x += 128) {
        const d = rand() > 0.5
        const v = 74 + Math.floor(rand() * 31)
        c.fillStyle = 'rgb(' + v + ',' + (v + 1) + ',' + (v + 1) + ')'
        c.fillRect(x, y, 127, 127)
        for (let k = 0; k < 128; k++) {
          c.fillStyle = rand() > 0.5 ? '#090b0e16' : '#e2deda16'
          c.fillRect(x + (d ? k : 0), y + (d ? 0 : k), d ? 1 : 128, d ? 128 : 1)
        }
      }
    for (let i = 0; i < 58000; i++) {
      c.fillStyle = i % 2 ? '#00000025' : '#f5ece526'
      c.fillRect(rand() * w, rand() * h, 1.4, 1)
    }
  })
  yarn.wrapS = yarn.wrapT = T.RepeatWrapping
  const wool = mat(0xa7b8c4, 0, 0.94, { map: yarn })
  wool.userData.tile = 1.94
  const shade = canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 7, 64, 64, 64)
    g.addColorStop(0, 'rgba(13,8,6,.84)')
    g.addColorStop(0.42, 'rgba(13,10,8,.51)')
    g.addColorStop(0.74, 'rgba(15,14,11,.18)')
    g.addColorStop(1, 'rgba(29,23,15,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const ao = new T.MeshBasicMaterial({ map: shade, depthWrite: false, transparent: true })
  const light = mat(0xffdfad, 0, 0.58, { emissive: 0xffc882, emissiveIntensity: 1.15 })
  return {
    ...p,
    ink,
    oak,
    wool,
    ao,
    seat,
    fabric,
    hide,
    lit: light,
    paper: mat(0xe3decf, 0.03, 0.91),
    blackTrim: mat(0x14191d, 0.08, 0.66),
    powder: mat(0x8c9792, 0.29, 0.48),
    spine: mat(0x783929, 0.09, 0.71),
  }
}

function contact(g, m, x, y, z, w, d) {
  plane(g, x, y, z, w, d, m.ao, 0, true)
}
function rug(g, m, w, d) {
  box(g, 0, 0.035, 0, w, 0.021, d, m.wool)
  for (const s of sides) {
    box(g, 0, 0.046, s * (d / 2 - 0.052), w - 0.083, 0.002, 0.019, m.powder)
    box(g, s * (w / 2 - 0.052), 0.046, 0, 0.019, 0.002, d - 0.083, m.powder)
  }
}

function chair(g, m, executive) {
  const pad = executive ? m.seat : m.fabric
  const edge = executive ? m.silverEdge : m.ink
  const y = 0.48
  for (let i = 0; i < 5; i++) {
    const foot = group(g)
    foot.rotation.y = (i * 2 * Math.PI) / 5
    bar(foot, [0, 0.152, 0], [0, 0.105, 0.287], 0.021, edge)
    cyl(foot, 0, 0.088, 0.275, 0.042, 0.044, m.ink, 'x', 10)
    cyl(foot, 0, 0.088, 0.275, 0.022, 0.048, m.blackTrim, 'x', 8)
  }
  cyl(g, 0, 0.222, 0, 0.046, 0.181, m.blackTrim)
  cyl(g, 0, 0.349, 0, 0.028, 0.166, m.silverEdge)
  box(g, 0, 0.41, 0, 0.459, 0.056, 0.443, edge, 0.024)
  box(g, 0, y, 0, 0.506, 0.108, 0.476, pad, 0.05)
  const back = group(g, 0, 0.51, 0.222)
  back.rotation.x = 0.15
  box(back, 0, 0.297, 0.012, 0.479, 0.605, 0.058, edge, 0.028)
  for (let i = 0; i < 3; i++) {
    box(back, 0, 0.099 + 0.194 * i, -0.037, 0.487, 0.198, 0.102, pad, 0.044)
    box(back, 0, 0.099 + 0.194 * i, 0.024, 0.447, 0.189, 0.061, pad, 0.03)
  }
  for (const s of sides) {
    const a = s * 0.256
    bar(g, [a, 0.43, 0.115], [a, 0.684, 0.142], 0.014, edge)
    bar(g, [a, 0.46, -0.136], [a, 0.681, -0.158], 0.014, edge)
    box(g, a, 0.684, -0.005, 0.058, 0.036, 0.342, pad, 0.014)
    bar(back, [s * 0.186, 0.432, 0.057], [s * 0.186, 0.432, 0.099], 0.011, edge)
  }
  bar(back, [-0.185, 0.432, 0.099], [0.185, 0.432, 0.099], 0.011, edge)
}

function notepad(g, m, x, z, angle) {
  const q = group(g, x, 0.834, z)
  q.rotation.y = angle
  box(q, 0, 0.009, 0, 0.235, 0.014, 0.305, m.ink, 0.005)
  box(q, 0.013, 0.021, 0.004, 0.191, 0.013, 0.277, m.paper, 0.003)
  for (let k = 0; k < 10; k++)
    box(q, 0.005, 0.028, -0.095 + k * 0.018, k % 4 ? 0.149 : 0.094, 0.001, 0.003, m.powder)
  box(q, 0.045, 0.028, -0.121, 0.084, 0.003, 0.017, m.teal)
  for (let i = 0; i < 7; i++) box(q, -0.089, 0.024, i * 0.039 - 0.117, 0.027, 0.021, 0.004, m.silverEdge)
  cyl(q, 0.137, 0.012, 0.018, 0.006, 0.154, m.ink, 'z', 8).rotation.y = 0.09
  contact(q, m, 0, 0.002, 0, 0.47, 0.51)
}

function keyboard(g, m, x, z, w = 0.405) {
  const keys = group(g, x, 0.835, z)
  keys.rotation.y = 0.047 * Math.sin(x * 17)
  box(keys, 0, 0.011, 0, w, 0.022, 0.138, m.blackTrim, 0.008)
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 14; i++) {
      if (j === 4 && i >= 4 && i < 9) continue
      const span = j === 4 && i === 3 ? 6 : 1
      box(
        keys,
        ((i + span / 2) / 14 - 0.5) * w,
        0.026,
        (j - 2) * 0.025,
        (w * span) / 14 - 0.003,
        0.009,
        0.021,
        m.ink,
      )
    }
  }
}

function mug(g, m, x, z) {
  const q = group(g, x, 0.834, z)
  cyl(q, 0, 0.057, 0, 0.041, 0.11, m.linen, 'y', 20, 0.046)
  cyl(q, 0, 0.113, 0, 0.04, 0.002, m.blackTrim, 'y', 20)
  mesh(q, new T.TorusGeometry(0.029, 0.006, 6, 14), m.linen, 0.047, 0.061, 0)
  contact(q, m, 0, 0.002, 0, 0.235, 0.203)
}

function workstation(g, m, idx) {
  const active = idx % 3 === 1
  const screen = group(g, 0.042, 0.834, 0.194)
  screen.rotation.y = Math.sin(idx * 15) * 0.19
  box(screen, 0, 0.014, 0, 0.306, 0.027, 0.187, m.ink, 0.009)
  box(screen, 0, 0.183, 0, 0.058, 0.34, 0.057, m.blackTrim, 0.006)
  const display = group(screen, 0, 0.393, 0.01)
  display.rotation.x = -0.096
  box(display, 0, 0, 0, 0.692, 0.401, 0.043, m.ink, 0.014)
  box(display, 0, 0.007, 0.024, 0.661, 0.357, 0.008, active ? m.monitor : m.blackTrim)
  box(display, 0.292, -0.185, 0.024, 0.018, 0.003, 0.003, m.powder)
  box(display, 0, -0.036, -0.032, 0.421, 0.201, 0.048, m.ink, 0.013)
  bar(screen, [0.109, 0.267, -0.037], [0.142, 0.018, -0.076], 0.005, m.ink)
  box(g, 0.366, 0.841, 0.522, 0.208, 0.008, 0.241, m.fabric, 0.004)
  box(g, 0.368, 0.862, 0.511, 0.057, 0.041, 0.094, m.ink, 0.018)
  keyboard(g, m, 0.061, 0.537)
  if (idx % 4 === 0 || idx % 4 === 3) notepad(g, m, -0.35, 0.451, 0.164)
  if (idx % 4 === 1) mug(g, m, -0.313, 0.354)
  if (idx % 4 === 2) {
    for (let i = 0; i < 3; i++)
      box(
        g,
        -0.333,
        0.853 + 0.035 * i,
        0.412,
        0.229,
        0.034,
        0.32,
        i % 2 ? m.paper : m.spine,
        0.005,
      ).rotation.y = -0.12 + 0.091 * i
  }
  if (idx % 3 !== 1) {
    box(g, -0.437, 0.335, 0.312, 0.33, 0.573, 0.506, m.ink, 0.014)
    for (let j = 0; j < 3; j++) {
      box(g, -0.436, 0.15 + 0.181 * j, 0.576, 0.317, 0.172, 0.028, m.powder, 0.009)
      box(g, -0.436, 0.201 + 0.181 * j, 0.595, 0.108, 0.015, 0.03, m.blackTrim, 0.003)
    }
  }
}

function conference(g, m, idx) {
  if (idx === 0 || idx === 4 || idx === 7) notepad(g, m, 0.019, 0.418, idx === 4 ? -0.24 : 0.08)
  if (idx === 3 || idx === 6 || idx === 1) mug(g, m, 0.291, 0.327)
  if (idx === 1 || idx === 5) {
    keyboard(g, m, -0.078, 0.467, 0.345)
    box(g, -0.078, 0.846, 0.397, 0.364, 0.024, 0.258, m.ink, 0.009)
    const screen = group(g, -0.078, 0.858, 0.276)
    screen.rotation.x = -0.26
    box(screen, 0, 0.116, 0, 0.364, 0.237, 0.018, m.steel, 0.007)
    box(screen, 0, 0.116, 0.011, 0.343, 0.215, 0.006, m.blackTrim)
  }
  if (idx === 2 || idx === 7) {
    const x = idx === 7 ? -0.325 : 0.168
    box(g, x, 0.893, 0.356, 0.079, 0.112, 0.078, m.spine, 0.007)
    for (let i = -2; i < 3; i++)
      cyl(
        g,
        x + i * 0.012,
        0.971,
        0.347 + 0.013 * Math.sin(i),
        0.005,
        0.155,
        i % 2 ? m.ink : m.bronze,
        'y',
        7,
      ).rotation.z = -0.046 * i
  }
}

function tabletop(root, m, x, y, z, n, meeting) {
  const g = group(root, x, y, z)
  const w = n * 1.32 + 0.26
  rug(g, m, w + 0.73, meeting ? 3.87 : 3.466)
  contact(g, m, 0, 0.048, 0, w * 1.43, 2.51)
  box(g, 0, 0.786, 0, w, 0.094, 1.42, meeting ? m.oak : m.linen, 0.022)
  box(g, 0, 0.722, 0, w - 0.112, 0.077, 1.327, m.ink, 0.012)
  if (meeting) {
    box(g, 0, 0.837, 0, w - 0.21, 0.008, 0.282, m.spine, 0.004)
    for (const s of sides) {
      box(g, 0, 0.842, 0.136 * s, w - 0.245, 0.003, 0.006, m.brass)
      box(g, s * 1.471, 0.844, 0, 0.39, 0.008, 0.188, m.brass, 0.004)
      box(g, s * 1.471, 0.85, 0, 0.371, 0.006, 0.165, m.ink)
      for (let k = 0; k < 5; k++) {
        box(g, s * (0.875 + 0.047 * k), 0.954, 0, 0.043, 0.224, 0.255, k === 2 ? m.oak : m.fabric, 0.005)
        box(g, s * (0.875 + 0.047 * k), 1.067, 0, 0.032, 0.004, 0.218, m.paper)
      }
    }
  } else {
    box(g, 0, 1.056, 0, w, 0.443, 0.058, m.fabric, 0.009)
    for (let j = 1; j < n; j++) box(g, (j - n / 2) * 1.32, 1.053, 0, 0.035, 0.439, 1.042, m.fabric, 0.007)
  }
  for (const s of sides) {
    const a = s * (w / 2 - 0.14)
    box(g, a, 0.364, 0, 0.086, 0.666, 1.194, m.ink, 0.016)
    box(g, a, 0.052, 0, 0.13, 0.047, 1.293, m.silverEdge, 0.011)
    for (let j = 0; j < n; j++) {
      const idx = j + (s > 0 ? n : 0) + (z < -120 ? 6 : 0)
      const u = 1.32 * (j - (n - 1) / 2),
        t = group(g, u, 0, 0)
      t.rotation.y = s < 0 ? Math.PI : 0
      const q = group(t, 0, 0, 0.934 + 0.11 * Math.sin(idx * 2.7))
      q.rotation.y = 0.235 * Math.cos(7.43 * idx)
      if (!meeting || idx !== 2) {
        chair(q, m, meeting)
        contact(q, m, 0, 0.048, 0, 1.14, 1.04)
      }
      if (meeting) conference(t, m, idx)
      else workstation(t, m, idx)
    }
  }
}

function reception(root, m) {
  const g = group(root, 8.79, 0, -120)
  g.rotation.y = -Math.PI / 2
  const carpet = group(g, -0.089, 0, 1.599)
  rug(carpet, m, 4.477, 3.092)
  contact(g, m, 0, 0.048, 0.89, 5.02, 2.023)
  contact(g, m, 0.26, 0.048, 2.27, 2.83, 1.46)
  box(g, 0, 0.174, 0.816, 3.76, 0.203, 0.953, m.ink, 0.034)
  for (const s of sides) {
    box(g, 1.812 * s, 0.471, 0.811, 0.203, 0.554, 1.068, m.hide, 0.071)
    for (const t of sides) box(g, s * 1.751, 0.089, 0.82 + t * 0.433, 0.108, 0.125, 0.105, m.brass, 0.009)
  }
  for (let i = -1; i <= 1; i++) {
    const u = i * 1.14
    box(g, u, 0.39, 0.799, 1.135, 0.253, 1.061, m.hide, 0.089)
    box(g, u, 0.445, 1.322, 1.033, 0.008, 0.013, m.spine, 0.004)
    const back = group(g, u, 0.773, 0.363)
    back.rotation.x = -0.165
    box(back, 0, 0, -0.037, 1.134, 0.742, 0.227, m.hide, 0.074)
    for (let j = -1; j <= 1; j++)
      for (let k = 0; k < 2; k++) {
        const x = 0.365 * j,
          y = 0.329 * (k - 0.5)
        box(back, x, y, 0.068, 0.379, 0.36, 0.122, m.hide, 0.056)
        if (j < 1 && k === 0) cyl(back, x + 0.185, 0, 0.12, 0.022, 0.026, m.spine, 'z')
      }
  }
  const pillow = group(g, -1.33, 0.741, 0.739)
  pillow.rotation.set(-0.283, 0.361, 0.065, 'YXZ')
  box(pillow, 0, 0, 0, 0.544, 0.529, 0.261, m.fabric, 0.115)
  for (const s of sides) box(pillow, 0.192 * s, 0, 0.128, 0.012, 0.358, 0.008, m.powder)
  throwBlanket(g)
  // Recessed walnut returns, picture rail and edge lighting behind the seating.
  for (const s of sides) {
    for (let j = 0; j < 13; j++)
      box(g, s * (2.17 + j * 0.103), 1.827, 0.142, 0.073, 3.489, 0.074, m.oak, 0.004)
    box(g, s * 2.114, 2.159, 0.208, 0.026, 1.913, 0.035, m.brass)
    box(g, 0, 2.15 + 0.933 * s, 0.21, 4.21, 0.029, 0.037, m.brass)
  }
  const coffee = group(g, 0.78, 0.448, 2.24)
  cyl(coffee, 0, 0.147, 0, 0.058, 0.005, m.blackTrim)
  mesh(coffee, new T.TorusGeometry(0.036, 0.009, 6, 16), m.cream, 0.062, 0.069, 0)
  box(g, 0.213, 0.452, 2.219, 0.231, 0.009, 0.319, m.paper).rotation.y = -0.315
  for (let j = 0; j < 5; j++)
    box(g, 0.206, 0.459, 2.14 + j * 0.022, 0.131, 0.003, 0.004, m.ink).rotation.y = -0.315
  // Behind the counter, paperwork, task lights and a pen tray.
  for (const s of sides) {
    const shelf = group(root, 0.53 + s * 1.777, 1.111, -121.008)
    contact(shelf, m, 0, 0.004, 0, 0.76, 0.82)
    cyl(shelf, 0, 0.014, 0, 0.126, 0.028, m.ink)
    cyl(shelf, 0, 0.21, 0, 0.013, 0.408, m.brass)
    bar(shelf, [0, 0.379, 0], [-s * 0.165, 0.576, 0], 0.014, m.brass)
    cyl(shelf, -s * 0.165, 0.524, 0, 0.107, 0.104, m.ink, 'y', 24, 0.057)
    cyl(shelf, -s * 0.165, 0.47, 0, 0.086, 0.013, m.lit)
    box(root, 0.53 + s * 0.634, 1.162, -120.703, 0.136, 0.099, 0.163, m.ink, 0.011)
    for (let i = 0; i < 5; i++)
      cyl(
        root,
        0.53 + s * 0.634 + 0.018 * i - 0.038,
        1.213,
        -120.71 + 0.014 * Math.cos(i),
        0.006,
        0.188,
        m.brass,
        'y',
        7,
      ).rotation.z = 0.093 * (i - 2)
  }
  for (let i = 0; i < 4; i++)
    box(
      root,
      0.348,
      1.125 + i * 0.027,
      -120.768,
      0.394,
      0.026,
      0.264,
      i % 2 ? m.spine : m.paper,
      0.003,
    ).rotation.y = 0.043 * i
}

function whiteboard(g, m, x, y, z, yaw) {
  const b = group(g, x, y, z)
  b.rotation.y = yaw
  box(b, 0, 0, 0, 2.468, 1.406, 0.066, m.silverEdge, 0.018)
  const sheet = canvasTex(1024, 576, (c) => {
    c.fillStyle = '#eeeae1'
    c.fillRect(0, 0, 1024, 576)
    const rng = randomSequence(941)
    c.strokeStyle = '#32445f'
    c.lineWidth = 3
    for (let i = 0; i < 12; i++) {
      c.beginPath()
      for (let j = 0; j < 40; j++) {
        const x = 71 + j * 9.23,
          y = 53 + i * 36.8 + Math.sin(j * 0.49) * 3 + rng() * 6
        c.lineTo(x, y)
        if (j % 3 === 0) c.lineTo(x - 2, y - 14 * rng())
      }
      c.stroke()
    }
    for (let j = 0; j < 5; j++) {
      c.beginPath()
      for (let i = 0; i < 61; i++) {
        const t = i / 60
        c.lineTo(508 + 421 * t, 421 - 157 * Math.sin(t * Math.PI * 1.3 + j * 0.44) - j * 33)
      }
      c.strokeStyle = j === 2 ? '#af5c3e' : '#355a6d'
      c.stroke()
    }
    c.strokeStyle = '#36495d'
    c.strokeRect(502, 80, 441, 407)
    for (let x = 547; x < 940; x += 49) c.strokeRect(x, 81, 1, 407)
    c.font = 'italic 34px serif'
    c.fillStyle = '#334e70'
    c.fillText('Q (t)     Δh', 522, 62)
    c.fillText('0        4        8       12       16       20', 497, 528)
    c.fillStyle = '#e1b462'
    c.fillRect(362, 434, 83, 88)
    c.fillStyle = '#bd6a55'
    c.fillRect(419, 395, 63, 57)
  })
  plane(b, 0, 0, 0.035, 2.401, 1.329, mat(0xe1e2de, 0.04, 0.54, { map: sheet }))
  box(b, 0, -0.687, 0.071, 0.934, 0.024, 0.151, m.silverEdge)
  for (let i = 0; i < 3; i++)
    cyl(b, i * 0.145, -0.663, 0.087, 0.012, 0.127, i === 1 ? m.spine : m.ink, 'x', 8)
}

export function officeDetail(scene, paints) {
  const m = materials(paints)
  const floors = [0, 1, 2].map(() => group(scene))
  return {
    reception() {
      reception(floors[0], m)
    },
    table(x, y, z, n, meeting) {
      tabletop(floors[meeting ? 2 : 1], m, x, y, z, n, meeting)
    },
    finish() {
      whiteboard(floors[1], m, -7.71, 6.04, -119.77, Math.PI / 2)
      whiteboard(floors[2], m, 8.51, 10.28, -120, -Math.PI / 2)
      for (const g of floors) {
        batch(g)
        for (const piece of g.children) {
          piece.castShadow = false
          piece.geometry.computeBoundingSphere()
        }
      }
    },
    update(p) {
      for (const [i, g] of floors.entries()) {
        g.visible =
          Math.abs(p.x) < 46 && Math.abs(p.z + 120) < 49 && p.y >= -1 && Math.abs(i * 4.2 - p.y) < 7.93
      }
    },
  }
}
