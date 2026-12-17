export { createView as firstPerson } from './viewmodel.js'
import * as T from 'three'
import {
  V,
  PI,
  mat,
  box,
  bar,
  cyl,
  mesh,
  group,
  batch,
  model,
} from './render.js'

function ellipsoid(g, x, y, z, w, h, d, m) {
  const o = mesh(g, new T.SphereGeometry(1, 14, 10), m, x, y, z)
  o.scale.set(w / 2, h / 2, d / 2)
  return o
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
