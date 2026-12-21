// Select before preload totals are calculated. Input overrides on a phone
// should never change which texture set is decoded.
import { compactGraphics } from '../device.js'

const tables = [globalThis.spillwayAssets, globalThis.spillwayAssetSizes, globalThis.spillwayTransferSizes]
const compact = compactGraphics
for (const table of tables) {
  if (!table) continue
  for (const key of Object.keys(table)) {
    if (!key.startsWith('touch-')) continue
    if (compact) table[key.slice(6)] = table[key]
    delete table[key]
  }
}
