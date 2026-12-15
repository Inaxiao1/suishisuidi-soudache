import { defineMap, positionKey } from './defineMap.js'
import { spillway } from './spillway.js'
import { freezeTree } from '../immutable.js'

export { defineMap } from './defineMap.js'
export { zone } from './spillway.js'
export const currentMap = freezeTree(defineMap(spillway))
export const { points, buildings, entries, exits, containers } = currentMap
const socketIds = new Map(containers.map((c) => [positionKey(c), c.id]))
export function containerId(c) {
  return c.id ?? socketIds.get(positionKey(c))
}
