import { ammunition } from './content/ammunition.js'
// Dedicated renders for supplies which used to share a generic atlas tile.
// The legacy tile remains part of the loot data and save format.
const fieldTiles = new Map([
  'ammo', 'aid', 'kit', 'plate',
  'alloy', 'relay', 'drive', 'power',
  'cable', 'chronos', 'core', 'pass',
].map((id, index) => [id, index]))

export function supplyIcon(id, fallback) {
  const box = ammunition[id]
  if (box) id = 'ammo'
  const stamp = box ? ` data-caliber="${box.caliber}" data-level="${box.level}"` : ''
  const field = fieldTiles.has(id)
  const index = field ? fieldTiles.get(id) : fallback
  const x = (index % 4) * 100 / 3
  const y = Math.floor(index / 4) * 100 / (field ? 2 : 3)
  return `<i class="atlas${field ? ' field-supply' : ''}" aria-hidden="true"${stamp} style="--u:${x}%;--v:${y}%"></i>`
}
