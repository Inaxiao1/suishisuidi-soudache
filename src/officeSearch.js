import { box, cyl, bar, group } from './render.js'
const sides = [-1, 1]

// Profiles are in metres. Hinges are kept on the outside of the jamb.
export function vault(body, door, m, spec, data) {
  const [w, d, h] = spec.footprint
  const power = spec.kind === 'switchboard',
    small = spec.kind === 'strongbox'
  const frame = power ? m.paint : data.name === '机密箱' ? m.teal : m.ink
  const edge = power ? m.ink : m.silver
  const front = d / 2 - 0.047,
    a = w / 2 - 0.035
  box(body, 0, h / 2, -d / 2 + 0.034, w - 0.084, h - 0.067, 0.066, frame, 0.018)
  box(body, 0, h / 2, -d / 2 + 0.07, w - 0.066, h - 0.05, 0.031, m.dark)
  for (const s of sides) {
    box(body, s * (w / 2 - 0.024), h / 2, -0.019, 0.048, h, d - 0.04, frame, 0.009)
    box(body, 0, h / 2 + s * (h / 2 - 0.019), -0.018, w - 0.096, 0.038, d - 0.041, frame, 0.006)
    box(body, s * (a - 0.005), h * 0.51, front - 0.01, 0.028, h - 0.072, 0.022, m.black)
  }
  door.position.set(-a, 0, front)
  box(door, a, h / 2, 0.012, w - 0.095, h - 0.083, 0.057, frame, 0.013)
  box(door, a, h / 2, -0.025, w - 0.147, h - 0.106, 0.023, m.black, 0.006)
  for (const t of [0.21, 0.79]) {
    cyl(body, -a, h * t, front + 0.017, 0.018, h * 0.14, m.black, 'y')
    cyl(door, 0, h * t + 0.024, 0, 0.016, h * 0.078, edge)
  }
  if (power) {
    for (let i = 0; i < 3; i++) {
      const y = 0.249 + i * 0.301
      box(body, 0, y, 0.014, w - 0.137, 0.161, 0.11, m.black)
      for (let j = -4; j <= 4; j++) {
        box(body, j * 0.066, y, 0.081, 0.058, 0.122, 0.046, m.cream, 0.005)
        box(body, j * 0.066, y + 0.015, 0.111, 0.044, 0.043, 0.023, j === i ? m.medical : m.teal)
        bar(body, [j * 0.066, y - 0.061, 0.06], [j * 0.064, y - 0.117, 0.012], 0.009, m.bronze)
      }
    }
    for (let i = 0; i < 7; i++) box(door, a, h - 0.118 - 0.024 * i, 0.045, w * 0.62, 0.011, 0.013, m.dark)
    box(door, a, 0.693, 0.046, 0.205, 0.166, 0.011, m.safety)
    for (let i = 0; i < 4; i++)
      box(door, a, 0.718 - i * 0.022, 0.053, 0.141 - (i % 2) * 0.045, 0.009, 0.002, m.ink)
    box(door, a * 1.79, 0.43, 0.06, 0.049, 0.224, 0.056, m.ink, 0.01)
    for (const s of sides)
      for (let i = 0; i < 3; i++)
        cyl(door, a + s * (a - 0.04), 0.091 + i * 0.48, 0.044, 0.008, 0.009, edge, 'z', 8)
    return
  }
  if (!small) {
    for (const y of [0.307, 0.625]) {
      box(body, 0, y, -0.016, w - 0.09, 0.022, d - 0.121, m.steel, 0.005)
      box(body, 0, y, 0.236, w - 0.113, 0.029, 0.019, edge, 0.004)
    }
    for (let i = 0; i < 5; i++) {
      const x = -0.192 + i * 0.094
      box(body, x, 0.459, -0.037, 0.084, 0.275, 0.355, i % 2 ? m.tan : m.teal, 0.005)
      box(body, x, 0.504, 0.142, 0.057, 0.096, 0.004, m.paper)
      cyl(body, x, 0.372, 0.143, 0.012, 0.006, m.dark, 'z')
    }
  }
  const center = small ? 0.212 : 0.685
  box(door, a, center, 0.052, w * 0.633, small ? 0.174 : 0.234, 0.032, m.dark, 0.013)
  box(door, a - 0.114, center, 0.072, 0.128, 0.052, 0.012, m.teal, 0.005)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++)
      box(
        door,
        a + 0.026 + i * 0.041,
        center + 0.041 * (j - 1),
        0.074,
        0.033,
        0.032,
        0.014,
        i === 3 ? m.bronze : m.silver,
        0.004,
      )
  cyl(door, a - 0.11, center - (small ? 0.055 : 0.069), 0.078, 0.027, 0.021, edge, 'z')
  if (!small) {
    cyl(door, a, 0.435, 0.057, 0.087, 0.031, m.steel, 'z', 32)
    cyl(door, a, 0.435, 0.087, 0.043, 0.059, edge, 'z', 24)
    for (let i = 0; i < 3; i++) {
      const t = (i * 2 * Math.PI) / 3 + 0.23
      bar(
        door,
        [a, 0.435, 0.107],
        [a + 0.156 * Math.cos(t), 0.435 + 0.156 * Math.sin(t), 0.107],
        0.016,
        edge,
        14,
      )
    }
    box(door, a, 0.157, 0.043, 0.204, 0.023, 0.005, m.bronze)
  }
  for (const side of sides)
    for (const t of [0.235, 0.756])
      cyl(door, a + side * (a - 0.044), h * t, -0.029, 0.015, 0.078, edge, 'x', 10)
}

export function filing(body, drawer, m) {
  box(body, 0, 0.33, -0.271, 1.063, 0.54, 0.062, m.dark)
  for (const s of sides) {
    box(body, s * 0.557, 0.325, 0, 0.046, 0.65, 0.61, m.paint, 0.009)
    box(body, 0, 0.325 + s * 0.303, 0, 1.067, 0.044, 0.605, m.paint, 0.009)
    box(body, s * 0.532, 0.303, 0.013, 0.017, 0.053, 0.503, m.black)
  }
  const handle = (node, x, y) => {
    box(node, x - 0.217, y, 0.303, 0.223, 0.079, 0.021, m.bronze, 0.005)
    box(node, x - 0.217, y, 0.316, 0.192, 0.057, 0.007, m.paper)
    for (let k = 0; k < 3; k++)
      box(node, x - 0.234, y + 0.014 - k * 0.013, 0.321, 0.121 - 0.018 * k, 0.003, 0.002, m.ink)
    for (const s of sides) box(node, x + 0.1 + s * 0.112, y, 0.314, 0.019, 0.029, 0.052, m.steel)
    box(node, x + 0.1, y, 0.347, 0.258, 0.022, 0.024, m.silver, 0.005)
  }
  box(body, 0, 0.146, 0.257, 1.056, 0.209, 0.079, m.teal, 0.006)
  handle(body, 0, 0.152)
  box(drawer, 0, 0.445, 0.273, 1.057, 0.351, 0.049, m.teal, 0.01)
  box(drawer, 0, 0.282, 0.012, 1.053, 0.032, 0.515, m.black)
  handle(drawer, 0, 0.433)
  for (const s of sides) box(drawer, s * 0.51, 0.37, 0.01, 0.031, 0.202, 0.52, m.paint)
  for (let j = 0; j < 8; j++) {
    const z = -0.184 + j * 0.056
    const y = 0.434 + 0.009 * Math.sin(3 * j)
    box(drawer, 0, y, z, 0.954, 0.235, 0.049, j % 3 ? m.tan : m.ink, 0.006)
    box(drawer, 0, y + 0.118, z, 0.887, 0.019, 0.035, m.paper)
    box(
      drawer,
      -0.341 + j * 0.092,
      y + 0.142,
      z + 0.015,
      0.083,
      0.052,
      0.014,
      j % 3 ? m.safety : m.teal,
      0.002,
    )
  }
}

export function computer(body, panel, m) {
  // An open service bay under a low worktop. Its left half is kept free
  // for the sliding fascia. Only the tower receives the interaction outline.
  box(body, 0, 0.747, 0, 1.28, 0.066, 0.66, m.wood, 0.012)
  box(body, 0, 0.053, 0, 1.21, 0.063, 0.62, m.ink, 0.008)
  box(body, 0, 0.39, -0.292, 1.19, 0.659, 0.029, m.dark)
  for (const s of sides) {
    box(body, s * 0.584, 0.383, 0, 0.054, 0.692, 0.59, m.steel, 0.006)
    box(body, s * 0.437, 0.401, -0.027, 0.215, 0.628, 0.475, m.ink, 0.01)
    for (let i = 0; i < 3; i++) {
      box(body, s * 0.437, 0.195 + i * 0.194, 0.216, 0.201, 0.18, 0.039, m.paint, 0.006)
      box(body, s * 0.437, 0.216 + i * 0.194, 0.246, 0.101, 0.012, 0.024, m.black)
    }
  }
  const pc = group(body, 0, 0.085, 0.031)
  box(pc, 0, 0.252, -0.012, 0.302, 0.504, 0.452, m.dark, 0.016)
  box(pc, 0, 0.256, 0.218, 0.272, 0.47, 0.021, m.black, 0.008)
  for (const s of sides) box(pc, s * 0.144, 0.255, 0.219, 0.014, 0.485, 0.03, m.paint)
  for (let i = 0; i < 3; i++) {
    const y = 0.106 + i * 0.144
    cyl(pc, 0, y, 0.239, 0.065, 0.017, m.dark, 'z', 24)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      box(
        pc,
        0.033 * Math.cos(a),
        y + 0.033 * Math.sin(a),
        0.251,
        0.053,
        0.024,
        0.012,
        m.steel,
        0.005,
      ).rotation.z = a + 0.56
    }
    cyl(pc, 0, y, 0.261, 0.019, 0.017, m.ink, 'z')
  }
  box(panel, 0, 0.335, 0.294, 0.274, 0.478, 0.024, m.paint, 0.008)
  box(panel, 0, 0.367, 0.308, 0.248, 0.352, 0.009, m.ink, 0.003)
  for (let i = 0; i < 14; i++) box(panel, 0, 0.227 + i * 0.016, 0.315, 0.221, 0.007, 0.008, m.black)
  for (const s of sides) box(panel, s * 0.051, 0.485, 0.318, 0.038, 0.013, 0.011, m.dark)
  cyl(panel, -0.076, 0.531, 0.321, 0.014, 0.007, m.silver, 'z')
  box(panel, 0, 0.148, 0.309, 0.135, 0.035, 0.005, m.dark)
  // Half-open folders set away from the monitor bay.
  for (let i = 0; i < 3; i++)
    box(
      body,
      0.325,
      0.796 + i * 0.022,
      -0.053,
      0.34,
      0.02,
      0.27,
      i === 1 ? m.teal : m.paper,
      0.003,
    ).rotation.y = 0.08 * i
  box(body, -0.27, 0.794, 0.056, 0.402, 0.025, 0.294, m.canvas, 0.006).rotation.y = 0.16
  return pc
}

export function portable(body, screen, m) {
  box(body, 0, 0.032, 0, 0.638, 0.064, 0.437, m.black, 0.013)
  box(body, 0, 0.066, 0, 0.607, 0.014, 0.394, m.ink, 0.006)
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 14; i++)
      box(
        body,
        (i - 6.5) * 0.039,
        0.08,
        -0.13 + j * 0.04,
        0.035,
        0.012,
        0.033,
        j === 4 && i === 13 ? m.teal : m.dark,
        0.003,
      )
  box(body, -0.05, 0.074, 0.129, 0.181, 0.005, 0.098, m.paint, 0.002)
  for (const s of sides) {
    cyl(body, s * 0.212, 0.086, -0.185, 0.022, 0.131, m.silver, 'x')
    for (let i = 0; i < 4; i++) box(body, s * 0.317, 0.036, 0.041 * i - 0.075, 0.009, 0.018, 0.026, m.dark)
  }
  screen.position.set(0, 0.101, -0.186)
  box(screen, 0, 0, 0.16, 0.638, 0.039, 0.351, m.black, 0.017)
  box(screen, 0, -0.018, 0.16, 0.586, 0.009, 0.303, m.dark, 0.005)
  box(screen, 0, 0.021, 0.163, 0.562, 0.009, 0.267, m.steel, 0.006)
  for (let i = 0; i < 8; i++) {
    box(
      screen,
      -0.115,
      -0.024,
      0.28 - i * 0.029,
      0.194 + 0.099 * Math.sin(i * 1.3),
      0.005,
      0.007,
      i === 0 ? m.strip : m.teal,
    )
    box(screen, 0.17, -0.024, 0.28 - i * 0.029, 0.125, 0.005, 0.011, i % 3 ? m.steel : m.teal)
  }
}
