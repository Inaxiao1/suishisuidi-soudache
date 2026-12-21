// Distinct length of pull, comb, cheekpiece and negative spaces per stock.
// Central grip and the moving strip stay registered to the parent rig.
export const heels = {
  40: [253, 'wood', -12, 114],
  42: [249, 'wire', -31, 113],
  44: [264, 'fixed', -27, 113],
  45: [223, 'cheek', -43, 96],
  46: [243, 'wire', -17, 132],
  47: [246, 'cheek', -39, 98],
  48: [226, 'fixed', -38, 91],
  49: [180, 'fixed', -14, 126],
  50: [232, 'fixed', -18, 108],
  51: [243, 'skeleton', -21, 91],
  52: [262, 'wire', 6, 138],
  53: [246, 'cheek', -31, 85],
  54: [240, 'wire', -14, 113],
  55: [244, 'skeleton', -24, 88],
  56: [235, 'cheek', -39, 121],
  57: [241, 'skeleton', -28, 105],
  58: [241, 'cheek', -18, 92],
  61: [240, 'fixed', -34, 126],

  64: [257, 'skeleton', -39, 119],
  65: [259, 'cheek', -46, 119],
  66: [248, 'wire', -28, 118],
  67: [248, 'wire', -33, 136],
  68: [254, 'skeleton', -24, 92],
  69: [259, 'cheek', -26, 124],

  71: [243, 'wire', -27, 141],
  73: [217, 'fixed', -26, 99],
  74: [236, 'cheek', -46, 133],
  75: [239, 'fixed', -26, 117],
  78: [214, 'fixed', -24, 122],
  79: [204, 'cheek', -39, 126],
  81: [230, 'wire', -29, 95],
  82: [193, 'cheek', -32, 100],
  83: [224, 'wood', -9, 104],
}

// Seam locations in normalized gallery artwork, before the actor's
// costume transform. The Vector hinge and telescoping frames have very
// different starts. A single percentage leaves a second brace visible.
const joints = {
  0: 0.171,
  1: 0.244,
  2: 0.198,
  3: 0.093,
  4: 0.228,
  5: 0.24,
  6: 0.216,
  7: 0.093,
  8: 0.148,
  9: 0.158,
  10: 0.151,
  11: 0.177,
  12: 0.157,
  13: 0.153,
  14: 0.169,
  15: 0.149,
  16: 0.192,
  17: 0.163,
  18: 0.169,
  19: 0.159,
  20: 0.184,
  21: 0.178,
  22: 0.159,
  23: 0.165,
  62: 0.269,
  63: 0.245,
  70: 0.247,
  77: 0.151,
}
export function stockSeam(style, rig) {
  return joints[style.id] ?? (heels[style.id] ? (heels[style.id][0] - 3) * 0.001 : joints[rig.id])
}
