import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { BufferGeometry, DoubleSide, Group, Matrix4, MeshStandardMaterial, Ray, Raycaster, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { digits } from '../src/handRig.js'
import { library } from '../src/armory.js'
import { levels } from '../src/kitCatalog.js'
import { installGallery } from '../src/galleryArchive.js'
import { hands } from '../src/gloves.js'
import { reloadLength } from '../src/reload.js'
import { createReloadPose } from '../src/reloadPose.js'
import { createInspection } from '../src/inspectionPose.js'
import { createVX } from '../src/vx.js'

const gallery = await readFile(new URL('../assets/gallery.bin', import.meta.url))
installGallery(gallery.buffer.slice(gallery.byteOffset, gallery.byteOffset + gallery.byteLength))

function fixture(style, mag, gear = {}) {
  const scene = new Group(),
    root = new Group(),
    model = new Group()
  scene.add(root)
  root.add(model)
  const materials = new Proxy({}, { get: (o, key) => (o[key] ??= new MeshStandardMaterial()) })
  const support = hands(scene, root, materials, new MeshStandardMaterial())
  root.rotation.order = support.hand.rotation.order = 'YXZ'
  const doc = globalThis.document
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) }
    const { cartridge, portrait, line } = createVX(model, materials, style, { ...gear, mag }, true)
    support.fit(portrait)
    const pose = createReloadPose(root, cartridge, support, model)
    const outgoing = model.children.at(-1)
    function frame(t, dry, blend = 1) {
      const reloadTime = reloadLength(dry)
      const reload = t === null ? 0 : 1 - t / reloadTime
      root.rotation.set(0.12, 0.24, -0.09)
      root.position.set(0.11, -0.15, -0.55)
      pose(
        {
          reload,
          reloadTime,
          reloadEmpty: dry,
          reloadBlend: blend,
          jolt: Math.sin(t * 7),
          nudge: Math.cos(t * 4),
        },
        reload ? blend : 0,
        0,
        1 - blend,
      )
      scene.updateMatrixWorld(true)
    }
    frame(null, false)
    return { surface: support.surface, cartridge, outgoing, frame, root, model, pose, scene, line }
  } finally {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
  }
}

// Independent of the contact fitter. Query the original triangles in the
// moving object's local space, including all children and their pivots.
function collider(prop) {
  const points = []
  prop.traverse((mesh) => {
    if (!mesh.isMesh) return
    const transform = prop.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
    const {
      attributes: { position },
      index,
    } = mesh.geometry
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      points.push(
        new Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(transform),
      )
    }
  })
  assert.ok(points.length)
  const geo = new BufferGeometry().setFromPoints(points)
  geo.computeBoundingBox()
  const tree = new MeshBVH(geo)
  const ray = new Ray(),
    v = new Vector3()
  return (surface, relative, checkGrip = false) => {
    const fingers = ['Index', 'Middle', 'Ring', 'Little', 'Thumb']
    const bones = surface.skeleton.bones.map((b) => fingers.findIndex((name) => b.name.startsWith(name)))
    const indices = surface.geometry.attributes.skinIndex
    const gaps = Array(5).fill(Infinity)
    for (let i = 0; i < indices.count; i += checkGrip ? 1 : 23) {
      surface.getVertexPosition(i, v).applyMatrix4(relative)
      const digit = bones[indices.getX(i)]
      if (checkGrip && digit >= 0) {
        const hit = tree.closestPointToPoint(v, {}, 0, 0.003)
        if (hit) gaps[digit] = Math.min(gaps[digit], hit.distance)
      }
      if (!geo.boundingBox.containsPoint(v)) continue
      const sign = v.x < 0 ? -1 : 1
      ray.origin.set(sign * 0.2, v.y, v.z)
      ray.direction.set(-sign, 0, 0)
      const hit = tree.raycastFirst(ray, DoubleSide)
      if (hit)
        assert.ok((hit.point.x - v.x) * sign < 0.001, '手套穿入侧面超过 1 毫米 ' + (fingers[digit] ?? '掌心'))
    }
    if (checkGrip) gaps.forEach((d, i) => assert.ok(d < 0.002, fingers[i] + ' 悬空 ' + 1000 * d + ' 毫米'))
  }
}
for (const style of library.filter((s) => s.slot === 'primary')) {
  for (let mag = 0; mag <= levels.mag; mag++) {
    test(style.code + ' 弹匣外形 ' + mag + ' 换弹时五指跟随可见表面，松手和旧件离场不穿手', () => {
      const { surface, cartridge, outgoing, frame } = fixture(style, mag)
      const check = collider(cartridge)
      const relative = (prop) => prop.matrixWorld.clone().invert().multiply(surface.matrixWorld)
      const idle = surface.matrixWorld.clone()
      let held
      for (const dry of [false, true]) {
        const heldTimes = dry ? [0.87, 1.04, 1.19, 1.32]
          : style.family === 'rifle' ? [0.58, 0.67, 0.78, 0.9, 1.13, 1.21, 1.3]
          : [0.49, 0.67, 0.9, 1.13, 1.21]
        for (const t of heldTimes) {
          frame(t, dry)
          assert.ok(cartridge.visible)
          const current = relative(cartridge)
          if (!held) {
            held = current
            check(surface, current, true)
          }
          assert.ok(
            current.elements.every((n, i) => Math.abs(n - held.elements[i]) < 1e-6),
            '握持时滑动 ' + t,
          )
          if (outgoing.visible) check(surface, relative(outgoing))
        }
        frame(1.04, dry, 0.45)
        assert.ok(
          relative(cartridge).elements.every((n, i) => Math.abs(n - held.elements[i]) < 1e-6),
          '切换时手与物件分离',
        )
        for (const t of dry
          ? [0.08, 0.16, 0.18, 0.2, 1.39, 1.42, 1.47, 1.54, 1.62, 1.96]
          : [0.07, 0.19, 0.45, 0.49, 0.52, 0.81, 1.28, 1.31, 1.37, 1.45, 1.92, 1.925, 1.94, 1.95]) {
          frame(t, dry)
          for (const prop of [cartridge, outgoing]) if (prop.visible) check(surface, relative(prop))
        }
        frame(null, dry)
        assert.equal(outgoing.visible, false)
        assert.equal(cartridge.visible, !cartridge.userData.exchangeOnly)
        assert.ok(surface.matrixWorld.equals(idle))
      }
    })
  }
}

test('取匣检视跟随真实网格，空匣不显示弹药，提前退出完整回位', () => {
  const camera = { aspect: 16 / 9 }
  for (const id of [0, 1, 2, 12]) {
    const { surface, cartridge, root, pose, scene, outgoing } = fixture(library[id], 0)
    const clip = createInspection(camera)
    const relative = () => cartridge.matrixWorld.clone().invert().multiply(surface.matrixWorld)
    const idle = cartridge.position.clone()
    const check = collider(cartridge)
    const rounds = cartridge.getObjectByName('MagazineRounds')
    let held
    for (const ammo of [0, 10]) {
      for (const age of [0.55, 0.9, 1.11, 1.32, 1.72, 2.08]) {
        const p = { inspectKind: id === 1 ? 'ak' : 'ar', inspectAge: age, ammo, reload: 0 }
        clip(root, p, 1)
        pose(p, 0, 1)
        scene.updateMatrixWorld(true)
        const current = relative()
        assert.equal(rounds.visible, ammo > 0)
        assert.equal(outgoing.visible, false)
        if (!held) {
          held = current
          check(surface, current, true)
        }
        assert.ok(current.elements.every((v, i) => Math.abs(v - held.elements[i]) < 1e-6))
        assert.equal(p.ammo, ammo)
      }
    }
    pose({ reload: 0 }, 0, 0)
    assert.ok(cartridge.position.equals(idle))
    assert.equal(rounds.visible, false)
  }
})

function tipIn(surface, digit, toLocal) {
  return new Vector3(0.001 * digit.lengths[2], 0, 0)
    .applyMatrix4(surface.skeleton.getBoneByName(digit.name + '3').matrixWorld)
    .applyMatrix4(toLocal)
}

test('从弹匣前缘接住，左拇指沿左侧向上，四指从右侧包住', () => {
  for (const id of [0, 1, 2, 12]) {
    const { surface, cartridge, frame } = fixture(library[id], 0)
    frame(1.13, false)
    const local = cartridge.matrixWorld.clone().invert()
    const tips = digits.map((d) => tipIn(surface, d, local))
    const thumb = surface.skeleton.getBoneByName('Thumb1').getWorldPosition(new Vector3()).applyMatrix4(local)
    assert.ok(tips[4].x < 0 && tips.slice(0, 4).every((v) => v.x > 0))
    assert.ok(tips[4].y > thumb.y + 0.025, library[id].code + ' 拇指未向上延伸')
    for (let i = 1; i < 4; i++) assert.ok(tips[i].y < tips[i - 1].y)
    assert.ok(tips[4].y > tips[1].y, library[id].code + ' 拇指垂到了中指下方')
  }
})

test('M4A1 检视竖握时掌心平贴左壁，带槽的宽面朝向第一人称镜头', () => {
  for (let mag = 0; mag <= levels.mag; mag++) {
    const { frame, cartridge, surface, root, pose, scene } = fixture(library[0], mag)
    const clip = createInspection({ aspect: 16 / 9 }, undefined, cartridge)
    const checkContact = collider(cartridge)
    function check() {
      const side = new Vector3().setFromMatrixColumn(cartridge.matrixWorld, 0).normalize()
      const up = new Vector3().setFromMatrixColumn(cartridge.matrixWorld, 1).normalize()
      const palm = new Vector3().setFromMatrixColumn(surface.matrixWorld, 1).normalize()
      const toEye = cartridge.getWorldPosition(new Vector3()).negate().normalize()
      assert.ok(side.dot(toEye) > 0.9, '弹匣背脊挡住宽面')
      assert.ok(side.dot(palm) > 0.98, '掌心偏离弹匣侧面')
      assert.ok(up.y > 0.95, '竖握倾斜过大')
      // Project into the player's view. The thumb must reach diagonally
      // across the broad face, without turning the whole wrist to fake it.
      const base = surface.skeleton.getBoneByName('Thumb1').getWorldPosition(new Vector3())
      const tip = tipIn(surface, digits[4], new Matrix4())
      const dx = tip.x / -tip.z - base.x / -base.z
      const dy = tip.y / -tip.z - base.y / -base.z
      assert.ok(dx > 0.08 && dy > dx && dx > 0.25 * dy, '拇指应从掌根斜向右上方')
      const local = cartridge.matrixWorld.clone().invert()
      assert.ok(tip.applyMatrix4(local).x > 0, '拇指未扣到可见侧面')
      checkContact(surface, local.multiply(surface.matrixWorld), true)
    }
    for (const dry of [false, true]) {
      frame(dry ? 0.897 : 0.785, dry)
      const palm = new Vector3().setFromMatrixColumn(surface.matrixWorld, 1).normalize()
      const side = new Vector3().setFromMatrixColumn(cartridge.matrixWorld, 0).normalize()
      assert.ok(side.dot(palm) > 0.98, '直上直下时掌心偏离侧面')
      checkContact(surface, cartridge.matrixWorld.clone().invert().multiply(surface.matrixWorld), true)
    }
    const p = { inspectKind: 'ar', inspectAge: 1.15, ammo: 17, reload: 0 }
    clip(root, p, 1)
    pose(p, 0, 1)
    scene.updateMatrixWorld(true)
    check()
  }
})

test('M4A1 回插前拇指已扣住下缘，半途取消检视时先收拇指再松手', () => {
  for (let mag = 0; mag <= levels.mag; mag++) {
    const { surface, cartridge, frame, root, pose, scene } = fixture(library[0], mag)
    const clip = createInspection({ aspect: 16 / 9 }, undefined, cartridge)
    const check = collider(cartridge)
    const relative = () => cartridge.matrixWorld.clone().invert().multiply(surface.matrixWorld)
    for (const dry of [false, true]) {
      // Check before contact with the receiver. A late change of grip
      // leaves a gap here even if both end poses touch the magazine.
      const align = dry ? 1.219 : 1.148
      for (const lead of [0.23, 0.16, 0.12, 0.09, 0.07]) {
        frame(align - lead, dry)
        check(surface, relative(), lead <= 0.09)
      }
    }
    const p = { inspectKind: 'ar', inspectAge: 1.15, ammo: 17, reload: 0 }
    for (const weight of [1, 0.95, 0.84, 0.67, 0.48, 0.4, 0.2, 0]) {
      clip(root, p, weight)
      pose(p, 0, weight)
      scene.updateMatrixWorld(true)
      check(surface, relative(), weight === 1)
    }
  }
})

test('取匣和换弹时前臂跟随手掌，检视停留时弹匣直立，交接时指尖绕过边缘', () => {
  for (const id of [0, 1, 2, 12]) {
    const { surface, cartridge, scene, root, frame, pose } = fixture(library[id], 0)
    const forearm = scene.getObjectByName('LeftForearm')
    const check = collider(cartridge)
    const clip = createInspection({ aspect: 16 / 9 })
    const palm = new Vector3(),
      arm = new Vector3(),
      up = new Vector3()
    const straight = (time) => {
      palm.setFromMatrixColumn(surface.matrixWorld, 0)
      arm.setFromMatrixColumn(forearm.matrixWorld, 1)
      assert.ok(palm.angleTo(arm) < (11 * Math.PI) / 180, library[id].code + ' 折腕 ' + time)
    }
    const inspect = (age) => {
      const p = { inspectKind: id === 1 ? 'ak' : 'ar', inspectAge: age, ammo: 10, reload: 0 }
      clip(root, p, 1)
      pose(p, 0, 1)
      scene.updateMatrixWorld(true)
    }
    for (const dry of [false, true]) {
      for (const time of [0.92, 1.08, 1.19]) {
        frame(time, dry)
        straight(time)
      }
    }
    for (const time of [0.25, 0.28, 0.3, 0.32, ...(id === 1 ? [3.01, 3.04, 7.94, 8.45] : [2.38, 2.41])]) {
      inspect(time)
      check(surface, cartridge.matrixWorld.clone().invert().multiply(surface.matrixWorld))
    }
    for (let i = 0; i <= 210; i++) {
      const age = 0.4 + i / 120
      inspect(age)
      straight(age)
      if (age < 1 || age > 1.38) continue
      up.setFromMatrixColumn(cartridge.matrixWorld, 1).normalize()
      assert.ok(up.y > 0.52 && Math.abs(up.x) < 0.52, library[id].code + ' 横向翻转 ' + age)
    }
  }
})

test('检视全程护木与弹匣交接没有单帧翻腕', () => {
  for (const id of [0, 1]) {
    const { surface, root, pose, scene } = fixture(library[id], 0)
    const clip = createInspection({ aspect: 16 / 9 })
    const prev = root.quaternion.clone(), q = prev.clone()
    for (let i = 0; i <= (id ? 1080 : 552); i++) {
      const p = { inspectKind: id ? 'ak' : 'ar', inspectAge: i / 120, ammo: 10, reload: 0 }
      clip(root, p, 1)
      pose(p, 0, 1)
      scene.updateMatrixWorld(true)
      surface.getWorldQuaternion(q)
      if (i) assert.ok(prev.angleTo(q) < Math.PI / 12, library[id].code + ' 翻腕 ' + p.inspectAge)
      prev.copy(q)
    }
  }
})

function checkFore(style, gear) {
  const { surface, model, pose, frame, scene, root } = fixture(style, 0, gear)
  const body = model.children[0]
  // A backward-pointing thumb can still touch the correct side. Measure
  // reach in weapon coordinates, independent of camera tilt and scale.
  const localGun = model.matrixWorld.clone().invert()
  const base = surface.skeleton.getBoneByName('Thumb1').getWorldPosition(new Vector3()).applyMatrix4(localGun)
  const span = tipIn(surface, digits[4], localGun).sub(base)
  const advance = gear?.frontGrip ? span.y : -span.z
  assert.ok(advance > 0.03, style.code + ' 拇指没有向前或沿竖握把向上延伸 ' + advance)
  const points = []
  const v = new Vector3()
  body.traverseVisible((node) => {
    if (!node.isMesh || node.material.transparent) return
    const m = body.matrixWorld.clone().invert().multiply(node.matrixWorld)
    const p = node.geometry.attributes.position,
      index = node.geometry.index
    for (let i = 0; i < (index?.count ?? p.count); i++)
      points.push(
        v
          .fromBufferAttribute(p, index ? index.getX(i) : i)
          .applyMatrix4(m)
          .clone(),
      )
  })
  const geometry = new BufferGeometry().setFromPoints(points)
  const tree = new MeshBVH(geometry)
  const local = body.matrixWorld.clone().invert().multiply(surface.matrixWorld)
  const names = ['Index', 'Middle', 'Ring', 'Little', 'Thumb']
  const map = surface.skeleton.bones.map((b) => names.findIndex((name) => b.name.startsWith(name)))
  const seen = new Set()
  const skin = surface.geometry.attributes.skinIndex
  const ray = new Ray()
  let overlap = 0
  for (let i = 0; i < skin.count; i++) {
    const digit = map[skin.getX(i)]
    surface.getVertexPosition(i, v).applyMatrix4(local)
    if (digit >= 0 && !seen.has(digit) && tree.closestPointToPoint(v, {}, 0, 0.003)) seen.add(digit)
    // A finger that passes through the handguard also touches its surface.
    // Measure all the vertices from the outside, including the palm web.
    const sign = v.x < 0 ? -1 : 1
    ray.origin.set(sign * 0.2, v.y, v.z)
    ray.direction.set(-sign, 0, 0)
    const hit = tree.raycastFirst(ray, DoubleSide)
    if (hit) overlap = Math.max(overlap, (hit.point.x - v.x) * sign * body.scale.x)
  }
  assert.ok(overlap < 0.001, style.code + ' 穿入护木 ' + 1000 * overlap + ' 毫米')
  assert.equal(seen.size, 5, style.code + ' ' + names.filter((_, i) => !seen.has(i)).join(' '))
  // Sample the release and return too. An idle pose alone misses a
  // fingertip sweeping through the far wall as the wrist moves left.
  if (!gear && [0, 1, 2, 12].includes(style.id)) {
    const checkSweep = (time, stride = 13) => {
      local.copy(body.matrixWorld).invert().multiply(surface.matrixWorld)
      for (let i = 0; i < skin.count; i += stride) {
        surface.getVertexPosition(i, v).applyMatrix4(local)
        if (Math.abs(v.x) > 0.07 || v.y < -0.17 || v.y > 0.1) continue
        const sign = v.x < 0 ? -1 : 1
        ray.origin.set(sign * 0.2, v.y, v.z)
        ray.direction.set(-sign, 0, 0)
        const hit = tree.raycastFirst(ray, DoubleSide)
        if (hit) assert.ok((hit.point.x - v.x) * sign * body.scale.x < 0.001, style.code + ' 回握穿入 ' + time)
      }
    }
    const clip = createInspection({ aspect: 16 / 9 })
    for (const t of [0.067, 0.10, 0.117, 2.567, 3.15, 7.8, 8.60]) {
      if (style.id !== 1 && t > 3) continue
      const p = { inspectKind: style.id === 1 ? 'ak' : 'ar', inspectAge: t, ammo: 10, reload: 0 }
      clip(root, p, 1)
      pose(p, 0, 1)
      scene.updateMatrixWorld(true)
      checkSweep(t)
    }
    for (const dry of [false, true]) {
      // A thin fingertip can catch the lip between sampled vertices
      // just as the hand begins to move, or just before it settles.
      const transitions = style.family === 'rifle' ? [0.225, 0.24, 0.248, 1.889, 1.9, 1.936] : []
      for (const t of [0.013, 0.014, 0.017, 0.033, 0.05, ...transitions, 1.94, 1.95, 1.967, 1.978, 1.983]) {
        frame(t, dry)
        checkSweep(t, 1)
      }
    }
  }
  geometry.dispose()
}
test('全部长枪持握时五指贴合护木，指腹和掌心均不穿入两侧', () => {
  for (const style of library.filter((s) => s.slot === 'primary')) checkFore(style)
})
for (const gear of [
  { frontGrip: 1 },
  { frontGrip: 2 },
  { frontGrip: 3 },
  { leftRail: 2, barrel: 1, stock: 2 },
  { rightPanel: 2 },
  { optic: 1, barrel: 3, stock: 3 },
]) {
  test('绕握姿态在换装后重新贴合实际模型 ' + JSON.stringify(gear), () => {
    for (const id of [0, 1, 2, 12]) checkFore(library[id], gear)
  })
}

test('带一体握把的枪身和高护木换装后仍能完整握持', () => {
  for (const id of [3, 6, 7, 16, 19, 41, 62, 63])
    for (const frontGrip of [1, 2, 3]) checkFore(library[id], { frontGrip })
  for (const id of [16, 19, 62]) checkFore(library[id], { frontGrip: 3, barrel: 3 })
  for (const id of [45, 48, 65, 66]) checkFore(library[id], { leftRail: 2 })
})

test('全部枪械的机瞄轴线不被自身机匣、照门或弹匣挡住', () => {
  const ray = new Raycaster()
  for (const style of library.filter((s) => s.slot === 'primary' || s.slot === 'sidearm')) {
    const { root, scene, line, model } = fixture(style, 0)
    assert.ok(line > 0, style.code + ' 缺少瞄具')
    root.position.set(0, -line, 0)
    root.rotation.set(0, 0, 0)
    scene.updateMatrixWorld(true)
    ray.set(new Vector3(0, 0.0001, 0.6), new Vector3(0, 0, -1))
    const hit = ray
      .intersectObject(model, true)
      .find((h) => h.object.visible && !h.object.material.transparent)
    assert.ok(!hit, style.code + ' 瞄准线遮挡于 ' + hit?.point.z)
  }
})

test('M4A1 更换枪管与折叠支架时，左手避开护木和支架', () => {
  for (const gear of [{ barrel: 2 }, { support: 1 }, { support: 2 }, { support: 3 }])
    checkFore(library[0], gear)
})

test('M4A1 短护木同时带支架与垂直握把时，五指仍落在握把上', () => {
  for (const support of [1, 2, 3])
    for (const frontGrip of [1, 2, 3]) checkFore(library[0], { support, frontGrip })
  checkFore(library[0], { support: 1, frontGrip: 1, stock: 1, barrel: 1, leftRail: 1 })
})

test('步枪微倾时弹匣仍沿弹匣井直下直上，只有检视可以展示弹药', () => {
  for (const id of [0, 1, 2, 3, 40]) {
    const { frame, cartridge, outgoing, root } = fixture(library[id], 0)
    const home = cartridge.position.clone()
    const rest = cartridge.quaternion.clone()
    const rounds = cartridge.getObjectByName('MagazineRounds')
    for (const dry of [false, true]) {
      let low = 0, last = 0, rising = false
      let leftmost = Infinity
      for (let j = 0; j < reloadLength(dry) * 60; j++) {
        const t = j / 60
        frame(t, dry)
        assert.ok(Math.abs(root.rotation.z) < 0.33 && Math.abs(root.rotation.y) < 0.16)
        if (t >= 0.69 && t <= 1.36) assert.ok(root.rotation.z < -0.15)
        if (t > 1.96) {
          assert.ok(Math.abs(root.rotation.z) < 0.09)
          leftmost = Math.min(leftmost, root.position.x)
          assert.ok(root.position.x - leftmost < 0.006, '枪身归位时再次向右甩动')
        }
        assert.ok(!rounds?.visible && !outgoing.getObjectByName('MagazineRounds')?.visible)
        if (!dry) assert.equal(outgoing.visible, false)
        if (!cartridge.visible) continue
        assert.equal(cartridge.position.x, home.x)
        assert.equal(cartridge.position.z, home.z)
        assert.ok(cartridge.quaternion.angleTo(rest) < 1e-6)
        const drop = home.y - cartridge.position.y
        assert.ok(drop >= 0)
        if (drop < last && !rising) {
          assert.ok(t >= 0.87 && t <= 1.02, '新匣进场时点异常')
          rising = true
        }
        if (rising) assert.ok(drop <= last, '推入过程中出现二次拔匣')
        if (!dry && t < 0.62) assert.equal(drop, 0)
        if (t >= (dry ? 1.35 : 1.28)) assert.equal(drop, 0)
        low = Math.max(drop, low)
        last = drop
      }
      assert.ok(rising && low > 0.38)
    }
  }
})
