import { parts } from './kitCatalog.js'
import { kitArt } from './kitArt.js'
export function partIcon(id) {
  const it = parts[id]
  return it ? '<i class="kt-art">' + kitArt(it.k, it.t) + '</i>' : ''
}
