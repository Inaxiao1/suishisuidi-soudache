import { gatePanel } from './gate.js'
import { fileCase, softContainer } from './containers.js'
import { currentMap, exits } from './content/maps/index.js'
import { indexTerrain } from './transit.js'
import { expand } from './works.js'
import * as T from 'three'
import {
  PI,
  V,
  randomSequence,
  mat,
  pbr,
  group,
  model,
  mesh,
  box,
  cyl,
  bar,
  plane,
  label,
  batch,
  canvasTex,
} from './render.js'

export { exits, points, buildings, zone } from './content/maps/index.js'
export function createWorld(scene) {
  const rnd = randomSequence(2306),
    rand = (a, b) => a + (b - a) * rnd()
  const arch = group(scene),
    items = group(scene),
    props = group(scene),
    solids = [],
    map = [],
    cases = []
  const slab = pbr('concrete_slab_wall_02', 0xfffefa, 6, 0.7)
  const cement = pbr('concrete_wall_004', 0xfffcf2, 4, 0.85)
  const floor = pbr('concrete_floor_worn_02', 0xcbe3ff, 5, 0.7)
  const checker = pbr('metal_plate', 0xc7d3ec, 1.84, 1.05, 0.41, 0.67)
  const road = pbr('asphalt_02', 0xdfe5ed, 4.6, 1.05)
  const gravel = pbr('sandy_gravel', 0xf2d9b5, 4, 0.85)
  const pavers = pbr('cobblestone_square', 0xfff1eb, 4.85, 0.83, 0.04, 0.56)
  const sandstone = pbr('sandstone_blocks_04', 0xffd4b7, 4.48, 0.79)
  const ivory = pbr('concrete_wall_004', 0xffebce, 3.2, 0.49)
  ivory.color.multiplyScalar(1.56)
  const plaster = pbr('concrete_wall_004', 0xffbc95, 3.54, 0.44)
  plaster.color.multiplyScalar(1.31)
  const stone = pbr('rock_face_03', 0xffedd8, 8, 1)
  const wood = pbr('plywood', 0xfff0d1, 1.5, 0.85)
  const steel = mat(0x454e51, 0.51, 0.56),
    black = mat(0x232c32, 0.5, 0.68)
  const bronze = mat(0x936343, 0.46, 0.49),
    safety = mat(0xe6a435, 0.25, 0.55)
  const red = pbr('rusty_painted_metal', 0xffc9b3, 2.7, 0.8, 0.32)
  red.color.multiplyScalar(1.88)
  const sage = pbr('green_metal_rust', 0xeaffd1, 2, 0.6, 0.27)
  const blue = pbr('concrete_wall_004', 0x5bbbe1, 3.5, 0.64)
  const ochre = pbr('concrete_wall_004', 0xffa63a, 3.2, 0.6)
  ochre.color.multiplyScalar(1.8)
  const teal = mat(0x204856, 0.31, 0.64),
    cream = mat(0xc6bfaa, 0.32, 0.53)
  const glass = mat(0x284151, 0.74, 0.23, { envMapIntensity: 1.25 })
  const orange = mat(0xd25725, 0.35, 0.58),
    wire = mat(0x272626, 0.2, 0.8)
  // Uneven weathering is continuous over merged wall, trim and container meshes.
  const textureNoise = canvasTex(512, 512, (c, w, h) => {
    const r = randomSequence(543)
    c.fillStyle = '#808080'
    c.fillRect(0, 0, w, h)
    for (let s = 64; s >= 1; s /= 2) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = w / s
      const g = tile.getContext('2d')
      for (let i = 0; i < w / s; i++)
        for (let j = 0; j < w / s; j++) {
          const v = Math.floor(r() * 256)
          g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
          g.fillRect(i, j, 1, 1)
        }
      c.globalAlpha = 0.34
      c.drawImage(tile, 0, 0, w, h)
    }
  })
  textureNoise.colorSpace = T.NoColorSpace
  textureNoise.wrapS = textureNoise.wrapT = T.RepeatWrapping
  for (const material of [
    slab,
    cement,
    floor,
    road,
    ochre,
    blue,
    red,
    teal,
    steel,
    sage,
    cream,
    wood,
    safety,
    black,
  ]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.wear = { value: textureNoise }
      shader.vertexShader =
        'varying vec3 surface;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nsurface = (modelMatrix * vec4(position,1.)).xyz;',
        )
      shader.fragmentShader =
        'uniform sampler2D wear; varying vec3 surface;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec2 domain=vec2(surface.x+surface.z*.81,surface.y*.8+surface.z*.51);
        float layer = texture2D(wear,domain*.23).r;
        float small = texture2D(wear,domain*1.24).r;
        float streak = texture2D(wear,vec2(domain.x*.54,surface.y*.058)).r;
        float base = 1.-smoothstep(0.,.34+layer*.76,surface.y);
        diffuseColor.rgb*=clamp(1.+(layer-.5)*1.32+(small-.5)*.91+(.54-streak)*.84,.46,1.32);
        diffuseColor.rgb*=1.-base*.43*smoothstep(.24,.75,streak);
        diffuseColor.rgb+=vec3(.09,.061,.04)*base*smoothstep(.57,.82,small);
      `,
        )
    }
  }
  const light = new T.MeshBasicMaterial({ color: new T.Color(3, 2.6, 1.9) })
  const B = (...a) => box(arch, ...a),
    C = (...a) => cyl(arch, ...a),
    L = (...a) => label(arch, ...a)
  const add = (x, z, w, d, h = 10, y = 0, kind = 1) => {
    const rect = {
      x,
      z,
      w,
      d,
      y,
      h,
      kind,
      left: x - w / 2,
      right: x + w / 2,
      top: z - d / 2,
      bottom: z + d / 2,
    }
    solids.push(rect)
    if (kind) map.push(rect)
    return rect
  }
  const obstacle = (x, z, w, h, d, m, r = 0) => {
    add(x, z, w, d, h)
    return B(x, h / 2, z, w, h, d, m, r)
  }
  const soot = canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 7, 64, 64, 64)
    g.addColorStop(0, 'rgba(12,9,4,.64)')
    g.addColorStop(0.52, 'rgba(18,13,7,.3)')
    g.addColorStop(1, 'rgba(23,15,10,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const ao = new T.MeshBasicMaterial({ map: soot, transparent: true, depthWrite: false })
  function shadow(x, z, w, d, y = 0.024) {
    return plane(arch, x, y, z, w, d, ao, 0, true)
  }
  // The central road runs north, with two side lanes and service aprons.
  B(0, -0.09, 0, 12, 0.18, 87, road)
  B(0, -0.106, -7, 94, 0.2, 10, road)
  for (let dir of [-1, 1]) {
    B(dir * 24.95, -0.11, 0, 37.9, 0.2, 84, floor)
    for (let z = -40; z < 42; z += 2.01) {
      if (Math.abs(z + 7) < 5 || Math.abs(z - 20) < 4) continue
      B(dir * 6, 0.059, z, 0.27, 0.14, 1.98, slab, 0.027)
    }
    for (let z = -41; z < 43; z += 4) {
      if (rnd() > 0.14) B(dir * 4.94, 0.002, z, 0.102, 0.004, 3.85, ochre)
    }
    for (let i = 0; i < 11; i++) B(dir * 27, -0.003, i * 7.7 - 39, 33, 0.006, 0.026, 0x433e37)
    for (let i = 0; i < 8; i++) B(dir * (6.4 + i * 5.3), -0.003, 0, 0.023, 0.006, 84, 0x483e32)
  }
  for (let z = -39; z < 42; z += 5.9) B(0, 0.003, z, 0.127, 0.005, 2.65, cream)
  for (let z of [22, -1, -14, -29]) {
    for (let i = 0; i < 9; i++) B(i * 1.05 - 4.2, 0.004, z, 0.47, 0.005, 1.56, cement)
    B(0, 0.004, z + 1.25, 9.1, 0.005, 0.13, ochre)
  }
  for (let i = 0; i < 80; i++) shadow(rand(-40, 40), rand(-38, 38), rand(0.2, 2), rand(0.3, 1.9), 0.009)
  // Cast concrete weathers slightly differently on each section of the dam.
  const bands = Array.from({ length: 90 }, () => rand(-1, 1))
  for (const s of [-1, 1]) {
    for (const [z, len] of [
      [-30, 22],
      [10, 17],
      [35, 12],
    ]) {
      obstacle(46 * s, z, 0.55, 3.25, len, slab)
      for (let j = -len / 2; j <= len / 2; j += 5) B(45.7 * s, 1.77, z + j, 0.68, 3.6, 0.58, cement)
    }
    for (const x of [-25, 25]) obstacle(x, 42 * s, 21, 2.62, 0.6, slab)
  }
  const terrain = expand(scene, arch, props, add, solids, {
    pavers,
    sandstone,
    ivory,
    plaster,
    bronze,
    safety,
    orange,
    slab,
    cement,
    floor,
    checker,
    road,
    gravel,
    stone,
    wood,
    steel,
    black,
    red,
    blue,
    sage,
    ochre,
    teal,
    cream,
    light,
    noise: textureNoise,
  })
  for (let i = 0; i < bands.length; i++) {
    const x = (i - 44.5) * 3.96
    if (Math.abs(x + 66) < 8) continue
    const length = 3.4 + bands[i] * 1.27
    B(x, 22.65, -177.52, 0.29, 0.43, length, steel)
  }
  B(0, 22, -165.7, 359, 1.25, 4, cement)
  B(0, 22.8, -165.2, 359, 0.23, 5.2, steel)
  for (let i = -14; i <= 14; i++) {
    const x = i * 12
    if (i === -5 || i === -6) continue
    B(x, 10, -165.0, 8.7, 20, 1.5, black)
    for (let j = 0; j < 5; j++) B(x, 4 + j * 3.2, -164.0, 8.8, 2.97, 1, teal)
    B(x - 5.9, 10, -161.0, 2.55, 27, 7, slab).rotation.x = -0.235
    B(x - 5.9, 22, -163.5, 3.15, 3.5, 5, cement)
    B(x - 5.9, 24.4, -163.0, 2.2, 1.65, 3.2, steel)
    B(x - 5.9, 25.3, -163.0, 3, 0.23, 4, cream)
    for (let v of [-1, 1]) B(x + v * 4.1, 11, -163.1, 0.48, 21, 1, cement)
    L(x, 17.8, -163.38, 4, 1.55, 'S  ' + String(12 + i).padStart(2, '0'), '#dfdad1')
  }
  function railing(x, y, z, len, alongX = true) {
    for (let h of [0.48, 1]) B(x, y + h, z, alongX ? len : 0.055, 0.056, alongX ? 0.055 : len, safety)
    const count = Math.ceil(len / 2)
    for (let j = 0; j <= count; j++) {
      let d = len * (j / count - 0.5)
      B(x + (alongX ? d : 0), y + 0.52, z + (alongX ? 0 : d), 0.066, 1.08, 0.066, safety)
    }
  }
  railing(0, 22.94, -162.8, 350)
  function crane(x, z, start, span) {
    const top = start + 16
    for (let side of [-1, 1]) {
      for (let k of [-1, 1]) B(x + side * 0.81, start + 8, z + k * 0.8, 0.2, 16, 0.2, orange)
      for (let i = 0; i < 8; i++) {
        const h = start + i * 2
        bar(arch, [x - 0.81, h, z + 0.8 * side], [x + 0.81, h + 2, z + 0.8 * side], 0.081, orange)
        bar(arch, [x + side * 0.81, h, z - 0.8], [x + side * 0.81, h + 2, z + 0.8], 0.081, orange)
        B(x, h, z + side * 0.8, 1.7, 0.12, 0.14, orange)
      }
      B(x - span * 0.26, top, z + side * 0.72, span, 0.2, 0.2, orange)
      bar(arch, [x, top + 4.2, z], [x - span * 0.67, top, z + 0.72 * side], 0.047, steel)
      bar(arch, [x, top + 4.2, z], [x + span * 0.2, top, z + 0.72 * side], 0.047, steel)
    }
    B(x - span * 0.26, top + 1.15, z, span, 0.18, 0.18, orange)
    for (let i = 0; i < span; i += 1.55)
      for (let side of [-1, 1]) {
        bar(
          arch,
          [x + span * 0.24 - i, top, z + 0.72 * side],
          [x + span * 0.24 - i - 0.8, top + 1.15, z],
          0.066,
          orange,
        )
      }
    B(x, top + 2, z, 0.29, 4.5, 0.29, orange)
    B(x + span * 0.18, top - 0.45, z, 3.1, 1.23, 1.92, cement)
    B(x - 1.36, top - 0.98, z, 1.85, 1.84, 1.95, cream)
    B(x - 1.36, top - 0.82, z + 0.99, 1.65, 1.06, 0.09, glass)
    for (let k of [-0.12, 0.12]) C(x - span * 0.55 + k, top - 3, z, 0.031, 6, wire)
    B(x - span * 0.55, top - 6, z, 0.57, 0.81, 0.41, safety)
  }
  crane(25, -44, 0, 34)
  add(25, -44, 1.9, 1.9, 16)
  crane(-26, -142, 0, 39)
  add(-26, -142, 1.92, 1.92, 16)
  // The control room is clad on the interior side of the existing collision shell.
  const cladding = mat(0xdde8e8, 0.13, 0.38)
  const enamel = mat(0x168c9c, 0.35, 0.31)
  const strip = new T.MeshBasicMaterial({ color: new T.Color(1.35, 3, 3.7) })
  const consoleFace = new T.MeshBasicMaterial({
    map: canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#071822'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#133748'
      for (let x = 0; x < w; x += 24) c.fillRect(x, 0, 1, h)
      for (let y = 0; y < h; y += 24) c.fillRect(0, y, w, 1)
      c.fillStyle = '#dcffff'
      c.font = 'bold 32px monospace'
      c.fillText('HYDRA    /    CONTROL     04', 36, 55)
      c.font = '18px monospace'
      for (let j = 0; j < 4; j++) {
        c.fillStyle = j === 3 ? '#ffb946' : '#6cfbe4'
        c.fillText('SYS   0' + (j + 1) + '   ' + (82 - j * 7) + '%', 32, 129 + 90 * j)
        for (let i = 0; i < 48; i++)
          c.fillRect(33 + i * 11, 145 + j * 90, 7, 10 + 7 * Math.sin(i * 0.37 + j) + (i % 5))
        c.strokeStyle = c.fillStyle
        c.lineWidth = 2
        c.beginPath()
        for (let i = 0; i <= 240; i++)
          c.lineTo(640 + i * 1.4, 125 + j * 90 + 14 * Math.sin(i * 0.07 + j) + 6 * Math.sin(i * 0.15 + j))
        c.stroke()
      }
    }),
  })
  function controlRoom(x, z, w, d) {
    B(x, 0.001, z, w - 0.61, 0.02, d - 0.61, mat(0x688393, 0.23, 0.37))
    for (let i = -4; i <= 4; i++) B(x + i * 2, 0.012, z, 0.014, 0.002, d - 0.61, teal)
    for (let i = -3; i <= 3; i++) B(x, 0.012, z + i * 2, w - 0.61, 0.002, 0.015, teal)
    B(x, 6.35, z, w - 0.4, 0.22, d - 0.4, teal)
    for (let i = -4; i <= 4; i++) {
      B(x + i * 2, 6.16, z, 1.97, 0.16, d - 0.61, cladding)
      for (let k of [-1, 1]) B(x + i * 2, 6.04, z + k * 5.6, 1.8, 0.08, 0.18, strip)
    }
    for (const k of [-1, 1]) {
      const face = z + k * (d / 2 - 0.3),
        side = x + k * (w / 2 - 0.33)
      B(x, 4.88, face, w - 0.72, 1.3, 0.15, teal)
      B(x, 4.31, face - 0.09 * k, 5.32, 0.065, 0.052, strip)
      B(side, 4.36, z, 0.1, 0.082, d - 0.73, strip)
      B(x + k * 2.12, 0.015, z, 0.13, 0.004, d - 0.61, enamel)
      B(x + k * 2.29, 0.015, z, 0.035, 0.004, d - 0.61, cladding)
      B(x + k * 4.8, 5.38, z, 0.17, 0.17, d - 0.54, steel)
      B(x + k * 4.8, 5.27, z, 0.091, 0.055, d - 0.54, strip)
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const px = x + dir * (3.4 + 1.27 * i)
          B(px, 2.25, face, 1.248, 3.96, 0.119, cladding, 0.021)
          B(px, 1.02, face - k * 0.069, 1.24, 0.13, 0.022, enamel)
          B(px, 0.22, face - k * 0.056, 1.24, 0.41, 0.065, teal)
          B(px, 3.52, face - k * 0.07, 1.24, 0.019, 0.024, steel)
        }
        const px = x + dir * 2.87
        B(px, 2.16, face - k * 0.094, 0.084, 3.85, 0.033, strip)
        for (let i = 0; i < 4; i++) {
          const pz = z + dir * (3.12 + 1.14 * i)
          B(side, 2.22, pz, 0.11, 4.21, 1.117, cladding, 0.019)
          B(side - 0.06 * k, 1.03, pz, 0.033, 0.115, 1.11, enamel)
          B(side - 0.06 * k, 0.26, pz, 0.04, 0.42, 1.11, teal)
        }
        const py = face - 0.116 * k
        B(x + dir * 5.49, 2.28, py, 3.42, 1.83, 0.117, black, 0.04)
        plane(arch, x + dir * 5.49, 2.28, py - 0.061 * k, 3.25, 1.66, consoleFace, k < 0 ? 0 : PI)
        L(x + dir * 3.52, 2.85, py - 0.01 * k, 0.65, 0.37, '04', '#204359', null, k < 0 ? 0 : PI)
      }
      const a = x + k * 8.27
      for (let i = 0; i < 3; i++) {
        const c = z - 5 + i
        B(a, 1.8, c, 1.26, 3.55, 0.95, teal, 0.04)
        B(a - 0.65 * k, 1.92, c, 0.055, 3.12, 0.82, black)
        for (let j = 0; j < 14; j++) {
          B(a - 0.695 * k, 0.55 + 0.2 * j, c, 0.054, 0.15, 0.72, steel)
          B(a - 0.726 * k, 0.55 + 0.2 * j, c + 0.24, 0.01, 0.042, 0.076, j === 5 ? safety : strip)
        }
      }
      add(a, z - 4, 1.35, 3, 3.7)
    }
  }

  // Industrial halls have entrances on three sides and a darker mezzanine.
  function hall(x, z, w, d, id, name) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2
    const h = id === '17' ? 9.6 : 8,
      trim = id === '04' ? cladding : blue
    if (id === '04') controlRoom(x, z, w, d)
    map.push({ x, z, w, d, kind: 2 })
    B(x, h, z, w + 0.72, 0.4, d + 0.78, slab)
    add(x, z, w + 0.72, d + 0.78, 0.4, h - 0.2, 0)
    B(x, h + 0.28, z, w + 1, 0.22, d + 1, steel)
    B(x, h - 0.45, z, w + 0.45, 0.75, d + 0.4, trim)
    for (const k of [-1, 1]) {
      const q = z + (k * d) / 2,
        side = x + (k * w) / 2
      const part = w / 2 - 2.65
      for (let s of [-1, 1]) {
        let center = x + s * (w / 2 - part / 2)
        obstacle(center, q, part, 5, 0.48, cement)
        B(center, 1.17, q, part, 1.77, 0.5, trim)
        B(center, 2.24, q, part, 0.18, 0.51, ochre)
        B(center, 0.23, q, part, 0.45, 0.53, slab)
        const split = (d - 4.7) / 2
        obstacle(side, z + (s * (split + 4.7)) / 2, 0.48, 5, split, slab)
        B(side, 1.1, z + (s * (split + 4.7)) / 2, 0.51, 1.91, split, trim)
        B(side, 2.26, z + (s * (split + 4.7)) / 2, 0.53, 0.2, split, ochre)
        B(side, 4.6, q - s * 0.17, 0.83, 9.2, 0.85, cement)
        B(x + s * 2.66, 2.31, q + 0.06, 0.24, 4.64, 0.74, steel)
        B(side, 2.42, z + s * 2.34, 0.72, 4.8, 0.26, steel)
      }
      add(x, q, w, 0.59, h - 4.16, 4.16, 0)
      add(side, z, 0.62, d, h - 4.16, 4.16, 0)
      B(x, (h + 4.16) / 2, q, w, h - 4.16, 0.59, slab)
      B(side, (h + 4.16) / 2, z, 0.62, h - 4.16, d, cement)
      for (let i = 0; i < 13; i++) B(x, 4.2 + i * 0.061, q + 0.34, 5.25, 0.052, 0.13, steel)
      B(x, 4.89, q + 0.56, 6, 0.17, 1.5, teal)
      for (let i = 0; i < Math.floor(w / 1.53); i++) {
        let a = l + 1.23 + i * 1.49
        B(a, h - 1.88, q + 0.322, 1.37, 1.4, 0.12, i % 4 === 2 ? teal : glass)
        B(a, h - 1.88, q + 0.41, 0.056, 1.43, 0.06, steel)
      }
      for (let i = 0; i < Math.floor(d / 1.6); i++) {
        B(side + k * 0.34, h - 1.88, b + 1.4 + i * 1.55, 0.12, 1.46, 1.46, glass)
      }
      B(side, 5.22, z, 1.05, 0.17, d + 0.1, steel)
      for (let i = 0; i < 3; i++)
        C(side + 0.56 * k, 4.8, f - 1.35 - i * 0.43, 0.125, 9.7, i === 2 ? safety : steel)
      for (let i = 0; i < 6; i++) B(side + 0.55 * k, 1 + i * 1.53, f - 1.78, 0.31, 0.11, 1.37, black)
      B(x + k * 3, h - 1, z, 0.25, 1.72, d, black)
      for (let i = -1; i <= 1; i++) {
        let px = x + k * 3,
          pz = z + 4 * i
        B(px, 5.92, pz, 2.35, 0.2, 0.45, steel)
        B(px, 5.78, pz, 2.1, 0.095, 0.37, light)
        C(px, 7.1, pz, 0.028, 2.4, steel)
      }
      for (let i of [-1, 1]) {
        B(x + k * 2.37, 2.1, q + i * 0.36, 0.16, 4.1, 0.12, safety)
        B(side + i * 0.38, 2.1, z + k * 2.1, 0.13, 4.1, 0.15, safety)
      }
    }
    B(x, 5.72, f + 0.33, 8, 1, 0.21, teal)
    L(x, 5.72, f + 0.451, 7.1, 0.65, 'H Y D R A    /    ' + name)
    L(x + 4.72, 3.41, f + 0.28, 3, 2.19, id, '#304652')
    L(r + 0.33, 3.35, f - 2.68, 3.25, 2.45, id, '#2e4753', null, PI / 2)
    railing(x, h + 0.42, f + 0.22, w)
    for (let i = -1; i <= 1; i++) B(x + i * 3.4, h + 0.98, z, 2.96, 1.52, 2.4, steel)
    if (id === '17') {
      B(x + 4.8, 11.8, z - 1, 5, 7.4, 5.8, blue)
      B(x + 4.8, 15.65, z - 1, 5.7, 0.42, 6.58, cement)
      B(x + 4.8, 15.09, z - 1, 5.12, 0.45, 5.98, ochre)
      L(x + 4.8, 12.38, z + 1.924, 4.7, 4.88, '17')
      L(x + 7.32, 12.38, z - 1, 4.7, 4.88, '17', '#faf1db', null, PI / 2)
      railing(x + 4.8, 15.9, z + 2, 5.5)
      C(x + 3.4, 18, z - 1, 0.075, 5.7, steel)
      for (let j = 0; j < 4; j++) B(x + 3.4, 19.8 - j * 0.45, z - 1, 1.5 - j * 0.18, 0.04, 0.045, steel)
    }
    model(props, 'power_box_01', x + 3.76, 1.14, f + 0.3, 1.71)
    if (id !== '04') model(props, 'power_box_01', x - 3.66, 1.28, b + 0.3, 2)
    if (id !== '04')
      for (let i of [-1, 1]) {
        const px = x + i * (w / 2 - 1.22)
        for (let k = 0; k < 3; k++) B(px, 1 + k * 1.25, z - 4, 1.35, 0.099, 3, steel)
        for (let j of [-1, 1])
          for (let k of [-1, 1]) B(px + j * 0.62, 1.91, z - 4 + k * 1.43, 0.08, 3.82, 0.08, safety)
        add(px, z - 4, 1.35, 3, 3.7)
        for (let j = 0; j < 4; j++)
          model(
            props,
            'wooden_crate_01',
            px,
            1.05 + 1.25 * (j % 2),
            z - 4.6 + 1.3 * Math.floor(j / 2),
            1.14,
            PI / 2,
          )
      }
    const lamp = new T.PointLight(id === '17' ? 0xffca85 : 0xb5eaff, id === '04' ? 67 : 36, 11, 2)
    lamp.position.set(x, 4, z)
    scene.add(lamp)
  }
  currentMap.halls.forEach((a) => hall(...a))
  // Water mains, elevated catwalk, and two storage tanks.
  for (let x of [-24, -7, 7, 22, 38]) {
    for (let s of [-1, 1]) {
      obstacle(x, -2 + 1.5 * s, 0.56, 6.7, 0.6, slab)
      B(x, 1.34, -2 + 1.5 * s, 0.61, 1.76, 0.66, ochre)
    }
    B(x, 5.45, -2, 1, 0.54, 4, steel)
    for (let j of [-1, 1]) bar(arch, [x, 3.55, -0.5], [x + j * 2.1, 5.48, -0.5], 0.16, steel)
  }
  for (let i = 0; i < 3; i++) {
    C(4, 6.13, -3.19 + i * 1.12, 0.44, 72, i === 2 ? ochre : steel, 'x', 24)
    for (let j = -30; j < 41; j += 3.91) C(j, 6.13, -3.19 + i * 1.12, 0.48, 0.16, black, 'x')
  }
  B(4, 6.73, -2, 72, 0.26, 4, checker)
  add(4, -2, 72, 4, 1.32, 5.54, 0).deck = true
  function gate(x, z, len) {
    railing(x, 6.86, z, len)
    add(x, z, len, 0.09, 1.03, 6.86, 0)
  }
  gate(-11.6, 0, 40.8)
  gate(25.6, 0, 28.8)
  gate(-21.6, -4, 20.8)
  gate(15.6, -4, 48.8)
  for (const x of [-32, 40]) {
    railing(x, 6.86, -2, 4, false)
    add(x, -2, 0.1, 4, 1.1, 6.86, 0)
  }
  for (let i = -31; i < 40; i += 1.5) B(i, 6.862, -2, 0.026, 0.01, 3.96, black)
  for (const side of [-1, 1]) {
    const x = 10 * side,
      start = side === 1 ? 0 : -4,
      n = 35,
      rise = 6.86 / n,
      run = 0.323
    terrain.steps.push({
      x,
      z: start + side * n * run,
      y: 0,
      dir: -side,
      length: n * run,
      rise: 6.86,
      width: 2.3,
    })
    for (let i = 0; i < n; i++) {
      const height = (i + 1) * rise,
        z = start + side * (n - i - 0.5) * run
      B(x, height - 0.055, z, 2.28, 0.11, run + 0.009, checker)
      B(x, height - 0.018, z + side * run * 0.45, 2.31, 0.038, 0.052, safety)
      const step = add(x, z, 2.3, run + 0.002, height, 0, 0)
      step.stairs = true
      if (i % 5 === 0) for (let dir of [-1, 1]) B(x + dir * 1.11, height + 0.46, z, 0.064, 1.08, 0.064, safety)
    }
    for (let dir of [-1, 1]) {
      const X = x + dir * 1.13
      for (let y of [-0.12, 0.5, 1.01])
        bar(
          arch,
          [X, y, start + side * n * run],
          [X, 6.86 + y, start],
          y < 0 ? 0.125 : 0.036,
          y < 0 ? black : safety,
        )
      for (let i = 0; i < 7; i++)
        add(X, start + side * (i + 0.5) * 5 * run, 0.095, run * 5, 7.72 - rise * 5 * i, 0, 0)
    }
    for (let i = 1; i < 5; i++) {
      B(x, 2.81 - i * 0.52, start + side * i * 1.5, 2.18, 5.62 - i * 1.04, 0.23, slab)
      for (let t of [-1, 1])
        B(x + t * 1.065, 3.35 - i * 0.48, start + side * i * 1.5, 0.12, 6.7 - i * 0.96, 0.22, steel)
    }
    B(x, 2.57, start, 2.28, 5.14, 0.16, slab)
    L(x, 3.56, start - side * 0.092, 2.1, 0.71, '↑   WALKWAY', '#172125', '#e7b449', side === 1 ? PI : 0)
  }
  for (let i = -30; i < 39; i += 3.4) B(i, 5.63, -2, 0.27, 0.18, 4, black)
  L(0, 6.39, 0.09, 5.2, 0.91, '↓  LIMIT   5.2 m   ↓', '#232324', '#e6aa35')
  for (let [x, z, h] of [
    [19, 9, 13.8],
    [28, 6, 11.5],
    [-20, -22, 10],
    [-28, -23, 10],
  ]) {
    C(x, h / 2, z, 3.45, h, slab, 'y', 48)
    shadow(x, z, 11, 11)
    add(x, z, 6.22, 6.22, h, 0, 3)
    C(x, h * 0.68, z, 3.48, 1.73, ochre, 'y', 48)
    for (let y = 0.23; y < h; y += 2.3) C(x, y, z, 3.53, 0.09, steel, 'y', 48)
    C(x, h, z, 3.65, 0.32, steel, 'y', 48)
    for (let j of [-1, 1]) C(x + 2.6 + j * 0.25, h * 0.5, z + 2.61, 0.07, h + 2, steel)
    for (let j = 0; j < h + 1; j += 0.39) B(x + 2.6, j, z + 2.61, 0.61, 0.04, 0.05, steel)
    for (let j = 0; j < 16; j++) {
      const a = (j * PI) / 8
      C(x + Math.cos(a) * 3.46, h + 0.6, z + Math.sin(a) * 3.46, 0.047, 1, safety)
    }
    for (let k of [0.51, 1.04])
      mesh(arch, new T.TorusGeometry(3.46, 0.05, 6, 32), safety, x, h + k, z).rotation.x = PI / 2
    C(x - 1.8, h / 2, z + 3.11, 0.22, h + 0.48, steel)
    L(x, h * 0.68, z + 3.5, 2.1, 1.29, 'T ' + (x < 0 ? '2' : '1'), '#363636')
  }
  function container(x, z, angle, m, y = 0, open = false) {
    const g = group(arch, x, y, z)
    g.rotation.y = angle
    for (let s of [-1, 1]) {
      box(g, 1.27 * s, 1.36, 0, 0.13, 2.7, 6.22, m)
      for (let i = -3; i < 3; i += 0.245) box(g, 1.331 * s, 1.37, i, 0.087, 2.48, 0.129, m, 0.025)
      for (let h of [0.08, 2.66]) box(g, 1.31 * s, h, 0, 0.17, 0.16, 6.36, m)
      for (let k of [-1, 1]) {
        box(g, 1.3 * s, 1.35, 3.08 * k, 0.17, 2.68, 0.22, m)
        if (open) continue
        box(g, 0.62 * s, 1.36, k * 3.07, 1.23, 2.66, 0.099, m)
        for (let h of [0.38, 1, 1.62, 2.24]) box(g, 0.62 * s, h, 3.13 * k, 1.08, 0.49, 0.045, m, 0.018)
        for (let t of [0.31, 0.96]) {
          cyl(g, t * s, 1.34, k * 3.2, 0.034, 2.6, cream)
          for (let h of [0.22, 1.07, 2.5]) box(g, t * s, h, k * 3.2, 0.09, 0.12, 0.11, steel)
        }
        label(
          g,
          0.66 * s,
          2.2,
          k * 3.19,
          0.62,
          0.22,
          s < 0 ? 'HXCU' : '9413',
          '#fff6d9',
          null,
          k === 1 ? 0 : PI,
        )
      }
      label(g, 1.39 * s, 1.4, 0.62, 3.52, 0.89, 'H Y D R A', '#ddd7c1', null, (s * PI) / 2)
    }
    if (open) add(x, z, 2.7, 6.34, 0.12, 2.64, 0)
    box(g, 0, 2.7, 0, 2.7, 0.12, 6.34, m)
    box(g, 0, 0.02, 0, 2.68, 0.06, 6.32, checker)
    if (!open) add(x, z, angle ? 6.36 : 2.75, angle ? 2.75 : 6.36, 2.78, y)
    else for (let s of [-1, 1]) add(x + s * 1.28, z, 0.17, 6.31, 2.78, y)
    shadow(x, z, angle ? 9 : 4.55, angle ? 4.55 : 9)
  }
  for (const [x, z, a, m, y, o] of [
    [6.72, 22, 0, red, 0, true],
    [9.49, 22, 0, teal],
    [9.49, 22, 0, red, 2.78],
    [-11, 31, 1, teal],
    [-19, 27, 1, red],
    [-19, 27, 1, cream, 2.78],
    [24, 26, 1, teal],
    [27, 29, 1, red],
    [35, 32, 0, red],
    [35, 32, 0, teal, 2.78],
    [-30, 17, 0, red, 0, true],
    [-36, 11, 1, teal],
    [-36, 11, 1, red, 2.78],
    [-10, -19, 0, red, 0, true],
    [-13, -19, 0, sage],
    [7, -19, 1, red],
    [7, -19, 1, cream, 2.78],
    [17, -10, 0, teal],
    [24, -11, 1, red],
    [34, -10, 1, cream],
    [37, -27, 0, red],
    [-6, -34, 1, teal],
    [-30, -34, 0, red],
  ])
    container(x, z, (a * PI) / 2, m, y, o)
  function crate(x, z, n = 1, size = 1.38) {
    for (let j = 0; j < n; j++) {
      let a = size * 0.5,
        y = j * size + a
      B(x, y, z, size * 0.92, size * 0.91, size * 0.92, wood, 0.023)
      for (let s of [-1, 1])
        for (let q of [-1, 1]) {
          B(x + a * 0.9 * s, y, z + a * 0.9 * q, 0.12, size, 0.122, wood)
          B(x, y + a * 0.89 * s, z + a * 0.93 * q, size, 0.15, 0.12, wood)
          B(x + a * 0.93 * q, y + a * 0.89 * s, z, 0.12, 0.15, size, wood)
        }
      for (let s of [-1, 1]) {
        B(x + a * 0.46 * s, y, z, 0.043, size + 0.01, size + 0.01, steel)
        B(x + a * 0.942 * s, y, z, 0.094, 0.147, size * 1.18, wood).rotation.x = s * 0.75
      }
      const variant = Math.abs(Math.round(x * 8 + z * 4 + j)) % 4
      if (variant !== 2)
        L(
          x,
          y + 0.14,
          z + a * 0.47 * 2,
          0.49,
          0.307,
          variant === 1 ? '↑↑   ◈' : variant === 3 ? 'FRAGILE' : 'BX - 04',
          '#211d16',
          variant === 0 ? '#b19a68' : '#c5b388',
        )
      if (variant !== 1) L(x - 0.087, y - 0.26, z + a * 0.948, 0.38, 0.152, 'KT 981-14', '#efe7cc', '#484139')
      for (const k of [-1, 1])
        for (const s of [-1, 1]) {
          B(x + k * (a - 0.085), y + s * (a - 0.1), z + a + 0.006, 0.142, 0.147, 0.017, steel)
          C(x + k * (a - 0.085), y + s * (a - 0.1), z + a + 0.019, 0.018, 0.019, bronze, 'z', 6)
        }
    }
    shadow(x, z, size * 2.6, size * 2.6)
    add(x, z, size, size, n * size)
  }
  for (let a of [
    [-4.63, 25.13, 2],
    [-3.2, 25, 1],
    [-4.57, 23.7],
    [-7.67, 21],
    [-9.11, 21, 2],
    [4, 14, 1],
    [5.37, 14, 2],
    [4.5, 12.5],
    [-12, 7, 2],
    [-10.54, 7],
    [-19, 12, 1],
    [-20.44, 12, 2],
    [13, 27, 2],
    [12.75, 28.5],
    [-28, 22, 2],
    [30, 18, 2],
    [-32, -1],
    [-33.5, -1, 2],
    [4, -25, 2],
    [2.52, -25],
    [16, -23],
    [15, -25, 2],
    [25, -28, 2],
    [-5, -10, 2],
    [-6.44, -10],
    [-14, -29],
    [-36, 22, 1],
    [2, 6, 1],
  ])
    crate(...a)
  function barrier(x, z, a = 0) {
    model(props, 'concrete_road_barrier', x, 0.015, z, 1.45, a)
    add(x, z, a ? 0.87 : 2.2, a ? 2.2 : 0.87, 1.13)
    shadow(x, z, a ? 1.8 : 3.7, a ? 3.7 : 1.8)
  }
  for (let a of [
    [-4, 15],
    [-1.7, 15],
    [3, 5],
    [-3, -6],
    [18, 18],
    [20.3, 18],
    [6.4, -26, PI / 2],
    [-32, 32],
    [-22, -16],
    [32, -15],
    [13, 5, PI / 2],
  ])
    barrier(...a)
  for (let [x, z] of [
    [-10, 15],
    [10, 14],
    [3.5, -30],
    [-36, 19],
    [37, 3],
    [24, -21],
    [-29, -17],
  ]) {
    model(props, 'portable_generator', x, 0, z, 1.6)
    add(x, z, 1.3, 0.92, 0.96)
    shadow(x, z, 2.4, 2.1)
  }
  function pole(x, z, dx) {
    C(x, 4.14, z, 0.099, 8.28, steel, 'y', 10, 0.06)
    C(x, 0.66, z, 0.17, 1.32, black)
    bar(arch, [x, 8.25, z], [x + dx, 8.94, z], 0.064, steel)
    B(x + dx, 8.9, z, 0.9, 0.13, 0.42, black)
    B(x + dx, 8.81, z, 0.8, 0.064, 0.34, cream)
    add(x, z, 0.2, 0.2, 8.2, 0, 0)
  }
  for (let i of [-1, 1]) for (let z of [-31, -11, 10, 30]) pole(i * 6.42, z, -2 * i)
  for (let i of [-1, 1]) {
    for (let z of [36, 16, -4, -24, -41]) {
      C(i * 42, 6, z, 0.17, 12, bronze)
      B(i * 42, 11.1, z, 3, 0.16, 0.18, black)
      for (let t of [-1, 0, 1]) {
        C(i * 42 + t, 11.35, z, 0.095, 0.45, cream)
        if (z === 36) continue
        const len = z === -41 ? 17 : 20
        let a = new V(i * 42 + t, 11.49, z),
          b = new V(i * 42 + t, 11.49, z + len)
        mesh(
          arch,
          new T.TubeGeometry(new T.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).setY(8.9), b), 12, 0.024, 5),
          wire,
        )
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    let x = -7 - i * 0.26
    mesh(
      arch,
      new T.TubeGeometry(
        new T.QuadraticBezierCurve3(new V(x, 9.1, 17), new V(0.6, 5.3, 14), new V(19, 12 - i * 0.35, 9)),
        20,
        0.024,
        5,
      ),
      wire,
    )
  }
  for (const [x, z] of [
    [-3.22, 5],
    [4, -16],
    [7, 29],
    [-7.6, 30],
    [15, 16],
    [-26, 2],
    [-13, -10],
    [39, 30],
    [-13, -39],
  ]) {
    for (let i = 0; i < 3; i++) {
      const px = x + (i % 2) * 0.71,
        pz = z + Math.floor(i / 2) * 0.72
      C(px, 0.48, pz, 0.325, 0.96, i === 2 ? red : sage, 'y', 22)
      for (let h of [0.05, 0.3, 0.74, 0.94]) C(px, h, pz, 0.339, 0.03, steel, 'y', 22)
      C(px, 0.53, pz, 0.328, 0.17, cream, 'y', 22)
      shadow(px, pz, 1.05, 1.07)
      add(px, pz, 0.62, 0.62, 0.96)
    }
  }
  // Split-leaf palms. Individual curved leaflets cast broken shadows on the road.
  const foliage = [0x53602c, 0x374b22, 0x686e32, 0x86803d, 0x948054].map((c) =>
    mat(c, 0, 0.89, { side: T.DoubleSide }),
  )
  function palm(x, z, h) {
    const k = h / 8,
      lean = rand(-0.85, 0.85)
    const trunk = new T.CatmullRomCurve3([
      new V(x, 0, z),
      new V(x - lean * 0.24, h * 0.45, z + 0.18),
      new V(x + lean, h, z),
    ])
    mesh(arch, new T.TubeGeometry(trunk, 20, 0.19 * k, 10), wood)
    for (let y = 0; y < 1; y += 0.022) {
      const v = trunk.getPoint(y)
      C(...v.toArray(), (0.22 + 0.085 * (1 - y)) * k, 0.19 * k, wood, 'y', 9, 0.18 * k)
    }
    add(x, z, 0.5, 0.5, h, 0, 0)
    shadow(x, z, 2.5, 2.5)
    for (let j = 0; j < 26; j++) {
      const a = j * 2.399,
        reach = rand(2.3, 3.95) * k * (j < 4 ? 0.65 : 1),
        fall = (j / 25) * 4.9
      const dir = new V(Math.cos(a), 0, Math.sin(a)),
        side = new V(-dir.z, 0, dir.x)
      const leaf = (t) =>
        new V(x + lean, h, z)
          .addScaledVector(dir, reach * t)
          .add(new V(0, k * (3.9 * t - (1.67 + fall) * t * t), 0))
      const m = foliage[j > 22 ? 4 : Math.floor(rand(0, 4))],
        verts = []
      for (let t = 0; t < 1; t += 0.2) bar(arch, leaf(t).toArray(), leaf(t + 0.2).toArray(), 0.021 * k, m, 4)
      for (let u = 0.1; u < 1; u += 0.024) {
        for (let s of [-1, 1]) {
          const len = k * (0.16 + 0.62 * Math.sin(u * PI)) * rand(0.72, 1.15)
          const base = leaf(u),
            tip = leaf(u + 0.13)
              .addScaledVector(side, s * len)
              .add(new V(0, -len * rand(0.15, 0.86), 0))
          const corner = base.clone().lerp(tip, 0.49)
          corner.y += 0.13 * k
          const end = leaf(u + 0.037)
          for (let v of [base, end, corner, corner, end, tip]) verts.push(...v.toArray())
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
      g.computeVertexNormals()
      mesh(arch, g, m)
    }
  }
  for (let p of [
    [-7.3, 28.1, 8.9],
    [11.9, 16, 9.4],
    [14.5, 17.4, 6],
    [-4.8, 1.35, 7.4],
    [31, 23, 9],
    [-33, 29, 8.3],
    [-36, 26, 6.9],
    [13, -15, 8],
    [-22, -10, 10],
    [4, -37, 8],
    [-41, -24, 6.5],
    [34, 38, 8],
  ])
    palm(...p)
  for (let [x, z] of [
    [-7.31, 28],
    [11.9, 16],
    [14.5, 17.4],
    [-5, 1],
    [31, 23],
    [-33, 29],
    [-36, 26],
    [13, -15],
    [-22, -10],
    [4, -37],
    [-41, -24],
    [34, 38],
    [7.6, 28],
    [7, 15],
    [-9, 19],
    [17, -5],
    [18, 21],
    [34, 10],
    [-21, 34],
    [-14, -26],
    [37, -2],
  ]) {
    for (let j = 0; j < 12; j++) {
      const a = rand(0, PI * 2),
        r = rand(0.12, 2.6),
        size = rand(0.9, 2)
      const px = x + Math.sin(a) * r,
        pz = z + Math.cos(a) * r
      model(
        props,
        j < 3 ? 'shrub_03' : 'grass_medium_02',
        px,
        -0.036,
        pz,
        size * (j < 3 ? 1.6 : 1),
        a,
        Math.floor(rand(0, 4)),
      )
      shadow(px, pz, 0.84 * size, 0.76 * size)
    }
  }
  for (let i = 0; i < 46; i++) {
    const px = (i % 2 ? -1 : 1) * rand(43, 46),
      pz = rand(-41, 40),
      scale = rand(7, 28)
    if (Math.abs(pz + 7) < 9 || Math.abs(pz - 24) < 5) continue
    model(props, 'namaqualand_rocks_01', px, -0.35, pz, scale, rnd() * 6, i % 4)
    add(px, pz, scale * 0.12, scale * 0.13, scale * 0.09)
  }
  for (let i = 0; i < 1350; i++) {
    const x = (i % 2 ? 1 : -1) * rand(4.2, 7),
      z = rand(-40, 40)
    const s = 0.009 + rnd() ** 4 * 0.063
    const o = mesh(arch, new T.DodecahedronGeometry(s, 0), i % 4 ? cement : steel, x, 0.003, z)
    o.scale.y = 0.52
    o.rotation.y = rnd() * 6
    o.castShadow = false
  }
  // Broken tire scuffs, dust, curb drains and scattered growth around dry planters.
  const track = canvasTex(128, 1024, (c, w, h) => {
    const r = randomSequence(88)
    for (let i = 0; i < 78; i++)
      for (let j = 0; j < 6; j++) {
        c.fillStyle = 'rgba(12,11,10,' + (0.05 + r() * 0.28) + ')'
        c.fillRect(6 + j * 19, i * 13 + Math.abs(j - 3) * 1.5, 16, 6 + r() * 5)
      }
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = 'rgba(0,0,0,' + r() + ')'
      c.fillRect(r() * w, r() * h, 1 + r() * 6, 2 + r() * 14)
    }
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'black')
    g.addColorStop(0.31, '#0000')
    g.addColorStop(0.78, '#0000')
    g.addColorStop(1, 'black')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  })
  const tread = mat(0xfff8e1, 0, 1, { map: track, transparent: true, depthWrite: false })
  for (const [x, z, a] of [
    [-1.63, 29, -0.07],
    [2.5, 25, 0.04],
    [-1.2, 17, 0.12],
    [1.8, 1, 0.08],
    [-1.47, -15, -0.13],
    [2, -28, -0.07],
  ]) {
    for (let dir of [-1, 1]) plane(arch, x + dir * 1.04, 0.012, z, 0.4, 14, tread, a, true)
  }
  for (let [x, z] of [
    [-5.5, 27.7],
    [5.5, 18],
    [-5.5, 9],
    [5.5, 4],
    [-5.5, -19],
    [5.5, -25],
  ]) {
    B(x, 0.006, z, 0.78, 0.015, 1.68, steel)
    B(x, 0.016, z, 0.69, 0.012, 1.57, black)
    for (let j = -7; j <= 7; j++) B(x, 0.025, z + j * 0.1, 0.72, 0.017, 0.04, steel)
  }
  for (let [x, z] of [
    [-5.44, 24],
    [-5.42, 26.4],
    [4.83, 17],
    [5.12, 18.42],
    [4.8, 19.7],
    [-4.7, 14],
    [8, -8],
    [16, -20],
    [-27, 14],
    [-23, 20],
  ]) {
    B(x, 0.046, z, 0.38, 0.092, 0.38, black, 0.029)
    C(x, 0.351, z, 0.171, 0.54, orange, 'y', 16, 0.051)
    C(x, 0.433, z, 0.1, 0.089, cream, 'y', 16, 0.082)
    C(x, 0.282, z, 0.136, 0.078, cream, 'y', 16, 0.12)
    shadow(x, z, 0.95, 0.92)
  }
  for (const [x, z] of [
    [-6.87, 28.12],
    [11.86, 16],
    [-5.52, 0.88],
    [6.85, 27.7],
    [-32.7, 29],
    [14.47, 18],
    [33.5, 37],
    [-35.8, 26.9],
  ]) {
    B(x, 0.025, z, 1.66, 0.084, 3.66, gravel, 0.027)
    for (let d of [-1, 1]) {
      B(x + d * 0.85, 0.096, z, 0.145, 0.192, 3.8, slab, 0.022)
      B(x, 0.096, z + d * 1.84, 1.68, 0.192, 0.142, slab, 0.022)
    }
    for (let i = 0; i < 46; i++) {
      const a = x + rand(-0.8, 0.8),
        b = z + rand(-1.78, 1.78)
      model(props, 'grass_medium_02', a, 0.016, b, rand(0.96, 2.09), rand(0, 6), i % 5)
    }
  }
  L(9.46, 1.36, 25.27, 1.15, 0.37, 'CAUTION', '#212527', '#dca544')
  const glow = mat(0x83ffb8, 0.25, 0.4, { emissive: 0x41ffaf, emissiveIntensity: 2.1 })
  const signals = []
  for (const exit of exits) {
    const { x, z, id, base = 0 } = exit
    const lamp = exit.mode ? glow.clone() : glow
    const e = group(base < 0 ? scene : arch, x, base, z),
      B = (...p) => box(e, ...p),
      L = (...p) => label(e, ...p)
    if (id === 'F') e.rotation.y = PI / 2
    for (let s of [-1, 1]) {
      B(2.9 * s, 1.58, 0, 0.095, 3.16, 0.095, steel)
      B(2.9 * s, 1.95, 0, 0.119, 0.67, 0.119, lamp)
    }
    for (let i = 0; i < 22; i++) {
      const a = (i / 11) * PI
      B(2.9 * Math.sin(a), base < 0 ? 0.056 : 0.032, 2.9 * Math.cos(a), 0.61, 0.01, 0.119, lamp).rotation.y = a
    }
    B(0, 3.1, 0, 5.927, 1.052, 0.253, steel)
    B(0, 3.655, 0, 6.064, 0.084, 0.415, teal)
    for (const s of [-1, 1]) {
      B(s * 2.905, 3.101, 0, 0.068, 0.913, 0.284, lamp)
      B(s * 2.896, 0.188, 0, 0.157, 0.377, 0.153, steel)
    }
    signals.push({ exit, lamp, update: gatePanel(e, exit) })
    L(0, base < 0 ? 0.071 : 0.046, 0, 4, 1.3, 'E X I T   ' + id, '#b3ffd1', null, 0, true)
  }
  // Share containers by type; lids and discovery state remain independent.
  const templates = new Map()
  for (const container of currentMap.containers) {
    const { x, z, name, base } = container
    const safe = name === '保险箱' || name === '机密箱'
    if (templates.has(name)) {
      const trunk = templates.get(name).clone()
      trunk.position.set(x, base + 0.015, z)
      items.add(trunk)
      const lid = trunk.children[1],
        frame = trunk.children[2],
        led = lid.children.at(-1)
      shadow(x, z, 2.55, 1.44, base + 0.024)
      add(x, z, 1.32, 0.69, 0.56, base, 0)
      cases.push({ ...container, lid, led, frame, trunk, tag: trunk.children[3] })
      continue
    }
    const trunk = group(items, x, 0.015 + base, z),
      body = group(trunk)
    const [tint, stripe, serial] = {
      医疗箱: [cream, red, 'MED   +'],
      工具箱: [steel, ochre, 'TOOLS'],
      设备箱: [blue, cream, 'SERVICE'],
      数据终端: [black, blue, 'DATA'],
      行李箱: [wood, cream, 'TRAVEL'],
      保险箱: [black, safety, 'VAULT'],
      机密箱: [black, red, 'LOCKED'],
      配电柜: [teal, ochre, 'POWER'],
    }[name] || [sage, cream, 'SUPPLY']
    const lid = group(trunk, 0, 0.43, -0.33)
    const soft = name === '随行包' || name === '勘测包'
    const materials = { steel, black, bronze, cream, safety, red, teal, wood }
    if (soft) softContainer(body, lid, name, materials)
    else if (name === '档案匣') fileCase(body, lid, materials)
    else {
      box(body, 0, 0.21, 0, 1.26, 0.41, 0.66, tint, name === '行李箱' ? 0.086 : 0.047)
      for (const side of [-1, 1]) {
        const z = side * 0.34
        if (name === '医疗箱') {
          box(body, 0, 0.225, z, 0.305, 0.08, 0.024, red)
          box(body, 0, 0.225, z, 0.08, 0.305, 0.024, red)
        } else if (name === '数据终端' || name === '配电柜') {
          for (let i = -4; i <= 4; i++)
            box(body, i * 0.064, 0.23, z, 0.024, 0.21, 0.02, i === -4 ? glow : steel)
        } else if (safe) {
          box(body, 0, 0.211, z, 0.34, 0.25, 0.042, steel, 0.017)
          for (let i = 0; i < 8; i++)
            box(
              body,
              ((i % 4) - 1.5) * 0.065,
              0.18 + Math.floor(i / 4) * 0.075,
              z * 1.08,
              0.047,
              0.043,
              0.02,
              stripe,
            )
        } else {
          box(body, 0, 0.21, z, 0.3, 0.055, 0.085, black, 0.011)
          for (const k of [-1, 1]) box(body, k * 0.137, 0.26, z, 0.055, 0.13, 0.08, steel)
        }
      }
      for (let k of [-1, 1]) {
        box(body, k * 0.54, 0.22, 0, 0.092, 0.425, 0.67, steel, 0.016)
        box(body, k * 0.64, 0.24, 0, 0.06, 0.17, 0.31, black, 0.02)
        for (let i of [-1, 1]) box(body, k * 0.37, 0.34, i * 0.336, 0.1, 0.15, 0.042, bronze, 0.008)
      }
      box(lid, 0, 0.059, 0.33, 1.29, 0.14, 0.69, tint, 0.035)
      box(lid, 0, 0.074, 0.33, 1.298, 0.043, 0.699, stripe)
      for (let k of [-1, 1]) box(lid, k * 0.54, 0.108, 0.33, 0.091, 0.074, 0.68, steel, 0.019)
      label(lid, 0, 0.133, 0.33, 0.6, 0.25, serial, '#eee6cc', null, 0, true)
      for (let i = 0; i < 3; i++) box(body, (i - 1) * 0.32, 0.435, 0, 0.27, 0.055, 0.48, black, 0.015)
    }
    batch(lid)
    const led = box(lid, 0, 0.075, soft ? 0.622 : name === '档案匣' ? 0.652 : 0.686, 0.21, 0.046, 0.014, glow)
    shadow(x, z, 2.55, 1.44, base + 0.024)
    add(x, z, 1.32, 0.69, 0.56, base, 0)
    batch(body)
    const line = new T.LineBasicMaterial({
      color: 0xe1fff9,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
    const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.322, 0.595, 0.722)), line)
    frame.position.y = 0.29
    frame.visible = false
    trunk.add(frame)
    const tag = group(trunk)
    for (const side of [-1, 1]) {
      box(tag, 0.32, 0.22, 0.35 * side, 0.115, 0.23, 0.04, ochre)
      box(tag, 0.32, 0.235, 0.38 * side, 0.089, 0.036, 0.02, light)
    }
    templates.set(name, trunk)
    cases.push({ ...container, lid, led, frame, trunk, tag })
  }
  // Install inspection readers after cloning the crate templates. Their
  // status is independent of whether a container has stock this round.
  for(const [i,id] of currentMap.desks.entries()){
    const station=group(cases[id].trunk,0,0,-.456)
    for(const x of [-.5,.5]){
      box(station,x,.836,0,.046,1.34,.054,steel)
      box(station,x,.414,.052,.06,.145,.157,black)
      box(station,x,1.129,0,.054,.137,.058,safety)
    }
    box(station,0,1.431,0,1.193,.374,.096,black,.018)
    const signal=glow.clone()
    for(const sign of [-1,1]){
      const face=sign>0?0:Math.PI
      box(station,0,1.431,.046*sign,1.131,.311,.025,teal)
      box(station,-.439*sign,1.431,.061*sign,.194,.208,.016,safety)
      label(station,-.439*sign,1.435,.073*sign,.14,.154,'V','#11222c',null,face)
      label(station,.069*sign,1.459,.074*sign,.704,.132,'验收登记   '+(71+i),'#f0f8f9',null,face)
      box(station,.061*sign,1.338,.066*sign,.693,.019,.019,signal)
    }
    batch(station)
    cases[id].reader=signal
    cases[id].desk=i
  }
  // The canopy is kept clear of bridge portals and the six tunnel approaches.
  for (const [x, z, h] of [
    [-152, 29, 8],
    [-142, 47, 10],
    [-102, 45, 7],
    [-106, 6, 9],
    [-122, -42, 9],
    [-131, -46, 7],
    [-84, 40, 8],
    [-58, 34, 8],
    [-49, 8, 9],
    [64, 30, 8],
    [108, -43, 7],
    [163, 6, 9],
    [153, 38, 9],
    [137, 61, 8],
    [120, 102, 8],
    [-41, -102, 9],
    [-14, -104, 7],
    [10, -102, 10],
    [42, -102, 8],
    [-70, -126, 8],
    [-125, -103, 7],
    [123, -101, 10],
    [-120, 80, 7],
    [-100, 87, 9],
    [-54, 73, 9],
    [-50, 84, 7],
    [-15, 82, 10],
    [10, 82, 8],
    [45, 82, 9],
    [51, 104, 10],
    [15, 120, 8],
    [-44, 123, 9],
    [68, 102, 8],
    [-139, 128, 9],
  ]) {
    palm(x, z, h)
    for (let i = 0; i < 5; i++)
      model(
        props,
        i ? 'grass_medium_02' : 'shrub_03',
        x + rand(-1, 1),
        0.01,
        z + rand(-1, 1),
        rand(1.3, 2.54),
        rand(0, 6),
        i % 4,
      )
  }
  terrain.bake()
  batch(arch)
  batch(props, true, 49)
  const motes = []
  for (let i = 0; i < 780; i++) motes.push(rand(-43, 43), rand(0.15, 8), rand(-41, 41))
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(motes, 3)),
    new T.PointsMaterial({ color: 0xffe6b8, size: 0.023, transparent: true, opacity: 0.45, depthWrite: false }),
  )
  scene.add(dust)
  indexTerrain(solids, terrain)
  return { solids, map, cases, dust, terrain, signals }
}
