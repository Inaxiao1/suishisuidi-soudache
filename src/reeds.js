import * as T from 'three'
import { channels, channelAt } from './valley.js'
import { randomSequence } from './render.js'

// Folded leaves of different ages grow outwards from a common rhizome.
// The darker margin is the back-lit side. Young shoots remain upright.
export function reedGeometry(random) {
  const xyz = [],
    rgb = [],
    uv = [],
    ids = []
  function add(x, y, z, color, k = 1, u = 0, v = 0) {
    xyz.push(x, y, z)
    for (const a of color) rgb.push(a * k)
    uv.push(u, v)
    return xyz.length / 3 - 1
  }
  for (let j = 0; j < 36; j++) {
    const a = j * 2.399 + 0.67 * random()
    const d = 0.37 * Math.sqrt(random())
    const x = d * Math.sin(a),
      z = d * Math.cos(a)
    const ag = a + random() * 0.971
    const growth = 0.492 + 0.71 * random()
    const height = growth * (1.176 - 0.573 * d)
    const roll = 0.097 + 0.628 * d + 0.274 * random()
    const width = 0.012 + 0.026 * random()
    const hue = random(),
      fresh = hue > 0.174
    const leaf = fresh
      ? [0.076 + 0.073 * hue, 0.211 + 0.113 * hue, 0.049 + 0.049 * random()]
      : [0.392, 0.261, 0.108]
    for (let k = 0; k <= 5; k++) {
      const t = k / 5,
        spread = roll * (t * 0.47 + 0.53 * t * t * t),
        bend = ag + 0.214 * t
      const px = x + Math.sin(bend) * spread,
        pz = z + Math.cos(bend) * spread
      const y = t * height - (0.17 + 0.68 * d) * t ** 4 * spread
      const w = (1 - t ** 2 * 0.97) * width
      for (const i of [-1, 0, 1]) {
        const q = w * (i === 0 ? -0.372 : 0),
          a = bend + t * 0.273
        const col = add(
          px + w * Math.cos(a) * i + Math.sin(a) * q,
          y,
          pz - w * Math.sin(a) * i + Math.cos(a) * q,
          leaf,
          (0.196 + t * 0.952) * (i === 0 ? 1.171 : i === 1 ? 0.887 : 1.123),
          i,
          t,
        )
        if (k && i >= 0) ids.push(col - 4, col - 3, col, col - 4, col, col - 1)
      }
    }
    if (j % 6 !== 0) continue
    const h = 1.064 + random() * 0.364
    const bands = [
      [0, 0.008],
      [0.77, 0.008],
      [0.793, 0.017],
      [0.84, 0.021],
      [0.952, 0.018],
      [0.96, 0.006],
      [1, 0.002],
    ]
    for (const [k, [t, r]] of bands.entries()) {
      const i = xyz.length / 3
      for (let m = 0; m < 5; m++) {
        const c = m * Math.PI * 0.4
        const tint = k < 2 ? [0.196, 0.248, 0.064] : [0.247, 0.126, 0.031]
        add(
          x + Math.cos(ag) * t * t * 0.104 + Math.cos(c) * r,
          t * h,
          z + Math.sin(ag) * t * t * 0.104 + Math.sin(c) * r,
          tint,
          0.62 + 0.37 * t,
          0.411,
          t,
        )
        if (k)
          ids.push(i - 5 + m, i - 5 + ((m + 1) % 5), i + m, i - 5 + ((m + 1) % 5), i + ((m + 1) % 5), i + m)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ids)
  g.computeVertexNormals()
  return g
}

export function reedBeds(root, time) {
  const { rows, cuts } = channels[1]
  const rand = randomSequence(835755)
  const models = [reedGeometry(rand), reedGeometry(rand)]
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: 0x10170d })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.now = time
    shader.vertexShader =
      'uniform float now; varying vec2 leaf;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      leaf=uv;
      vec3 site=(instanceMatrix*vec4(position,1.)).xyz;
      float bend=.047*sin(now*2.536+site.z*.63+site.x*.76)+.014*cos(now*6.282+site.x*2.68);
      transformed.xz+=vec2(.87,.512)*bend*uv.y*uv.y;
      transformed.y-=.44*smoothstep(52.,81.,distance(cameraPosition,site));
    `,
      )
    shader.fragmentShader =
      'varying vec2 leaf;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float transmission=pow(max(0.,dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(.588,-.715,-.37))),4.);
      float ridge=1.-smoothstep(.024,.073+fwidth(leaf.x),abs(leaf.x));
      outgoingLight+=diffuseColor.rgb*(.174+.67*transmission+.23*ridge);
      #include <opaque_fragment>
    `,
      )
  }
  const cursor = new T.Object3D(),
    batches = new Map()
  for (let k = 0; k < 185; k++) {
    const sign = k % 2 ? 1 : -1,
      centre = -149 + rand() * 314
    if ((centre > 7 && centre < 25) || (sign < 0 && centre > -56 && centre < -24)) continue
    if (cuts.some(([a, b]) => centre > a - 4 && centre < b + 4)) continue
    const scale = 0.633 + 0.719 * rand(),
      amount = 3 + Math.round(9 * rand())
    for (let i = 0; i < amount; i++) {
      const z = centre + rand() * 4 - 2
      const bank = channelAt(rows, z)
      if (!bank) continue
      const x = bank[sign > 0 ? 1 : 0] + (rand() * 0.984 - 0.521) * sign
      const h = scale * (0.651 + rand() * 0.629)
      const key = Math.floor(z / 31) + '/' + sign + '/' + (k % 2)
      if (!batches.has(key)) batches.set(key, { list: [], model: models[k % 2] })
      cursor.position.set(x, -0.109, z)
      cursor.scale.set(0.582 + 0.47 * scale, h, 0.644 + 0.439 * scale)
      cursor.rotation.y = rand() * Math.PI * 2
      cursor.updateMatrix()
      batches.get(key).list.push(cursor.matrix.clone())
    }
  }
  const groups = []
  for (const { list, model } of batches.values()) {
    const group = new T.InstancedMesh(model, m, list.length)
    list.forEach((mx, i) => group.setMatrixAt(i, mx))
    group.receiveShadow = true
    group.layers.set(1)
    group.computeBoundingSphere()
    root.add(group)
    groups.push(group)
  }
  let prevX = NaN,
    prevZ = NaN
  return (p) => {
    if (Number.isFinite(prevX) && (p.x - prevX) ** 2 + (p.z - prevZ) ** 2 < 9) return
    prevX = p.x
    prevZ = p.z
    for (const group of groups) {
      const { radius, center } = group.boundingSphere
      group.visible = (p.x - center.x) ** 2 + (p.z - center.z) ** 2 < (76 + radius) ** 2
    }
  }
}
