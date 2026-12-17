import * as T from 'three'
import { group, box, batch } from './render.js'

// Use the character's bind pose for the display anchors, like the clothing.
// Each ornament is a detached scene clone. Its art assets belong to the gallery.
function socket(parent, key, m, position, heading, tilt, limits) {
  const anchor = group(parent, ...position)
  anchor.name = 'carry-' + key
  anchor.rotation.set(-Math.PI / 2 + tilt, heading, 0, 'YXZ')
  anchor.visible = false
  const holder = group(anchor)
  const long = key === 'secondary'
  const w = long ? 0.075 : 0.051
  const h = long ? 0.19 : 0.083
  if (!long) {
    // Padded fabric continues around the hip; the belt is narrower than the leg.
    box(holder, -0.055, 0, 0, 0.092, 0.057, 0.054, m.edge, 0.009)
    box(holder, -0.041, 0, 0, 0.026, 0.062, 0.061, m.web, 0.004)
  }
  box(holder, -0.007, 0, 0, 0.025, w, h, m.edge, 0.007)
  for (const end of [-1, 1]) {
    const z = end * h * 0.32
    box(holder, -0.008, 0, z, 0.032, w + 0.014, 0.021, m.web, 0.004)
    box(holder, 0.001, -w / 2 - 0.008, z, 0.016, 0.009, 0.021, m.buckle, 0.002)
    box(holder, 0.005, -w / 2 - 0.013, z, 0.009, 0.002, 0.012, m.stripe)
  }
  batch(holder)
  const display = group(anchor)
  let source = null
  return (carry) => {
    const next = carry?.[key] ?? null
    if (source === next) return
    source = next
    display.clear()
    anchor.visible = false
    if (!source) return
    const art = source.clone()
    const bounds = new T.Box3().setFromObject(art)
    if (bounds.isEmpty()) return
    const size = bounds.getSize(new T.Vector3())
    const scale = Math.min(limits[0] / size.x, limits[1] / size.y, limits[2] / size.z)
    if (!Number.isFinite(scale) || scale <= 0) return
    art.position.sub(bounds.getCenter(new T.Vector3()))
    display.scale.setScalar(scale)
    display.position.x = size.x * scale * 0.5 + 0.004
    display.add(art)
    anchor.visible = true
  }
}

export function characterCarry(model, bones, m) {
  const belt = group(model)
  const back = group(model)
  const hip = socket(belt, 'sidearm', m, [0.204, 0.906, 0.038], -0.7, -0.14, [0.051, 0.118, 0.213])
  const charm = socket(belt, 'melee', m, [-0.21, 0.84, -0.032], Math.PI + 0.44, 0.14, [0.045, 0.082, 0.263])
  const ornament = socket(back, 'secondary', m, [0.095, 1.165, 0], Math.PI / 2, 0.48, [0.11, 0.265, 0.89])
  bones.Hips.attach(belt)
  bones.Spine01.attach(back)
  const home = back.position.clone()
  const depth = new T.Vector3(0, 0, 1).applyQuaternion(back.quaternion).multiplyScalar(back.scale.z)
  let previous, level
  return (carry, packLevel) => {
    if (carry !== previous) {
      hip(carry)
      charm(carry)
      ornament(carry)
      previous = carry
    }
    if (level !== packLevel) {
      level = packLevel
      // Keep the ornament at the fabric surface without stretching the art.
      back.position.copy(home).addScaledVector(depth, -0.179 - 0.166 * (0.97 + 0.135 * level))
    }
  }
}
