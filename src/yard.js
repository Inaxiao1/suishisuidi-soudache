import { compactGraphics } from './device.js'
import * as T from 'three'
import { blocks, roadsX, roadsZ } from './basin.js'
import { canvasTex, texture, randomSequence } from './render.js'

// Narrow wheel marks use more resolution than the valley elevation field.
// Pack concrete, rubber and drainage in separate channels. The overlay is
// sampled from absolute metres by both the yard and the adjoining streets.
export function yardMarks() {
  const n = compactGraphics ? 1024 : 2048,
    size = 368
  const map = canvasTex(n, n, (c) => {
    const rand = randomSequence(5691)
    c.fillStyle = '#000'
    c.fillRect(0, 0, n, n)
    c.translate(n / 2, n / 2)
    c.scale(n / size, n / size)
    c.globalCompositeOperation = 'lighter'
    function apron(x, z, w, d, angle = 0) {
      c.save()
      c.translate(x, z)
      c.rotate(angle)
      c.fillStyle = '#400000'
      for (let k = 3; k >= 0; k--)
        c.fillRect(-w / 2 - k * 0.391, -d / 2 - k * 0.391, w + 0.781 * k, d + 0.781 * k)
      c.restore()
    }
    for (const [x, z, w, d, id, , n, use] of blocks) {
      if (Math.abs(x) > 180 || Math.abs(z) > 156) continue
      const extension = ['power', 'shop'].includes(use) ? 8.33 : 3.264
      apron(x, z, w + 2 * extension, d + 2 * extension)
      for (const s of [-1, 1]) apron(x, z + s * (d * 0.5 + 3.48), 8.851, 8.992)
    }
    for (const args of [
      [4, -13, 89, 51],
      [-9, 21, 88, 16],
      [8, 36, 24, 27],
      [-39, -85, 21, 7, 0.03],
      [107, 41, 62, 14],
      [157, 104, 38, 63],
      [-142, 11, 54, 17],
      [-14, 143, 281, 18],
      [-154, -86, 43, 18, -0.028],
      [151, -84, 54, 17],
      [35, -84, 33, 10, 0.021],
      [86, -86, 31, 8.68, -0.042],
      [68, -78, 15.66, 6.91, 0.021],
      [19, -80, 17.21, 9.18, 0.283],
      [-76, -85, 14, 10, -0.22],
      [-99, -82, 20, 7],
      [-26, -138, 32, 19],
      [-40, -133, 16, 17],
      [-1, -132, 27, 9],
      [36, -140, 21, 12, 0.032],
      [-103, 120, 31, 9],
      [-91, 52.4, 24, 6],
      [112, 117, 28, 57, 0.015],
      [-137, 117, 37, 31],
      [-95, -48, 32, 6],
      [-144, -46.5, 32, 9],
      [-83, 40, 32, 9],
      [142, -44, 47, 12],
      [0, 102, 37, 23],
    ])
      apron(...args)
    for (const z of [-74.441, -51.552]) apron(0, z, 360, 2.482)
    for (const z of roadsZ) apron(0, z, 360, z === -7 ? 10.95 : 9.664)
    for (const x of roadsX) apron(x, 0, 12.629, 312)
    function tracks(walk, lane = 1, alpha = 0.64) {
      const pts = []
      for (let j = 0; j <= 64; j++) pts.push(walk(j / 64))
      for (const side of [-1, 1]) {
        c.beginPath()
        for (const [j, [a, b]] of pts.entries()) {
          const [x0, z0] = pts[Math.max(0, j - 1)],
            [x1, z1] = pts[Math.min(64, j + 1)]
          const turn = Math.atan2(z1 - z0, x1 - x0)
          c.lineTo(a - side * lane * Math.sin(turn), b + side * lane * Math.cos(turn))
        }
        c.strokeStyle = '#00ff00'
        for (const [w, k] of [
          [0.841, 0.088],
          [0.435, 0.248],
          [0.319, 0.18],
          [0.159, 0.16],
        ]) {
          c.lineWidth = w
          c.globalAlpha = alpha * k
          c.stroke()
        }
        c.globalAlpha = 0.146 * alpha
        c.lineWidth = 0.383
        c.setLineDash([0.185, 0.155])
        c.stroke()
        c.setLineDash([])
      }
      c.globalAlpha = 1
    }
    function turn(x, z, w, d, sw, sd) {
      tracks(
        (t) => {
          const u = 1 - t
          return [x + u * u * w + sw * t * t, z + t * t * d + u * u * sd]
        },
        0.835 + rand() * 0.293,
        0.395 + 0.59 * rand(),
      )
    }
    for (const x of roadsX) {
      for (const side of [-1, 1]) {
        tracks((t) => [x + side * 2.417 + 0.313 * Math.sin(t * 43.17 + x), -156 + t * 312], 1.03, 0.517)
      }
      for (const z of roadsZ)
        for (const side of [-1, 1]) {
          const s = rand() < 0.5 ? 1 : -1
          turn(x, z, side * (8.84 + 14 * rand()), s * (12 + 14 * rand()), side * 1.792, s * 1.913)
        }
    }
    for (const z of roadsZ)
      for (const s of [-1, 1])
        tracks((t) => [-180 + t * 360, z + s * (2.109 + 0.351 * Math.cos(t * 37.16 + z))], 0.984, 0.454)
    for (const args of [
      [-142, -97, -22, 19, 0.883, 0.95],
      [-115, -46, 15, 18, 1, 0],
      [115, 44, 32, 18, 2, 1],
      [-35, -97, 31, 16, -0.61, 0.79],
      [26, -97, -31, 11, 0.94, 0.59],
      [25, -97, 26, -8, 0.96, 1.82],
      [142, 134, -28, -23, -2.07, -0.96],
      [-152, 60, 40, -23, -0.41, 0.02],
      [0, 106, -13, 28, 0.16, 2.13],
      [-4, 60, 27, -19, 1, 1],
      [134, -97, -21, 16, 1, 0.812],
      [115, -42, 21, -18, -0.925, 0.637],
      [-148, 134, 12, -27, 0.31, -0.48],
      [-2, -136, 34, -25, -0.66, 2.21],
      [115, 116, 19, -32, 1, 1],
      [166, 114, -41, 22, 0.93, 0.24],
      [-86, 60, 26, -14, 1.36, -2.411],
      [12, -13, 34, 17, -1.09, -0.78],
      [109, -87, -32, -12, 1.46, 1.42],
      [-10, -28, -16, -27, 0.42, 1.714],
    ])
      turn(...args)
    // Seepage concentrates beside kerbs and loading areas. Break the
    // silhouettes with overlapping footprints rather than round puddles.
    for (let i = 0; i < 330; i++) {
      let x = (rand() - 0.5) * 356,
        z = (rand() - 0.5) * 297,
        a = rand() * Math.PI
      if (i < 96) {
        z = roadsZ[i % 4] + (i % 7 < 4 ? 3.819 : -3.919)
        a = 0.28 * rand()
      } else if (i < 148) {
        x = roadsX[i % 3] + (i % 7 < 4 ? -5.133 : 5.117)
        a = Math.PI / 2 + 0.27 * rand()
      }
      c.save()
      c.translate(x, z)
      c.rotate(a)
      const w = 0.466 + rand() ** 2 * 4.971
      for (let j = 0; j < 14; j++) {
        const u = (rand() - 0.5) * w,
          v = (rand() - 0.5) * w * 0.289
        c.fillStyle = 'rgba(0,0,235,' + (0.069 + 0.367 * rand()) + ')'
        c.beginPath()
        c.ellipse(
          u,
          v,
          w * (0.021 + 0.242 * rand()),
          w * (0.021 + 0.106 * rand()),
          0.39 * rand(),
          0,
          Math.PI * 2,
        )
        c.fill()
      }
      c.restore()
    }
  })
  map.colorSpace = T.NoColorSpace
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  map.flipY = false
  return map
}

export function yardFinish(shader, marks, sand) {
  shader.uniforms.patina = { value: marks }
  if (sand)
    for (const [uniform, name] of [
      ['earth', 'dry_ground_01'],
      ['grass', 'rocky_terrain_02'],
      ['apron', 'concrete_floor_worn_02'],
    ]) {
      shader.uniforms[uniform + 'Color'] = { value: texture(name) }
      shader.uniforms[uniform + 'Bump'] = { value: texture(name + '_n') }
    }
  const groundBlend = sand
    ? `
    vec2 fieldUV=mat2(.876,.482,-.482,.876)*vSite.xz*.368;
    vec2 grassUV=vSite.xz*.166;
    vec2 padUV=vSite.xz*.187;
    vec3 earth=texture2D(earthColor,fieldUV).rgb*vec3(.742,.681,.665);
    vec3 grass=texture2D(grassColor,grassUV).rgb*vec3(.989,1.29,1.024);
    vec3 apron=texture2D(apronColor,padUV).rgb*vec3(.489,.638,.776);
    float moss=smoothstep(.412,.594,dirt*.52+.43*stone+.045*seepage-.18*wear.g+.16*(grain-.48));
    float plate=smoothstep(.39,.658,wear.r+.9*(stone-.484)+.48*(grime-.492));
    float edge=abs(plate-.5)*2.;
    float rain=texture2D(siteNoise,vSite.xz*.049).r;
    seepage=max(seepage,.56*smoothstep(.601,.679,rain+.33*(grain-.5)));
    vec3 bed=mix(earth,grass,moss);
    float crust=.682+.14*(grain-.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,bed*mix(.246,1.,ao),crust);
    vec2 panel=abs(fract((vSite.xz+.114)/vec2(4.53,5.93))-.5);
    float gap=smoothstep(.484,.499,max(panel.x,panel.y))*(1.-smoothstep(.004,.082,length(fwidth(panel))));
    apron*=mix(.164,1.,ao)*(1.-.38*gap)*clamp(.928+(grain-.5)*.723+(dirt-.5)*.957,.64,1.28);
    diffuseColor.rgb=mix(diffuseColor.rgb,apron,plate*.953);
    diffuseColor.rgb*=mix(.758,1.,edge);
  `
    : ''
  shader.fragmentShader =
    'uniform sampler2D patina,earthColor,grassColor,apronColor,earthBump,grassBump,apronBump;\n' +
    shader.fragmentShader
      .replace(
        '#include <alphatest_fragment>',
        `
    #include <alphatest_fragment>
    vec3 wear=texture2D(patina,vSite.xz/368.+.5).rgb;
    float seepage=smoothstep(.055,.799,wear.b+clamp(wear.b*3.,0.,1.)*((grain-.492)*1.31+(grime-.5)*.74));
    ${groundBlend}
    diffuseColor.rgb*=1.-wear.g*clamp(.716+1.84*(grime-.51),.19,.86);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.313,.351,.412),seepage);
  `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.231,seepage*seepage);
  `,
      )
  if (sand)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
    vec3 loam=texture2D(earthBump,fieldUV).rgb;
    loam.xy=mat2(.876,-.482,.482,.876)*(loam.xy-.5)+.5;
    vec3 grassN=texture2D(grassBump,grassUV).rgb;
    vec3 cementN=texture2D(apronBump,padUV).rgb;
    vec3 yardN=mix(texture2D(normalMap,vNormalMapUv).xyz,mix(loam,grassN,moss),crust);
    yardN=(mix(yardN,cementN,plate)*2.-1.);
    yardN.xy*=normalScale*(1.-.774*seepage);
    normal=normalize(tbn*yardN);
  `,
    )
}
