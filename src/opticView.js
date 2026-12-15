// Client display only. No camera zoom or reticle fields are sent to the room.
const scales = [1, 1, 1, 3, 2, 1, 8]
export function opticalPower(p) {
  const tier = p.gear?.optic
  if (p.slot || !p.gear?.weapon) return 1
  return tier === 4 && p.alternateView ? 4 : (scales[tier] ?? 1)
}
export function switchView(p) {
  if (p.slot || !p.gear?.weapon || p.gear.optic !== 4) return false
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
  if (p.gear?.optic !== 4) p.alternateView = false
  const blend = zoomAlpha(p)
  const q =
    desired === 1 || blend === 0
      ? desired
      : desired + ((p.zoomScale ?? desired) - desired) * Math.exp(-dt * 28)
  p.zoomScale = Math.abs(q - desired) < 0.002 ? desired : q
  p.zoomRatio = 1 + blend * (p.zoomScale - 1)
}
export function cameraFov(base, scale) {
  return scale > 1 ? (Math.atan(Math.tan((base * Math.PI) / 360) / scale) * 360) / Math.PI : base
}
