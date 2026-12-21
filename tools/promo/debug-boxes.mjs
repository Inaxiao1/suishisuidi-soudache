import { spillwayWorld } from '../../server/map.js'
const world = spillwayWorld()
const near = world.solids.filter((b) => b.left < 458 && b.right > 432 && b.top < -25 && b.bottom > -62)
const flags = (b) => Object.keys(b).filter((k) => !['left', 'right', 'top', 'bottom', 'y', 'h'].includes(k)).map((k) => k + '=' + (typeof b[k] === 'object' ? JSON.stringify(b[k]) : b[k])).join(' ')
console.log('boxes', near.length, 'isArray', Array.isArray(world.solids), 'range', typeof world.solids.range, 'terrain', JSON.stringify(world.solids.terrain))
for (const b of near.sort((a, b) => a.top - b.top)) {
  console.log([b.left, b.right, b.top, b.bottom, b.y, b.h].map((v) => (+v).toFixed(2)).join(' '), '|', flags(b))
}
