import { activeGear, usingRifle } from './simulation/weaponSlots.js'
// Client display only. No camera zoom or reticle fields are sent to the room.
const scales = [1, 1, 1, 3, 2, 1, 8]
export function opticalPower(p) {
  const tier = activeGear(p)?.optic
  if (!usingRifle(p)) return 1
  return tier === 4 && p.alternateView ? 4 : (scales[tier] ?? 1)
}
export function switchView(p) {
  if (!usingRifle(p) || activeGear(p).optic !== 4) return false
  p.alternateView = !p.alternateView
  return true
}
export function zoomAlpha(p) {
  if (opticalPower(p) <= 1) return 0
  const u = Math.max(0, Math.min(1, ((p.aim ?? 0) - 0.62) / 0.33))
  return u * u * (3 - 2 * u)
}
export function updateZoom(p, dt) {
  const desired = opticalPower(p)
  if (activeGear(p)?.optic !== 4) p.alternateView = false
  const blend = zoomAlpha(p)
  const q =
    desired === 1 || blend === 0
      ? desired
      : desired + ((p.zoomScale ?? desired) - desired) * Math.exp(-dt * 28)
  p.zoomScale = Math.abs(q - desired) < 0.002 ? desired : q
  p.zoomRatio = 1 + blend * (p.zoomScale - 1)
}
// In the supplied range footage the same orthogonal wall edges give a
// focal length of ~437 px at rest and ~582 px through the irons. Interpolate
// focal length, not degrees. The player's selected FOV is the hip endpoint.
export function sightFov(base, aim, magnification = 1) {
  return cameraFov(base, (1 + aim / 3) * magnification)
}

export function cameraFov(base, scale) {
  return scale > 1 ? (Math.atan(Math.tan((base * Math.PI) / 360) / scale) * 360) / Math.PI : base
}
