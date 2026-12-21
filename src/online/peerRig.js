import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { operator, outfit } from '../operator.js'
import { textiles, displayProp } from '../wardrobe.js'
import { centerModel, exhibition } from '../modelArt.js'
import { selected } from '../armory.js'
import { lookKey } from '../collectionArt.js'
import { designOf } from '../kitCatalog.js'
import { glovePositions, mountMelee, mountPistol } from '../operatorHands.js'
import { displayScale } from '../grasp.js'
import { clothDyes } from '../couture.js'
import { contactShadow } from './peerShadow.js'
import { createFieldPose } from './peerPose.js'
import { outline, peerDetail } from './peerDetail.js'

// A single hidden driver solves the pose for all avatars of a character.
// Replicas own their joint transforms, skeleton textures and dye uniforms.
// Vertex buffers, apparel and display materials remain shared and immutable.
export function createPeerRig(character, patrol = false, solids) {
  const materials = textiles()
  const detailMaterial = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.79,
    side: T.DoubleSide,
  })
  const placeholder = new T.Group()
  placeholder.name = 'PeerDisplay'
  placeholder.scale.setScalar(displayScale)
  const index = patrol ? 1 : 0
  const modelKey = patrol ? 'escort-rig' : character.model
  const controller = operator(new T.Group(), index, materials, { root: placeholder }, modelKey)
  const { pivot, prop, rig } = controller
  const scale = character.height / (patrol ? 1.68 : 1.552)
  const pose = createFieldPose(controller, patrol, scale, solids)
  const art = new Map(),
    owned = new Set([detailMaterial, materials.web.map])
  if (rig.badge) owned.add(rig.badge)
  const sharedMaps = new Set()
  const source = []
  pivot.traverse((node) => source.push(node))
  const skin = source.find((o) => o.isSkinnedMesh && o.geometry.attributes._rest)
  const detail = peerDetail(skin.geometry, modelKey)
  const coarse = new Map()
  const settings = { levels: [0], hasAid: false, hasPlate: false }
  rig.dressFor(settings)
  function retain(node) {
    if (!node.isMesh) return
    // The articulated free-hand surface is shared with the first-person rig.
    if (node.isSkinnedMesh && node.material.map) sharedMaps.add(node.material.map)
    if (node !== skin && !node.name.endsWith('FreeGlove')) owned.add(node.geometry)
    owned.add(node.material)
    if (node.material.map?.isCanvasTexture && !sharedMaps.has(node.material.map)) owned.add(node.material.map)
  }
  function retainDisplay(node) {
    // The gallery and first-person view share the original surface maps.
    if (node.isMesh && node.material.map) sharedMaps.add(node.material.map)
    retain(node)
  }
  pivot.traverse(retain)

  function simplify() {
    if (coarse.size) return
    const pieces = new Map()
    controller.dressGear({})
    pivot.updateMatrixWorld(true)
    // The wardrobe is in bind pose on the very first call only. Build each
    // static piece relative to its animated socket, even after the first pose.
    eachMesh: for (const mesh of source) {
      if (!mesh.isMesh || mesh === skin || !mesh.visible) continue
      let anchor = mesh.parent
      // Optional guard equipment needs a separate outline per attachment.
      // Baking all of it into the spine would give every distant guard a pack.
      while (anchor !== rig.model && !anchor.isBone && !anchor.userData.outfitSocket &&
          !anchor.name.endsWith('Cuff')) {
        // A hidden pouch must not be baked into the body. Dynamic sockets
        // (including hands) keep their own visibility on the replica.
        if (!anchor.visible) continue eachMesh
        anchor = anchor.parent
      }
      if (anchor === rig.model) continue
      if (!pieces.has(anchor)) pieces.set(anchor, [])
      pieces.get(anchor).push(mesh)
    }
    for (const [anchor, parts] of pieces) {
      const free = anchor.userData.handPose && anchor.name.endsWith('Free')
      const shape = outline(parts, anchor, detailMaterial, free ? glovePositions('hang') : null)
      if (!shape) continue
      owned.add(shape.geometry)
      const poses = free ? { hang: shape.geometry } : null
      if (free) {
        for (const pose of ['plant', anchor.name === 'LeftFree' ? 'support' : 'wrap']) {
          poses[pose] = outline(parts, anchor, detailMaterial, glovePositions(pose)).geometry
          owned.add(poses[pose])
        }
      }
      coarse.set(anchor, { shape, poses })
    }
  }
  function propModel(style, near, mods, skin) {
    if (!style) return null
    const key = skin || mods ? style.id + ':' + (mods ? lookKey(mods) : '') + ':' + (skin || '') : style
    let entry = art.get(key)
    if (!entry) {
      const { root, setLivery } = style.slot !== 'primary' ? exhibition(style) : displayProp(style, mods)
      if (skin) setLivery(null, skin)
      root.traverse(retainDisplay)
      entry = { root }
      art.set(key, entry)
    }
    if (near) return entry.root
    if (!entry.proxy) {
      const parts = []
      entry.root.updateMatrixWorld(true)
      entry.root.traverseVisible((node) => {
        if (node.isMesh) parts.push(node)
      })
      entry.proxy = outline(parts, entry.root, detailMaterial)
      if (entry.proxy) owned.add(entry.proxy.geometry)
    }
    return entry.proxy
  }

  // Measure the muzzle once per displayed weapon, including the distant proxy.
  const tips = new WeakMap()
  function muzzle(model) {
    if (tips.has(model)) return tips.get(model)
    const bounds = new T.Box3(), point = new T.Vector3()
    model.updateMatrixWorld(true)
    const inverse = model.matrixWorld.clone().invert(), local = new T.Matrix4()
    model.traverseVisible(node => {
      if (!node.isMesh) return
      const attr = node.geometry.attributes.position
      local.multiplyMatrices(inverse, node.matrixWorld)
      for (let i = 0; i < attr.count; i++) {
        point.fromBufferAttribute(attr, i).applyMatrix4(local)
        if (point.z < bounds.min.z) bounds.makeEmpty()
        if (point.z <= bounds.min.z + 0.0001) bounds.expandByPoint(point)
      }
    })
    const tip = bounds.getCenter(new T.Vector3())
    tips.set(model, tip)
    return tip
  }
  const spark = new T.OctahedronGeometry(1)
  const flame = new T.MeshBasicMaterial({ color: 0xffbd54, transparent: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  owned.add(spark)
  owned.add(flame)

  function make(gear, near, pistol = false) {
    if (!near) simplify()
    const side = near && !pistol && designOf('sidearm', gear.sidearm)
    if (side && !art.has(side)) {
      const display = centerModel(exhibition(side))
      display.root.traverse(retainDisplay)
      art.set(side, display)
    }
    controller.dressGear(gear)
    rig.showCarry?.(side ? { sidearm: art.get(side).root } : null, 0)
    pivot.traverse(retain)
    const dyes = clothDyes(),
      blink = { value: 0 }
    for (const key of Object.keys(dyes)) dyes[key].value.copy(rig.dyes[key].value)
    const replica = clone(pivot)
    const links = [],
      remove = [],
      parts = [],
      hands = [],
      skeletons = []
    let body, held
    // Pair once. The shared driver may switch wardrobe before the next frame,
    // so only links to permanent animated joints and sockets are retained.
    function pair(a, b) {
      if (a === skin) {
        body = b
        outfit(body, index, blink, dyes, rig.badge)
      } else if (a === prop) held = b
      if (!near && a.isMesh && a !== skin) {
        remove.push(b)
        return
      }
      if (b.isSkinnedMesh) skeletons.push(b.skeleton)
      if (a.isBone || a === prop || a.parent === rig.model || a.parent?.parent === rig.model)
        links.push([a, b])
      if (!near && coarse.has(a)) parts.push([a, b, coarse.get(a)])
      a.children.forEach((child, i) => pair(child, b.children[i]))
    }
    pair(pivot, replica)
    for (const node of remove) node.removeFromParent()
    for (const [socket, parent, { shape, poses }] of parts) {
      const part = shape.clone()
      parent.add(part)
      if (poses) hands.push([socket, part, poses])
    }
    // Shared world-space cue for an active in-game module. The regular
    // depth test keeps it behind walls, like the rest of the avatar.
    let light
    const style = pistol ? designOf('sidearm', gear.sidearm) : designOf('weapon', gear.weapon)
    const model = propModel(style, near, near && !pistol ? gear.mods : undefined, near && !pistol && gear.skin)
    const palm = replica.getObjectByName('RightPalm')
    let melee
    function carryMelee() {
      const style = selected({ collection: gear }, 'melee')
      const sample = propModel(style, near)
      if (!sample) return
      melee = sample.clone()
      melee.name = 'PeerMelee-' + style.id
      mountMelee(melee)
      palm.add(melee)
    }
    let flash
    if (model) {
      const child = model.clone()
      if (near) child.scale.setScalar(1)
      if (pistol) mountPistol(child, style)
      flash = new T.Group()
      flash.name = patrol ? 'PatrolMuzzle' : 'OperatorMuzzle'
      flash.position.copy(muzzle(model))
      flash.visible = false
      for (let i = 0; i < 5; i++) {
        const jet = new T.Mesh(spark, flame)
        const angle = i * Math.PI / 2
        jet.scale.setScalar(i ? 0.024 : 0.053)
        jet.scale.z = i ? 0.062 : 0.12
        jet.rotation.set(i ? Math.cos(angle) * 0.75 : 0, i ? Math.sin(angle) * 0.75 : 0, 0)
        jet.translateZ(-jet.scale.z * 0.85)
        flash.add(jet)
      }
      child.add(flash)
      held.add(child)
    }
    // The two source meshes have different eye heights above the bind sole.
    replica.scale.setScalar(scale)
    replica.traverse((node) => { node.castShadow = false })
    const shadow = contactShadow(replica)
    function update(p, motion, t, lod) {
      pose(p, motion, t, near)
      shadow.update(p, motion, lod)
      blink.value = Math.pow(Math.max(0, Math.cos(t * 1.397 + 0.9 + Math.sin(t * 0.87) * 0.25)), 315)
      body.geometry = detail[lod]
      for (const [a, b] of links) {
        b.position.copy(a.position)
        b.quaternion.copy(a.quaternion)
        b.scale.copy(a.scale)
        if (a.userData.handPose) b.visible = a.visible
      }
      for (const [socket, part, poses] of hands) {
        if (socket.visible) part.geometry = poses[socket.userData.pose] ?? poses.hang
      }
      held.visible = prop.visible && !!model
      if (flash) {
        flash.visible = held.visible && motion.flash > 0
        flash.scale.setScalar(Math.sqrt(motion.flash))
        flash.rotation.z = (p.actionTick ?? 0) * 1.76
      }
      const showMelee = !patrol && p.slot === 1 && (motion.climb?.reach ?? 0) < .12
      if (showMelee && !melee) carryMelee()
      if (melee) melee.visible = showMelee
      if (p.moduleOn && !light) {
        light = new T.Sprite(
          new T.SpriteMaterial({
            color: 0xff3b4d,
            depthWrite: false,
            transparent: true,
            opacity: 0.94,
            toneMapped: false,
          }),
        )
        light.scale.set(0.043, 0.043, 1)
        replica.add(light)
      }
      if (light) {
        light.visible = !!p.moduleOn && (!p.slot || p.slot === 3)
        light.material.color.setHex([0xff3b4d, 0xff5845, 0x73fda0, 0x62baff][p.moduleTone] ?? 0xff3b4d)
        light.position.set(-0.135, 1.34 - 0.43 * (p.crouch || 0), 0.45)
      }
    }
    function dispose() {
      replica.removeFromParent()
      for (const s of skeletons) s.dispose()
      body.material.dispose()
      shadow.dispose()
      light?.material.dispose()
    }
    return { root: replica, update, dispose }
  }
  return {
    make,
    dispose() {
      for (const asset of owned) asset.dispose()
      owned.clear()
      art.clear()
    },
  }
}
