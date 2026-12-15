import { localFrame } from './oasis.js'
import { coach, maintenanceTruck, rescueVan } from './fleet.js'
import { brace } from './industry.js'

const pi = Math.PI,
  sides = [-1, 1]

// Local Z follows the carriageway. We leave an open lane beside the
// installation, and offset the entrance and the exit of work zones.
function separator({ C, B, S }, x, z, angle = 0) {
  B(x, 0.176, z, 0.68, 0.291, 0.68, 'rubber', angle)
  C(x, 0.719, z, 0.168, 1.232, 'safety')
  for (let j = 0; j < 3; j++) C(x, 0.46 + j * 0.315, z, 0.171, 0.136, 'linen')
  C(x, 1.338, z, 0.159, 0.098, 'steel')
  C(x, 1.418, z, 0.15, 0.119, 'lantern')
  S(x, 0, z, 0.358, 1.413, 0.358, null)
}

function cabin(g, tone, title) {
  const { S, B, C, L, panel } = g
  S(0, 0, 0, 2.81, 3.213, 4.881, null)
  B(0, 0.136, 0, 3.107, 0.249, 7.516, 'cement')
  B(0, 0.704, 0, 2.711, 1.122, 4.883, 'ivory')
  B(0, 1.284, 0, 2.817, 0.361, 4.932, tone)
  B(0, 2.06, 0, 2.616, 1.248, 4.781, 'glass')
  B(0, 2.824, 0, 2.756, 0.353, 4.824, 'ivory')
  panel(0, 3.116, 0, 3.612, 0.297, 5.361, 'steel')
  panel(0, 3.242, 0, 3.616, 0.123, 5.409, tone)
  B(0.473, 3.47, -1.141, 1.499, 0.419, 1.446, 'aluminum')
  for (let j = -4; j <= 4; j++) B(0.464, 3.688, -1.141 + j * 0.129, 1.229, 0.043, 0.046, 'steel')
  for (const s of sides) {
    for (const t of [-2, -1, 0, 1, 2]) {
      B(s * 1.331, 2.086, 1.145 * t, 0.101, 1.385, 0.123, 'steel')
      if (t < 2) {
        B(s * 1.393, 1.989, 1.145 * t + 0.54, 0.111, 0.057, 1.016, 'aluminum')
        B(s * 1.426, 1.506, 1.145 * t + 0.54, 0.343, 0.079, 1.196, 'steel')
      }
    }
    for (let j = -3; j <= 3; j++) B(s * 1.494, 0.255, 1.011 * j, 0.14, 0.323, 0.763, j % 2 ? 'safety' : 'black')
    const end = g.frame(0, 2.418 * s, s === 1 ? 0 : pi)
    for (const u of sides) end.B(0.562 * u, 2.033, 0, 0.116, 1.348, 0.148, 'steel')
    end.B(0, 2.46, 0, 2.659, 0.084, 0.123, 'steel')
    end.B(0, 2.997, 0.271, 3.147, 0.762, 0.211, tone)
    end.L(0, 2.993, 0.389, 2.853, 0.496, title, tone)
    end.B(0, 2.59, 0.249, 2.286, 0.079, 0.148, 'light')
    end.B(0, 0.829, 0.112, 1.771, 0.879, 0.158, 'steel')
    end.L(0, 0.854, 0.201, 1.67, 0.617, '慢    行', 'gold')
    for (const k of sides) separator(end, 0.965 * k, 0.816)
    B(s * 1.539, 1.892, 1.649, 0.413, 0.53, 0.462, 'teal')
    B(s * 1.596, 1.917, 1.652, 0.361, 0.31, 0.476, 'screen')
    C(s * 1.81, 1.867, 1.681, 0.041, 0.72, 'aluminum')
    C(s * 1.81, 2.254, 1.681, 0.073, 0.088, 'beacon')
    C(s * 0.949, 3.722, 1.67, 0.036, 1.018, 'steel')
    C(s * 0.949, 4.293, 1.67, 0.079, 0.218, 'beacon')
    for (let j = 0; j < 6; j++)
      B(0, 0.049, (4.12 + j * 0.42) * s, 2.9 - j * 0.418, 0.021, 0.196, j % 2 ? 'cream' : 'gold')
  }
}

function closure(g, tone, small = false) {
  const { B, S, C, L } = g
  const w = small ? 3.67 : 4.97
  S(0, 0, 0, w, 2.032, 0.547, null)
  B(0, 0.282, 0, w, 0.524, 0.61, 'cement')
  B(0, 1.262, 0, w - 0.05, 1.523, 0.147, tone)
  const steps = Math.floor(w / 0.147)
  for (let i = 0; i < steps; i++) {
    const u = w * ((i + 0.5) / steps - 0.5)
    B(u, 1.249, 0, 0.046, 1.431, 0.23, 'steel')
  }
  for (const s of sides) {
    for (const u of [-1, 0, 1]) B((w * 0.5 - 0.117) * u, 1.279, 0, 0.115, 1.726, 0.296, 'aluminum')
    B(0, 1.981, 0, w + 0.111, 0.103, 0.286, 'steel')
    for (let j = -2; j <= 2; j++) B(0.571 * j, 0.303, s * 0.322, 0.313, 0.41, 0.05, 'safety', 0, 0, 0.361)
    B(0, 1.296, s * 0.145, 1.859, 0.748, 0.056, 'ivory')
    L(0, 1.293, s * 0.182, 1.745, 0.62, small ? '绕  行' : '管线检修', 'gold', s > 0 ? 0 : pi)
    const a = (w * 0.5 - 0.16) * s
    C(a, 2.13, 0, 0.14, 0.235, 'rubber')
    C(a, 2.321, 0, 0.116, 0.187, 'lantern')
    for (const t of sides) brace(g, [a, 0.163, t * 0.438], [a, 1.104, 0], 0.064, 'steel')
  }
}

function switchback(g, s, tone) {
  for (const k of sides) {
    const h = g.frame(s * k * 1.946, 4.625 * k, s * 0.154)
    closure(h, tone, true)
    separator(g, s * k * 0.372, 5.63 * k)
    for (let j = 0; j < 5; j++)
      g.B(-s * k * 1.876, 0.038, k * (2.683 + j * 0.813), 1.762, 0.019, 0.146, 'cream', k * 0.189)
  }
  g.B(0, 0.045, 0, 0.112, 0.028, 8.1, 'gold', -0.503 * s)
}

function plantedIsland(g, style) {
  const { B, C, S, bush, palm, L } = g
  S(0, 0, 0, 2.861, 0.833, 8.042, 'sandstone')
  B(0, 0.844, 0, 2.996, 0.127, 8.143, 'ivory')
  B(0, 0.912, 0, 2.596, 0.047, 7.785, 'drift')
  for (const s of sides) {
    for (let j = -3; j <= 3; j++) {
      B(1.451 * s, 0.257, j * 1.072, 0.113, 0.212, 0.261, j % 2 ? 'gold' : 'cream')
      bush(0.811 * s, 0.89, 1.077 * j, 1.093, 0.73 + 0.119 * Math.cos(j), j % 2 ? 0 : style)
    }
    C(0.02, 1.586, 3.372 * s, 0.047, 1.64, 'steel')
    B(0, 1.842, 3.382 * s, 1.176, 0.879, 0.081, 'teal')
    L(0, 1.824, 3.442 * s, 1.036, 0.702, '↘', 'blue', s > 0 ? 0 : pi)
    C(0, 1.515, 2.292 * s, 0.197, 1.624, 'teal')
    C(0, 2.348, 2.292 * s, 0.22, 0.27, 'light')
    C(0, 2.535, 2.292 * s, 0.263, 0.107, 'steel')
    separator(g, 0, 4.621 * s)
    for (let j = 0; j < 4; j++) B(0, 0.041, (5.464 + j * 0.46) * s, 2.142 - j * 0.479, 0.022, 0.222, 'cream')
  }
  S(0, 0, 0, 0.543, 7.6, 0.513, null)
  palm(0, 0.866, 0, 6.69 + style * 0.571)
}

function waiting(g, station, tone) {
  const { B, S, L } = g
  for (const s of sides) {
    S(s * 2.103, 0, 0.1, 0.181, 2.792, 0.222, 'steel')
    B(s * 2.103, 2.476, 0.18, 0.119, 0.137, 1.438, 'steel', 0, 0.632)
    B(s * 2.103, 0.372, 0.12, 0.274, 0.742, 0.319, tone)
  }
  S(0, 0.266, 0, 4.18, 2.087, 0.181, 'teal')
  for (let j = 0; j < 7; j++) B(0, 0.41 + j * 0.281, 0, 4.05, 0.13, 0.205, 'steel')
  B(0, 2.719, 0.186, 4.961, 0.163, 2.44, 'aluminum', 0, 0.065)
  B(0, 2.732, 1.352, 4.946, 0.345, 0.152, tone)
  L(0, 2.746, 1.434, 4.67, 0.289, station, tone)
  L(0, 1.482, -0.111, 3.72, 1.079, station, tone, pi)
  B(0.212, 2.534, 1.088, 2.17, 0.042, 0.183, 'light')
  S(0.542, 0, 0.497, 2.599, 0.452, 0.593, 'steel')
  for (const s of [-1, 0, 1]) {
    B(0.542 + s * 0.832, 0.496, 0.517, 0.73, 0.113, 0.643, 'teak')
    B(0.542 + s * 0.832, 0.806, 0.26, 0.713, 0.65, 0.131, 'teak', 0, -0.18)
  }
  B(-1.4, 1.207, 0.14, 1.025, 1.86, 0.065, 'linen')
  L(-1.4, 1.889, 0.186, 0.899, 0.324, '时 刻 表', tone)
  for (let j = 0; j < 7; j++) B(-1.4, 1.632 - j * 0.165, 0.175, 0.831, 0.044, 0.047, j % 2 ? 'teal' : 'steel')
  for (let j = 0; j < 4; j++)
    L(
      0.566,
      1.944 - j * 0.27,
      0.114,
      2.396,
      0.227,
      [
        '01  西岸       /     9:30',
        '02  总署       /   10:00',
        '03  南线       /   11:30',
        '04  东湖       /   13:15',
      ][j],
      'teal',
    )
}

// The trunk road remains continuous on foot. A full-span plane would
// block both lanes, so each diversion has its own side and length.
export function junctions(api) {
  const at = (x, z, a = 0) => localFrame(api, x, z, a)
  const east = pi / 2
  cabin(at(-114.69, -118), 'teal', '西 峡   /   泵 站')
  cabin(at(0.04, -81.54), 'blue', '水 务   /   访 客')
  cabin(at(114.91, 108.51), 'gold', '海 关   /   货 运')
  plantedIsland(at(-115, 43.72), 1)
  plantedIsland(at(115, -122.76), 2)
  plantedIsland(at(0.15, 92.43), 3)
  plantedIsland(at(-73.73, 60, east), 2)
  plantedIsland(at(58.1, -97, east), 1)
  switchback(at(-115, -25.78), -1, 'teal')
  switchback(at(115, 14.3), 1, 'blue')
  switchback(at(9.21, 60, east), 1, 'teal')
  switchback(at(-41.81, -97, east), -1, 'paint')
  switchback(at(-30.03, 134, east), -1, 'forest')
  switchback(at(132, 134, east), 1, 'teal')
  switchback(at(-124.72, 134, east), 1, 'teal')
  switchback(at(80.22, -7, east), 1, 'paint')
  switchback(at(-129.34, -7, east), 1, 'mint')
  waiting(at(-117.48, 100, pi / 2), '南 线    /    货 站', 'mint')
  waiting(at(73.23, 135.78, pi), '海 关    /    码 头', 'blue')
  waiting(at(-159.43, -95.03, pi), '西 岸    /    机 车', 'rust')
  waiting(at(33.1, 58.26), '城 南    /    商 场', 'gold')
  coach(at(-137.1, -97.23, east + 0.277), 'forest', '西峡  ⇄  车站', 'S · 0212')
  coach(at(51.91, 133.92, east - 0.271), 'sunset', '城南  ⇄  码头', 'S · 0521')
  coach(at(77.2, 60.04, east + 0.286), 'paint', '中桥  ⇄  南湾', 'S · 0972')
  rescueVan(at(-132.08, 60.27, east - 0.56))
  rescueVan(at(-115.43, 85.21, -0.278))
  maintenanceTruck(at(115.23, -13.71, 0.512), 74, true)
  maintenanceTruck(at(115.05, 72.53, pi - 0.449), 72, false)
  maintenanceTruck(at(139.55, -97.19, east + 0.532), 75, true)
  maintenanceTruck(at(157.57, -6.992, east - 0.483), 79, false)
  maintenanceTruck(at(-0.27, -133.5, -0.417), 81, false)
  maintenanceTruck(at(14.33, 134.36, east - 0.364), 86, true)
  for (const [x, z, s] of [
    [-85, -97, -1],
    [-53, -7, 1],
    [124, 60, -1],
    [-81, 134, 1],
    [12, -97, 1],
    [-16, 134, -1],
  ]) {
    closure(at(x, z + s * 1.467, east + s * 0.218), 'teal')
  }
  for (const [x, z, s] of [
    [115, -84, 1],
    [115, 31, -1],
    [-115, -51, 1],
    [0, 46, -1],
    [0, 112.17, 1],
    [-115, 106, 1],
    [-115, -74, 1],
    [0, -48, 1],
  ]) {
    closure(at(x + s * 1.134, z, -0.282 * s), 'blue')
  }
}
