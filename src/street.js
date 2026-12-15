import { localFrame } from './oasis.js'
import { rescueVan, maintenanceTruck } from './fleet.js'
import { blocks, roadsX, roadsZ } from './basin.js'
import { districtMaterials } from './facades.js'

// The stepped courtyards, sidewalks and marked loading bays make routes legible at eye level.
export function streets(api) {
  const {B,C,S,L,asset}=api
  const pi = Math.PI
  for (const [x, z, w, d, id, name, n, use, tone] of blocks) {
    const {B,S}=districtMaterials(api,id)
    const a = w / 2,
      b = d / 2
    const works = ['power', 'shop'].includes(use),
      clinic = use === 'ward'
    for (const s of [-1, 1]) {
      const front = z + s * (b + 1.6)
      const closeSide=+id>=71 && s===(+id%2 ? 1:-1)
      B(x, -0.039, front, w + 6, 0.11, 3.16, 'floor')
      if(!closeSide)B(x + s * (a + 1.53), -0.039, z, 3.1, 0.11, d + 0.03, 'floor')
      for (let j = -a - 2; j < a + 3; j += 2) {
        B(x + j, 0.022, front, 0.025, 0.01, 3.05, 'steel')
        if (Math.abs(j) > 3) B(x + j, 0.06, front + s * 1.51, 1.96, 0.11, 0.18, 'cement')
      }
      if(!closeSide)for (let j = -b + 1; j < b; j += 2) {
        B(x + s * (a + 1.56), 0.022, z + j, 3.06, 0.01, 0.021, 'steel')
        if (Math.abs(j) > 2) B(x + s * (a + 3), 0.06, z + j, 0.17, 0.11, 1.96, 'cement')
      }
      // Buildings that face a busy avenue have a recessed public entrance.
      if (works) {
        for (let j = -4; j <= 4; j++) B(x + j * 0.58, 0.033, front + s * 1.29, 0.27, 0.014, 0.63, 'gold', 0.45)
        for (let j = -1; j <= 1; j += 2) {
          B(x + j * 3.1, 1.61, front - s * 1.31, 0.33, 3.22, 0.28, 'steel')
          for (let t = 0; t < 6; t++)
            B(x + j * 3.1, 0.25 + t * 0.41, front - s * 1.15, 0.34, 0.17, 0.07, 'gold', 0, 0, 0.33)
        }
      } else {
        const span = n === 3 ? 11.7 : 8.6
        B(x, 3.57, front, span, 0.23, 3.45, 'slab')
        B(x, 3.69, front + s * 1.68, span + 0.1, 0.4, 0.18, tone)
        B(x, 3.41, front, 4.6, 0.1, 0.26, 'light')
        if(id!=='79')L(
          x,
          3.64,
          front + s * 1.8,
          5.52,
          0.54,
          (clinic ? '＋　' : '') + name + '　/　' + id,
          tone,
          s > 0 ? 0 : pi,
        )
        for (let j = -1; j <= 1; j += 2) {
          const cx = x + j * (span / 2 - 0.57),
            cz = front + s * 1.31
          S(cx, 0, cz, 0.49, 3.61, 0.47, 'slab')
          B(cx, 1.38, cz, 0.52, 0.39, 0.5, tone)
          B(cx, 0.21, cz, 0.57, 0.43, 0.56, 'steel')
        }
      }
      for (const t of [-1, 1]) {
        const cx = x + (a - 3.05) * t,
          cz = front - s * 0.19
        if (works) {
          B(cx, 1.39, cz - s * 1.04, 1.76, 2.46, 0.58, 'teal')
          for (let j = -5; j <= 5; j++) B(cx, 1.27 + j * 0.16, cz - s * 0.728, 1.56, 0.066, 0.072, 'black')
          C(cx + 1, 1.74, cz - s * 1.04, 0.053, 3.48, 'steel')
        } else {
          S(cx, 0, cz, 4, 0.52, 1.32, 'slab')
          B(cx, 0.55, cz, 4.04, 0.15, 1.39, 'cement')
          B(cx, 0.64, cz, 3.79, 0.053, 1.14, 'wood')
          for (const j of [-1, 0, 1])
            api.bush?.(cx+j*1.211,.58,cz,1.195,.77+.15*Math.sin(j*4+t+s),j===0?(id==='79'?1:clinic?3:2):0)
        }
      }
      if (works || use === 'lab') {
        if(id==='03'&&s<0)continue
        // External service risers with flanged joints, to distinguish the eastern works.
        for (let j = 0; j < 3; j++) {
          const cx = x + s * (a + 0.39),
            cz = z - b + 2.5 + j * 0.67
          C(cx, n * 2.05, cz, 0.226, n * 4.1, j ? 'steel' : 'rust')
          for (let v = 0; v < n; v++) C(cx, v * 4.2 + 1, cz, 0.278, 0.15, 'gold')
          C(cx - s * 0.25, n * 4.08, cz, 0.226, 0.85, 'steel', 'x')
        }
      } else if (use === 'home' || use === 'market') {
        for (const t of [-1, 1])
          for (let f = 1; f < n; f++) {
            const cx = x + t * (a - 5.3),
              cy = 4.2 * f
            B(cx, cy, front - s * 0.48, 7.7, 0.23, 2.36, 'cement')
            B(cx, cy + 0.98, front + s * 0.59, 7.68, 0.089, 0.086, 'steel')
            for (let j = -8; j <= 8; j++) B(cx + 0.46 * j, cy + 0.5, front + s * 0.59, 0.046, 1, 0.053, 'steel')
            B(cx, cy + 2.94, front - s * 0.51, 7.78, 0.098, 2.42, tone, 0, s * 0.15)
            B(cx, cy + 2.66, front + s * 0.6, 7.78, 0.24, 0.09, tone)
          }
      } else {
        for (const t of [-1, 1]) {
          const cx = x + t * (a - 2.03)
          B(cx, 5.58, front - s * 1.06, 1.99, 4.51, 0.31, tone)
          for (let j = 0; j < 3; j++) B(cx, 3.95 + j * 0.38, front - s * 0.89, 1.75, 0.12, 0.04, 'cream')
          L(cx, 6.35, front - s * 0.881, 1.94, 1.42, id, tone, s > 0 ? 0 : pi)
        }
      }
    }
  }
  // Service fleet, medical vans and on-road work zones.
  for (const [x, z, type] of [
    [-143, 38, 1],
    [-151, -46, 1],
    [-118, 16, 1],
    [-112, -89, 0],
    [-22, -99.8, 2],
    [34, -91, 0],
    [121, -38, 0],
    [106, 35, 2],
    [151, 63, 0],
    [-100, 66, 2],
    [-35, 56, 0],
    [80, 131, 2],
    [6, -45, 2],
    [4, 126, 0],
    [162, -117, 0],
    [-167, 118, 2],
    [71, -78, 2],
    [118, 117, 0],
  ])
  {
    const v=localFrame(api,x,z)
    if(type===1)rescueVan(v)
    else maintenanceTruck(v,(Math.abs(x*7+z*3)|0)%58,type===2)
  }
  // Storm grates, cement shoulders, crosswalks and adjustable lane dividers.
  for (const x of roadsX)
    for (const z of roadsZ) {
      if (x === 0 && z === -7) continue
      for (const s of [-1, 1]) {
        for (let j = -4; j <= 4; j++) B(x + j * 0.95, 0.022, z + s * 6, 0.44, 0.012, 2.26, 'cream')
        B(x, 0.024, z + s * 7.84, 9.5, 0.02, 0.14, 'gold')
        const cx = x + s * 4.69,
          cz = z + s * 10
        B(cx, 0.025, cz, 0.82, 0.036, 1.93, 'black')
        for (let j = -6; j <= 6; j++) B(cx, 0.046, cz + j * 0.14, 0.83, 0.034, 0.069, 'steel')
      }
    }
  for (const x of [-115, 115])
    for (const z of [-133, -32, 30, 83]) {
      const dir = z > 0 ? 1 : -1
      for (let j = 0; j < 4; j++) {
        const px = x + dir * (3.6 - j * 0.78),
          pz = z + j * 1.69
        B(px, 0.073, pz, 0.46, 0.084, 0.46, 'black')
        C(px, 0.31, pz, 0.158, 0.45, 'rust')
        C(px, 0.61, pz, 0.117, 0.18, 'cream')
        C(px, 0.76, pz, 0.08, 0.15, 'rust')
      }
    }
}
