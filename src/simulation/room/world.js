import { dispatch, loadCases } from '../../dispatch.js'
import { inside } from '../../valley.js'

export function roomWorld(map, solids) {
  return Object.freeze({
    map,
    solids,
    inside,
    populate(seed) {
      const manifest = dispatch(seed)
      return { manifest, boxes: loadCases(map.containers, manifest) }
    },
  })
}
