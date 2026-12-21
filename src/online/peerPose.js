import { Euler, Quaternion, Vector3, MathUtils } from 'three'
import { center } from '../pose.js'
import { leg } from './peerSteps.js'
import { containers } from '../content/maps/index.js'
import { caseLift, furnishing, lipHeight } from '../content/maps/furnishing.js'

const { clamp } = MathUtils
const furniture = new Map(containers.map(box => [box.id, box]))

// Only use geometry already in view. No inventory or target information is
// sent to other players. Cast along the left hand, into the near face of
// the shell rather than the larger collision box of its supporting desk.
function searchSurface(p, solids, scale) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw)
  const x = p.x - c * 0.11, z = p.z + s * 0.11
  let depth = 0.94, found
  for (const b of solids.range?.(x, z, -s, -c, depth) ?? solids) {
    if (!b.socket || Math.abs(b.y - p.y) > 0.35) continue
    const item = furniture.get(b.socket)
    if (!item) continue
    const spec = furnishing(item)
    const [w, d] = spec.footprint
    const tx = (x - item.x) / (s || 1e-9), rx = w * 0.5 / Math.max(1e-9, Math.abs(s))
    const tz = (z - item.z) / (c || 1e-9), rz = d * 0.5 / Math.max(1e-9, Math.abs(c))
    const start = Math.max(tx - rx, tz - rz)
    if (start < 0 || start > Math.min(tx + rx, tz + rz, depth)) continue
    depth = start
    const open = spec.motion === 'lid'
    const y = b.y - p.y + caseLift(item) + (open ? lipHeight(spec) : spec.focus[1])
    found = { depth: depth / scale, y: y / scale, open }
  }
  return found
}

// Evaluate the body in a stationary reference frame so joint constraints
// never depend on world-space heading, map offset or interpolation history.
export function createFieldPose(operator, patrol = false, scale = 1, solids) {
  const {
    pivot,
    rig: { bones, home, arms, rotate, dressFor },
    prop,
  } = operator
  pivot.position.set(0, 0, 0)
  pivot.rotation.set(0, 0, 0)
  pivot.updateMatrixWorld(true)
  const legs = [leg(bones, 'Right', -1, scale, solids), leg(bones, 'Left', 1, scale, solids)]
  const sight = new Quaternion(), angles = new Euler(), shoulder = new Vector3()
  const hips = bones.Hips,
    origin = center(hips),
    delta = new Vector3()
  const settings = { levels: [0], hasAid: false, hasPlate: false }
  return (p, m, t, near) => {
    const { stride, gait, air, land, search, healing, kick, reload } = m
    const { turn, pivot, surge, slide, attention, flinch } = m
    const breath = Math.sin(t * 1.91)
    const sway = Math.sin(gait) * stride
    const weight = Math.sin(gait + 0.32) * (stride + 0.57 * pivot)
    const bounce = stride * (0.068 + 0.02 * p.sprint + 0.031 * Math.cos(gait * 2 - 0.18))
    const pitch = clamp(p.pitch, -1.15, 1.15)
    const brace = m.climb?.reach ?? 0
    const busy = Math.max(search, healing) * (1 - brace)
    m.searchLift = clamp(0.29 + 0.78 * pitch, -0.28, 0.18)
    m.surface = search > 0.01 && solids ? searchSurface(p, solids, scale) : undefined
    const high = m.surface ? MathUtils.smoothstep(m.surface.y, 0.57, 0.88) * search * p.crouch : 0
    const drop =
      0.495 * p.crouch + bounce * (1 - 0.55 * p.crouch) + 0.112 * land + 0.064 * air +
      0.063 * search - 0.102 * high + 0.268 * slide + 0.032 * attention + 0.034 * flinch + 0.012 * pivot
    const shift = 0.032 * weight + 0.035 * turn + 0.075 * slide
    const lean = -0.074 * kick + 0.51 * brace + 0.105 * stride + 0.16 * p.sprint + 0.255 * p.crouch +
      0.31 * search + 0.095 * healing + 0.18 * land + 0.12 * surge + (patrol ? 0.19 : 0.052) * attention -
      0.62 * slide - 0.14 * flinch + 0.067 * m.fall
    const push = -0.124 * p.crouch - 0.058 * land + 0.043 * search
    const bank = -0.102 * m.lateral * stride - 0.076 * turn * stride + 0.32 * slide
    const twist = 0.245 * turn + 0.11 * m.lateral * stride + (m.melee ? .16 * sway - .62 * m.turnBody : 0)
    hips.position.copy(home)
    delta.set(shift, -drop, push).add(origin)
    hips.position.copy(hips.parent.worldToLocal(delta))
    rotate(5, 0, -0.15 * sway - twist, 0.043 * weight - 0.09 * slide)
    for (const pose of legs) pose(p, m, near)
    rotate(2, 0.57 * lean - 0.12 * pitch, 0.11 * sway + 0.43 * twist, -0.04 * weight + bank * 0.37)
    rotate(1, 0.34 * lean - 0.11 * pitch - 0.009 * breath, 0.093 * sway + 0.35 * twist, bank * 0.42)
    rotate(0, 0.09 * lean - 0.074 * pitch + 0.01 * breath, 0.046 * sway + 0.22 * twist, bank * 0.21)
    rotate(4, -0.26 * lean - 0.22 * pitch + 0.16 * search, -0.041 * sway + 0.09 * turn, -0.26 * bank)
    rotate(
      3,
      -0.54 * lean - 0.43 * pitch + 0.021 * breath + 0.265 * search +
        0.15 * healing - 0.1 * flinch + 0.12 * brace,
      -0.056 * sway + 0.145 * turn + 0.067 * Math.sin(1.47 * t) * (1 - stride) * (1 - attention),
      -0.31 * bank + 0.043 * flinch + (patrol ? 0.21 * attention : 0),
    )
    // The two hands follow the same display prop through the existing
    // operator solver. An empty slot falls back to the independent hand animation.
    prop.userData.pistol = p.slot === 2
    prop.visible = brace < 0.12 && p.slot !== 1 && (patrol || (p.slot === 2 ? !!p.appearance?.sidearm : (p.appearance?.weapon ?? 1) > 0))
    prop.position.set(
      -0.015 + shift + 0.022 * sway + 0.031 * turn - 0.09 * bank - 0.164 * busy,
      (patrol ? 1.26 : 1.182) -
        drop +
        0.006 * breath + 0.026 * attention - 0.031 * land +
        0.084 * pitch +
        0.029 * reload +
        0.024 * search -
        0.063 * healing +
        0.019 * kick,
      (patrol ? 0.325 : 0.283) + push + 0.235 * lean + 0.01 * stride - 0.023 * kick - 0.16 * search,
    )
    prop.rotation.set(
      -0.09 + 0.061 * sway + 0.1 * search - 0.12 * slide + 0.24 * bank,
      -Math.PI / 2 - 0.145 + 0.043 * sway - 0.13 * kick - 0.56 * busy + 0.73 * search,
      -0.46 -
        0.19 * p.sprint -
        0.42 * busy - 0.363 * search +
        0.286 * pitch + 0.22 * attention - 0.11 * surge +
        0.285 * reload +
        0.055 * kick +
        0.018 * breath,
      'ZYX',
    )
    if (attention > 0 && p.slot !== 1) {
      // Barrel points down local -Z. Rotate into the actor's +Z and lift
      // around the buttstock before solving both wrists against the prop.
      const elevation = pitch + 0.095 * kick + 0.006 * breath + 0.012 * sway
      const reach = 0.235 - 0.057 * kick
      shoulder.set(
        -0.075 + shift + 0.012 * sway,
        (patrol ? 1.537 : 1.405) - drop + reach * Math.sin(elevation) + 0.008 * breath,
        0.095 + push + 0.32 * lean + reach * Math.cos(elevation),
      )
      sight.setFromEuler(angles.set(-elevation, -Math.PI + 0.017 * kick, -0.035 + 0.02 * sway, 'XYZ'))
      const raised = attention * (1 - Math.max(reload, healing, search, brace))
      prop.position.lerp(shoulder, raised)
      prop.quaternion.slerp(sight, raised)
    }
    if (near) dressFor(settings)
    for (const pose of arms) pose(0.24 + 0.1 * breath + 0.25 * search, t, false, m.climb, m)
  }
}
