import { Bone, Euler, Group, Matrix4, Quaternion, Vector3 } from 'three'
import { gloveSkin } from './digits.js'
import { glovePanel } from './gloveFabric.js'
import { attachGlove, displayScale } from './grasp.js'
import { rigId } from './content/armoryExpansion.js'
import { meleeGrip } from './meleeMotion.js'

// The actor faces +Z. In its frame +X is anatomical left (opposite to
// screen-side in first person). The shared hand surface points along +X,
// with the palm normal +Y and the little finger at +Z.
const basis = (along, normal) => {
  const x = new Vector3(...along).normalize()
  const z = x
    .clone()
    .cross(new Vector3(...normal))
    .normalize()
  const y = z.clone().cross(x)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}
const blade = basis([0, -0.17, 1], [1, 0, 0])
// Handgun support runs along the firing hand, thumb above its knuckles.
const support = basis([0, 0, -1], [1, 0, 0])
export const supportWrist = new Vector3(-0.065, -0.1, 0.104)
const openPanels = new WeakMap()
function fieldPanel(fabric) {
  if (!openPanels.has(fabric)) openPanels.set(fabric, glovePanel())
  return openPanels.get(fabric)
}

// Both gloves pivot about the solved wrist. Keep the contact sculpt for
// braced weapons. All free gestures start from the same straight bind hand.
export function operatorHand(hand, side, fabric) {
  const prefix = side > 0 ? 'Left' : 'Right'
  const panel = fieldPanel(fabric)
  const grip = attachGlove(hand, side, panel)
  const palm = hand.getObjectByName(prefix + 'Palm')
  const contact = hand.getObjectByName(prefix + 'GloveMesh')
  function anchor(name) {
    const node = new Bone()
    node.name = prefix + name
    node.userData.handPose = true
    palm.add(node)
    return node
  }
  const fixed = anchor('Grip')
  fixed.add(contact)
  const free = anchor('Free')
  const { surface, flex } = gloveSkin(free, panel)
  surface.name = prefix + 'FreeGlove'
  surface.scale.z = side
  for (const bone of surface.skeleton.bones) bone.name = prefix + 'Free' + bone.name
  free.visible = false
  const rest = basis([0, -1, 0], [-side, 0, 0])
  const plant = basis([0.085 * side, -0.018, 1], [0, -1, 0])
  const reach = basis([-0.11, -0.38, 1], [-0.26, -1, 0])
  const press = basis([-1, 0.05, 0.02], [0, 0, -1])
  const release = basis([0, 0.1, 1], [-0.8, 0.45, 0])
  const rotation = new Quaternion(),
    wrist = new Quaternion(),
    angles = new Euler()
  function hold(prop, release) {
    const steady = side > 0 && prop.userData.pistol === true
    free.visible = steady
    fixed.visible = !steady
    if (!steady) return grip(prop, release)
    prop.getWorldQuaternion(rotation).multiply(support)
    palm.quaternion.copy(hand.getWorldQuaternion(wrist).invert()).multiply(rotation)
    free.userData.pose = 'support'
    flex(0, 0, 0, 0, 'support')
  }
  function relax(sway, brace, motion) {
    fixed.visible = false
    free.visible = true
    const carrying = motion?.melee && side < 0 && brace < 0.12
    const swing = motion ? side * Math.cos(motion.gait) * motion.stride : 0
    if (carrying) {
      rotation
        .setFromEuler(
          angles.set(
            -0.29 + 0.1 * sway - 0.3 * motion.raise + 0.4 * motion.sweep,
            0.08 + 1.12 * motion.sweep,
            -0.23 + 0.96 * motion.roll,
          ),
        )
        .multiply(blade)
      free.userData.pose = 'wrap'
      flex(0, 0, 0, 0, 'wrap')
    } else {
      const guard = motion?.melee ? 1 - motion.retreat : 0
      rotation
        .setFromEuler(
          angles.set(
            -0.16 - 0.012 * sway - 0.47 * swing - 0.71 * guard,
            side * (0.39 + 0.08 * swing),
            side * (0.132 + 0.018 * sway),
          ),
        )
        .multiply(rest)
        .slerp(plant, brace)
      free.userData.pose = brace > 0.5 ? 'plant' : 'hang'
      flex(0.49 + 0.51 * brace, 0, brace, (0.21 * Math.abs(swing) + 0.3 * guard) * (1 - brace), 'hang')
    }
    palm.quaternion.copy(hand.getWorldQuaternion(wrist).invert()).multiply(rotation)
  }
  function interact(motion, amount) {
    const checking = motion.search > motion.healing
    const pinch = 0.5 + 0.5 * Math.cos(motion.handTime * 5.7)
    fixed.visible = false
    free.visible = true
    rotation.copy(release).slerp(checking ? reach : press, amount)
    palm.quaternion.copy(hand.getWorldQuaternion(wrist).invert()).multiply(rotation)
    free.userData.pose = checking ? 'hang' : 'plant'
    flex(checking ? 0.88 - 0.54 * pinch : 0.8, 0, 0.16, checking ? 0.42 * pinch : 0.12, 'hang')
  }
  return { hold, relax, interact }
}

// Bake each resting silhouette once, independently of whichever player
// last drove the shared skeleton. Far avatars need only the wrist transform.
const silhouettes = new Map()
export function glovePositions(pose) {
  if (silhouettes.has(pose)) return silhouettes.get(pose)
  const { surface, flex } = gloveSkin(new Group(), null)
  if (pose === 'plant') flex(1, 0, 1)
  else if (pose === 'hang') flex(0.49, 0, 0, 0, 'hang')
  else flex(0, 0, 0, 0, pose)
  surface.updateMatrixWorld(true)
  const position = surface.geometry.attributes.position.clone()
  const v = new Vector3()
  for (let i = 0; i < position.count; i++) {
    surface.getVertexPosition(i, v)
    position.setXYZ(i, v.x, v.y, v.z)
  }
  silhouettes.set(pose, position)
  return position
}

// Offsets are in the same frame as wristPoint. The holster and the held
// gun may share a source model, so replace any earlier centring transform.
const pistolMounts = [
  [0.91, 3, 5, 0], // Glock 17
  [0.9, 3, 0, 0.06], // M1911
  [0.91, -7, 2, 0], // M9
  [0.79, 9, -25, -0.18], // Desert Eagle
]
export function mountPistol(item, style) {
  const [size, y, z, tilt] = pistolMounts[rigId(style.id) - 28] ?? pistolMounts[0]
  item.position.set(0, y, z).multiplyScalar(0.001 / displayScale)
  item.rotation.set(tilt, 0, 0)
  item.scale.setScalar(size)
}

// Same grip centre and wrap as the first-person melee pose. RightPalm
// is a proper rotation, with the right glove reflected only along its Z.
export function mountMelee(item) {
  item.position.set(meleeGrip.x, meleeGrip.y, 0)
  item.rotation.set(0, 0, meleeGrip.roll + meleeGrip.edge)
  item.scale.z *= -1
}
