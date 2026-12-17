// Indoor fittings are authored facing local +Z. Local frames also rotate the
// collision footprint, so the same furniture can face either side of a corridor.
const sides = [-1, 1]

export function plant({ B, C, S, leaf }, x, y, z, size = 1) {
  const p = size
  S(x, y, z, 0.64 * p, 0.75 * p, 0.64 * p, null)
  B(x, y + 0.073 * p, z, 0.579 * p, 0.145 * p, 0.579 * p, 'casing')
  B(x, y + 0.414 * p, z, 0.64 * p, 0.656 * p, 0.64 * p, 'porcelain')
  B(x, y + 0.75 * p, z, 0.665 * p, 0.032 * p, 0.665 * p, 'silverEdge')
  B(x, y + 0.773 * p, z, 0.605 * p, 0.02 * p, 0.605 * p, 'slate')
  for (let i = 0; i < 21; i++) {
    const a = i * 2.4 + x,
      t = (i % 7) / 6,
      h = (0.88 + 0.72 * t) * p
    C(x + 0.12 * p * Math.sin(a), y + p * 0.93, z + 0.12 * p * Math.cos(a), 0.013 * p, 0.4 * p, 'forest')
    leaf?.(
      x + 0.12 * p * Math.sin(a),
      y + p * 1.054,
      z + 0.12 * p * Math.cos(a),
      p * (0.122 + 0.147 * t),
      h,
      p * (1.11 - 0.39 * t),
      'leaf',
      a,
      -0.975 * t + 0.23,
      0.18 * Math.sin(i * 7),
    )
  }
}

export function portal({ B }, x, y, z, width, h = 2.76, warm = false) {
  const accent = warm ? 'brass' : 'silverEdge'
  B(x, y + h + 0.154, z, width + 0.33, 0.322, 0.392, 'casing')
  for (const s of sides) {
    const a = x + s * (width / 2 - 0.044)
    B(a, y + h * 0.5, z, 0.167, h, 0.399, 'casing')
    B(a - s * 0.089, y + h * 0.5, z, 0.03, h, 0.331, accent)
    B(a, y + 0.154, z, 0.179, 0.308, 0.42, 'slate')
    B(x, y + h - 0.012, z + s * 0.185, width - 0.17, 0.03, 0.062, accent)
    B(
      x,
      y + h - 0.039,
      z + s * 0.125,
      Math.min(1.6, width * 0.57),
      0.035,
      0.047,
      warm ? 'tungsten' : 'downlight',
    )
    const u = x + s * (width * 0.5 + 0.264)
    B(u, y + 1.39, z + s * 0.16, 0.148, 0.318, 0.085, 'casing')
    B(u, y + 1.48, z + s * 0.205, 0.089, 0.021, 0.009, 'aqua')
    B(u, y + 1.34, z + s * 0.205, 0.063, 0.068, 0.009, 'silverEdge')
  }
  B(x, y + 0.019, z, width, 0.036, 0.38, 'silverEdge')
  for (const k of [-1, 0, 1]) B(x, y + 0.041, z + 0.063 * k, width, 0.012, 0.015, 'casing')
}

export function wall({ B }, x, y, z, w, tone = 'wallPanel', trim = 'blueBand') {
  const n = Math.ceil(w / 1.43)
  B(x, y + 1.945, z, w, 3.89, 0.021, 'casing')
  for (let i = 0; i < n; i++) {
    const u = x + w * ((i + 0.5) / n - 0.5)
    B(u, y + 0.602, z + 0.024, w / n - 0.012, 1.176, 0.032, tone)
    B(u, y + 2.535, z + 0.024, w / n - 0.012, 2.628, 0.032, tone)
    B(u + (w / n) * 0.5 - 0.049, y + 1.46, z + 0.041, 0.018, 0.044, 0.014, 'silverEdge')
  }
  B(x, y + 1.223, z + 0.049, w, 0.103, 0.027, trim)
  B(x, y + 0.081, z + 0.044, w, 0.162, 0.063, 'casing')
  B(x, y + 3.596, z + 0.044, w, 0.081, 0.089, 'casing')
}

export function caseStack({ B, S, panel = B }, x, y, z, n = 2) {
  const w = 1.12,
    d = 0.82
  S(x, y, z, w, n * 0.74, d, null)
  for (let j = 0; j < n; j++) {
    const h = y + 0.74 * j
    panel(x, h + 0.37, z, w, 0.697, d, j % 2 ? 'linen' : 'canvas')
    for (const s of sides) {
      B(x, h + 0.37 + s * 0.29, z, w + 0.014, 0.055, d + 0.009, 'casing')
      B(x + s * 0.438, h + 0.37, z, 0.069, 0.693, d + 0.036, 'silverEdge')
      B(x, h + 0.465, z + s * 0.415, 0.221, 0.066, 0.027, 'casing')
      B(x - 0.27, h + 0.165, z + s * 0.418, 0.137, 0.078, 0.021, 'ivory')
      for (let k = 0; k < 7; k++)
        B(x - 0.323 + k * 0.018, h + 0.165, z + s * 0.43, 0.008, 0.054, 0.012, 'casing')
    }
  }
}

export function lounge(g, y) {
  const { B, S, panel, C } = g
  B(0, y + 2.15, 0.112, 4.235, 1.89, 0.137, 'casing')
  B(0, y + 2.15, 0.19, 4.163, 1.826, 0.04, 'mural')
  B(0, y + 3.18, 0.39, 4.24, 0.045, 0.44, 'casing')
  B(0, y + 3.15, 0.52, 4.07, 0.03, 0.113, 'tungsten')
  S(0, y, 0.81, 3.85, 0.94, 1.12, null)
  S(0.26, y, 2.27, 1.92, 0.447, 0.759, null)
  for (const s of sides) B(0.26 + s * 0.738, y + 0.214, 2.27, 0.055, 0.408, 0.69, 'brass')
  panel(0.26, y + 0.403, 2.27, 1.92, 0.087, 0.759, 'slate')
  for (let j = 0; j < 3; j++)
    B(-0.29, y + 0.466 + j * 0.036, 2.29, 0.39, 0.035, 0.279, j === 1 ? 'teal' : 'linen', j * 0.19 - 0.17)
  C(0.78, y + 0.519, 2.24, 0.069, 0.135, 'porcelain')
  plant(g, -2.52, y, 0.546, 1.16)
  plant(g, 2.58, y, 0.579, 0.926)
}

export function terminal({ B, S, panel = B }, x, y, z) {
  S(x, y, z, 0.278, 1.046, 1.687, null)
  B(x, y + 0.09, z, 0.28, 0.18, 1.61, 'casing')
  panel(x, y + 0.538, z, 0.26, 0.94, 1.679, 'silverEdge')
  panel(x, y + 1.014, z, 0.266, 0.088, 1.661, 'casing')
  for (const s of sides) {
    panel(x, y + 0.599, z + s * 0.826, 0.213, 0.738, 0.059, 'casing')
    for (const k of sides)
      B(x + k * 0.026, y + 0.817, z + s * 0.86, 0.071, 0.018, 0.02, 'aqua', 0, 0, -k * 0.78)
    B(x, y + 1.063, z + s * 0.553, 0.127, 0.018, 0.162, 'monitor')
    B(x, y + 1.066, z + s * 0.395, 0.172, 0.022, 0.022, 'aqua')
    B(x + s * 0.136, y + 0.516, z, 0.028, 0.76, 0.939, 'casing')
    B(x + s * 0.151, y + 0.745, z, 0.008, 0.017, 0.79, 'silverEdge')
  }
}

export function servers({ B, S }, x, y, z, n) {
  // Flat doors, recessed perforated drawers and staggered activity lights.
  S(x, y, z, 1.17, 3.04, n * 0.92, 'casing')
  for (const s of sides) {
    B(x + s * 0.59, y + 2.99, z, 0.07, 0.055, n * 0.92, 'coldStrip')
    const edge = z + s * n * 0.46
    B(x, y + 1.52, edge, 1.02, 2.911, 0.083, 'slate')
    B(x + 0.42 * s, y + 1.31, edge + s * 0.048, 0.024, 2.368, 0.038, 'coldStrip')
    for (let j = 0; j < 19; j++) {
      B(x, y + 2.03 + 0.041 * j, edge + s * 0.052, 0.719, 0.021, 0.019, 'casing')
      B(
        x - 0.351 * s,
        y + 0.39 + j * 0.077,
        edge + s * 0.052,
        0.026,
        0.022,
        0.019,
        j % 4 ? 'coldStrip' : 'aqua',
      )
    }
    for (let i = 0; i < n; i++) {
      const a = z + 0.92 * (i - (n - 1) * 0.5)
      B(x + s * 0.612, y + 1.48, a, 0.053, 2.726, 0.862, 'slate')
      for (let j = 0; j < 13; j++) {
        const h = y + 0.237 + j * 0.202
        B(x + s * 0.65, h, a, 0.055, 0.176, 0.767, 'casing')
        B(x + s * 0.681, h + 0.071, a, 0.01, 0.013, 0.738, 'silverEdge')
        if ((j + 7 * i) % 5 !== 0)
          B(x + s * 0.689, h, a - 0.316, 0.016, 0.027, 0.045, (j + i) % 7 ? 'coldStrip' : 'aqua')
        if ((j + i) % 3) B(x + s * 0.689, h, a - 0.242, 0.017, 0.027, 0.032, 'aqua')
        if ((j + 4 * i) % 13 === 0) B(x + s * 0.689, h, a + 0.312, 0.018, 0.026, 0.048, 'nightGlow')
      }
    }
  }
}

export function papers({ B }, x, y, z, n) {
  for (let i = 0; i < n; i++) {
    const u = x + 0.68 * Math.sin(i * 71),
      v = z + 0.632 * Math.cos(i * 12.19)
    B(u, y + 0.026 + i * 0.002, v, 0.237, 0.003, 0.315, i % 3 ? 'linen' : 'ivory', i * 4.716)
  }
}

export function drinks(g, x, y, z) {
  const { B, C, S, panel = B } = g
  S(x, y, z, 1.27, 2.144, 0.873, null)
  panel(x, y + 1.086, z, 1.27, 2.12, 0.873, 'casing')
  const face = z + 0.429
  B(x - 0.121, y + 1.339, face, 0.888, 1.308, 0.072, 'slate')
  for (let row = 0; row < 5; row++) {
    const h = y + 0.752 + 0.25 * row
    B(x - 0.118, h, face + 0.081, 0.852, 0.055, 0.163, 'silverEdge')
    B(x - 0.118, h + 0.016, face + 0.164, 0.743, 0.022, 0.012, 'tungsten')
    for (let i = 0; i < 7; i++) {
      if (row * 2 + i === 5) continue
      const u = x - 0.471 + i * 0.117
      C(
        u,
        h + 0.127,
        face + 0.077,
        0.049,
        0.166,
        ['rust', 'mint', 'gold', 'teal', 'cream'][(row + (i > 3 ? 1 : 0)) % 5],
      )
      C(u, h + 0.203, face + 0.077, 0.05, 0.015, 'silverEdge')
      C(u, h + 0.113, face + 0.077, 0.05, 0.024, 'linen')
    }
  }
  B(x - 0.12, y + 1.341, face + 0.174, 0.852, 1.29, 0.017, 'smokedPane')
  B(x - 0.12, y + 2.013, face + 0.07, 0.85, 0.073, 0.094, 'tungsten')
  panel(x + 0.462, y + 1.341, face + 0.045, 0.215, 0.593, 0.079, 'silverEdge')
  B(x + 0.462, y + 1.507, face + 0.094, 0.19, 0.141, 0.023, 'monitor')
  B(x + 0.462, y + 1.168, face + 0.094, 0.157, 0.036, 0.023, 'casing')
  B(x - 0.09, y + 0.38, face, 0.801, 0.27, 0.113, 'rubber')
  B(x - 0.09, y + 0.451, face + 0.06, 0.699, 0.027, 0.084, 'silverEdge')
}

export function sprinklerCabinet({ B, C }, x, y, z) {
  B(x, y + 0.653, z, 0.728, 1.191, 0.171, 'rust')
  B(x, y + 0.645, z + 0.093, 0.629, 1.002, 0.02, 'casing')
  for (const k of sides) {
    const u = x + k * 0.135
    C(u, y + 0.536, z + 0.166, 0.109, 0.608, 'rust')
    C(u, y + 0.571, z + 0.166, 0.111, 0.153, 'linen')
    C(u, y + 0.886, z + 0.166, 0.041, 0.113, 'silverEdge')
    B(u, y + 0.944, z + 0.166, 0.123, 0.046, 0.05, 'rust')
  }
  B(x, y + 0.641, z + 0.29, 0.612, 0.967, 0.016, 'smokedPane')
  for (const s of sides) B(x + s * 0.333, y + 0.645, z + 0.16, 0.051, 1.044, 0.271, 'rust')
  B(x, y + 1.19, z + 0.16, 0.711, 0.082, 0.27, 'rust')
  B(x, y + 0.12, z + 0.16, 0.711, 0.082, 0.27, 'rust')
}

export function rackRoom(api, x, y, z) {
  const { S, B } = api
  for (const s of sides) {
    servers(api, x + s * 2.38, y, z, 6)
    const end = z + s * 4.68
    portal(api, x, y, end, 3.94, 2.68)
    B(x, y + 3.34, end, 4.09, 1.189, 0.34, 'casing')
    for (const k of sides) {
      S(x + k * 2.43, y, end, 0.938, 3.83, 0.253, 'wallPanel')
      B(x + k * 2.43, y + 1.223, end, 0.956, 0.094, 0.287, 'blueBand')
      B(x + k * 1.68, y + 0.071, end, 0.079, 0.141, 0.443, 'coldStrip')
    }
    B(x + s * 1.71, y + 3.336, z, 0.58, 0.365, 9.26, 'casing')
    B(x + s * 1.341, y + 3.254, z, 0.066, 0.098, 9.24, 'silverEdge')
    for (let j = -3; j <= 3; j++) B(x + s * 1.31, y + 3.191, z + 1.291 * j, 0.057, 0.034, 1.066, 'coldStrip')
    for (let j = 0; j < 9; j++)
      B(x + s * 1.136, y + 0.034, z - 3.996 + 0.999 * j, 0.051, 0.023, 0.663, 'coldStrip')
  }
  B(x, y + 3.62, z, 6.95, 0.294, 9.126, 'slate')
  for (let i = -3; i <= 3; i++) B(x, y + 3.425, z + i * 1.23, 3.12, 0.13, 0.098, 'casing')
  for (const s of sides) B(x, y + 3.43, z + s * 3.46, 0.47, 0.117, 0.239, 'downlight')
}
