import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { verifyBake } from './collision.js'
import { currentMap } from '../src/content/maps/index.js'
import { indexTerrain } from '../src/transit.js'
import { roomWorld } from '../src/simulation/room/world.js'

// Load the immutable geometry once per process. Each room owns its loot,
// actors, timers and manifest. A missing bake must not create an empty world.
export function readCollision(map, bytes) {
  const raw = JSON.parse(gunzipSync(bytes))
  verifyBake(raw, map)
  for (const box of raw.boxes) Object.freeze(box)
  for (const step of raw.steps) Object.freeze(step)
  const features = Object.freeze({ steps: Object.freeze(raw.steps), valley: true })
  return Object.freeze(indexTerrain(raw.boxes, features))
}
let cached
export function spillwayWorld() {
  if (cached) return cached
  const map = currentMap
  const baked = readFileSync(new URL('./maps/' + map.id + '.v' + map.version + '.json.gz', import.meta.url))
  cached = roomWorld(map, readCollision(map, baked))
  return cached
}
