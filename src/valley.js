import { roadDistance, trails } from './roads.js'
export { roadDistance, trails }
import { lookouts } from './gorge.js'
import { inlet, landing, inPort } from './coast.js'
// Coordinates in metres. The square is the survey extent, not a collision wall.
export const limits = { x: 550, z: 550 }
export const perimeter = [
  [-550, -147],
  [-531, -216],
  [-503, -252],
  [-449, -321],
  [-411, -338],
  [-382, -387],
  [-312, -393],
  [-258, -463],
  [-137, -479],
  [-67, -531],
  [-12, -550],
  [78, -512],
  [193, -457],
  [278, -439],
  [331, -385],
  [394, -356],
  [453, -293],
  [491, -222],
  [502, -155],
  [474, -90],
  [501, -18],
  [486, 52],
  [519, 121],
  [550, 203],
  [522, 291],
  [510, 373],
  [455, 464],
  [418, 528],
  [365, 550],
  [300, 503],
  [266, 435],
  [228, 408],
  [197, 323],
  [178, 285],
  [133, 272],
  [85, 209],
  [50, 188],
  [-33, 226],
  [-109, 210],
  [-136, 190],
  [-181, 209],
  [-238, 267],
  [-284, 238],
  [-307, 177],
  [-363, 124],
  [-430, 91],
  [-458, 57],
  [-476, -5],
  [-531, -68],
]
export const area = Math.abs(
  perimeter.reduce((sum, [x, z], i) => {
    const [a, b] = perimeter[(i + 1) % perimeter.length]
    return sum + (x * b - a * z) * 0.5
  }, 0),
)
export const areaLabel = (area / 1e6).toFixed(3) + ' km²'
export const sites = [
  [-393, -231, '山口矿场', '71', 'shop', 'rust', 'quarry'],
  [-225, -339, '北岭观测站', '72', 'lab', 'blue', 'radio'],
  [19, -409, '松林疗养院', '73', 'ward', 'mint', 'village'],
  [258, -315, '风电基地', '74', 'power', 'gold', 'wind'],
  [389, -180, '东湖泵站', '75', 'power', 'blue', 'tanks'],
  [272, -26, '石英工厂', '76', 'shop', 'rust', 'quarry'],
  [380, 352, '南湾客运站', '77', 'office', 'blue', 'bus'],
  [283, 192, '沙洲农场', '78', 'market', 'gold', 'farm'],
  [252, -178, '枫溪小镇', '79', 'home', 'rust', 'village'],
  [-366, 20, '西岭油库', '80', 'power', 'mint', 'tanks'],
  [415, 93, '东线车队', '81', 'shop', 'gold', 'bus'],
  [-418, -106, '峡谷中继台', '82', 'lab', 'blue', 'radio'],
]
// Location, local name, layout, and quarter turns from south towards the road.
export const services = [
  [-502, -159, '西峡救护点', 'clinic', 1],
  [-333, -317, '矿石堆场', 'freight', 2],
  [-319, -156, '山麓加油站', 'fuel', 1],
  [-111, -383, '北岭林场', 'timber', -1],
  [142, -380, '风谷营地', 'camp', 2],
  [360, -298, '东岭保养站', 'fuel', 2],
  [411, -259, '东湖配电所', 'relay', -1],
  [289, 67, '石英集市', 'market', -1],
  [439, -42, '山路急救站', 'clinic', -1],
  [210, 82, '东站货场', 'freight', 2],
  [411, 230, '沙洲果摊', 'market', 2],
  [475, 252, '观海中继站', 'relay', 1],
  [300, 299, '果林营地', 'camp', -1],
  [139, 222, '南谷集市', 'market', 0],
  [339, 455, '海角鱼市', 'market', 1],
  [-77, 181, '南坡林场', 'timber', 2],
  [-193, 176, '南桥救生站', 'river', 2],
  [-280, 142, '西溪林场', 'timber', 2],
  [-442, 2, '西岭加油站', 'fuel', -1],
  [-278, 2, '石廊营地', 'camp', -1],
  [-206, -52, '叠泉救生站', 'river', 1],
  [-302, -234, '岩道转运场', 'freight', 0],
  [-94, -344, '水库电务站', 'relay', 2],
]
export function waysideAt(x, z) {
  return services.find(([a, b]) => Math.abs(x - a) < 12 && Math.abs(z - b) < 10)
}
export const outerEntries = [
  { x: -417, z: -181, yaw: -1.146, pitch: 0.129, name: '西北矿口', note: '近山口矿场' },
  { x: 269, z: -265, yaw: 1.123, pitch: 0.329, name: '东北风场', note: '近风电基地' },
  { x: 441, z: 145, yaw: -0.61, pitch: 0.115, name: '东线营门', note: '近东线车队' },
  { x: -384, z: 74, yaw: 0.092, pitch: 0.12, name: '西岭营地', note: '近油库' },
  { x: -215, z: -19, yaw: 0.94, name: '西溪浅滩', note: '近叠泉瀑布' },
  { x: 288, z: -124, yaw: 0, pitch: 0.115, name: '望泉庭院', note: '近枫溪小镇' },
  { x: 57, z: -354, yaw: 0, pitch: 0.098, name: '松林温泉', note: '近疗养院' },
]
// Keep the pads in the same registry used by terrain grading and verge placement.
// A, B and D are the outer roads. C, E and the seasonal sites have conditions.
export const outerExits = [
  { id: 'A', x: -481, z: -49, name: '西峡公路' },
  { id: 'B', x: 459, z: -110, name: '东岸货闸' },
  { id: 'C', x: -90, z: -447, name: '北林接驳', mode: 'pass' },
  { id: 'D', x: -254, z: 229, name: '南线列车' },
  { id: 'E', x: 0, z: 188, base: -6, name: '地下升降台', mode: 'power' },
  { id: 'F', mode: 'shift', x: -490, z: -209, name: '采石公路' },
  { id: 'G', mode: 'shift', x: 118, z: -458, name: '北岭隧道' },
  { id: 'H', mode: 'light', x: 471, z: 313, name: '南湾驿站' },
  landing,
]
// One bridge behind the spillway, five crossings on the western branch.
export const channels = [
  {
    rows: [
      [-331, 4, 10],
      [-321, -59, 49],
      [-305, -89, 65],
      [-294, -127, 110],
      [-271, -145, 124],
      [-250, -124, 142],
      [-230, -137, 136],
      [-202, -147, 112],
      [-181, -159, 144],
    ],
    spans: [[-72, -60]],
  },
  {
    rows: [
      [-290, -199, -191],
      [-271, -229, -209],
      [-243, -247, -230],
      [-193, -249, -211],
      [-156, -230, -202],
      [-102, -247, -215],
      [-79, -235, -212],
      [-53, -249, -220],
      [-42, -250, -220],
      [-29, -249, -224],
      [-11, -247, -230],
      [21, -238, -210],
      [54, -247, -225],
      [90, -231, -212],
      [124, -247, -211],
      [164, -250, -223],
      [190, -241, -202],
      [218, -252, -217],
      [256, -244, -235],
    ],
    cuts: [
      [-267, -256],
      [-104, -90],
      [54, 66],
      [157, 168],
      [13, 19],
    ],
  },
  inlet,
]
export function channelAt(rows, z) {
  if (z < rows[0][0] || z > rows[rows.length - 1][0]) return
  for (let i = 1; i < rows.length; i++) {
    const [a, l, r] = rows[i - 1],
      [b, x, t] = rows[i]
    if (z < a || z > b) continue
    const u = (z - a) / (b - a)
    return [l + u * (x - l), r + u * (t - r)]
  }
}
// The decking extends six metres into either approach. Keep its footprint
// in one place for both the bridge builder and vegetation scatter.
export const branchDecks = channels[1].cuts.map(([a, b]) => {
  const z = (a + b) / 2
  const [left, right] = channelAt(channels[1].rows, z)
  return { x: (left + right) / 2, z, length: right - left + 12, width: b - a }
})
export function onBranchDeck(x, z, pad) {
  for (const deck of branchDecks)
    if (Math.abs(z - deck.z) < deck.width * 0.5 + pad && Math.abs(x - deck.x) < deck.length * 0.5 + pad) return true
  return false
}
export function inside(x, z) {
  let ok = false
  for (let i = 0, j = perimeter.length - 1; i < perimeter.length; j = i++) {
    const [ax, az] = perimeter[i],
      [bx, bz] = perimeter[j]
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) ok = !ok
  }
  return ok
}
export function outer(x, z) {
  return Math.abs(x) > 180 || Math.abs(z) > 156
}
const clamp = (v) => Math.max(0, Math.min(1, v))
const ease = (v) => {
  const u = clamp(v)
  return u * u * (3 - 2 * u)
}
const pitch = 4,
  n = 277,
  half = 552
const field = new Float32Array(n * n)
export const terrainGrid = { pitch, n, half, field }
function survey(x, z) {
  const dist = Math.max(Math.abs(x) - 185, Math.abs(z) - 176)
  if (dist < 0) return 0
  let clearance = dist
  clearance = Math.min(
    clearance,
    Math.max(Math.abs(x - 118) - 23, Math.abs(z + 466) - 25),
    Math.max(Math.abs(x + 504) - 30, Math.abs(z + 209) - 17),
  )
  clearance = Math.min(clearance, Math.max(Math.abs(x - 372) - 44, Math.abs(z - 501) - 36))
  clearance = Math.min(clearance, Math.max(Math.abs(x + 236) - 33, Math.abs(z + 41) - 39))
  for (const [a, b] of lookouts)
    clearance = Math.min(clearance, Math.max(Math.abs(x - a) - 10, Math.abs(z - b - 4) - 16))
  for (const [a, b] of sites)
    clearance = Math.min(clearance, Math.max(Math.abs(x - a) - 66, Math.abs(z - b) - 61))
  for (const [a, b] of services)
    clearance = Math.min(clearance, Math.max(Math.abs(x - a), Math.abs(z - b)) - 14)
  for (const { x: a, z: b } of outerExits)
    clearance = Math.min(clearance, Math.max(Math.abs(x - a), Math.abs(z - b)) - 19)
  clearance = Math.min(clearance, Math.max(Math.abs(x) - 164, Math.abs(z + 254) - 79))
  for (const { rows } of channels) {
    const bank = channelAt(rows, z)
    if (bank) clearance = Math.min(clearance, Math.max(x - bank[1], bank[0] - x) - 9)
  }
  if (clearance <= 0) return 0
  const hills =
    27 +
    14 * Math.sin(x * 0.027 + z * 0.012) +
    7 * Math.cos(z * 0.047 - x * 0.006) +
    5 * Math.sin((x + z) * 0.071) +
    2 * Math.sin(0.118 * x) * Math.cos(0.098 * z)
  const ridge = 28 * Math.exp(-Math.pow((x - 366) / 69, 2) - Math.pow((z + 59) / 72, 2))
  // Fold the low saddle into the spring ledge, fading before the road
  // shoulder and preserving the zero-height river bank and both entrances.
  const shelf = 16.26 * ease(1 - ((x + 272) / 23.8) ** 2 - ((z + 46) / 37.8) ** 2)
  return Math.max(shelf, Math.min(46, (hills + ridge) * ease(clearance / 40)))
}
for (let i = 0; i < n * n; i++) field[i] = survey((i % n) * pitch - half, Math.floor(i / n) * pitch - half)
// Grade the road bed, then relax the shoulders without raising any flat site.
const gradients = field.map((_, i) =>
  roadDistance((i % n) * pitch - half, Math.floor(i / n) * pitch - half) < 9 ? 0.118 : 0.69,
)
function grade() {
  for (const step of [1, -1, 1, -1])
    for (let j = 0; j < field.length; j++) {
      const i = step > 0 ? j : field.length - 1 - j
      const d = gradients[i] * pitch
      if (i % n !== (step > 0 ? 0 : n - 1)) field[i] = Math.min(field[i], field[i - step] + d)
      if (i - n * step >= 0 && i - n * step < field.length)
        field[i] = Math.min(field[i], field[i - n * step] + d)
    }
}
// Smooth abrupt changes in grade along the shoulder. The zero-height
// foundations and the road-slope limit remain exact after each pass.
grade()
const smoothed = new Float32Array(field.length)
for (let pass = 0; pass < 3; pass++) {
  smoothed.set(field)
  for (let y = 1; y < n - 1; y++)
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x,
        h = smoothed[i]
      if (!h) continue
      const side = smoothed[i - 1] + smoothed[i + 1] + smoothed[i - n] + smoothed[i + n]
      const corner = smoothed[i - n - 1] + smoothed[i - n + 1] + smoothed[i + n - 1] + smoothed[i + n + 1]
      field[i] = (4 * h + 2 * side + corner) / 16
    }
  grade()
}
export function elevation(x, z) {
  if (!outer(x, z)) return 0
  const u = Math.max(0, Math.min(n - 1.001, (x + half) / pitch)),
    v = Math.max(0, Math.min(n - 1.001, (z + half) / pitch))
  const i = Math.floor(u),
    j = Math.floor(v),
    idx = j * n + i,
    a = u - i,
    b = v - j
  const h = field[idx],
    right = field[idx + 1],
    down = field[idx + n],
    corner = field[idx + n + 1]
  return a + b <= 1
    ? h + (right - h) * a + (down - h) * b
    : corner + (down - corner) * (1 - a) + (right - corner) * (1 - b)
}
export function valleyName(x, z) {
  if (x > 38 && x < 77 && z > -397 && z < -351) return '松林疗养院 · 温泉'
  if (x >= -72 && x <= -60 && z >= -325 && z <= -180) return '北岭引水桥'
  const stop = waysideAt(x, z)
  if (stop) return stop[2]
  if (x > 266 && x < 310 && z > -172 && z < -122) return '枫溪小镇 · 望泉庭院'
  if (inPort(x, z)) return z >= 488 ? '海角栈桥' : '海角候船厅'
  for (const [a, b] of lookouts) if (Math.abs(x - a) < 6 && Math.abs(z - b) < 6) return '水位观测台'
  if (x > -258 && x < -250 && z > -51 && z < -30) return '叠泉石廊'
  if (x > -273 && x < -204 && z > -78 && z < 43) return z > 4 ? '西溪浅滩' : '叠泉瀑布'
  if (z < -172 && z > -337 && Math.abs(x) < 168) return '引水水库'
  let best = Infinity,
    name = ''
  for (const [a, b, label] of sites) {
    const r = (a - x) ** 2 + (b - z) ** 2
    if (r < best) {
      name = label
      best = r
    }
  }
  return best < 9200
    ? name
    : Math.abs(x) > Math.abs(z)
      ? x < 0
        ? '西岭山路'
        : '东部丘陵'
      : z < 0
        ? '北部山口'
        : '南部河谷'
}
// Satellite buildings follow the branch roads. Cache sockets, walls and signs
// use one transform so angled door openings stay open to pedestrians.
const turns = [
  [-0.24, 0.18],
  [0.31, -0.39],
  [-0.34, -0.17],
  [0.11, 0.39],
  [0.37, 0.13],
  [-0.13, 0.29],
  [0.41, -0.12],
  [-0.28, 0.48],
  [0.21, -0.31],
  [-0.2, -0.44],
  [0.26, 0.19],
  [-0.38, -0.29],
]
export function annex(i, side) {
  const [a, b] = sites[i],
    s = i % 2 ? 1 : -1,
    angle = turns[i][side]
  const x = a + s * (side ? 27 : -31),
    z = b + (side ? 31 : -28),
    c = Math.cos(angle),
    h = Math.sin(angle)
  function point(u, v) {
    return [x + u * c + v * h, z - u * h + v * c]
  }
  return { x, z, c, h, angle, point }
}
