import { rigId } from './content/armoryExpansion.js'
import { library } from './armory.js'
// The world camera controls how much of the map is visible. The foreground
// camera frames the entire articulated assembly, including both wrists.
// Calibrated in a 1280 x 588 frame. Entries are in rig metres and radians.
// Columns: x, y, depth, pitch, yaw, focal ratio.
const rifle = [0.102, -0.117, 0.407, 0.015, 0.048, 1.19]
const rail = [0.088, -0.098, 0.376, -0.017, -0.023, 1.14]
const bullpup = [0.114, -0.103, 0.44, -0.006, 0.045, 1.17]
const compact = [0.096, -0.122, 0.386, 0.024, 0.037, 1.18]
const heavy = [0.109, -0.131, 0.441, 0.024, 0.059, 1.21]
const wood = [0.076, -0.077, 0.327, -0.002, 0.003, 1.14]
const long = [0.104, -0.12, 0.408, 0.016, 0.051, 1.225]
const profiles = {
  M4A1: rail,
  'AK-47': wood,
  HK416: rail,
  AUG: bullpup,
  P90: bullpup,
  M82A1: heavy,
  'SR-25': rail,
}
const families = { rifle, smg: compact, sniper: long, marksman: long, shotgun: long, lmg: heavy }
const sidearm = [0.07, -0.088, 0.412, 0.042, 0.044, 1.115]
export function framingFor(design, optic) {
  if (design.slot === 'sidearm') return sidearm
  // Clear the reticle during unaimed fire, even on low iron-sight receivers.
  if (optic) return heavy
  return profiles[library[rigId(design.id)]?.code ?? design.code] ?? families[design.family] ?? rifle
}

export function foregroundLens(eye, ratio, weight) {
  if (!eye) return
  const zoom = 1 + (ratio - 1) * weight
  if (eye.zoom === zoom) return
  eye.zoom = zoom
  eye.updateProjectionMatrix()
}

// Distance from the virtual eye to the receiver. The open leaf is
// relatively far down the AK, the folding aperture sits near the eye.
export function sightDepth(design) {
  switch (library[rigId(design.id)]?.code ?? design.code) {
    case 'AK-47':
      return 0.238
    case 'HK416':
    case 'SR-25':
    case 'M4A1':
      return 0.249
    default:
      return 0.31
  }
}
