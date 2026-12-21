import { compactGraphics } from './device.js'
import { searchOutline } from './searchOutline.js'
import { batch, box, group, mat, pbr, damp } from './render.js'
import { caseFacing, caseLift, furnishing, caseBounds, lipHeight } from './content/maps/furnishing.js'
import { softContainer, caseFurniture, hardCase } from './containers.js'
import { coatRack } from './interiorTextiles.js'
import { vault, filing, computer, portable } from './officeSearch.js'

const builders = {
  coat: coatRack,
  files: filing,
  safe: vault,
  strongbox: vault,
  switchboard: vault,
  tower: computer,
  terminal: portable,
}

// A pose is local to the movable part. Resetting a raid never modifies the
// template or the neighbouring instance, even when their meshes are shared.
export function poseSearchObject(c, progress) {
  const lid = c.lid
  c.openProgress = progress
  switch (c.motion) {
    case 'door':
      lid.rotation.y = -1.34 * progress
      break
    case 'drawer':
      lid.position.z = 0.304 * progress
      break
    case 'panel':
      lid.position.x = -0.257 * progress
      break
    case 'pocket':
      lid.rotation.x = -2.26 * progress
      break
    case 'screen':
      lid.rotation.x = -1.83 + 1.77 * progress
      break
    default:
      lid.rotation.x = -1.64 * progress
  }
  lid.updateMatrix()
  lid.updateWorldMatrix(false, true)
  if (c.frame) {
    const moving = c.frame.children[1]
    moving.position.copy(lid.position)
    moving.quaternion.copy(lid.quaternion)
    moving.updateMatrix()
    moving.updateWorldMatrix(false, true)
  }
}
export function updateSearchObject(c, dt) {
  const target = c.opened ? 1 : 0
  if (c.openProgress === target) return
  const next = damp(c.openProgress, target, c.motion === 'door' ? 6.5 : 10, dt)
  poseSearchObject(c, Math.abs(next - target) < 0.002 ? target : next)
}

function build(model, data, m) {
  const body = group(model),
    pivot = group(model)
  const spec = furnishing(data)
  const rise = caseLift(data)
  const [x, y, z, w, h, d] = spec.focus
  let subject
  if (spec.kind === 'bag') {
    pivot.position.set(0, lipHeight(spec), -0.33)
    softContainer(body, pivot, data.name, m)
  } else {
    const buildShape = builders[spec.kind] ?? hardCase
    subject = buildShape(body, pivot, m, spec, data)
  }
  const rim = searchOutline(body, pivot, subject)
  if (rise >= 0.39) caseFurniture(body, data.name, rise, m)
  else if (rise > 0) {
    const [, , width, depth] = caseBounds(data)
    if (spec.kind === 'cargo') caseFurniture(body, data.name, rise, m)
    else {
      box(body, 0, -rise / 2, 0, width - 0.055, rise, depth - 0.056, m.black, 0.008)
      box(body, 0, -0.014, 0, width, 0.029, depth, m.steel, 0.005)
    }
  }
  batch(body)
  batch(pivot)
  // Inset indicators and freight seals belong to the closed silhouette.
  model.add(rim)
  const tag = group(model, x + 0.24 * w, y, z + d * 0.5)
  box(tag, 0, 0, 0, 0.078, 0.127, 0.01, m.ochre)
  box(tag, 0, 0.019, 0.006, 0.061, 0.025, 0.005, m.light)
  tag.visible = false
  const dot = group(model)
  const pos = {
    coat: [-0.115, 1.406, 0.171],
    tower: [0, 0.504, 0.32],
    terminal: [0.242, 0.074, 0.181],
    safe: [0.145, 0.782, 0.344],
    strongbox: [0.113, 0.29, 0.27],
    switchboard: [0.186, 0.937, 0.231],
    files: [0.284, 0.48, 0.303],
    bag: [0.113, 0.269, 0.348],
  }[spec.kind] ?? [-w * 0.25, h * 0.42, spec.footprint[1] * 0.5 + 0.006]
  // Indicators fixed to a moving face are re-parented after batching.
  dot.position.set(...pos)
  const moving = ['door', 'drawer', 'panel'].includes(spec.motion)
  if (moving) {
    dot.position.sub(pivot.position)
    pivot.add(dot)
  }
  box(dot, 0, 0, 0, spec.kind === 'coat' ? 0.031 : 0.048, 0.009, 0.005, m.glow)
  const dropBodyShadow = compactGraphics || spec.kind === 'bag' || spec.footprint[2] < 0.7
  if (dropBodyShadow) body.traverse((o) => { if (o.isMesh) o.castShadow = false })
  for (const part of [pivot, rim, tag, dot]) {
    part.traverse((o) => {
      if (o.isMesh) o.castShadow = false
    })
  }
  model.traverse((o) => {
    if (o.isMesh) o.layers.set(1)
  })
  return { moving }
}

export function searchObjects(items, containers, add, shadow, materials) {
  const variants = new Map()
  const canvas = pbr('fabric_leather_02', 0x9cb2ba, 0.64, 0.44, 0.03, 0.89)
  canvas.color.multiplyScalar(1.74)
  const m = {
    ...materials,
    canvas,
    silver: mat(0xa9b0b0, 0.72, 0.37),
    dark: mat(0x14191e, 0.18, 0.74),
    paper: mat(0xe7e0cd, 0, 0.92),
    ink: mat(0x28353d, 0.12, 0.66),
    paint: mat(0x8b9997, 0.29, 0.47),
    medical: mat(0xbf4330, 0.16, 0.55),
    tan: mat(0x937253, 0.05, 0.75),
  }
  return containers.map((c) => {
    const spec = furnishing(c),
      rise = caseLift(c)
    const bounds = caseBounds(c)
    add(...bounds).socket = c.id
    shadow(c.x, c.z, bounds[2] * 1.72, bounds[3] * 1.96, c.base + 0.024)
    const key = [c.name, spec.kind, rise].join('/')
    let cached = variants.get(key),
      trunk
    if (!cached) {
      trunk = group(items)
      cached = { model: trunk, ...build(trunk, c, m) }
      variants.set(key, cached)
    } else {
      trunk = cached.model.clone()
      items.add(trunk)
    }
    trunk.position.set(c.x, c.base + rise + 0.009, c.z)
    trunk.rotation.y = caseFacing(c) < 0 ? Math.PI : 0
    const [, lid, frame, tag] = trunk.children
    const led = cached.moving ? lid.children.at(-1) : trunk.children.at(-1)
    const instance = { ...c, trunk, lid, frame, tag, led, motion: spec.motion }
    poseSearchObject(instance, 0)
    return instance
  })
}
