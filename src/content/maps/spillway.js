import { archiveShafts, atrium } from '../../blueprints.js'
import { socketsFor, localFinds, fieldFinds } from '../../stowage.js'
import { lookouts } from '../../gorge.js'
import { courtyardCases } from '../../market.js'
import { pierCargo } from '../../coast.js'
import {
  sites,
  services,
  outerEntries,
  outerExits,
  limits,
  perimeter,
  outer,
  valleyName,
  annex,
} from '../../valley.js'
// Shared plan in world coordinates. All floor heights are walkable surface heights.
export const bounds = limits
export const inner = { x: 180, z: 156 }
export const level = 4.2
export const depth = -6
export const canal = { z: -63, half: 10 }
export const bridges = [
  [-115, 14],
  [-56, 5],
  [0, 18],
  [56, 5],
  [115, 14],
]
export const roadsX = [-115, 0, 115],
  roadsZ = [-97, -7, 60, 134]
export const lines = [-85, 21, 87]
export const courtyardShafts = [-65, 65].flatMap((x) =>
  lines.map((z, i) => ({ x, z, dir: i ? 1 : -1, top: z + (i ? 22 : -22), foot: z + (i ? 10 : -10) })),
)
export const shafts = [...courtyardShafts, ...archiveShafts]
export const relays = [
  { x: -84.7, z: -40, y: depth },
  { x: 84.7, z: 49, y: depth },
]
export const entries = [
  { x: -0.85, z: 34.7, yaw: -0.04, name: '中部货场', note: '近旧厂区' },
  { x: -152, z: 57, yaw: -0.22, name: '西区营门', note: '近医疗区' },
  { x: 146, z: 34, yaw: 0.18, name: '东区栈场', note: '近装配厂' },
  ...outerEntries,
]
export const outlets = [
  { id: 'A', x: -165, z: -130, name: '西峡公路' },
  { id: 'B', x: 165, z: 112, name: '东岸货闸' },
  { id: 'C', x: 163, z: -129, name: '坝顶接驳', mode: 'pass' },
  { id: 'D', x: -155, z: 136, name: '南线列车' },
  { id: 'E', x: 0, z: 75.8, base: depth, name: '地下升降台', mode: 'power' },
  ...outerExits,
]
// Each pair shares a second-floor bridge. Two stairs inside each anchor building.
export const blocks = [
  // x z width depth code title storeys use colour roof
  [-140, -115, 26, 22, '11', '机车工段', 2, 'shop', 'rust'],
  [-89, -124, 30, 24, '12', '泵站调度', 2, 'power', 'blue', true],
  [-26, -120, 36, 26, '01', '水务总署', 3, 'office', 'gold', true],
  [26, -120, 34, 26, '03', '档案中心', 3, 'lab', 'blue', true],
  [89, -121, 30, 26, '05', '水质实验楼', 2, 'lab', 'mint'],
  [140, -113, 26, 22, '06', '进水机房', 2, 'power', 'blue', true],
  [-143, -27, 32, 24, '21', '急救中心', 3, 'ward', 'mint', true],
  [-143, 14, 32, 24, '22', '康复楼', 2, 'ward', 'mint'],
  [-87, -25, 32, 24, '23', '西岸公寓', 2, 'home', 'rust', true],
  [-87, 20, 30, 24, '24', '生活服务站', 2, 'home', 'gold'],
  [88, -25, 34, 26, '31', '继电中心', 3, 'power', 'blue', true],
  [88, 20, 32, 24, '32', '仪表车间', 2, 'lab', 'blue'],
  [142, -27, 32, 24, '33', '电机装配厂', 2, 'shop', 'rust', true],
  [142, 14, 32, 24, '34', '零件仓库', 2, 'shop', 'gold'],
  [-143, 92, 32, 26, '41', '铁路货站', 2, 'shop', 'rust', true],
  [-89, 108, 30, 26, '42', '调车室', 2, 'office', 'gold'],
  [-30, 101, 34, 26, '51', '沿河旅社', 3, 'home', 'rust', true],
  [29, 101, 36, 26, '52', '商业街', 2, 'market', 'gold', true],
  [90, 108, 30, 26, '61', '海关大楼', 2, 'office', 'mint', true],
  [144, 81, 32, 24, '62', '港务仓库', 2, 'shop', 'blue'],
  ...sites.map(([x, z, name, id, use, tone], i) => [
    x + (i % 2 ? 23 : -23),
    z - 30,
    34,
    26,
    id,
    name,
    i % 3 === 0 ? 3 : 2,
    use,
    tone,
    i % 3 !== 1,
  ]),
]
export const links = [
  ['01', '03', 'x'],
  ['21', '22', 'z'],
  ['33', '34', 'z'],
  ['51', '52', 'x'],
]
export const districts = [
  [-112, -143, '西峡泵站'],
  [0, -144, '溢洪枢纽'],
  [111, -143, '水质研究区'],
  [-115, -45, '西岸医疗区'],
  [0, -45, '中央厂区'],
  [115, -45, '东岸工业园'],
  [-116, 72, '南线编组站'],
  [0, 77, '河畔街区'],
  [112, 58, '集装箱港'],
]
export function sector(x, z, y = 0) {
  if (y < -1 && z < -89 && Math.abs(x) < 41)
    return Math.abs(x) < 15 ? 'B1 水文档案库' : x < 0 ? 'B1 总署西梯' : 'B1 档案东梯'
  if (y < -1 && Math.abs(x) < 16 && z > -81 && z < -73) return 'B1 增压泵房'
  if (y < -1 && Math.abs(x + 24) < 16 && z > 5 && z < 17) return 'B1 通信机房'
  if (y < -1) return z < -48 ? 'B1 北线引水廊' : z > 60 ? 'B1 南线升降厅' : 'B1 检修环廊'
  if (x >= -171 && x < -141 && z > -91 && z < -73) return '西闸 · 绞车房'
  if (x >= -171 && x < -154 && z >= -73 && z <= -49 && y > 1) return '西闸 · 启闭机廊'
  if (x > -32 && x < -10 && z >= -92 && z < -74) return '泄洪渠 · 水位广场'
  if (x > 139 && x < 166 && z >= -93 && z < -73) return '东闸 · 取样站'
  if (x > -52 && x < -9 && z > -150 && z < -133) return y > 2 ? '总署 · 北露台' : '总署 · 吊装廊'
  if (x > -8 && x < 9 && z > -130 && z < -125 && y > 7) return '总署 · 钟楼天桥'
  for (const [a, b, w, d, , name, n] of blocks)
    if (Math.abs(a - x) < w / 2 && Math.abs(b - z) < d / 2)
      return (
        name + ' · ' + (y >= n * level - 0.2 ? '屋面' : Math.max(1, Math.floor((y + 0.15) / level) + 1) + 'F')
      )
  if (Math.abs(x + 66) < 7 && z < -154 && z > -325) return z < -182 ? '北库检修桥' : '坝体检修门'
  if (Math.abs(x) <= 180 && Math.abs(z + 63) < 10)
    return '泄洪渠 · ' + (Math.abs(x) < 30 ? '中桥' : x < 0 ? '西桥' : '东桥')
  if (outer(x, z)) return valleyName(x, z)
  if (y >= 3.9) return '高架连廊'
  return districts[(z < -63 ? 0 : z < 59 ? 3 : 6) + (x < -60 ? 0 : x < 60 ? 1 : 2)][2]
}
const yard = [
  ['yard.south-supply', -3.05, 26.22, '补给箱'],
  ['yard.east-tools', 9, 17.95, '工具箱'],
  ['yard.transfer-panel', -16, 9, '配电柜'],
  ['yard.transfer-med', -24, 15, '医疗箱'],
  ['yard.west-supply', -31, 28, '补给箱'],
  ['yard.west-safe', -36, 0, '保险箱'],
  ['yard.west-equipment', -12, -14, '设备箱'],
  ['yard.pipe-supply', 9, -8, '补给箱'],
  ['yard.tank-med', 29, 10.4, '医疗箱'],
  ['yard.tank-equipment', 35, -6, '设备箱'],
  ['yard.control-safe', 22, -27, '保险箱'],
  ['yard.north-panel', 4, -31, '配电柜'],
  ['yard.north-safe', -17, -31, '保险箱'],
  ['yard.west-tools', -25, -11, '工具箱'],
  ['yard.south-tools', 18, 32, '工具箱'],
  ['yard.pipe-equipment', 1, 7.7, '设备箱'],
  ['yard.gallery-equipment', -4, -2.96, '设备箱', 6.86],
  ['yard.gallery-secure', 12, -2.96, '机密箱', 6.86],
]

// The iteration order is part of the seed contract. Authored slots retain their
// names if moved. Fixed survey sockets use the site coordinates, never an ordinal.
const additional = []
export const patrolRoutes = []
function cache(x, z, type, y = 0, bonus, id = `field.${x}:${z}:${y}`) {
  additional.push([id, x, z, type, y, bonus])
}
const types = {
  shop: '工具箱',
  lab: '数据终端',
  power: '配电柜',
  market: '补给箱',
  home: '行李箱',
  ward: '医疗箱',
  office: '数据终端',
}
const vaults = ['01', '03', '21', '31', '51', '61', '71', '72', '74', '76', '77', '80', '82']
for (const [x, z, w, d, id, , n, use, , roof] of blocks) {
  const [ground, store, gallery, upper, top] = socketsFor(id)
  const place = (socket, [u, v], name, f = 0, bonus) =>
    cache(x + u, z + v, name, f * level, bonus, `block.${id}.${socket}`)
  place('ground', ground, types[use], 0, ['12', '24', '32', '42', '62'].includes(id) ? 'pass' : undefined)
  place('store', store, use === 'ward' ? '医疗箱' : use === 'home' || id === '77' ? '随行包' : '补给箱')
  place('gallery', gallery, vaults.includes(id) ? '保险箱' : types[use], 1)
  if (n === 3) place('upper', upper, ['01', '31'].includes(id) ? '机密箱' : '保险箱', 2)
  if (roof) place('top', top, '设备箱', n)
  if (vaults.includes(id) || ['12', '33', '41'].includes(id)) {
    const well = atrium(id, 1)
    patrolRoutes.push(
      well
        ? [
            [x - well.a - 2, z, level],
            [x, z - 7, level],
            [x + well.a + 2, z, level],
            [x, z + 7, level],
          ]
        : [
            [x - 4, z, level],
            [x + 5, z, level],
            [x + 3, z + 6, level],
            [x - 3, z + 7, level],
          ],
    )
  }
}
for (const [x, z, t] of [
  [-153, 50, '医疗箱'],
  [146, 28, '补给箱'],
  [-123, 38, '工具箱'],
  [118, 41, '补给箱'],
  [0, 70, '医疗箱'],
  [-159, 117, '补给箱'],
  [-69, 133, '配电柜'],
  [64, 123, '医疗箱'],
  [152, 128, '工具箱'],
  [-42, 71, '补给箱'],
  [-156, -85, '补给箱'],
  [155, -86, '工具箱'],
  [-50, -104, '设备箱'],
  [49, -106, '医疗箱'],
  [-121, -63, '补给箱'],
  [6, -63, '工具箱'],
  [109, -63, '医疗箱'],
  [-60, -35, '工具箱'],
  [57, -25, '补给箱'],
  [0, -120, '设备箱'],
  [0, 101, '补给箱'],
  [-143, -6, '医疗箱'],
  [142, -6, '工具箱'],
]) {
  const eastWest = z === -120 || z === 101,
    northSouth = z === -6
  // Stage supplies against the bridge rails, leaving a continuous central lane.
  cache(x + (northSouth ? 1.32 : 0), z + (eastWest ? 6.15 : 0), t, eastWest || northSouth ? level : 0)
}
for (const [x, z, t] of [
  [-80, -56, '设备箱'],
  [-84, 2, '配电柜'],
  [80, -14, '工具箱'],
  [84, -70, '机密箱'],
  [80, 36, '医疗箱'],
  [-50, 89, '工具箱'],
  [36, 85, '补给箱'],
  [0, -76, '机密箱'],
  [46, -87, '设备箱'],
  [-23, 8, '保险箱'],
  [20, 23, '医疗箱'],
  [-80, 70, '补给箱'],
  [-44, -83, '补给箱'],
  [-84, 46, '保险箱'],
  [-33, -106.25, '配电柜'],
  [-23.6, -118.25, '数据终端'],
  [22, -131.82, '保险箱'],
  [37.41, -107.56, '设备箱'],
  [1.23, -128, '数据终端'],
  [-10.45, -120, '行李箱'],
  [9.93, -116, '机密箱'],
  [4, -106.31, '医疗箱'],
])
  cache(x, z, t, depth)
patrolRoutes.push(
  [
    [-31, -110, depth],
    [-13, -111, depth],
    [-14, -130, depth],
    [-29, -128, depth],
  ],
  [
    [8, -94, depth],
    [4, -116, depth],
    [2, -126, depth],
    [13, -109, depth],
  ],
)
for (const [x, z, dx, dz] of [
  [-115, -119, 4, 23],
  [1, -133, -3, 39],
  [114, -122, 6, 27],
  [-141, -92, 12, 21],
  [145, -94, 10, 25],
  [-116, -22, 5, 29],
  [115, -27, 6, 37],
  [65, -10, 2, 37],
  [-71, -7, 7, 27],
  [-111, 91, -6, 33],
  [-14, 81, 9, 27],
  [49, 107, 13, 25],
  [115, 85, 5, 26],
  [147, 122, 14, 6],
  [-47, 59, 28, 4],
  [81, 60, 23, 8],
  [-2, -83, 12, 12],
])
  patrolRoutes.push([
    [x, z],
    [x + dx, z + dz],
    [x - dx, z + dz * 0.6],
  ])
for (const [x, z, dx, dz] of [
  [-82, -61, 0, 47],
  [82, -39, 0, 53],
  [22, 21, 39, 0],
  [-49, 87, 36, 0],
  [-52, -85, 49, 0],
]) {
  patrolRoutes.push([
    [x, z, depth],
    [x + dx, z + dz, depth],
  ])
}

for (const [i, [x, z, , id, use, , kind]] of sites.entries()) {
  const dir = i % 2 ? 1 : -1
  const annexSlot = (socket, x, z, type, bonus) => cache(x, z, type, 0, bonus, `annex.${id}.${socket}`)
  annexSlot('front', ...annex(i, 0).point(-dir * 5, -9), types[use], i % 3 === 0 ? 'pass' : undefined)
  annexSlot('tools', ...annex(i, 0).point(dir * 2, 8), '工具箱')
  annexSlot('rear', ...annex(i, 1).point(-dir * 6, 7), i % 3 === 1 ? '保险箱' : '设备箱')
  annexSlot(
    'store',
    ...annex(i, 1).point(dir * 5, -7),
    ['bus', 'village'].includes(kind) ? '行李箱' : '补给箱',
  )
  cache(x - dir * 53, z + 12, '配电柜')
  cache(
    x + dir * 53,
    z + 12,
    ['radio', 'wind'].includes(kind) ? '数据终端' : use === 'shop' ? '工具箱' : '医疗箱',
  )
  cache(x - 9, z + 47, '补给箱')
  cache(x + 48 * dir, z - 52, i % 4 === 1 ? '机密箱' : '设备箱')
  patrolRoutes.push([
    [x - dir * 33, z - 13],
    [x - dir * 17, z - 29],
    [x - 2 * dir, z - 5],
    [x - 35 * dir, z + 15],
  ])
  patrolRoutes.push([
    [x + dir * 38, z + 21],
    [x + dir * 26, z + 11],
    [x + dir * 54, z - 23],
  ])
}
for (const p of localFinds) cache(...p)
for (const [x, z] of fieldFinds) cache(x, z, '勘测包')
for (const p of courtyardCases) cache(...p)
for (const [i, [x, z]] of services.entries()) {
  cache(x - 6, z - 6, i % 4 === 0 ? '医疗箱' : i % 4 === 1 ? '设备箱' : '工具箱')
  cache(x + 7, z + 6, '补给箱')
  if (i % 2 === 0)
    patrolRoutes.push([
      [x + 5, z - 9],
      [x + 1, z + 3],
      [x - 9, z + 6],
    ])
}

for (const [x, z] of lookouts) {
  cache(x - 2, z - 2, '数据终端', level)
  cache(x + 2, z - 1.5, '补给箱')
}
cache(-256.16, -41.3, '保险箱')
cache(-252.9, -38, '工具箱')
for (const point of pierCargo) cache(...point)
// The western pergola, tea pavilion and freight apron are also accessible
// from outside the main hall, along the public approach.
cache(45, -369, '医疗箱')
cache(60.43, -391.66, '行李箱')
cache(443, 138, '工具箱')
cache(-61.98, -253.34, '设备箱')
patrolRoutes.push([
  [-224, 17],
  [-241, 19],
  [-248, 13],
  [-243, 9],
])

const halls = [
  [-16, 11, 19, 14, '17', '转运厂房'],
  [27, -25, 19, 15, '04', '控制中心'],
  [-34, -6, 12, 17, '02', '变电所'],
]
const buildings = [...halls, ...blocks]
export function zone(x, z, y = 0) {
  if (y < -0.8 || Math.abs(x) > 46 || Math.abs(z) > 42) return sector(x, z, y)
  if (y > 3) return '高架栈道'
  for (const [a, b, w, d, , name] of buildings)
    if (Math.abs(a - x) < w / 2 && Math.abs(b - z) < d / 2) return name
  return z < -20 ? '老坝基座' : x > 14 ? '东侧罐区' : x < -20 ? '西侧货场' : z < 7 ? '输水管廊' : '中部货场'
}
// The final column lists compatible delivery exits for each yard. Select
// one for this run, filtering the inactive mountain pass before rolling.
const routes = [
  ['71', '矿场清库', ['alloy', 'cable', 'board'], 'AFD'],
  ['72', '北岭校准', ['drive', 'board', 'relay'], 'FGA'],
  ['73', '疗养院补给', ['kit', 'chronos', 'aid'], 'GAC'],
  ['74', '风场检修', ['power', 'cable', 'alloy'], 'GCB'],
  ['75', '泵站改造', ['relay', 'part', 'power'], 'CEB'],
  ['76', '晶片交付', ['board', 'drive', 'relay'], 'BCE'],
  ['77', '行李转运', ['watch', 'gold', 'drive'], 'JHB'],
  ['78', '温室采样', ['kit', 'relay', 'board'], 'HJE'],
  ['79', '古镇巡展', ['chronos', 'watch', 'drive'], 'GCE'],
  ['80', '油库换班', ['power', 'alloy', 'cable'], 'DAF'],
  ['81', '车队抵达', ['plate', 'kit', 'gold'], 'BHJ'],
  ['82', '中继抢修', ['drive', 'relay', 'cable'], 'FED'],
]
const localLoot = {
  shop: ['part', 'alloy', 'wire', 'cable'],
  power: ['relay', 'power', 'cell', 'wire'],
  lab: ['drive', 'board', 'cable', 'relay'],
  ward: ['aid', 'kit', 'plate', 'aid'],
  office: ['board', 'drive', 'watch', 'relay'],
  market: ['watch', 'aid', 'wire', 'cell'],
  home: ['aid', 'watch', 'cell', 'plate'],
}
const deliveryPay = { A: 4000, B: 4000, D: 4000, F: 5500, G: 5500, C: 7500, H: 6500, J: 7000, E: 9000 }

// Sign-off order stays tied to site codes, even when a socket is inserted.
const readers = {
  71: 'block.71.store',
  72: 'block.72.store',
  73: 'annex.73.tools',
  74: 'block.74.store',
  75: 'block.75.store',
  76: 'block.76.ground',
  77: 'annex.77.tools',
  78: 'annex.78.store',
  79: 'annex.79.tools',
  80: 'annex.80.tools',
  81: 'block.81.store',
  82: 'block.82.ground',
}
const sockets = [...yard, ...additional]
export const extraPoints = additional.map(([, ...point]) => point)
export const spillway = {
  id: 'spillway-17',
  version: 1,
  geometry: {
    boxes: 33892,
    steps: 127,
    sha256: '8c4ecbd92b602d38fea226931103d2dce8c822384753d5dd5b0c455ae94f0670',
  },
  bounds,
  perimeter,
  entries,
  exits: outlets,
  buildings,
  halls,
  links,
  sites,
  services,
  patrolRoutes,
  shafts,
  relays,
  districts,
  containers: sockets.map(([id, x, z, name, base = 0, bonus]) => ({ id, x, z, name, base, bonus })),
  points: [...yard.map(([, ...point]) => point), ...extraPoints],
  guaranteed: yard.map(([id]) => id),
  quest: { pass: 'yard.transfer-panel', core: 'yard.control-safe' },
  replaceQuest: ['pass'],
  readers,
  routes,
  localLoot,
  shiftSchedule: { F: 55, G: 45 },
  deliveryPay,
}
