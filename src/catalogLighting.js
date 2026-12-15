import * as T from 'three'

// A small HDR studio, generated once. The cards light both the stills and
// the turntable without downloading a panorama or spawning another renderer.
let env
export function studioLight() {
  if (env) return env
  const w = 512,
    h = 256,
    pixels = new Uint16Array(w * h * 4)
  // centre, half span, roll and emitted linear RGB, in the panorama
  const cards = [
    [0.61, 0.68, 0.115, 0.076, -0.36, 4.4, 4.25, 4],
    [0.755, 0.65, 0.089, 0.014, 0.06, 8, 8.5, 9.2],
    [0.925, 0.49, 0.026, 0.214, 0.03, 1.55, 1.77, 1.95],
    [0.274, 0.75, 0.158, 0.035, 0.02, 8, 8.5, 9.8],
    [0.314, 0.48, 0.06, 0.162, 0.04, 0.63, 0.69, 0.76],
    [0.465, 0.48, 0.018, 0.208, -0.05, 3.2, 2.82, 2.38],
    [0.67, 0.39, 0.065, 0.009, 0.04, 2.41, 2.27, 2.11],
    [0.552, 0.505, 0.017, 0.125, 0.03, 0.91, 0.84, 0.71],
    [0.69, 0.13, 0.23, 0.029, 0, 1.11, 0.99, 0.91],
  ]
  const half = T.DataUtils.toHalfFloat
  for (let y = 0, i = 0; y < h; y++) {
    const v = (y + 0.5) / h
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w
      const wall = 0.036 + 0.078 * v + 0.087 * Math.max(0, Math.sin(13 * u - 1.1)) * v * v
      let r = wall,
        g = wall,
        b = wall * 1.12
      for (const card of cards) {
        const dx = u - card[0],
          dy = v - card[1]
        const distance = Math.max(
          Math.abs(dx + card[4] * dy) / card[2],
          Math.abs(dy - card[4] * dx) / card[3],
        )
        if (distance >= 1.21) continue
        const power = 1 - T.MathUtils.smoothstep(distance, 0.84, 1.2)
        r += card[5] * power
        g += card[6] * power
        b += card[7] * power
      }
      pixels[i++] = half(r)
      pixels[i++] = half(g)
      pixels[i++] = half(b)
      pixels[i++] = half(1)
    }
  }
  env = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType)
  env.mapping = T.EquirectangularReflectionMapping
  env.minFilter = env.magFilter = T.LinearFilter
  env.colorSpace = T.LinearSRGBColorSpace
  env.needsUpdate = true
  return env
}
