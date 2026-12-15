// Coordinates in inventory space. A large item has to fit inside one whole
// compartment. Gaps between them have no hit target and use no capacity.
export const dividedCarrier = 'divided'
const smallRig = Object.freeze(
  [
    { x: 0, y: 0, w: 1, h: 2 },
    { x: 1, y: 0, w: 3, h: 1 },
    { x: 4, y: 0, w: 1, h: 2 },
    { x: 1, y: 1, w: 1, h: 2 },
    { x: 2, y: 1, w: 1, h: 2 },
    { x: 3, y: 1, w: 1, h: 2 },
  ].map(Object.freeze),
)
export function carrierGrids(owner, rig, pocket, safe, tier) {
  if (owner.carrierLayout !== dividedCarrier) return
  if (tier === 1) Object.assign(rig, { cols: 5, rows: 3, sections: smallRig })
  pocket.cols = 5
  safe.cols = safe.rows = 3
}
export function sectionAt(grid, x, y, w = 1, h = 1) {
  return grid.sections?.find((r) => x >= r.x && x + w <= r.x + r.w && y >= r.y && y + h <= r.y + r.h)
}
export const slotCount = (d) => d.sections?.reduce((n, r) => n + r.w * r.h, 0) ?? d.cols * d.rows
