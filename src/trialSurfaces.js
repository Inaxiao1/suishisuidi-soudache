import * as T from 'three'
import { canvasTex, mat, pbr, randomSequence, texture } from './render.js'

export function rangeFinishes() {
  const rng = randomSequence(5401)
  const luminous = (color, strength = 1) =>
    new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(strength) })
  const s = {
    wall: pbr('concrete_slab_wall_02', 0xe8e6ec, 3.7, 0.64),
    rib: pbr('concrete_wall_004', 0xc1c2ce, 2.4, 1.43),
    base: pbr('concrete_wall_004', 0x777881, 4.3, 0.55),
    deep: pbr('concrete_slab_wall_02', 0x54565b, 4.7, 0.49),
    floor: pbr('concrete_floor_worn_02', 0x7e8a99, 5.7, 0.29, 0.13, 0.47),
    track: pbr('concrete_floor_worn_02', 0x676c65, 4.8, 0.27, 0.12, 0.68),
    steel: mat(0x505457, 0.31, 0.58),
    lip: mat(0x81867f, 0.46, 0.55),
    plate: mat(0x343a3c, 0.37, 0.62),
    black: mat(0x15191c, 0.29, 0.72),
    dark: mat(0x101318, 0.07, 0.72),
    rubber: mat(0x222426, 0.04, 0.84),
    ochre: mat(0xa67d25, 0.36, 0.58),
    gold: mat(0xac8543, 0.62, 0.45),
    red: mat(0xb6231f, 0.42, 0.42),
    ivory: mat(0xded8c7, 0.05, 0.71),
    crate: pbr('green_metal_rust', 0x899887, 1.9, 0.32, 0.3),
    wood: pbr('plywood', 0xbfaf91, 2.8, 0.32),
    burlap: pbr('concrete_wall_004', 0xfff1c4, 1.05, 0.31, 0.03, 0.88),
    cable: mat(0x593223, 0.13, 0.6),
    strip: luminous(0xb8f7ff, 1.65),
    skylight: luminous(0xe7f0ff, 2.33),
    amber: luminous(0xffa15d, 2.3),
    ruby: luminous(0xff3e20, 2.6),
  }
  s.rib.normalMap = texture('concrete_floor_worn_02_n')
  s.rib.normalScale.setScalar(0.85)
  s.rib.userData.tile = 2.4
  s.burlap.emissive.setHex(0x373025)
  for (const m of [s.plate, s.steel, s.lip, s.ochre]) {
    m.roughness += 0.04
    m.normalMap = texture('metal_plate_n')
    m.normalScale.setScalar(0.085)
    m.userData.tile = 1.64
  }
  function decal(w, h, draw, lit = false, wear = 0) {
    const map = canvasTex(w, h, (c) => {
      draw(c, w, h)
      if (!wear) return
      c.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < (w * h * wear) / 35; i++) {
        c.globalAlpha = 0.15 + rng() * 0.78
        c.fillRect(rng() * w, rng() * h, rng() * 8 + 1, rng() * 3 + 1)
      }
    })
    const options = { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -1 }
    return lit ? new T.MeshBasicMaterial(options) : mat(0xffffff, 0.06, 0.82, options)
  }
  s.stripes = decal(
    1024,
    64,
    (c) => {
      c.fillStyle = '#e5b437'
      c.fillRect(0, 0, 1024, 64)
      c.fillStyle = '#171818'
      for (let i = 0; i < 1100; i += 128) {
        c.beginPath()
        c.moveTo(i, 4)
        c.lineTo(i + 61, 4)
        c.lineTo(i + 5, 60)
        c.lineTo(i - 56, 60)
        c.fill()
      }
    },
    false,
    0.38,
  )
  s.grit = decal(
    512,
    512,
    (c) => {
      for (let i = 0; i < 1250; i++) {
        const a = rng() * 6.28,
          r = rng() * 201
        const x = 256 + r * Math.cos(a),
          y = 256 + r * Math.sin(a)
        c.fillStyle = 'rgba(12,12,14,' + (0.06 + rng() * 0.22) + ')'
        c.beginPath()
        c.ellipse(x, y, rng() * 27 + 0.1, rng() * 10 + 0.1, rng() * 2, 0, 6.29)
        c.fill()
      }
      for (let i = 0; i < 450; i++) {
        c.fillStyle = 'rgba(213,206,192,.19)'
        c.fillRect(rng() * 512, rng() * 512, rng() * 24, 1)
      }
    },
    true,
    0.84,
  )
  s.info = decal(
    512,
    82,
    (c) => {
      c.fillStyle = '#0b0c11'
      c.fillRect(0, 0, 512, 82)
      c.fillStyle = '#ffb675'
      for (let i = 0; i < 3; i++) {
        c.fillRect(43 + i * 10, 22, 3, 5)
        c.fillRect(448 + i * 10, 22, 3, 5)
        c.fillRect(183, 35 + i * 8, 128 - i * 18, 2)
      }
      for (const x of [89, 359]) c.fillRect(x, 19, 64, 4)
      for (let i = 0; i < 26; i++) c.fillRect(176 + i * 6, 19, 2 + rng() * 3, 5)
      for (const x of [78, 435]) c.fillRect(x, 16, 1, 46)
    },
    true,
  )
  s.console = decal(
    512,
    304,
    (c) => {
      c.fillStyle = '#052126'
      c.fillRect(0, 0, 512, 304)
      c.strokeStyle = '#1c565a'
      c.lineWidth = 1
      for (let a = 0; a < 512; a += 24) {
        c.beginPath()
        c.moveTo(a, 0)
        c.lineTo(a, 304)
        c.moveTo(0, a)
        c.lineTo(512, a)
        c.stroke()
      }
      c.strokeStyle = c.fillStyle = '#67d9c8'
      c.lineWidth = 3
      for (const r of [12, 41, 69, 86]) {
        c.beginPath()
        c.arc(238, 148, r, 0, 6.29)
        c.stroke()
      }
      for (let i = 0; i < 36; i++) c.fillRect(72 + i * 10, 256, 3, i % 6 ? 5 : 10)
      c.font = 'bold 15px monospace'
      for (let i = 0; i < 7; i++) c.fillRect(388, 83 + i * 15, rng() * 80, 3)
    },
    true,
  )
  s.paper = decal(
    192,
    288,
    (c) => {
      c.fillStyle = '#d4cec1'
      c.fillRect(0, 0, 192, 288)
      c.fillStyle = '#323438'
      c.fillRect(19, 48, 154, 221)
      c.fillRect(68, 15, 56, 48)
      c.lineWidth = 2
      c.strokeStyle = '#dddacf'
      for (let i = 1; i <= 5; i++) {
        c.beginPath()
        c.ellipse(96, 152, i * 13, i * 19, 0, 0, 6.29)
        c.stroke()
      }
    },
    false,
    0.28,
  )
  const meshMap = canvasTex(256, 256, (c) => {
    for (const sign of [-1, 1])
      for (let i = -256; i < 512; i += 64) {
        c.beginPath()
        c.moveTo(i, 0)
        c.lineTo(i + sign * 128, 256)
        c.strokeStyle = '#16171a'
        c.lineWidth = 6
        c.stroke()
        c.strokeStyle = '#515151'
        c.lineWidth = 1
        c.stroke()
      }
  })
  meshMap.wrapS = meshMap.wrapT = T.RepeatWrapping
  s.net = mat(0x908984, 0.17, 0.75, {
    map: meshMap,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  })
  s.shade = decal(
    128,
    128,
    (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
      g.addColorStop(0, '#010408d9')
      g.addColorStop(0.55, '#03060973')
      g.addColorStop(1, '#02040600')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
    },
    true,
  )
  return s
}
