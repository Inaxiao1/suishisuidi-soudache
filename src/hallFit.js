import { localFrame } from './oasis.js'
import { annex, sites } from './valley.js'
import { fixture } from './roomFixtures.js'

const sides = [-1, 1]
const pi = Math.PI

// A sorting line with a belt return, weighing station and overhead bridge.
function sorting(g) {
  const { B, C, S } = g
  S(0, 0, 0, 1.358, 1.047, 3.48, null)
  for (const s of sides) {
    for (const k of sides) B(0.582 * s, 0.488, k * 1.361, 0.122, 0.96, 0.139, 'steel')
    B(s * 0.624, 0.93, 0, 0.116, 0.271, 3.726, 'safety')
    B(s * 0.622, 1.717, 0.12, 0.136, 1.71, 0.461, 'paint')
  }
  B(0, 0.769, 0, 1.161, 0.231, 3.414, 'casing')
  for (let j = -10; j <= 10; j++) C(0, 0.957, 0.166 * j, 0.073, 1.198, 'aluminum', 'x')
  B(0, 2.562, 0.12, 1.42, 0.197, 0.542, 'paint')
  B(0, 2.454, 0.12, 1.164, 0.022, 0.264, 'downlight')
  for (let j = -1; j <= 1; j++) {
    B(0.064 * j, 1.245, j * 0.873, 0.713, 0.441, 0.76, 'teak')
    B(0.064 * j, 1.473, j * 0.873, 0.695, 0.016, 0.131, 'cream')
    B(0.064 * j + 0.147, 1.486, j * 0.873 + 0.134, 0.181, 0.012, 0.132, 'linen')
  }
}

export function yardFit(api) {
  const depot = localFrame(api, -16, 11)
  api.B(-34, 0.006, -6, 11.56, 0.024, 16.57, 'checker')
  for (const k of sides) {
    api.B(-34 + k * 2.01, 0.023, -6, 0.089, 0.007, 16.4, 'safety')
    api.B(-34 + k * 2.16, 0.023, -6, 0.042, 0.007, 16.4, 'casing')
  }
  sorting(depot.frame(4.436, 3.683))
  for (const s of sides) {
    depot.B(s * 6.34, 6.922, 0, 0.363, 0.483, 13.638, 'steel')
    depot.B(s * 6.34, 6.622, 0, 0.474, 0.103, 13.636, 'safety')
    depot.B(-1.99, 6.326, 2.962 + s * 0.554, 15.192, 0.471, 0.223, 'sunset')
    for (const k of sides) depot.C(3.93 + s * 0.376, 5.071, 2.962 + k * 0.306, 0.028, 2.166, 'casing')
    for (let j = 0; j < 3; j++)
      depot.B(s * (2.981 + j * 0.193), 0.024, -0.11, 0.091, 0.021, 11.387, j === 1 ? 'slate' : 'safety')
    depot.B(s * 4.69, 2.762, 6.622, 3.294, 0.141, 0.271, 'paint')
    depot.B(s * 4.69, 2.68, 6.56, 2.751, 0.034, 0.116, 'downlight')
  }
  depot.B(3.93, 6.27, 2.962, 1.295, 0.918, 1.569, 'gold')
  depot.B(3.93, 4.03, 2.962, 1.062, 0.271, 0.886, 'steel')
  const sub = localFrame(api, -34, -6)
  for (const s of sides) {
    fixture(sub.frame(s * 3.11, -4.203, (-s * pi) / 2), 0, 'power', s)
    for (let i = 0; i < 3; i++) {
      sub.C(s * (3.06 + i * 0.274), 4.11, 0, 0.106, 16.27, i === 2 ? 'silverEdge' : 'sunset', 'z')
    }
    for (const k of sides) {
      sub.B(s * 3.378, 3.887, k * 4.2, 1.38, 0.138, 0.191, 'steel')
      sub.B(s * 3.378, 3.777, k * 4.2, 0.941, 0.034, 0.142, 'downlight')
    }
  }
  const control = localFrame(api, 27, -25)
  fixture(control.frame(4.632, -4.566), 0, 'control', 1)
  for (const s of sides) {
    const face = control.frame(s * 5.779, 6.838, pi)
    face.B(0, 2.184, 0, 5.271, 2.689, 0.213, 'casing')
    for (const k of sides) {
      face.B(1.271 * k, 2.219, 0.121, 2.471, 2.45, 0.051, s === k ? 'vitals' : 'monitor')
      face.B(1.271 * k, 3.612, 0.073, 2.48, 0.04, 0.14, 'coldStrip')
    }
    control.B(s * 5.166, 4.622, 0, 0.238, 0.247, 11.521, 'steel')
    control.B(s * 5.166, 4.473, 0, 0.106, 0.045, 11.452, 'downlight')
  }
}

// Each rotated outbuilding retains its own loading lane and roof profile.
// Cassettes, lighting rails and suspended services follow its local axes.
export function annexFit(api, i, side) {
  const { x, z, angle } = annex(i, side)
  const id = sites[i][3]
  const g = localFrame(api, x, z, angle)
  const { B, C } = g
  const home = ['73', '78', '79'].includes(id)
  const terminal = id === '77',
    lab = id === '72' || id === '82'
  const h = side ? 3.97 : home ? 4.32 : 5.229
  const skin = home ? 'teak' : lab ? 'casing' : 'steel'
  const span = side ? 19.61 : 23.73
  for (const k of sides) {
    const u = k * (terminal ? 3.87 : home ? 4.97 : 5.42)
    B(u, h + 0.152, 0, 0.235, 0.255, span, skin)
    for (let j = -2; j <= 2; j++) {
      const v = j * (side ? 3.928 : 4.807)
      const r = home ? 0.416 : 0.773
      B(u, h + 0.554, v, 0.049, 1.169, 0.065, skin)
      if (home) {
        C(u, h - 0.089, v, r, 0.28, 'teak')
        C(u, h - 0.239, v, r * 0.823, 0.036, 'tungsten')
      } else {
        B(u, h - 0.078, v, 0.643, 0.19, 2.678, 'casing')
        B(u, h - 0.188, v, 0.463, 0.037, 2.458, 'downlight')
        B(u, h + 0.271, v, 1.45, 0.113, 0.089, 'aluminum')
      }
    }
    if (home) continue
    for (let j = 0; j < 3; j++) {
      C(
        u + k * (0.456 + 0.178 * j),
        h + 0.204,
        0,
        0.071,
        span,
        lab ? 'paint' : j === 0 ? 'sunset' : 'aluminum',
        'z',
      )
    }
    if (!terminal)
      for (let j = -3; j <= 3; j++) {
        B(k * 2.541, 0.043, j * 2.497, 0.106, 0.018, 1.392, 'safety')
      }
  }
}
