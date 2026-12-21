import * as T from 'three'
import { bar, box, cyl, group, mesh } from './render.js'

// The escort scan includes the crown and carrier in its one weighted mesh.
// Work in rest metres before skinning. Neither the rig nor its shared base
// geometry is edited, so a light sentry can stand beside an armored guard.
export const guardFit = `
  vec3 at = vRest;
  if(capDye.w < 0.){
    float crown = smoothstep(1.646,1.684,at.y);
    float ear = smoothstep(1.57,1.614,at.y)*smoothstep(.072,.109,abs(at.x));
    float back = smoothstep(1.56,1.622,at.y)*(1.-smoothstep(-.045,.0,at.z));
    transformed.x -= at.x * (.135*crown+.215*ear);
    transformed.y -= max(0.,at.y-1.661)*.5;
    transformed.y += .018*back*(1.-crown);
    transformed.z -= (at.z-.032)*(.225*crown+.095*ear+.21*back);
  }
  if(coatDye.w < 0.){
    float body = (1.-smoothstep(.13,.185,abs(at.x)))*smoothstep(.96,1.065,at.y)
      *(1.-smoothstep(1.32,1.47,at.y));
    transformed.z -= sign(at.z)*max(0.,abs(at.z)-.095)*.55*body;
  }
`

export const guardFabric = `
  // Leave the face, bare neck and sleeves untouched.
  float crownLine = 1.676-.063*smoothstep(.068,.105,x)-.062*(1.-smoothstep(-.054,.01,at.z));
  float crown = smoothstep(crownLine-.003,crownLine+.003,at.y);
  float chest = smoothstep(1.012,1.064,at.y)*(1.-smoothstep(1.39,1.46,at.y))
    *(1.-smoothstep(.125,.181,x));
  vec3 coat = gray*coatDye.rgb;
  if(coatDye.w<0.) coat=(.063+.85*gray)*coatDye.rgb+.28*albedo;
  suit=mix(suit,coat,chest*abs(coatDye.w));
  vec3 fabric=(.07+.74*gray)*capDye.rgb;
  if(capDye.w<0.) fabric=(.28+.15*gray)*capDye.rgb;
  suit=mix(suit,fabric,crown*abs(capDye.w));
  float shade=smoothstep(1.51,1.684,at.y)*(1.-crown)*smoothstep(.032,.118,at.z);
  suit*=1.-.44*shade;
`

// Curved cloth and rubber panels are batched with the attachment at spawn.
function panel(g, m, cols, rows, point) {
  const position = [], uv = [], triangles = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows
      position.push(...point(u, v))
      uv.push(u, v)
      if (i && j) {
        const d = j * (cols + 1) + i, a = d - cols - 2
        triangles.push(a, a + 1, d - 1, a + 1, d, d - 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  mesh(g, geo, m)
}

function fieldCap(g, m) {
  const crown = (u, v) => {
    const angle = u * 2 * Math.PI, phi = v * Math.PI * 0.5
    const front = Math.cos(angle), radius = Math.cos(phi) ** 0.77
    const hem = 1.631 + 0.046 * Math.max(0, front) ** 2
    const cloth = 1 - 0.015 * Math.cos(6 * angle) * Math.sin(2 * phi)
    return [0.101 * Math.sin(angle) * radius * cloth, hem + (1.762 - hem) * Math.sin(phi),
      0.024 + 0.128 * front * radius * cloth]
  }
  panel(g, m.web, 36, 10, crown)
  const band = (u, v) => {
    const [x, y, z] = crown(u, v)
    return [x * 1.021, y, z + (z - 0.024) * 0.021]
  }
  panel(g, m.vest, 36, 3, (u, v) => band(u, v * 0.081))
  // Sewn blank hook-and-loop patch following the front two fabric panels.
  panel(g, m.edge, 10, 5, (u, v) => band(0.135 * (u - 0.5), 0.115 + 0.281 * v))
  panel(g, m.vest, 10, 5, (u, v) => {
    const [x, y, z] = band(0.119 * (u - 0.5), 0.137 + 0.235 * v)
    return [x, y, z + 0.0014]
  })
  for (let i = 0; i < 36; i++) {
    bar(g, crown(i / 36, 0), crown((i + 1) / 36, 0), 0.0036, m.edge, 6)
    if (i % 6 === 0) {
      for (let j = 0; j < 10; j++)
        bar(g, crown(i / 36, j / 10), crown(i / 36, (j + 1) / 10), 0.0013, m.edge, 5)
    }
  }
  cyl(g, 0, 1.762, 0.024, 0.009, 0.005, m.web)
  const v = [], uv = [], indices = []
  const edge = []
  for (let i = 0; i <= 24; i++) {
    const u = i / 12 - 1, drop = u * u, x = u * 0.088
    const y = 1.684 - drop * 0.027
    const z = 0.122 + Math.sqrt(1 - drop) * 0.098
    const j = v.length / 3
    v.push(x, y, 0.067, x, y - 0.009, z, x, y - 0.015, z, x, y - 0.006, 0.067)
    uv.push(u, 0, u, z * 4, u, z * 4 + 0.04, u, 0.04)
    edge.push([x, y - 0.01, z])
    if (i) {
      for (let k = 0; k < 4; k++) {
        const a = j + k, b = j + (k+1)%4
        indices.push(a-4,b-4,a,b-4,b,a)
      }
      bar(g, edge[i-1], edge[i], 0.0026, m.edge, 6)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  mesh(g, geo, m.web)
}

function reinforcement(g, m) {
  for (const side of [-1, 1]) {
    const pad = group(g, side * 0.105, 1.401, 0.04)
    pad.rotation.set(-0.43, 0, -side * 0.28)
    box(pad, 0, 0, 0, 0.079, 0.051, 0.196, m.edge, 0.018)
    box(pad, 0, 0.018, 0, 0.071, 0.035, 0.187, m.vest, 0.014)
    for (const z of [-0.032, 0.03]) box(pad, 0, 0.035, z, 0.072, 0.007, 0.018, m.web, 0.002)
    const collar = group(g, side * 0.086, 1.447, -0.012)
    collar.rotation.set(0.06, side * 0.34, -side * 0.23)
    box(collar, 0, 0, 0, 0.039, 0.089, 0.142, m.edge, 0.013)
    box(collar, side * 0.017, 0, 0, 0.021, 0.079, 0.124, m.web, 0.009)
    const flank = group(g, side * 0.154, 1.177, -0.036)
    flank.rotation.y = side * 0.17
    box(flank, 0, 0, 0, 0.045, 0.166, 0.21, m.edge, 0.014)
    for (let i = -1; i <= 1; i++) {
      box(flank, side * 0.021, i * 0.04, 0, 0.014, 0.024, 0.185, m.web, 0.004)
    }
  }
  box(g, 0, 1.448, -0.092, 0.174, 0.1, 0.046, m.edge, 0.018)
  box(g, 0, 1.243, 0.147, 0.218, 0.201, 0.041, m.vest, 0.016)
  for (const x of [-0.074, 0, 0.074])
    for (let j = 0; j < 2; j++)
      box(g, x, 1.244 - j * 0.03, 0.171, 0.069, 0.019, 0.007, m.web, 0.002)
}

function visor(g, m) {
  // One wrap-around lens, cut high over the nose. The soft seal slopes
  // back towards the temples and meets the ear cups at either side.
  const glass = new T.MeshStandardMaterial({ color: 0x142127, metalness: 0.38, roughness: 0.19 })
  const curve = (u, v, lens) => {
    const t = 2 * u - 1, end = Math.abs(t)
    const bridge = 0.014 * Math.exp(-t * t * 41)
    const lip = 0.009 * end ** 8
    const bevel = lens ? 0.005 : 0
    const x = t * (0.091 - bevel - 0.009 * (v - 0.58) ** 2)
    const low = 1.623 + bridge + lip + 0.008 * end + bevel
    const high = 1.679 - 0.005 * t * t - lip - bevel
    return [x, low + (high - low) * v, 0.166 - 6.5 * x * x + bevel - 0.013 * (v - 0.54) ** 2]
  }
  panel(g, m.edge, 24, 6, (u, v) => curve(u, v, false))
  panel(g, glass, 24, 6, (u, v) => curve(u, v, true))
  for (const v of [0, 1]) {
    for (let i = 0; i < 24; i++)
      bar(g, curve(i / 24, v, false), curve((i + 1) / 24, v, false), 0.0043, m.buckle, 6)
  }
  for (const side of [-1, 1]) {
    const temple = group(g, side * 0.092, 1.661, 0.1)
    temple.rotation.set(0, side * 0.56, side * 0.08)
    box(temple, 0, 0, 0, 0.05, 0.047, 0.021, m.edge, 0.006)
    cyl(temple, 0, 0, 0.013, 0.013, 0.01, m.metal, 'z')
  }
}

export function patrolOutfit(anchor, bones, m, dyes, { helmet, vest, pack, cable }) {
  const peak = anchor(bones.Head, g => fieldCap(g, m))
  const goggles = anchor(bones.Head, g => visor(g, m))
  const pads = anchor(bones.Spine, g => reinforcement(g, m))
  for (const [name, part] of Object.entries({ helmet, vest, pack, peak, goggles, pads })) {
    part.name = 'Guard-' + name
    part.userData.outfitSocket = true
  }
  const cloth = [
    [0.29,0.34,0.28,-1], [0.65,0.59,0.4,0.7], [0.34,0.43,0.29,0.78],
    [0.18,0.24,0.26,0.91], [0.11,0.135,0.15,0.94],
  ]
  return (gear) => {
    const head = gear.helmet || 0, body = gear.vest || 0
    dyes.capDye.value.set(...cloth[Math.min(4, head)])
    dyes.coatDye.value.set(...cloth[Math.min(4, body)])
    helmet.visible = head > 0
    peak.visible = !head
    goggles.visible = head >= 3
    vest.visible = body > 0 || !!gear.rig
    pads.visible = body >= 3
    cable.visible = helmet.visible && vest.visible
    pack.visible = !!gear.pack
  }
}
