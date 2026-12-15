import { selected } from './armory.js'
import { exhibition, releaseModel } from './modelArt.js'
import { createView } from './viewmodel.js'
import * as T from 'three'
import {
  V,
  PI,
  mat,
  pbr,
  box,
  bar,
  cyl,
  mesh,
  group,
  label,
  batch,
  model,
  randomSequence,
  canvasTex,
} from './render.js'

function ellipsoid(g, x, y, z, w, h, d, m) {
  const o = mesh(g, new T.SphereGeometry(1, 14, 10), m, x, y, z)
  o.scale.set(w / 2, h / 2, d / 2)
  return o
}
let finish
function metallic(color, amount = 0.42, rough = 0.42) {
  if (!finish) {
    finish = canvasTex(512, 512, (c, w, h) => {
      const rand = randomSequence(91)
      c.fillStyle = '#efefef'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 65000; i++) {
        const s = i % 11 === 0 ? 3 : 1.5
        c.fillStyle = rand() < 0.4 ? '#fff7' : '#29262538'
        c.fillRect(rand() * w, rand() * h, s, s)
      }
      for (let j = 0; j < 220; j++) {
        const x = rand() * w,
          y = rand() * h
        c.strokeStyle = rand() > 0.6 ? '#13111057' : '#fff9'
        c.lineWidth = 0.74
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + rand() * 17 - 7, y + rand() * 24 - 12)
        c.stroke()
      }
    })
    finish.wrapS = finish.wrapT = T.RepeatWrapping
    finish.anisotropy = 4
  }
  const m = pbr('green_metal_rust', color, 0.156, 0.46, amount, rough)
  m.map = finish
  m.color.multiplyScalar(1.25)
  return m
}
export function firstPerson(arms, eye) {
  const primary = createView(arms, eye)
  const root = group(arms),
    blade = group(root)
  const dark = metallic(0x202428),
    steel = metallic(0x737878, 0.71, 0.25)
  const black = mat(0x0d1012, 0.2, 0.59),
    grip = metallic(0x17191b, 0.09, 0.79)
  const sand = metallic(0xa08861, 0.45, 0.52)
  const white = mat(0xcdc6ab)
  const cloth = pbr('fabric_leather_02', 0xc5eaff, 0.19, 0.52, 0.08, 0.85)
  const glove = metallic(0x554c39, 0.16, 0.89),
    cuff = metallic(0x2b3030, 0.14, 0.9)
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(0.08, 3, 1.54) })
  function sleeve(g, a, b, r, watch = true) {
    const start = new V(...a),
      end = new V(...b),
      step = end.clone().sub(start)
    const s = group(g, ...start.toArray())
    s.quaternion.setFromUnitVectors(new V(0, 1, 0), step.clone().normalize())
    const len = step.length()
    cyl(s, 0, len * 0.5, 0, r * 1.25, len, cuff, 'y', 16, r)
    for (let i = 0; i < 7; i++) {
      const v = (i + 1) * 0.11
      cyl(s, 0, len * v, 0, r * (1.3 - 0.21 * v), 0.026, cuff, 'y', 18, r * (1.17 - 0.22 * v)).rotation.z =
        0.13 * Math.cos(i * 5)
    }
    cyl(s, 0, len - 0.006, 0, r * 1.12, 0.046, grip, 'y', 18)
    cyl(s, 0, len + 0.015, 0, r * 1.11, 0.009, glove, 'y', 18)
    for (let i = 0; i < 24; i++) {
      const a = (i * PI) / 12
      box(
        s,
        Math.cos(a) * r * 1.121,
        len - 0.007,
        Math.sin(a) * r * 1.121,
        0.003,
        0.023,
        0.004,
        glove,
      ).rotation.y = -a
    }
    if (!watch) {
      box(s, 0, len - 0.004, r, 0.073, 0.047, 0.023, glove, 0.007)
      for (let i = 0; i < 5; i++)
        box(s, 0.024 - i * 0.012, len - 0.004, r + 0.012, 0.005, 0.033, 0.003, grip, 0.001)
      return
    }
    box(s, 0, len - 0.004, r, 0.083, 0.054, 0.026, dark, 0.011)
    for (let x of [-1, 1])
      for (let y of [-1, 1]) cyl(s, x * 0.036, len - 0.004 + y * 0.021, r + 0.012, 0.0025, 0.005, steel, 'z', 6)
    box(s, 0, len - 0.004, r + 0.015, 0.067, 0.036, 0.004, black, 0.002)
    for (let j = 0; j < 3; j++) box(s, -0.022 + j * 0.013, len - 0.003, r + 0.018, 0.008, 0.017, 0.002, lamp)
  }
  // The light equipment slot has its own pose, geometry and swing animation.
  sleeve(blade, [0.28, -0.32, 0.08], [0.102, -0.096, -0.061], 0.055, false)
  ellipsoid(blade, 0.087, -0.076, -0.082, 0.117, 0.113, 0.123, glove).rotation.x = -0.45
  ellipsoid(blade, 0.075, -0.033, -0.104, 0.119, 0.117, 0.129, cloth)
  for (let i = 0; i < 4; i++) {
    ellipsoid(blade, 0.024, -0.018, -0.144 + i * 0.028, 0.053, 0.083, 0.032, glove)
    const knuckle = group(blade, 0.001, -0.019, -0.144 + i * 0.028)
    knuckle.rotation.z = 0.2
    box(knuckle, 0, 0, 0, 0.014, 0.045, 0.022, grip, 0.006)
    box(knuckle, -0.006, -0.003, 0, 0.009, 0.026, 0.017, cuff, 0.003)
    for (let j of [-1, 1]) box(knuckle, -0.011, j * 0.007, 0, 0.003, 0.0025, 0.017, glove, 0.001)
    ellipsoid(blade, 0.019, 0.008, -0.144 + i * 0.028, 0.052, 0.039, 0.03, grip)
  }
  ellipsoid(blade, 0.041, 0.022, -0.093, 0.046, 0.043, 0.115, glove).rotation.x = -0.33
  ellipsoid(blade, 0.033, 0.03, -0.137, 0.041, 0.037, 0.053, grip).rotation.x = -0.34
  const free = group(blade, -0.408, -0.048, -0.052)
  sleeve(free, [-0.14, -0.216, 0.245], [0.013, -0.03, 0.01], 0.05)
  ellipsoid(free, 0.022, 0.004, -0.034, 0.1, 0.073, 0.136, cloth).rotation.z = 0.54
  ellipsoid(free, -0.003, 0.018, -0.054, 0.078, 0.063, 0.103, glove).rotation.z = 0.34
  const buckle = group(free, 0.004, 0.034, -0.041)
  buckle.rotation.z = 0.58
  box(buckle, 0, 0, 0, 0.087, 0.026, 0.065, grip, 0.011)
  for (let i = 0; i < 4; i++) {
    box(buckle, -0.03 + 0.02 * i, 0.011, -0.006, 0.016, 0.012, 0.034, cuff, 0.005)
    box(buckle, -0.03 + 0.02 * i, 0.016, -0.006, 0.004, 0.004, 0.025, glove, 0.001)
  }
  box(buckle, 0, 0.012, 0.016, 0.069, 0.007, 0.006, glove, 0.001)
  for (let i = 0; i < 9; i++) box(buckle, -0.032 + i * 0.008, 0.016, 0.017, 0.004, 0.001, 0.002, white)
  for (let i = 0; i < 4; i++) {
    const x = -0.014 + i * 0.022,
      y = 0.013 + i * 0.014,
      z = -0.092 - 0.006 * i
    const digit = group(free, x, y, z)
    digit.rotation.order = 'YXZ'
    digit.rotation.set(0.16 + i * 0.03, -0.3 - i * 0.085, 0.32)
    ellipsoid(digit, 0, 0, 0.014, 0.03, 0.036, 0.069, glove)
    box(digit, 0, 0, -0.016, 0.024, 0.031, 0.067, glove, 0.01)
    box(digit, -0.004, 0.012, 0.001, 0.021, 0.011, 0.029, grip, 0.004)
    for (let j = 0; j < 3; j++) box(digit, -0.004, 0.015, -0.007 + 0.008 * j, 0.022, 0.005, 0.004, cuff, 0.001)
    const tip = group(digit, 0, -0.001, -0.043)
    tip.rotation.x = -0.49
    box(tip, 0, -0.001, -0.01, 0.023, 0.029, 0.038, grip, 0.01)
    ellipsoid(tip, 0, -0.006, -0.03, 0.023, 0.025, 0.035, grip).rotation.x = -0.31
  }
  ellipsoid(free, 0.073, 0.013, -0.047, 0.037, 0.039, 0.096, glove).rotation.y = -0.55
  ellipsoid(free, 0.102, 0.021, -0.088, 0.034, 0.036, 0.056, grip).rotation.y = -0.32
  box(free, 0.072, 0.031, -0.046, 0.021, 0.01, 0.05, grip, 0.004).rotation.y = -0.52
  batch(blade)
  // Reserve a small near-depth range for the hands, without clearing the scene depth used for AO.
  const cache = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    if (!cache.has(o.material)) {
      const m = o.material.clone()
      m.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\ngl_Position.z = .032 * gl_Position.z - .968 * gl_Position.w;',
        )
      }
      cache.set(o.material, m)
    }
    o.material = cache.get(o.material)
  })
  const detail = group(blade, 0.047, 0.014, -0.154)
  detail.rotation.set(0.65, 0.75, -0.21)
  let held
  function update(p, t) {
    const knife = p.slot === 1,
      a = p.aim,
      bob = p.bob,
      step = p.phase,
      s = p.sprint,
      hit = p.kick
    const swing = Math.sin(PI * p.swing),
      reload = Math.sin(p.reload * PI),
      low = Math.sin(p.switching * PI) + p.heal
    primary.update(p, t)
    blade.visible = knife
    if (!knife) return
    const item = selected(p, 'melee')
    if (item !== held?.style) {
      if (held) releaseModel(held.root)
      held = exhibition(item, true)
      detail.add(held.root)
    }
    blade.rotation.y = -s * 0.54
    blade.position.y = 0.041 - 0.018 * bob * Math.sin(step * 2)
    const rest = 1 - a,
      breath = Math.sin(t * 1.85)
    root.position.set(
      (0.151 + Math.cos(step) * bob * 0.012 + p.swayX - 0.048 * s) * rest - 0.21 * swing,
      -0.136 +
        (-0.097 - 0.046 * s + breath * 0.0024 - Math.sin(2 * step) * bob * 0.009 + p.swayY) * rest +
        0.012 * hit -
        0.114 * reload -
        0.29 * low +
        0.067 * swing,
      -0.524 +
        0.126 * a +
        0.033 * hit +
        (0.027 * reload + 0.014 * bob * Math.cos(2 * step) + 0.052 * s - 0.16 * swing) * rest,
    )
    root.rotation.order = 'YXZ'
    root.rotation.set(
      (0.049 - 0.21 * s + p.swayY) * rest + 0.092 * hit + 0.34 * reload - 0.52 * low - 0.42 * swing,
      (0.163 + 0.68 * s + p.swayX) * rest + 0.46 * reload + 0.38 * swing,
      (-0.047 + Math.cos(step) * bob * 0.027 - 0.28 * s) * rest - 0.62 * reload - 0.94 * swing,
    )
  }
  return { root: primary.root, hand: primary.hand, effects: primary.effects, update }
}
let npcTemplate
function guardModel() {
  const rig = new T.Group(),
    torso = group(rig, 0, 0.94, 0)
  const fabric = mat(0x575548),
    vest = mat(0x333831),
    pouch = mat(0x70644d),
    rubber = mat(0x1d2020),
    brass = mat(0xc69c5e),
    accent = mat(0xb74727)
  const pads = mat(0x333638, 0.45, 0.4),
    visor = mat(0x241b15, 0.83, 0.23)
  const b = (...a) => box(torso, ...a)
  ellipsoid(torso, 0, 0.285, 0, 0.465, 0.673, 0.276, fabric)
  b(0, 0.318, 0, 0.43, 0.43, 0.277, vest, 0.067)
  b(0, 0.37, -0.196, 0.337, 0.46, 0.19, pouch, 0.049)
  b(0, 0.47, -0.22, 0.335, 0.071, 0.168, vest, 0.031)
  b(0, 0.14, 0, 0.454, 0.09, 0.322, rubber, 0.015)
  for (let k of [-1, 1]) {
    b(0.133 * k, 0.446, 0, 0.078, 0.24, 0.317, pouch, 0.025).rotation.z = -k * 0.18
    b(0.209 * k, 0.093, 0.027, 0.103, 0.152, 0.147, pouch, 0.017)
    b(0.192 * k, 0.41, -0.115, 0.077, 0.207, 0.104, rubber, 0.021)
  }
  for (let i = -1; i <= 1; i++) {
    b(0.1 * i, 0.245, 0.159, 0.093, 0.153, 0.074, pouch, 0.012)
    b(0.1 * i, 0.284, 0.19, 0.087, 0.045, 0.029, vest, 0.008)
  }
  cyl(torso, 0, 0.579, 0, 0.099, 0.17, rubber)
  ellipsoid(torso, 0, 0.721, 0.031, 0.244, 0.303, 0.252, rubber)
  ellipsoid(torso, 0, 0.774, 0.003, 0.292, 0.241, 0.32, vest)
  b(0, 0.77, 0.109, 0.302, 0.046, 0.167, pads, 0.021)
  b(0, 0.721, 0.135, 0.224, 0.069, 0.053, visor, 0.021)
  b(0, 0.635, 0.142, 0.107, 0.071, 0.049, pads, 0.015)
  for (let s of [-1, 1]) {
    b(s * 0.134, 0.72, 0, 0.044, 0.104, 0.092, rubber, 0.017)
    b(s * 0.058, 0.732, 0.162, 0.083, 0.009, 0.004, brass)
    const a = [s * 0.224, 0.465, 0],
      e = [s * 0.298, 0.211, s < 0 ? 0.19 : 0.074],
      h = [0.099, 0.393, s < 0 ? 0.495 : 0.191]
    ellipsoid(torso, ...a, 0.165, 0.19, 0.18, fabric)
    bar(torso, a, e, 0.081, fabric)
    ellipsoid(torso, ...e, 0.148, 0.148, 0.165, vest)
    bar(torso, a, new V(...a).lerp(new V(...e), 0.47).toArray(), 0.085, accent)
    bar(torso, e, h, 0.062, pouch)
    ellipsoid(torso, ...h, 0.131, 0.13, 0.133, rubber)
  }
  b(0.1, 0.441, 0.328, 0.082, 0.115, 0.567, rubber, 0.012)
  b(0.1, 0.39, 0.28, 0.057, 0.193, 0.087, pads, 0.008)
  b(0.1, 0.535, 0.28, 0.067, 0.076, 0.126, pads, 0.014)
  cyl(torso, 0.1, 0.444, 0.664, 0.027, 0.27, pads, 'z', 10)
  batch(torso)
  for (let k of [-1, 1]) {
    const leg = group(rig, k * 0.116, 0.93, 0)
    bar(leg, [0, 0.015, 0], [k * 0.032, -0.407, 0.043], 0.108, fabric, 10)
    box(leg, k * 0.069, -0.2, 0.014, 0.167, 0.197, 0.181, pouch, 0.04)
    ellipsoid(leg, k * 0.03, -0.408, 0.051, 0.201, 0.216, 0.202, vest)
    box(leg, k * 0.031, -0.427, 0.132, 0.144, 0.175, 0.064, pads, 0.023)
    bar(leg, [k * 0.03, -0.413, 0.061], [k * 0.049, -0.832, -0.017], 0.084, fabric, 10)
    cyl(leg, k * 0.046, -0.742, -0.014, 0.092, 0.202, rubber)
    box(leg, k * 0.046, -0.84, 0.045, 0.166, 0.165, 0.299, rubber, 0.046)
    box(leg, k * 0.046, -0.903, 0.045, 0.169, 0.045, 0.302, vest, 0.011)
    batch(leg)
  }
  return rig
}
export function newGuard(scene) {
  npcTemplate ??= guardModel()
  const rig = npcTemplate.clone()
  scene.add(rig)
  rig.traverse((o) => {
    o.castShadow = false
  })
  const [body, left, right] = rig.children
  const shadow = mesh(
    scene,
    new T.CircleGeometry(0.49, 20),
    new T.MeshBasicMaterial({ color: 0x17150d, transparent: true, opacity: 0.43, depthWrite: false }),
  )
  shadow.rotation.x = -PI / 2
  shadow.castShadow = false
  const flash = ellipsoid(
    body,
    0.1,
    0.44,
    0.81,
    0.105,
    0.135,
    0.2,
    new T.MeshBasicMaterial({ color: new T.Color(5, 2, 0.3) }),
  )
  const pack = group(scene)
  model(pack, 'wooden_military_crate', 0, 0, 0, 0.72)
  box(pack, 0, 0.349, 0, 0.27, 0.023, 0.039, new T.MeshBasicMaterial({ color: 0x79ebc1 }))
  function animate(g) {
    const stride = Math.cos(g.phase)
    const fall = 1 - (1 - g.down) ** 3
    rig.position.set(g.x, g.y + 0.034 + 0.034 * Math.abs(stride) * g.speed, g.z)
    rig.rotation.order = 'YXZ'
    rig.rotation.set(-fall * 1.54, g.facing, 0)
    const recoil = (g.hit / 0.18) * Math.sin((0.18 - g.hit) * 27) * (g.reaction || 0)
    body.rotation.x = 0.075 - recoil * 0.28
    body.rotation.z = recoil * 0.135 * (g.side || 0)
    left.rotation.x = stride * g.speed * 0.47
    right.rotation.x = -left.rotation.x
    flash.visible = g.flash > 0
    shadow.position.set(g.x, g.y + 0.034, g.z)
    pack.visible = fall >= 1 && !!g.drop?.contents.length
    pack.position.set(g.x, g.y + 0.015, g.z)
    rig.visible = fall < 1
  }
  return { animate, rig, shadow, pack }
}
