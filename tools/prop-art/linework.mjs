// Final optical corrections in the illustrator's drawing. Work across
// pigment boundaries, before baking normals, register, shadows and icons.
// Upper contour, middle, lower gesture, half-band and foreshortening.
// The long end of the sweep and the negative gaps must keep their own
// rhythm when a broad central plane is shaved. No effect on simulation.
const spacing = {
  0: [0.96, 0.817, 0.98, 48, 0.745],
  2: [0.9, 0.765, 0.947, 59, 0.74],
  3: [0.912, 0.764, 0.965, 71, 0.834],
  4: [0.922, 0.77, 0.959, 82, 0.831],
  5: [0.944, 0.743, 0.952, 63, 0.812],
  6: [0.922, 0.713, 0.936, 76, 0.815],
  7: [0.89, 0.801, 0.89, 98, 0.902],
  8: [0.959, 0.79, 0.877, 32, 0.845],
  9: [0.96, 0.887, 0.925, 43, 0.864],
  10: [0.912, 0.758, 0.91, 42, 0.81],
  11: [0.937, 0.765, 0.925, 39, 0.822],
  12: [0.94, 0.769, 0.937, 40, 0.806],
  13: [0.957, 0.817, 0.938, 39, 0.852],
  14: [0.939, 0.807, 0.889, 36, 0.858],
  15: [0.965, 0.845, 0.957, 32, 0.886],
  16: [0.96, 0.805, 0.9, 40, 0.815],
  17: [0.893, 0.754, 0.915, 44, 0.798],
  18: [0.937, 0.74, 0.917, 45, 0.76],
  19: [0.96, 0.77, 0.925, 38, 0.818],
  20: [0.957, 0.808, 0.929, 49, 0.816],
  21: [0.963, 0.78, 0.912, 41, 0.834],
  22: [0.897, 0.782, 0.906, 47, 0.806],
  23: [0.941, 0.82, 0.89, 51, 0.836],
  28: [0.95, 0.871, 0.965, 108, 0.891],
  29: [0.964, 0.87, 0.952, 92, 0.888],
  30: [0.958, 0.906, 0.932, 104, 0.885],
  31: [0.965, 0.873, 0.965, 114, 0.916],
}
export function finishDrawing(p) {
  const key = spacing[p.id]
  if (!key) return
  const [above, body, below, band, depth] = key
  const y = (val) => {
    const base = Math.sign(val) * Math.min(Math.abs(val), band)
    return base * body + (val - base) * (val < 0 ? above : below)
  }
  for (const { positions: v } of p.layers.values()) {
    for (let i = 0; i < v.length; i += 3) {
      v[i + 1] = -y(-v[i + 1])
      v[i + 2] *= depth
    }
  }
  const [a, b, w, h] = p.mark
  p.label(a, y(b), w, y(b + h * 0.5) - y(b - h * 0.5))
}
