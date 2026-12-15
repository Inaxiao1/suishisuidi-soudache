import * as T from 'three'
import { cliffGarden } from './cliffGarden.js'
import { ramparts } from './shelves.js'
import { texture, randomSequence, mesh } from './render.js'

// Continuous closed masses with folded bands, eroded notches and a
// weathering layer projected in metres. No repeating cut edges are exposed
// when the approach is from the uphill road.
const pi = Math.PI
const bow = (t) => Math.sign(t) * Math.abs(t) ** 0.651
const squash = (n) => Math.min(1, Math.max(0, n))
export function karstGeometry() {
  const position = [],
    color = [],
    faces = []
  const rand = randomSequence(47357)
  for (const [id, [x, z, w, d, bed, top, lx, lz, slope]] of ramparts.entries()) {
    const rings = [],
      n = Math.max(36, 4 * Math.ceil((w + d) * 0.676))
    const span = top - bed
    const seed = rand() * 6.28,
      hue = 0.86 + 0.24 * rand()
    const lip = id === 13
    const sections = Math.max(3, Math.ceil(span / 2.67))
    function loop(t, r, occlusion = 1) {
      const first = position.length / 3
      for (let i = 0; i < n; i++) {
        const a = (pi * 2 * i) / n,
          c = Math.cos(a),
          s = Math.sin(a)
        const q = bow(c) * w,
          v = bow(s) * d
        const crack =
          0.059 * Math.sin(4 * a + seed + t * 1.018) +
          0.04 * Math.cos(9 * a + seed * 0.61) +
          0.017 * Math.cos(19 * a + seed)
        const under = 0.031 * Math.sin(t * 16.02 + a * 2.09 + seed) + 0.018 * Math.sin(7 * a - 3.277 * t + seed)
        const seam =
          0.049 * Math.cos((q + 0.613 * v) * 0.671 + seed) + 0.033 * Math.sin(v * 1.42 + q * 1.133 + seed)
        const warp = r * (1 + crack + under + 0.062 * (rand() - 0.5))
        const delta =
          r *
          (0.55 + 0.45 * r) *
          (0.247 * Math.cos(a * 3.052 + seed) + 0.16 * Math.sin(7 * a + seed * 0.93) + seam)
        let height = bed + t * span + delta + slope * r * v * (0.2 + 0.8 * t) + 0.089 * (rand() - 0.5)
        if (lip && t > 0.92) height = Math.min(height, 13.322) + 0.083 * Math.cos(a * 5.18)
        let px = x + lx * t + q * warp,
          pz = z + lz * t + v * warp
        // The raised bowl drains east. The lip and the cleft use one
        // continuous profile so a strand cannot emerge through a flat top.
        if (px > -269 && px < -248 && height > 12.39) {
          const u = squash((px + 269) / 18)
          const cut = Math.abs(pz + 43 - 0.993 * u)
          const depth = 1 - T.MathUtils.smoothstep(cut, 1.1 + 3.31 * u, 3.04 + 4.226 * u)
          const roof = 13.44 + 4.67 * (1 - T.MathUtils.smoothstep(px, -269, -264.4)) + 0.213 * (1 - u)
          height -= Math.max(0, height - roof) * depth
        }
        if (height < 4.273 && pz > -56 && pz < -26) {
          // Respect the headroom of the timber walkway under the lip.
          if (x < -256) px = Math.min(px, -257.223 - 0.14 * Math.sin(pz * 0.741))
          if (x > -252) px = Math.max(px, -251.672 + 0.13 * Math.sin(pz * 0.71))
        }
        position.push(px, height, pz)
        const fallDistance = Math.hypot(px + 250.36, (pz + 42.1) * 0.54)
        const wet = squash((8.62 - fallDistance) * 0.146)
        const light =
          hue *
          occlusion *
          (0.914 + seam + 0.131 * rand()) *
          (1 - 0.47 * wet) *
          (0.4 + 0.6 * squash((height + 0.65) * 0.414))
        color.push(light * (1.051 - 0.26 * wet), light * (0.91 - 0.066 * wet), light * (0.829 + 0.064 * wet))
        if (!rings.length) continue
        const k = first + i,
          j = first + ((i + 1) % n)
        faces.push(k - n, k, j - n, k, j, j - n)
      }
      rings.push(first)
    }
    loop(0, 0.011, 0.33)
    loop(0.004, 0.593, 0.523)
    loop(0.009, 0.928, 0.786)
    loop(0.041, 1.029, 0.922)
    for (let k = 1; k < sections; k++) {
      const t = Math.min(0.881 - 0.237 / sections, (k - 0.23 + 0.437 * rand()) / sections)
      const f = 0.959 + 0.132 * rand(),
        cut = rand() ** 2
      const d = 0.218 / sections
      loop(t - d, f + 0.031, 0.976)
      loop(t - 0.16 * d, f, 0.951)
      loop(t, f - 0.019 - cut * 0.032, 0.614)
      loop(t + 0.417 * d, f + 0.013 + cut * 0.026, 0.778)
      loop(t + 1.031 * d, f + 0.021 + cut * 0.024, 1.042)
    }
    loop(0.897, 1.02, 0.896)
    loop(0.941, 1.034, 1.027)
    loop(0.982, 0.962, 1.082)
    for (let j = 7; j >= 0; j--) loop(1 - 0.009 * rand(), j * 0.113 + 0.003, 1.122)
    for (const end of [rings[0], rings.at(-1)])
      for (let j = 2; j < n; j++)
        faces.push(end, end + j - (end === rings[0] ? 1 : 0), end + j - (end === rings[0] ? 0 : 1))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
export function strata(root, noise, api) {
  const stone = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.918,
    color: 0xffffff,
    side: T.DoubleSide,
  })
  stone.onBeforeCompile = (sh) => {
    sh.uniforms.sandstone = { value: texture('rock_face_03') }
    sh.uniforms.crest = { value: texture('rock_face_03_n') }
    sh.uniforms.weather = { value: noise }
    sh.vertexShader =
      'varying vec3 ledge,axis;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ledge=position;
      axis=normal;
    `,
      )
    sh.fragmentShader =
      'uniform sampler2D sandstone,crest,weather; varying vec3 ledge,axis;\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 weights=pow(abs(axis),vec3(3.3));
        weights/=max(.001,dot(weights,vec3(1.)));
        vec3 p=ledge*vec3(.121,.168,.118);
        vec3 grain=texture2D(sandstone,p.zy).rgb*weights.x
                  +texture2D(sandstone,p.xz).rgb*weights.y+texture2D(sandstone,p.xy).rgb*weights.z;
        float crack=texture2D(weather,p.xz*.116+vec2(0.,p.y*.312)).r;
        float fine=texture2D(weather,p.xz*.766+p.y*.17).r;
        float band=ledge.y+.067*ledge.z+.031*ledge.x+.833*(crack-.5)+.237*(fine-.5);
        float vein=texture2D(sandstone,vec2(p.x+p.z*.578,band*.38)).r;
        float seam=(1.-smoothstep(.016,.078,abs(fract(.417*band)-.5)))*(1.-weights.y);
        float wash=smoothstep(.227,.636,crack-.15*(1.-weights.y)+.31*(fine-.5));
        float mist=1.-smoothstep(4.,20.,length((ledge.xz-vec2(-250.24,-42.2))*vec2(1.,.731)));
        float green=mist*wash*clamp(weights.y*1.46+.149,0.,1.);
        float v=dot(grain,vec3(.3,.54,.16));
        vec3 bed=mix(grain,vec3(v),.33)*vec3(1.264,1.096,.933);
        bed*=clamp(.786+2.16*vein+.59*(fine-.55),.47,1.411);
        bed*=1.-seam*.493;
        diffuseColor.rgb*=mix(bed,bed*vec3(.451,.932,.456),green);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 nx=texture2D(crest,p.zy).xy*2.-1.;
        vec2 ny=texture2D(crest,p.xz).xy*2.-1.;
        vec2 nz=texture2D(crest,p.xy).xy*2.-1.;
        vec3 bump=vec3(0.,nx.y,nx.x)*weights.x+vec3(ny.x,0.,ny.y)*weights.y+vec3(nz,0.)*weights.z;
        normal=normalize(normal+mat3(viewMatrix)*bump*.813);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor-=mist*clamp(crack-.031,.07,.639);
      `,
        )
  }
  const geometry = karstGeometry()
  cliffGarden(geometry, api)
  const body = mesh(root, geometry, stone)
  return (p) => {
    body.visible = (p.x + 265) ** 2 + (p.z + 42) ** 2 < 450 ** 2
  }
}
