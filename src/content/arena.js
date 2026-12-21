import { equipmentSlots } from './equipment.js'

// Parameterized defaults so future 3v3 / 3v3v3 modes reuse the exact same engine.
export const ARENA_DEFAULTS = Object.freeze({
  teamSize: 1,
  teamCount: 2,
  roundsToWin: 3,
  maxRounds: 5,
  prepSeconds: 4,
  roundSeconds: 90,
  intermissionSeconds: 3.5,
  captureActivateAt: 45,
  captureSeconds: 5,
})

export const ARENA_REWARDS = Object.freeze({
  pvp: Object.freeze({ win: 8000, loss: 3000 }),
  ai: Object.freeze({ win: 3000, loss: 1000 }),
  private: Object.freeze({ win: 1500, loss: 500 }),
})

// Three audited high-fairness Spillway-17 hot zones (Δ spawn-to-point <= 0.5m, 0 tick-0 LOS):
// 1. twin  : Symmetric 2F buildings (51 vs 52) + 2F skybridge + mid street + north/south flanks.
// 2. canal : Trimmed 3-bridge canal battle (no south 2F leak), container-sheltered spawns, sandbagged mid bridge.
// 3. b1    : Mirror-symmetric B1 Hydro Archive (north racks, mid vault pillars, south pump bypass, zero dead stairs).
export const ARENA_ZONES = Object.freeze([
  Object.freeze({
    id: 'twin',
    name: '河畔双楼',
    span: '96×45 m',
    note: '对称双层建筑与二楼天桥，中街信标五线立体巷战',
    bounds: Object.freeze({ minX: -48, maxX: 48, minZ: 79, maxZ: 124, minY: -1.5, maxY: 6.2 }),
    spawns: Object.freeze([
      Object.freeze({ x: -34, y: 0, z: 101, yaw: -Math.PI / 2 }),
      Object.freeze({ x: 34, y: 0, z: 101, yaw: Math.PI / 2 }),
    ]),
    point: Object.freeze({ x: 0, y: 0, z: 101, radius: 4.2, name: '双楼中街信标' }),
    waypoints: Object.freeze([
      Object.freeze({ x: 0, y: 0, z: 84 }),
      Object.freeze({ x: -24, y: 0, z: 101 }),
      Object.freeze({ x: 0, y: 0, z: 101 }),
      Object.freeze({ x: 24, y: 0, z: 101 }),
      Object.freeze({ x: 0, y: 0, z: 118 }),
      Object.freeze({ x: -20, y: 0, z: 84 }),
      Object.freeze({ x: 20, y: 0, z: 118 }),
    ]),
  }),
  Object.freeze({
    id: 'canal',
    name: '水渠三桥',
    span: '120×54 m',
    note: '三座对称跨渠桥梁与集装箱掩体，中远距离战术对攻',
    bounds: Object.freeze({ minX: -60, maxX: 60, minZ: -91, maxZ: -37, minY: -1.5, maxY: 3.5 }),
    spawns: Object.freeze([
      Object.freeze({ x: 0, y: 0, z: -88.5, yaw: Math.PI - 0.45 }),
      Object.freeze({ x: 6, y: 0, z: -39, yaw: 0.45 }),
    ]),
    point: Object.freeze({ x: 0, y: 0, z: -63, radius: 4.5, name: '主桥中央信标' }),
    waypoints: Object.freeze([
      Object.freeze({ x: -56, y: 0, z: -63 }),
      Object.freeze({ x: -38, y: 0, z: -77 }),
      Object.freeze({ x: 0, y: 0, z: -63 }),
      Object.freeze({ x: 26, y: 0, z: -77 }),
      Object.freeze({ x: -26, y: 0, z: -49 }),
      Object.freeze({ x: 28, y: 0, z: -49 }),
      Object.freeze({ x: 56, y: 0, z: -63 }),
    ]),
  }),
  Object.freeze({
    id: 'b1',
    name: 'B1 水文档案库',
    span: '61×52 m',
    note: '纯镜像室内近战，档案架、机密大厅与泵房绕后闭环',
    bounds: Object.freeze({ minX: -30.5, maxX: 30.5, minZ: -132, maxZ: -80, minY: -7.5, maxY: -3.5 }),
    spawns: Object.freeze([
      Object.freeze({ x: -28, y: -6, z: -119, yaw: Math.PI }),
      Object.freeze({ x: 28, y: -6, z: -119, yaw: Math.PI }),
    ]),
    point: Object.freeze({ x: 0, y: -6, z: -116, radius: 4.0, name: '水文档案大厅信标' }),
    waypoints: Object.freeze([
      Object.freeze({ x: -14, y: -6, z: -129 }),
      Object.freeze({ x: 14, y: -6, z: -129 }),
      Object.freeze({ x: 0, y: -6, z: -116 }),
      Object.freeze({ x: -12, y: -6, z: -85 }),
      Object.freeze({ x: 0, y: -6, z: -85 }),
      Object.freeze({ x: 12, y: -6, z: -85 }),
    ]),
  }),
])

export const ARENA_ZONE_IDS = Object.freeze(ARENA_ZONES.map((z) => z.id))
export const ARENA_ZONE_MAP = new Map(ARENA_ZONES.map((z) => [z.id, z]))
const LEGACY_ZONE_ALIASES = Object.freeze({ courtyard: 'twin' })

export const arenaZoneById = (id) => {
  if (typeof id !== 'string') return null
  return ARENA_ZONE_MAP.get(LEGACY_ZONE_ALIASES[id] ?? id) ?? null
}

export const ARENA_LOADOUTS = Object.freeze([
  Object.freeze({ id: 'deagle', name: '沙漠之鹰 · 2级甲', weapon: 0, sidearm: 4, optic: 0, muzzle: 0, helmet: 2, vest: 2, meds: 2 }),
  Object.freeze({ id: 'mp5', name: 'MP5 冲锋枪 · 3级甲', weapon: 5, sidearm: 1, optic: 1, muzzle: 3, helmet: 3, vest: 3, meds: 2 }),
  Object.freeze({ id: 'vector', name: 'Vector 微冲 · 3级甲', weapon: 47, sidearm: 1, optic: 1, muzzle: 0, helmet: 3, vest: 3, meds: 2 }),
  Object.freeze({ id: 'm1014', name: 'M1014 霰弹 · 4级甲', weapon: 18, sidearm: 2, optic: 0, muzzle: 0, helmet: 4, vest: 4, meds: 2 }),
  Object.freeze({ id: 'm4a1', name: 'M4A1 步枪 · 4级甲', weapon: 1, sidearm: 1, optic: 1, muzzle: 3, helmet: 4, vest: 4, meds: 2 }),
  Object.freeze({ id: 'ak47', name: 'AK-47 步枪 · 4级甲', weapon: 2, sidearm: 1, optic: 2, muzzle: 0, helmet: 4, vest: 4, meds: 2 }),
  Object.freeze({ id: 'hk416', name: 'HK416 步枪 · 5级甲', weapon: 3, sidearm: 3, optic: 2, muzzle: 2, helmet: 5, vest: 5, meds: 2 }),
  Object.freeze({ id: 'scarh', name: 'SCAR-H 步枪 · 5级甲', weapon: 33, sidearm: 4, optic: 1, muzzle: 0, helmet: 5, vest: 5, meds: 2 }),
  Object.freeze({ id: 'sr25', name: 'SR-25 射手 · 4级甲', weapon: 13, sidearm: 7, optic: 3, muzzle: 0, helmet: 4, vest: 4, meds: 2 }),
  Object.freeze({ id: 'awm', name: 'AWM 狙击 · 3级甲', weapon: 9, sidearm: 1, optic: 3, muzzle: 0, helmet: 3, vest: 3, meds: 2 }),
])

// Natural player-like operator callsigns for stealth ranked fallback opponents.
const STEALTH_CALLSIGNS = Object.freeze([
  '凌霜夜行', 'Kestrel_09', '南岸老枪', '白羽听风', '阿辰不空枪', 'ZeroLag77',
  '北风渡口', '赤隼突击', '林深见鹿', 'ViperX', '墨影潜行', '雾港幽灵',
  '沧澜一击', '孤狼七号', '青石板路', '寒芒破晓', '夜巡干员', 'Echo_42',
  '九霄云外', '长风破浪', '星河漫步', '深蓝战术', '铁幕守望', '听风辨位',
  '陆沉洲', '玄铁重工', '冷月无声', '云起时', 'Nyx_07', '朔风烈',
  '烟雨江南', '银狐战术', '猎鹰三队', '暗潮涌动', '霜刃', 'Delta_K9',
  '青川', '断桥残雪', '黑曜石', '极昼行者', '半城烟沙', 'Specter11',
  '风林火山', '山海经纬', '独步清风', '幽兰夜', '苍穹之下', 'Maverick88',
  '烬羽', '暮色方舟', '破阵子', '千山暮雪', '冰川纪', 'Raptor_V',
  '白夜行', '星火燎原', '逆风执炬', '听雨楼', '孤帆远影', 'Cobalt_3',
])

function mulberry32(seed) {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pickArenaZone(seed, zoneId) {
  const fixed = arenaZoneById(zoneId)
  if (fixed) return fixed
  const rand = mulberry32((seed ^ 0x9e3779b9) >>> 0)
  return ARENA_ZONES[Math.floor(rand() * ARENA_ZONES.length)]
}

export function pickArenaLoadouts(seed, count = ARENA_DEFAULTS.maxRounds) {
  const rand = mulberry32((seed ^ 0x85ebca6b) >>> 0)
  const out = []
  while (out.length < count) {
    const pool = ARENA_LOADOUTS.slice()
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    for (const preset of pool) {
      if (out.length >= count) break
      out.push(preset)
    }
  }
  return out
}

export function pickStealthCallsigns(seed, count = 1, excludeNames = []) {
  const rand = mulberry32((seed ^ 0x27d4eb2d) >>> 0)
  const taken = new Set(excludeNames.map((n) => String(n || '').toLowerCase()))
  const pool = STEALTH_CALLSIGNS.slice()
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const out = []
  for (const cand of pool) {
    if (out.length >= count) break
    if (taken.has(cand.toLowerCase())) continue
    taken.add(cand.toLowerCase())
    out.push(cand)
  }
  let fallbackIdx = 1
  while (out.length < count) {
    const cand = `Falcon_${String((seed % 89) + fallbackIdx++).padStart(2, '0')}`
    if (!taken.has(cand.toLowerCase())) {
      taken.add(cand.toLowerCase())
      out.push(cand)
    }
  }
  return out
}

export function pickStealthOpponent(seed, playerRp = 1000, excludeNames = []) {
  const rand = mulberry32((seed ^ 0x517cc1b7) >>> 0)
  const [name] = pickStealthCallsigns(seed, 1, excludeNames)
  // Place stealth opponent RP smoothly near the player's RP (±115 RP, slight bell curve).
  const spread = Math.round(((rand() + rand()) - 1) * 115)
  const rp = Math.max(250, Math.round(playerRp + spread))
  return { name, rp }
}

export function buildArenaGear(preset) {
  const gear = {}
  for (const key of equipmentSlots) gear[key] = 0
  gear.weapon = preset.weapon ?? 0
  gear.sidearm = preset.sidearm ?? 0
  gear.optic = preset.optic ?? 0
  gear.muzzle = preset.muzzle ?? 0
  gear.helmet = preset.helmet ?? 0
  gear.vest = preset.vest ?? 0
  return gear
}

export function inArenaBounds(bounds, x, z, y = 0) {
  return (
    x >= bounds.minX &&
    x <= bounds.maxX &&
    z >= bounds.minZ &&
    z <= bounds.maxZ &&
    y >= bounds.minY &&
    y <= bounds.maxY
  )
}

export function clampArenaPosition(bounds, p, prevX, prevZ, prevY) {
  if (!bounds) return false
  let clamped = false
  if (p.y > bounds.maxY || p.y < bounds.minY) {
    p.x = prevX
    p.z = prevZ
    p.y = prevY
    p.vx = 0
    p.vy = 0
    p.vz = 0
    return true
  }
  if (p.x < bounds.minX) {
    p.x = bounds.minX
    p.vx = Math.max(0, p.vx)
    clamped = true
  } else if (p.x > bounds.maxX) {
    p.x = bounds.maxX
    p.vx = Math.min(0, p.vx)
    clamped = true
  }
  if (p.z < bounds.minZ) {
    p.z = bounds.minZ
    p.vz = Math.max(0, p.vz)
    clamped = true
  } else if (p.z > bounds.maxZ) {
    p.z = bounds.maxZ
    p.vz = Math.min(0, p.vz)
    clamped = true
  }
  return clamped
}
