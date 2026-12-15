import { oilfield } from './oilfield.js'
import { furnishRoads } from './verge.js'
import { wayside } from './waysides.js'
import { inDrive } from './approaches.js'
import { branchBridge, northBridge } from './viaduct.js'
import { reservoir } from './reservoir.js'
import { pineGarden,chalet } from './pines.js'
import { orchard,barn } from './growers.js'
import { serviceHall } from './halls.js'
import { highlands, loadingCrane } from './uplands.js'
import { processYard } from './industry.js'
import { compound } from './compound.js'
import { loadingYard } from './fleet.js'
import { foothills } from './foothills.js'
import { passes, isApproach } from './passes.js'
import { gorge, lookouts } from './gorge.js'
import { riverWorks } from './riparian.js'
import { inPort, waterIntervals } from './coast.js'
import { harbourside } from './harbour.js'
import { cape } from './cape.js'
import { waterGarden } from './oasis.js'
import { exchange, spaStreet } from './market.js'
import {
  sites,
  services,
  outerExits,
  elevation,
  roadDistance,
  perimeter,
  channels,
  channelAt,
  inside,
} from './valley.js'

export function districtsOutside(api) {
  const { B, C, S, L, stone, tree, grass, rail } = api
  gorge(api, elevation)
  riverWorks(api)
  harbourside(api)
  cape(api)
  const pi = Math.PI
  // Follow the actual cliff toe with short collision segments. This includes the
  // concave bends where an axis-aligned fence would cut off a spur or expose a gap.
  for (let i = 0; i < perimeter.length; i++) {
    const [x, z] = perimeter[i],
      [a, b] = perimeter[(i + 1) % perimeter.length]
    const count = Math.ceil(Math.hypot(a - x, b - z) / 1.95)
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count
      const wall = S(
        x + t * (a - x),
        -6,
        z + t * (b - z),
        Math.abs(a - x) / count + 0.36,
        94,
        Math.abs(b - z) / count + 0.36,
        null,
      )
      wall.boundary = true
    }
  }
  // The north maintenance bridge feeds a lit portal under the spillway.
  for (const [l, r] of [
    [-179.5, -71.5],
    [-60.5, 179.5],
  ]) {
    S((l + r) / 2, -1.5, -172, r - l, 24, 12, 'slab')
    for (const z of [-178.1, -165.9]) {
      B((l + r) / 2, 15.9, z, r - l, 1.05, 0.33, 'teal')
      B((l + r) / 2, 16.74, z, r - l, 0.21, 0.39, 'gold')
    }
  }
  S(-66, 6, -172, 11, 16.5, 12, 'slab')
  B(-66, -0.06, -169, 11, 0.16, 26, 'road')
  for (let i = -14; i <= 14; i++) {
    const x = i * 12
    if (i === -5 || i === -6) continue
    S(x, -0.1, -179.1, 2.47, 22.6, 2.41, 'cement')
    B(x, 20.4, -180.5, 4.24, 2.06, 0.5, 'teal')
    B(x, 20.3, -180.79, 3.3, 0.26, 0.12, 'light')
    B(x + 5.6, 12, -178.52, 0.46, 21, 0.65, 'steel')
    if (i % 3 === 0) L(x + 5.5, 10, -178.98, 5, 2.57, '17 / ' + String(i + 15).padStart(2, '0'), 'blue', pi)
    // Buttresses on the downstream face flare out towards their foot.
    S(x - 5.9, 0, -160.1, 2.6, 7, 8.3, null)
    S(x, 0, -164.3, 9.02, 20, 2, null)
  }
  for (const side of [-1, 1]) {
    const z = -170 + 11 * side
    for (const d of [-1, 1]) {
      S(-66 + d * 6.21, 0, z, 2.12, 13, 3.7, 'cement')
      B(-66 + d * 6.21, 2, z, 2.19, 0.55, 3.81, 'gold')
      B(-66 + d * 6.21, 3.3, z, 2.19, 0.55, 3.81, 'gold')
      B(-66 + d * 5.1, 2.77, -170, 0.19, 0.24, 25, 'gold')
    }
    B(-66, 7.3, z, 14.65, 2.95, 3.71, 'teal')
    B(-66, 5.89, z, 10.41, 0.17, 3.8, 'steel')
    B(-66, 9, z, 15, 0.55, 4.2, 'steel')
    L(
      -66,
      7.35,
      z + side * 1.89,
      9.87,
      1.86,
      side < 0 ? 'N 17  /  水务总署' : '北岭观测站  /  N 17',
      'teal',
      side < 0 ? pi : 0,
    )
    B(-66 + side * 4.5, 0.035, -169, 0.22, 0.014, 26, 'gold')
    for (let j = 0; j < 6; j++) {
      B(-66 + side * 4.23, 5.12, -179 + j * 3.61, 0.26, 0.16, 2.92, 'light')
      B(-66 + side * 4.6, 0.24, -179 + j * 3.61, 0.57, 0.43, 0.54, j % 2 ? 'cream' : 'gold')
    }
  }
  B(-66, -0.1, -180.73, 11, 0.23, 4.62, 'checker')
  B(-66, 5.43, -170, 2.3, 0.2, 22, 'steel')
  for (const channel of channels) {
    const { rows, cuts = [], spans = [], ford, piers } = channel
    for (let z = rows[0][0]; z < Math.min(550,rows.at(-1)[0]); z++) {
      const [a, b] = channelAt(rows, z + 0.5)
      if (ford && z >= ford[0] && z < ford[1]) continue
      if (cuts.some(([p, q]) => z >= p && z < q)) continue
      for (const [p,q] of waterIntervals(channel,z+.5,a,b))
        S((p+q)/2,-.06,z+.5,q-p,1.43,1,null).water=true
      if(piers) continue
      for (const x of [a, b]) {
        if (spans.some(([p, q]) => x >= p && x <= q)) continue
        if (z % 3 === 0 && (!ford || z < -122 || z > 102)) {
          stone?.(x + 0.8 * Math.sin(0.62 * z), -0.19, z, 3 + Math.sin(z * 4), 1.32 + 0.42 * Math.cos(z * 3))
          const sign = x === a ? -1 : 1
          for (let j = 0; j < 4; j++)
            grass?.(
              x + sign * (1.32 + j * 0.61),
              0,
              z + Math.sin(j * z) * 2.15,
              1.75,
              1.1 + 0.55 * Math.sin(x + j),
            )
        }
      }
    }
    for(const [i,[p,q]] of cuts.entries()) {
      const z=(p+q)/2,[left,right]=channelAt(rows,z)
      branchBridge(api,(left+right)/2,z,right-left+12,q-p,i)
    }
    for(const [p,q] of spans) northBridge(api,(p+q)/2,q-p)
  }
  reservoir(api)
  passes(api)
  foothills(api)
  for (const [i, [x, z, , id, , , kind]] of sites.entries()) {
    const s = i % 2 ? 1 : -1
    const xx = (k) => x + s * k
    const yard = xx(-38)
    for(const side of [0,1]){
      if(id==='79')exchange(api,side)
      else if(id==='78')barn(api,side)
      else if(id==='73')chalet(api,side)
      else serviceHall(api,i,side)
    }

    for (let j = -3; j <= 3; j++) {
      B(x + j * 1.12, 0.024, z + 13, 0.56, 0.02, 2.86, 'cream')
      B(xx(-15), 0.024, z + j * 1.24, 2.95, 0.02, 0.48, 'cream')
    }
    compound(api,i)
    // Every compound has a different landmark and an identifiable service yard.
    if (kind === 'radio' || kind === 'wind') {
      highlands(api,yard,z+31,id)
    } else if (kind === 'tanks' || kind === 'quarry') {
      processYard(api,i,yard,z+31)
      if(id==='80')oilfield(api)
    } else if(id==='79'){
      waterGarden(api)
      spaStreet(api)
    } else if (kind === 'farm') {
      orchard(api,yard,z+31)
    } else if (kind === 'village') {
      pineGarden(api,yard,z+31)
    } else if(kind==='bus'){
      loadingYard(api,yard,z+32,id==='77')
      if(id==='81') loadingCrane(api,yard+15.51,z+17.36)
    }
  }
  for(let i=0;i<services.length;i++)wayside(api,i)
  furnishRoads(api)
  let seed = 12910
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // A patch of tall trees, undergrowth and boulders follows each humid
  // ridge. The eastern industrial plateau remains open between settlements.
  const groves = [
    [-206, -430, 114],
    [-401, -157, 87],
    [-322, 99, 129],
    [10, -475, 148],
    [211, -391, 100],
    [438, -106, 89],
    [370, 22, 95],
    [194, 185, 113],
    [245, 351, 110],
    [420, 435, 99],
    [289, -226, 70],
    [-197, 207, 89],
    [-240, -119, 80],
  ]
  for (let j = 0; j < 9800; j++) {
    const x = r() * 1080 - 540,
      z = r() * 1080 - 540
    if (
      inPort(x,z) || isApproach(x,z) ||
      (x > -273 && x < -190 && z > -138 && z < 52) ||
      lookouts.some(([a, b]) => Math.abs(x - a) < 11 && Math.abs(z - b - 4) < 17)
    )
      continue
    if (!inside(x, z) || (Math.abs(x) < 194 && Math.abs(z) < 180)) continue
    if (
      channels.some(({ rows }) => {
        const v = channelAt(rows, z)
        return v && x > v[0] - 8 && x < v[1] + 8
      })
    )
      continue
    if (sites.some(([a, b]) => Math.abs(x - a) < 66 && Math.abs(z - b) < 62)) continue
    const wooded = groves.some(([a, b, len]) => ((x - a) / len) ** 2 + ((z - b) / len) ** 2 < 1)
    if (j > 3200 && !wooded) continue
    if (
      services.some(([a, b]) => Math.abs(x - a) < 15 && Math.abs(z - b) < 12) ||
      outerExits.some((e) => Math.hypot(e.x - x, e.z - z) < 17) ||
      roadDistance(x, z) < 8 || inDrive(x,z,5.481)
    )
      continue
    const y = elevation(x, z),
      k = r()
    if (grass)
      for (let i = 1; i <= 5; i++) {
        const a = x + i * 0.93 * Math.sin(17 * x + i),
          b = z + i * 0.84 * Math.cos(37 * z + i)
        grass(a, elevation(a, b), b, 1.7 + 0.97 * Math.cos(i * z), 0.54 + 0.34 * Math.sin(i * x))
      }
    if (k < 0.22) {
      const w = 2 + r() * 6,
        h = w * (0.47 + r() * 0.42)
      stone?.(x, y, z, w, h)
      const b = S(x, y - w, z, w * 0.83, w + h * 0.68, w * 0.74, null)
      b.slope = true
    } else {
      const h = 3 + r() * (wooded ? 13 : 8)
      tree?.(x, y, z, h, k)
      if (k > 0.36) {
        const b = S(x, y - 2, z, 0.43, h + 2, 0.43, null)
        b.slope = true
      }
    }
  }
}
