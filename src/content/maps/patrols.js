import { blocks, level, patrolRoutes } from './spillway.js'
import { freezeTree } from '../immutable.js'

// Continue the second-floor circuits through the building's other storeys.
// Keep the first post fixed. The navigation grid resolves the doorways,
// stair flights and any furniture between these inspection points.
function rounds(route) {
  const [a, b, floor] = route[0]
  if (floor !== level) return route
  const building = blocks.find(([x, z, w, d]) => Math.abs(x - a) < w / 2 && Math.abs(z - b) < d / 2)
  if (!building) return route
  const [x, z, w, d, , , storeys] = building
  const dx = Math.round(w * 0.29), dz = Math.round(d * 0.32)
  const upper = storeys === 3 ? [
    [x - dx, z + dz, level * 2], [x + dx, z - dz, level * 2],
  ] : []
  return [
    route[0], route[1], ...upper, route[2], route[3],
    [x + dx, z + dz, 0], [x, z - 1, 0], [x - dx, z - dz, 0],
  ]
}

export const patrols = freezeTree([
  [
    [-2, 2],
    [-12, 1],
    [-4, 9],
  ],
  // Sweep the yard's inner lanes. The posts cover the approach past
  // the containers without looking into the front row of the entry formation.
  [
    [-18, 9],
    [-17, 13],
    [-12, 11],
  ],
  [
    [23, 23],
    [24, 15],
    [34, 18],
  ],
  [
    [28, -20],
    [24, -26],
    [25, -15],
  ],
  [
    [-31, -11],
    [-39, -5],
    [-20, -6],
  ],
  [
    [6, -17],
    [14, -5],
    [32, -6],
  ],
  [
    [-33, 24],
    [-25, 21],
    [-24, 32],
  ],
  [
    [-15, -33],
    [-37, -29],
    [-8, -27],
  ],
  [
    [5, -29],
    [15, -32],
    [14, -17],
  ],
  ...patrolRoutes.map(rounds),
  // Administrative centre: boardroom, accounts and public reception.
  [[2, -118, 8.4], [-4, -129, 8.4], [3, -121, 4.2], [-3, -112, 4.2], [-5, -127], [4, -114]],
  // Laboratory, sanatorium, riverside lodging, east convoy and pump house.
  [[84, -126], [99, -113], [98, -129, 4.2], [80, -115, 4.2]],
  [[-12, -431, 4.2], [6, -447, 4.2], [7, -431], [-12, -447]],
  [[221, -215], [238, -201], [232, -217, 4.2], [219, -216, 4.2]],
  [[400, 55, 4.2], [384, 71, 4.2], [384, 55], [395, 71]],
  [[374, -218], [357, -202], [357, -218, 4.2], [374, -202, 4.2]],
])
