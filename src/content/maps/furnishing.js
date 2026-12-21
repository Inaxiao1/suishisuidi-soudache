// The pool name and id are persistent gameplay data. Several physical objects
// can use the same pool. Distances are in metres, in a local +Z facing frame.
// Footprint includes its stand. The focus volume contains only the object.
function define(kind, footprint, focus, motion, title) {
  return Object.freeze({
    kind,
    footprint: Object.freeze(footprint),
    focus: Object.freeze(focus),
    motion,
    title,
  })
}
const forms = {
  cargo: define('cargo', [1.32, 0.69, 0.56], [0, 0.29, 0, 1.32, 0.59, 0.71], 'lid'),
  tool: define('tool', [1.08, 0.6, 0.46], [0, 0.24, 0, 1.08, 0.49, 0.61], 'lid'),
  medicine: define('medicine', [0.83, 0.54, 0.36], [0, 0.19, 0, 0.85, 0.39, 0.56], 'lid'),
  travel: define('travel', [0.91, 0.62, 0.33], [0, 0.17, 0, 0.93, 0.35, 0.64], 'lid'),
  bag: define('bag', [1.27, 0.69, 0.58], [0, 0.3, 0, 1.31, 0.61, 0.71], 'lid'),
  files: define('files', [1.16, 0.61, 0.65], [0, 0.44, 0.01, 1.16, 0.41, 0.63], 'drawer'),
  safe: define('safe', [0.72, 0.64, 1.06], [0, 0.535, 0, 0.74, 1.09, 0.69], 'door'),
  strongbox: define('strongbox', [0.61, 0.49, 0.4], [0, 0.205, 0, 0.63, 0.43, 0.55], 'door', '小保险箱'),
  switchboard: define('switchboard', [0.79, 0.45, 1.15], [0, 0.58, 0, 0.81, 1.18, 0.48], 'door'),
  coat: define('coat', [1.04, 0.51, 1.94], [0, 1.27, 0.02, 0.77, 0.97, 0.34], 'pocket', '一件衣服'),
  tower: define('tower', [1.28, 0.66, 0.78], [0, 0.307, 0.055, 0.32, 0.56, 0.52], 'panel', '电脑机箱'),
  terminal: define('terminal', [0.64, 0.44, 0.424], [0, 0.219, 0, 0.665, 0.45, 0.46], 'screen', '便携电脑'),
  equipment: define('equipment', [1.16, 0.665, 0.51], [0, 0.263, 0, 1.18, 0.54, 0.68], 'lid'),
}
const types = {
  工具箱: forms.tool,
  医疗箱: forms.medicine,
  设备箱: forms.equipment,
  配电柜: forms.switchboard,
  保险箱: forms.safe,
  机密箱: forms.safe,
  数据终端: forms.terminal,
  档案匣: forms.files,
  随行包: forms.bag,
  勘测包: forms.bag,
  行李箱: forms.travel,
}

export function furnishing({ name, room }) {
  if (name === '随行包' && (room === 'laundry' || room === 'office' || room === 'lounge')) return forms.coat
  if (name === '保险箱' && (room === 'bed' || room === 'pharmacy' || room === 'board')) return forms.strongbox
  if (
    name === '设备箱' &&
    ['office', 'records', 'archive', 'board', 'network', 'control', 'library', 'scan'].includes(room)
  )
    return forms.tower
  return types[name] ?? forms.cargo
}
export function caseTitle(box) {
  return box && (furnishing(box).title ?? box.name)
}
export function caseFacing(box) {
  return box.reverse ? -1 : 1
}

export function caseLift(box) {
  if (!box.room) return 0
  switch (furnishing(box).kind) {
    case 'coat':
    case 'tower':
      return 0
    case 'safe':
    case 'switchboard':
    case 'files':
      return 0.105
    case 'travel':
    case 'bag':
      return 0.39
    case 'terminal':
    case 'medicine':
    case 'strongbox':
      return 0.775
    case 'tool':
    case 'equipment':
      return 0.645
    default:
      return ['stock', 'drums', 'parts', 'annex', 'depot'].includes(box.room) ? 0.14 : 0.51
  }
}
export function caseBounds(box) {
  const {
    kind,
    footprint: [w, d, h],
  } = furnishing(box)
  const lift = caseLift(box)
  const counter = lift >= 0.39 && kind !== 'cargo'
  return [box.x, box.z, counter ? 1.3 : w, counter ? 0.69 : d, h + lift, box.base ?? 0, 0]
}

// Shared by the hinged shell and the reaching wrist. A travel case opens
// at its centre seam, much lower than a rigid chest of comparable size.
export function lipHeight({ kind, footprint }) {
  if (kind === 'bag') return 0.43
  return footprint[2] * (kind === 'travel' ? 0.52 : kind === 'tool' ? 0.69 : 0.745)
}

export function searchPoint(box) {
  if (box.dynamic || box.node) return { x: box.x, z: box.z, y: (box.base ?? 0) + 0.26 }
  const [x, y, z] = furnishing(box).focus
  const s = caseFacing(box)
  return { x: box.x + s * x, y: (box.base ?? 0) + caseLift(box) + y, z: box.z + s * z, socket: box.id }
}
