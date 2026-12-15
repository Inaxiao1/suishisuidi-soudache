// Measurements in local metres from the centre of a building. The same
// plans drive slabs, wayfinding, patrol goals and the sectional map.
const wells = {
  '01': ['orbits', 5.48, 3.21, 3],
  21: ['garden', 4.13, 2.82, 2],
  31: ['turbine', 4.64, 3.1, 2],
  33: ['gantry', 5.13, 3.22, 2],
  51: ['garden', 4.31, 2.66, 3],
  52: ['lanterns', 5.8, 2.8, 2],
  71: ['gantry', 5.45, 3.1, 2],
  72: ['orbits', 4.68, 2.84, 2],
  74: ['turbine', 4.82, 3.22, 3],
  76: ['gantry', 5.6, 3.14, 2],
  77: ['terminal', 6.36, 3.24, 3],
  79: ['lanterns', 4.46, 3.23, 2],
  80: ['turbine', 4.66, 2.9, 2],
}

export function atrium(id, floor) {
  const q = wells[id]
  if (!q || floor >= q[3]) return null
  const [kind, a, b, levels] = q
  return { kind, a, b, levels }
}
export function hallVoid(id, x, z, f) {
  const well = f && atrium(id, f)
  if (!well) return []
  return [[x - well.a, x + well.a, z - well.b, z + well.b]]
}

// Two staircases inside the northern complex join a flood archive at B1.
// All shafts, including the courtyard hatches, have a 12 m horizontal run.
export const archiveShafts = [
  { x: -35, z: -120, dir: -1, top: -126, foot: -114, id: '01', name: '总署西梯' },
  { x: 35, z: -120, dir: 1, top: -114, foot: -126, id: '03', name: '档案东梯' },
]

export function planOf(id, use, f) {
  const open = atrium(id, f)
  if (open) return open.kind
  if (id === '03' || id === '82' || (use === 'office' && f)) return 'archive'
  if (use === 'lab' || use === 'power') return 'research'
  if (use === 'ward') return f ? 'inpatient' : 'clinic'
  if (use === 'market' || id === '24') return 'shops'
  if (use === 'home') return 'house'
  if (use === 'shop') return f ? 'stock' : 'loading'
  return 'office'
}

// A door in the centre of a side wall would open into a solid flight.
// Follow the stair landing only on sides occupied by a staircase.
export function entryOffset(ew, side, f, stairs, b) {
  if (!ew) return 0
  if (f) return 7.65
  return stairs.includes(side) ? side * Math.min(7.68, b - 3.28) : 0
}
export function openWard(plan, s, t, f) {
  switch (plan) {
    case 'gantry':
    case 'turbine':
    case 'terminal':
      return !f || s === -t
    case 'orbits':
      return f ? t === 1 : s === 1 || t === 1
    case 'garden':
      return f ? s === -t : t === 1
    case 'lanterns':
    case 'loading':
    case 'shops':
      return !f || t < 0
    case 'clinic':
      return t > 0
    case 'archive':
      return s === (f % 2 ? 1 : -1)
    case 'stock':
      return s === t
    case 'office':
      return t > 0
    case 'research':
      return s === t && f === 0
    default:
      return false
  }
}
