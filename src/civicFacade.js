import { localFrame } from './oasis.js'
import { entryOffset } from './blueprints.js'
import { roomAt } from './roomPlans.js'
import { level } from './basin.js'

const signs = [-1, 1]
const pi = Math.PI

export const civicWing = (id) => id === '01' || id === '03'

// Local +z faces the street. Keep the same structural axes upstairs, including
// the offset stair landing on the short sides. The two end returns are solid.
function divisions(span, end) {
  if (end) {
    const pitch = entryOffset(true, 1, 0, signs, span / 2) / 1.5
    return [-span / 2, -2 * pitch, -pitch, 0, pitch, 2 * pitch, span / 2]
  }
  return Array.from({ length: 8 }, (_, i) => span * (i / 7 - 0.5))
}

function grille({ B }, u, y, depth, width, height) {
  B(u, y, depth, width, height, 0.092, 'black')
  const count = Math.floor(height / 0.14)
  for (let i = 0; i < count; i++)
    B(u, y + (i - (count - 1) / 2) * 0.14, depth + 0.071, width - 0.084, 0.078, 0.12, 'steel', 0, 0.43)
  for (const s of signs) B(u + s * (width / 2 - 0.028), y, depth + 0.056, 0.056, height, 0.124, 'bronze')
}

// A few wall-mounted condensers share the risers instead of appearing on every bay.
function condenser({ B, C, panel }, u, y, depth) {
  panel(u, y, depth, 1.156, 0.737, 0.48, 'cream')
  C(u - 0.16, y, depth + 0.247, 0.29, 0.044, 'black', 'z')
  C(u - 0.16, y, depth + 0.279, 0.081, 0.059, 'steel', 'z')
  for (let i = -4; i <= 4; i++)
    B(u - 0.16, y + i * 0.059, depth + 0.29, 2 * Math.sqrt(0.083 - (i * 0.059) ** 2), 0.019, 0.023, 'aluminum')
  for (const s of signs) {
    B(u + s * 0.391, y - 0.404, depth - 0.08, 0.091, 0.079, 0.81, 'steel')
    B(u + s * 0.391, y - 0.563, depth - 0.146, 0.064, 0.062, 0.524, 'steel', 0, -0.58)
    C(u + 0.73 + s * 0.058, y + 0.414, depth - 0.151, 0.033, 1.23, 'bronze')
    C(u + 0.633, y - 0.17 + s * 0.052, depth - 0.151, 0.035, 0.317, 'bronze', 'x')
  }
  B(u + 0.37, y + 0.166, depth + 0.247, 0.256, 0.086, 0.023, 'teal')
}

function sash(g, u, y, width, low, high, depth, arch, records) {
  const { B, S } = g
  const h = high - low,
    center = y + low + h / 2
  // Only the transom is glazed. The full-width opening below it is clear.
  const transom = Math.min(arch ? 0.62 : 0.39, h - 1.55)
  const bar = y + high - transom
  S(u, bar, -0.027, width, transom, 0.082, 'daylightPane', 'pane')
  for (const k of signs) {
    B(u + k * (width / 2 - 0.056), center, 0.033, 0.113, h, 0.176, 'casing')
    B(u, center + k * (h / 2 - 0.044), 0.034, width, 0.089, 0.178, 'casing')
  }
  B(u, bar + 0.03, 0.061, width, 0.08, 0.14, 'bronze')
  for (const k of signs) B(u + k * width * 0.22, bar + transom / 2, 0.056, 0.07, transom, 0.147, 'casing')
  B(u, y + low - 0.062, depth / 2, width + 0.448, 0.135, depth + 0.46, 'limestone')
  B(u, y + low - 0.152, depth + 0.066, width + 0.291, 0.045, 0.174, 'basalt')
  if (arch) {
    g.roundHead(u, bar, (depth + 0.05) / 2, width, transom, depth - 0.049)
    for (const k of signs) {
      const side = u + k * width * 0.546
      B(side, (y + low + bar) / 2, depth + 0.023, width * 0.094, h - transom, 0.113, 'firedBrick')
      B(side, bar, depth + 0.061, width * 0.147, 0.103, 0.196, 'limestone')
    }
    B(u, bar + 0.754, depth + 0.064, 0.21, 0.26, 0.141, 'limestone')
  } else if (!records) {
    // Thin, horizontal brise-soleil, with a shadow gap below the lintel.
    B(u, y + high + 0.104, depth + 0.303, width + 0.317, 0.148, 0.856, 'limestone')
    B(u, y + high + 0.058, depth + 0.732, width + 0.33, 0.064, 0.035, 'bronze')
    for (const k of signs)
      B(u + k * (width / 2 - 0.184), y + high - 0.07, depth + 0.239, 0.058, 0.091, 0.637, 'steel', 0, -0.39)
  }
}

function portal(g, u, y, width, side, archive, rear) {
  const { B, S } = g
  const clear = 4.42,
    cap = 2.96
  const finish = archive ? 'sandstoneRender' : 'limestone'
  const jamb = (width - clear) / 2
  S(u, y + cap, 0.181, width, level - cap, 0.678, finish)
  for (const k of signs) {
    const x = u + (k * (clear + jamb)) / 2
    S(x, y, 0.181, jamb, cap, 0.678, finish)
    B(x, y + 1.48, 0.54, jamb, 2.96, 0.115, 'basalt')
    B(u + k * 2.216, y + 1.472, 0.155, 0.09, 2.945, 0.736, 'bronze')
    B(u + k * 2.248, y + 2.14, 0.617, 0.098, 0.69, 0.071, 'lantern')
  }
  B(u, y + 2.96, 0.17, clear, 0.106, 0.781, 'casing')
  B(u, y + 2.914, 0.394, 2.15, 0.061, 0.137, 'downlight')
  if (y) return
  const span = side ? 5.96 : archive ? 7.47 : rear ? 10.91 : 11.049
  const d = side ? 2.46 : rear ? 3.16 : 3.84
  const face = rear ? 'steel' : archive ? 'bronze' : 'teal'
  S(u, 3.44, d * 0.5, span, 0.29, d, face)
  B(u, 3.774, d * 0.5, span + 0.17, 0.112, d + 0.18, rear ? 'aluminum' : 'limestone')
  for (const k of signs) B(u + k * (span * 0.5 - 0.078), 3.852, d / 2, 0.108, 0.095, d, face)
  for (let j = -3; j <= 3; j++) B(u + (j * span) / 7.7, 3.834, d / 2, 0.028, 0.038, d, 'basalt')
  B(u, 3.472, d, span + 0.022, 0.086, 0.081, 'brass')
  for (const k of signs) {
    const x = u + k * (span / 2 - 0.596)
    if (!side) {
      S(x, 0, d - 0.58, 0.427, 3.51, 0.43, face)
      B(x, 0.41, d - 0.58, 0.556, 0.82, 0.536, 'basalt')
      B(x, 3.31, d - 0.58, 0.614, 0.23, 0.591, 'limestone')
    }
    B(x, 3.39, d / 2, 0.24, 0.139, d, 'steel')
    B(u + k * 1.43, 3.41, d * 0.64, 0.073, 0.116, d * 0.59, 'tungsten')
    if (side) B(x, 3.138, 1.092, 0.139, 0.17, 1.588, 'bronze', 0, -0.48)
  }
  for (let i = -4; i <= 4; i++) B(u + i * span * 0.094, 3.419, d * 0.5, 0.081, 0.105, d, rear ? 'steel' : 'teak')
}

// Use the floor programme for the room behind each bay. The access-controlled
// stacks have high lights, the network rooms have vents, and the stairs borrow
// daylight through the narrow pair of central windows on the return wall.
function bay(g, y, u, width, archive, end, rear, room, index) {
  const { B, S } = g
  const storage = room === 'records' || room === 'archive'
  const landing = end && Math.abs(u) < 4.2
  const utility = !landing && (room === 'network' || (rear && !y && Math.abs(u) > 5.6))
  const blind =
    width < 3 ||
    (archive && rear && !y && u < -5.6) ||
    (utility && index % 2 === 0) ||
    (storage && !y && index % 2)
  const highLight = !landing && (storage || utility)
  const arch = archive && !highLight && !blind
  const depth = archive ? 0.465 : 0.343
  const tone = archive ? 'sandstoneRender' : 'limestone'
  const block = (x, h, w, size) => S(x, y + h, (depth - 0.152) / 2, w, size, depth + 0.152, tone)
  const clear = archive
    ? landing
      ? 1.427
      : highLight
        ? 1.356
        : 1.794
    : highLight
      ? 2.23
      : landing
        ? 2.08
        : 3.67
  const low = highLight ? 1.18 : archive ? 1.027 : 0.905
  const high = highLight ? 2.886 : arch ? 3.397 : 3.084
  if (blind) {
    block(u, 0, width, level)
    if (utility) grille(g, u, y + 2.449, depth + 0.024, Math.min(2.39, width - 1), 0.95)
  } else {
    block(u, 0, width, low)
    block(u, high, width, level - high)
    const flank = (width - clear) / 2
    for (const k of signs) block(u + (k * (clear + flank)) / 2, low, flank, high - low)
    sash(g, u, y, clear, low, high, depth, arch, archive)
    if (highLight) {
      B(u, y + high + 0.086, depth + 0.025, clear + 0.426, 0.181, 0.22, 'firedBrick')
      if (utility) grille(g, u, y + 0.752, depth + 0.031, clear + 0.164, 0.7)
    } else if (!archive && !landing && (index + Math.round(y / level)) % 3 === 1) {
      for (let j = 0; j < 3; j++)
        B(u, y + high - 0.127 - j * 0.112, -0.116, clear - 0.151, 0.074, 0.117, 'cream', 0, -0.37)
    }
  }
  if (y === 0) {
    B(u, 0.336, depth + 0.036, width, 0.672, 0.133, 'basalt')
    B(u, 0.713, depth + 0.067, width, 0.098, 0.171, archive ? 'firedBrick' : 'limestone')
  }
  if (y && (rear || end) && !landing && width > 3 && (index + (y === level ? 0 : 1)) % 3 === 1)
    condenser(g, u, y + 0.359, depth + 0.323)
  if (!archive && !landing && !blind) {
    B(u, y + 3.827, depth + 0.029, width, 0.539, 0.114, 'teal')
    B(u, y + 4.132, depth + 0.083, width, 0.105, 0.162, 'bronze')
  }
}

function cornice(g, span, top, archive, end) {
  const { B } = g
  const width = span + (end ? 1.57 : 1.61)
  if (archive) {
    B(0, top + 0.28, 0.244, width - 0.52, 0.884, 0.55, 'sandstoneRender')
    B(0, top - 0.171, 0.478, width - 0.29, 0.146, 0.464, 'firedBrick')
    B(0, top + 0.098, 0.551, width - 0.22, 0.361, 0.311, 'basalt')
    const n = Math.round(span / 0.722)
    for (let j = 0; j < n; j++)
      B(((j + 0.5) / n - 0.5) * span, top + 0.109, 0.692, 0.302, 0.325, 0.346, 'sandstoneRender')
    B(0, top + 0.372, 0.587, width + 0.21, 0.223, 0.659, 'limestone')
    B(0, top + 0.69, 0.242, width - 0.288, 0.412, 0.742, 'firedBrick')
  } else {
    B(0, top + 0.38, 0.201, width - 0.56, 0.923, 0.634, 'limestone')
    B(0, top + 0.197, 0.529, width + 0.612, 0.23, 1.204, 'limestone')
    B(0, top + 0.368, 0.594, width + 0.637, 0.113, 1.14, 'teal')
  }
  B(0, top + 0.934, 0.164, width, 0.146, 1.041, 'bronze')
}

export function civicWall(api, building, floor, end, side, door, offset) {
  const [x, z, w, d, id, , floors] = building
  const archive = id === '03'
  const span = end ? d : w
  const face = end ? (side * pi) / 2 : side > 0 ? 0 : pi
  const g = localFrame(api, x + (end ? (side * w) / 2 : 0), z + (end ? 0 : (side * d) / 2), face)
  const y = floor * level,
    top = floors * level
  const rear = !end && side < 0
  const edges = divisions(span, end)
  for (let i = 0; i < edges.length - 1; i++) {
    const u = (edges[i] + edges[i + 1]) / 2,
      width = edges[i + 1] - edges[i]
    const axis = (end ? -side : side) * u
    if (door && Math.abs(axis - offset) < width / 2) {
      portal(g, u, y, width, end, archive, rear)
      continue
    }
    const room = Math.abs(u) < 0.01 ? 'hall' : roomAt(id, floor, end ? side : axis, end ? axis : side)
    bay(g, y, u, width, archive, end, rear, room, i)
  }
  if (floor) return
  const { B, S, C } = g
  for (const [i, u] of edges.entries()) {
    const corner = i === 0 || i === edges.length - 1
    const width = corner ? 0.877 : archive ? 0.548 : 0.395
    const depth = corner ? 0.72 : archive ? 0.657 : 0.531
    const pos = corner ? u - Math.sign(u) * 0.288 : u
    S(pos, 0, depth / 2, width, top, depth, archive ? 'firedBrick' : 'limestone')
    B(pos, 0.417, depth / 2, width + 0.092, 0.834, depth + 0.13, 'basalt')
    B(pos, 0.883, depth / 2, width + 0.121, 0.136, depth + 0.151, 'limestone')
    if (archive) {
      B(pos, top - 0.462, 0.509, width + 0.184, 0.397, 0.488, 'firedBrick')
      B(pos, top - 0.688, 0.584, width + 0.259, 0.112, 0.416, 'limestone')
    } else {
      B(pos, top / 2 + 0.44, depth + 0.015, 0.091, top - 0.98, 0.059, 'bronze')
    }
    if (corner && !end) {
      const downpipe = pos - Math.sign(u) * 0.322
      C(downpipe, top / 2, 0.809, 0.075, top, 'bronze')
      for (let j = 0; j < floors; j++) B(downpipe, j * level + 1.268, 0.749, 0.201, 0.095, 0.296, 'steel')
    }
  }
  cornice(g, span, top, archive, end)
}

// Main public entrance and north vestibule use the same curtain wall. The
// frame sits clear of the glass and follows the existing mullion spacing.
export function portico(api, cx, z, side, width) {
  const { B, S, C } = localFrame(api, cx, z, side > 0 ? 0 : pi)
  const main = side > 0
  const depth = main ? 4.27 : 3.36
  const span = main ? 13.93 : 11.92
  const post = main ? 5.668 : 5.26
  const axis = width / 7
  B(0, -0.024, 1.689, width - 0.55, 0.103, 3.268, 'floor')
  for (const k of signs) {
    B(k * 4.858, 0.031, 2.835, 4.81, 0.019, 0.189, 'basalt')
    for (let i = 0; i < 3; i++) B(k * 4.858, 0.042, 2.773 + i * 0.057, 4.81, 0.008, 0.016, 'steel')
  }
  for (const k of signs) {
    const x = k * post
    // Clad piers, a shadow joint above the plinth, and bronze reveals.
    S(x, 0, depth - 0.78, 0.695, 3.48, 0.681, 'limestone')
    B(x, 0.36, depth - 0.78, 0.833, 0.72, 0.823, 'basalt')
    B(x, 0.759, depth - 0.78, 0.798, 0.061, 0.783, 'bronze')
    B(x, 2.028, depth - 0.432, 0.304, 2.452, 0.091, 'teal')
    B(x, 2.008, depth - 0.369, 0.072, 1.718, 0.044, 'tungsten')
    B(x, 3.274, depth - 0.78, 0.979, 0.199, 0.93, 'bronze')
    const outer = k * (width / 2 - 0.568)
    S(outer, 0, 0.478, 1.068, 13.45, 1.042, 'limestone')
    B(outer, 0.491, 0.568, 1.161, 0.982, 1.048, 'basalt')
    B(outer, 7.207, 1.004, 0.536, 12.31, 0.123, 'sandstoneRender')
    for (const j of signs) B(outer + j * 0.281, 7.18, 1.078, 0.068, 12.37, 0.112, 'bronze')
    const mullion = k * axis * 1.5
    B(mullion, 8.397, 0.361, 0.494, 8.793, 0.97, 'limestone')
    B(mullion, 8.381, 0.878, 0.155, 8.626, 0.094, 'bronze')
    for (let j = -1; j <= 1; j++)
      S(k * (2.532 + j * 0.293), 12.6, 0.128, 0.234, 3.704 - j * 0.308, 1.728, 'limestone')
  }
  S(0, 3.381, depth / 2, span, 0.426, depth, 'teal')
  B(0, 3.91, depth / 2, span + 0.38, 0.246, depth + 0.33, 'limestone')
  B(0, 4.076, depth / 2, span + 0.489, 0.094, depth + 0.462, 'bronze')
  B(0, 3.548, depth - 0.042, span + 0.116, 0.133, 0.175, 'brass')
  for (let j = -10; j <= 10; j++) B((j * span) / 23, 3.328, depth / 2, 0.136, 0.157, depth - 0.121, 'teak')
  for (const k of signs) {
    for (const bay of [-6.5, -2.5, 2.5, 6.5]) {
      const x = (bay * span) / 23
      C(x, 3.334, depth / 2 + k * 0.796, 0.179, 0.114, 'bronze')
      C(x, 3.272, depth / 2 + k * 0.796, 0.117, 0.02, 'downlight')
    }
    // Wall washers underneath the cap on the two side bays.
    const x = k * 5.897
    B(x, 13.122, 0.364, 5.588, 0.761, 1.422, 'limestone')
    B(x, 13.531, 0.356, 5.778, 0.162, 1.608, 'bronze')
    B(x, 12.774, 1.019, 5.641, 0.159, 0.364, 'basalt')
    B(x, 12.659, 0.879, 4.018, 0.082, 0.216, 'lantern')
    B(k * 3.448, 13.929, 0.167, 1.046, 1.636, 1.375, 'limestone')
    B(k * 3.448, 14.767, 0.167, 1.189, 0.107, 1.487, 'bronze')
  }
  B(0, 12.397, 0.543, 7.962, 0.437, 1.117, 'limestone')
  B(0, 12.691, 0.651, 7.941, 0.169, 1.013, 'bronze')
  B(0, 16.317, -0.202, 4.423, 0.336, 2.294, 'limestone')
  B(0, 16.518, -0.194, 4.681, 0.135, 2.482, 'bronze')
  B(0, 16.853, -0.231, 3.997, 0.531, 2.173, 'teal')
  // Vented equipment cover and a weather hood on the roof side of each clock.
  B(0, 14.066, -0.99, 1.574, 2.736, 0.183, 'basalt')
  B(0, 14.071, -1.094, 1.318, 2.491, 0.111, 'steel')
  for (let j = 0; j < 7; j++) B(0, 14.456 + 0.09 * j, -1.162, 0.925, 0.048, 0.076, 'black')
  B(0.481, 13.916, -1.211, 0.066, 0.368, 0.118, 'aluminum')
  B(0, 15.53, -1.218, 1.812, 0.098, 0.772, 'bronze', 0, -0.114)
  for (let j = -8; j <= 8; j++) B(j * 0.22, 16.854, 0.882, 0.074, 0.548, 0.175, 'bronze')
  B(0, 17.183, -0.231, 4.097, 0.133, 2.231, 'limestone')
  B(0, 17.346, -0.231, 3.181, 0.224, 1.917, 'teal')
}

// A lower mechanical penthouse occupies the existing roof equipment footprint.
export function ventilationHouse(api, x, y, z, width, archive) {
  const g = localFrame(api, x, z)
  const { B, C, S } = g
  const h = archive ? 3.452 : 2.661
  const paint = archive ? 'sandstoneRender' : 'limestone'
  S(0, y, 0, width, h, 3.52, paint)
  B(0, y + 0.196, 0, width + 0.16, 0.392, 3.69, 'basalt')
  B(0, y + h - 0.117, 0, width + 0.41, 0.277, 3.91, 'teal')
  B(0, y + h + 0.167, 0, width + 0.748, 0.302, 4.373, paint)
  B(0, y + h + 0.368, 0, width + 0.792, 0.117, 4.496, 'bronze')
  for (const k of signs) {
    const face = g.frame(0, k * 1.75, k > 0 ? 0 : pi)
    for (let j = -1; j <= 1; j++) grille(face, (j * width) / 3.36, y + h / 2, 0.031, width / 3.96, h - 1.19)
    const u = k * width * 0.31
    B(u, y + h + 0.763, 0, 2.212, 0.74, 1.683, 'steel')
    for (let i = -2; i <= 2; i++) B(u, y + h + 0.742 + i * 0.103, 0.854, 2.084, 0.042, 0.086, 'aluminum')
    C(u, y + h + 1.164, 0, 0.647, 0.152, 'black')
    C(u, y + h + 1.236, 0, 0.24, 0.161, 'aluminum')
    for (let j = 0; j < 4; j++) B(u, y + h + 1.259, 0, 1.294, 0.041, 0.042, 'steel', (j * pi) / 4)
  }
}

// North service court. Local +z faces the delivery lane. One bay is shut,
// the other has a physical opening under a partially raised roller door.
export function archiveReceiving(api) {
  const g = localFrame(api, 36.15, -133.43, pi)
  const { B, S, C } = g
  const depth = 7.84,
    half = 6.07
  const height = 4.29
  B(0, -0.047, depth / 2, 12.5, 0.151, depth + 0.35, 'floor')
  for (const k of signs) {
    const x = k * half
    S(x, 0, depth / 2, 0.302, height, depth, 'cement')
    B(x + k * 0.163, 0.432, depth / 2, 0.096, 0.868, depth, 'basalt')
    B(x + k * 0.182, 0.918, depth / 2, 0.102, 0.117, depth, 'safety')
    for (let j = 1; j <= 3; j++) B(x + k * 0.144, 2.037, j * 1.954, 0.231, 4.074, 0.21, 'steel')
    // Ventilation on the side of the loading area.
    const end = g.frame(x + k * 0.161, 3.91, (k * pi) / 2)
    for (const s of signs) grille(end, s * 1.017, 3.034, 0.03, 1.678, 0.847)
    C(x, 2.321, depth + 0.363, 0.079, 4.632, 'steel')
    for (const t of [0.68, 2.84]) B(x, t, depth + 0.262, 0.21, 0.064, 0.379, 'aluminum')
  }
  S(0, 0, 0.421, 2 * half, height, 0.202, 'cement')
  B(0, 0.49, 0.548, 2 * half, 0.98, 0.061, 'teal')
  B(0, 1.038, 0.547, 2 * half, 0.074, 0.068, 'safety')
  for (const k of signs) {
    C(0, 3.22 + 0.097 * k, 0.76, 0.052, 11.72, 'steel', 'x')
    B(4.51 * k, 2.13, 0.75, 1.571, 1.639, 0.463, 'steel')
    grille(g, k * 4.51, 2.53, 1.004, 1.25, 0.544)
    B(4.51 * k, 1.754, 0.99, 1.379, 0.622, 0.048, 'aluminum')
    B(k * 4.57, 1.92, 1.037, 0.297, 0.121, 0.057, 'black')
  }
  S(0, 4.122, depth / 2, 12.68, 0.292, depth + 0.511, 'steel')
  B(0, 4.488, depth / 2, 12.894, 0.151, depth + 0.615, 'aluminum')
  B(0, 4.001, depth + 0.563, 12.571, 0.181, 1.253, 'steel')
  B(0, 4.096, depth + 1.116, 12.61, 0.235, 0.148, 'bronze')
  S(0, 3.15, depth, 2 * half, 1.111, 0.401, 'cement')
  for (const u of [-5.79, 0, 5.79]) {
    S(u, 0, depth, 0.684, 3.15, 0.499, 'basalt')
    B(u, 0.62, depth + 0.29, 0.458, 1.239, 0.116, 'safety')
    for (let j = 0; j < 3; j++) B(u, 0.247 + 0.376 * j, depth + 0.357, 0.494, 0.161, 0.038, 'black', 0, 0, 0.44)
  }
  for (const k of signs) {
    const u = k * 2.895,
      opening = k < 0 ? 2.62 : 0
    S(u, opening, depth - 0.066, 5.117, 3.15 - opening, 0.159, 'steel')
    for (let i = 0; 3.101 - i * 0.139 > opening; i++)
      B(u, 3.101 - i * 0.139, depth + 0.031, 5.099, 0.041, 0.058, 'aluminum')
    B(u, opening + 0.061, depth + 0.043, 5.077, 0.119, 0.121, 'rubber')
    for (const j of signs) B(u + j * 2.5, 1.562, depth + 0.151, 0.131, 3.124, 0.195, 'bronze')
    grille(g, u, 3.584, depth + 0.202, 4.612, 0.54)
    B(u, 3.831, depth + 0.681, 1.51, 0.16, 0.239, 'steel')
    B(u, 3.739, depth + 0.681, 1.38, 0.041, 0.154, 'downlight')
    B(u, 3.944, 3.92, 0.29, 0.375, 7.42, 'steel')
    B(u, 3.744, 3.92, 0.154, 0.071, 3.301, 'downlight')
    for (const j of signs) {
      B(u + j * 2.31, 0.012, depth + 2.238, 0.119, 0.032, 4.061, 'safety')
      B(u + j * 1.983, 0.012, depth + 4.26, 0.756, 0.032, 0.131, 'safety')
    }
  }
  for (const [x, z, w, count] of [
    [3.28, 4.13, 3.26, 2],
    [-3.98, 1.62, 2.17, 1],
    [0.46, 1.38, 1.57, 2],
  ]) {
    S(x, 0, z, w, 0.138 + count * 0.793, 1.426, null)
    B(x, 0.078, z, w, 0.156, 1.426, 'teak')
    for (let i = 0; i < count; i++) {
      B(x, 0.531 + i * 0.793, z, w - 0.098, 0.768, 1.327, i ? 'sage' : 'wood')
      for (const k of signs) B(x + k * w * 0.334, 0.535 + i * 0.793, z, 0.069, 0.783, 1.364, 'steel')
    }
  }
  for (const k of signs) {
    const x = 3.5 * k
    S(x, 4.554, 2.37, 3.054, 1.245, 2.109, 'cream')
    grille(g, x, 5.184, 3.43, 2.817, 0.858)
    B(x, 5.847, 2.37, 3.183, 0.11, 2.184, 'steel')
    C(x, 5.945, 2.37, 0.794, 0.114, 'black')
    for (const t of signs) {
      C(x + t * 0.618, 4.97, 0.591, 0.166, 1.586, 'aluminum', 'z')
      C(x + t * 0.618, 5.24, 0.719, 0.141, 1.453, 'steel', 'z')
    }
  }
}

// A paved service apron protects the side entrance from the sandy verge.
export function archiveApron(api) {
  const { B, S, C, bush } = localFrame(api, 43, -120, pi / 2)
  B(0, -0.073, 5.258, 25.87, 0.17, 4.634, 'floor')
  for (let i = -6; i <= 6; i++) B(2 * i, 0.018, 5.551, 0.023, 0.01, 4.002, 'basalt')
  for (const [u, span] of [
    [1.73, 8.32],
    [9.39, 4.76],
  ]) {
    S(u, 0, 7.593, span, 0.452, 1.357, 'basalt')
    B(u, 0.492, 7.593, span + 0.125, 0.094, 1.482, 'limestone')
    B(u, 0.548, 7.593, span - 0.136, 0.082, 1.206, 'drift')
    const count = Math.floor(span / 0.81)
    for (let j = 0; j < count; j++)
      bush(
        u + span * ((j + 0.5) / count - 0.5),
        0.547,
        7.593,
        1.17,
        0.573 + 0.247 * Math.sin(4.52 * j),
        j % 3 ? 0 : 2,
      )
  }
  for (const k of signs) {
    const u = -7.68 + k * 2.71
    C(u, 0.426, 6.846, 0.107, 0.853, 'steel')
    C(u, 0.687, 6.846, 0.114, 0.121, 'safety')
    S(u, 0, 6.846, 0.213, 0.851, 0.213, null)
  }
  for (const u of [9.248, 9.536]) {
    C(u, 6.166, 0.826, 0.085, 12.143, 'steel')
    for (const y of [0.741, 4.034, 9.106, 12.134]) B(u, y, 0.683, 0.23, 0.118, 0.57, 'bronze')
  }
  B(10.911, 0.031, 1.947, 2.311, 0.058, 2.826, 'basalt')
  B(10.911, 2.41, 1.812, 2.587, 0.151, 2.812, 'steel', 0, 0.117)
  for (const k of signs) B(10.911 + k * 1.059, 2.024, 1.328, 0.156, 0.12, 1.821, 'bronze', 0, -0.444)
}
