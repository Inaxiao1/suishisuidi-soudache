import { readFileSync } from 'node:fs'
import { caseBounds } from '../src/content/maps/furnishing.js'
import { containers } from '../src/content/maps/index.js'
import { landscape } from '../src/terrain.js'
import { indexTerrain } from '../src/transit.js'

// An exported in-game collision snapshot includes the old yard's additional
// cover. The headless fallback deliberately tests without that cover.
export function collisionMap() {
  if (process.env.SPILLWAY_COLLISIONS) {
    const { boxes, steps } = JSON.parse(readFileSync(process.env.SPILLWAY_COLLISIONS, 'utf8'))
    return indexTerrain(boxes, { steps, valley: true })
  }
  const boxes = []
  const add = (x, z, w, d, h, y = 0) => {
    const rect = { x, z, w, d, h, y, left: x - w / 2, right: x + w / 2, top: z - d / 2, bottom: z + d / 2 }
    boxes.push(rect)
    return rect
  }
  const features = landscape({ B() {}, L() {}, C() {}, asset() {} }, add)
  for (const c of containers) add(...caseBounds(c)).socket = c.id
  return indexTerrain(boxes, features)
}
