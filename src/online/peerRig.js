import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { operator, outfit } from '../operator.js'
import { textiles, displayProp } from '../wardrobe.js'
import { centerModel, exhibition } from '../modelArt.js'
import { designOf } from '../kitCatalog.js'
import { displayScale } from '../grasp.js'
import { clothDyes } from '../couture.js'
import { createFieldPose } from './peerPose.js'
import { outline, peerDetail } from './peerDetail.js'

// A single hidden driver solves the pose for all avatars of a character.
// Replicas own their joint transforms, skeleton textures and dye uniforms.
// Vertex buffers, apparel and display materials remain shared and immutable.
export function createPeerRig(character, patrol = false) {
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
  const pose = createFieldPose(controller, patrol)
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
    if (node !== skin) owned.add(node.geometry)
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
    for (const mesh of source) {
      if (!mesh.isMesh || mesh === skin || !mesh.visible) continue
      let anchor = mesh.parent
      while (anchor !== rig.model && !anchor.isBone && !anchor.name.endsWith('Cuff')) anchor = anchor.parent
      if (anchor === rig.model) continue
      if (!pieces.has(anchor)) pieces.set(anchor, [])
      pieces.get(anchor).push(mesh)
    }
    for (const [anchor, parts] of pieces) {
      const shape = outline(parts, anchor, detailMaterial)
      if (shape) {
        owned.add(shape.geometry)
        coarse.set(anchor, shape)
      }
    }
  }
  function propModel(gear, near) {
    const style = designOf('weapon', gear.weapon)
    if (!style) return null
    let entry = art.get(style)
    if (!entry) {
      const { root } = displayProp(style)
      root.traverse(retainDisplay)
      entry = { root }
      art.set(style, entry)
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

  function make(gear, near) {
    if (!near) simplify()
    const side = near && designOf('sidearm', gear.sidearm)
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
      skeletons = []
    let body, held
    // Pair once. The shared driver may switch wardrobe before the next frame,
    // so only links to permanent animated joints and sockets are retained.
    function pair(a, b) {
      if (a === skin) {
        body = b
        outfit(body, index, blink, dyes, rig.badge)
      } else if (a === prop) held = b
      if (b.isSkinnedMesh) skeletons.push(b.skeleton)
      if (a.isBone || a === prop || a.parent === rig.model || a.parent?.parent === rig.model)
        links.push([a, b])
      if (!near && a.isMesh && a !== skin) remove.push(b)
      if (!near && coarse.has(a)) parts.push([b, coarse.get(a)])
      a.children.forEach((child, i) => pair(child, b.children[i]))
    }
    pair(pivot, replica)
    for (const node of remove) node.removeFromParent()
    for (const [parent, shape] of parts) parent.add(shape.clone())
    // Shared world-space cue for an active in-game module. The regular
    // depth test keeps it behind walls, like the rest of the avatar.
    let light
    const model = propModel(gear, near)
    if (model) {
      const child = model.clone()
      if (near) child.scale.setScalar(1)
      held.add(child)
    }
    // The two source meshes have different eye heights above the bind sole.
    replica.scale.setScalar(character.height / (patrol ? 1.68 : 1.552))
    function update(p, motion, t, lod) {
      pose(p, motion, t, near)
      blink.value = Math.pow(Math.max(0, Math.cos(t * 1.397 + 0.9 + Math.sin(t * 0.87) * 0.25)), 315)
      body.geometry = detail[lod]
      for (const [a, b] of links) {
        b.position.copy(a.position)
        b.quaternion.copy(a.quaternion)
        b.scale.copy(a.scale)
      }
      held.visible = prop.visible && !!model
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
        light.visible = !!p.moduleOn && !p.slot
        light.material.color.setHex([0xff3b4d, 0xff5845, 0x73fda0, 0x62baff][p.moduleTone] ?? 0xff3b4d)
        light.position.set(-0.135, 1.34 - 0.43 * (p.crouch || 0), 0.45)
      }
    }
    function dispose() {
      replica.removeFromParent()
      for (const s of skeletons) s.dispose()
      body.material.dispose()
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
