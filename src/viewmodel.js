import { slotSkin } from './content/weaponSkins.js'
import { sprintPose } from './sprintPose.js'
import { activeGear } from './simulation/weaponSlots.js'
import { designOf, gearId } from './kitCatalog.js'
import { createInspection } from './inspectionPose.js'
import { inspectClip } from './portraitPose.js'
import { zoomAlpha } from './opticView.js'
import { createReloadPose } from './reloadPose.js'
import { group, PI, clamp, V } from './render.js'
import { createVX, EYE_LINE } from './vx.js'
import { frontEffects } from './effects.js'
import { glovePanel } from './gloveFabric.js'
import { hands, fieldHands } from './gloves.js'
import { finishRig } from './finish.js'
import { artMaterials, releaseModel } from './modelArt.js'
import { lookKey } from './collectionArt.js'
import { foregroundLens, framingFor, sightDepth } from './weaponFraming.js'
import { selected } from './armory.js'

function curve(t, a, b) {
  const u = clamp((t - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}
const hold = (t, a, b, c, d) => curve(t, a, b) - curve(t, c, d)

export function createView(arms, eye) {
  const display = group(arms),
    rig = group(display),
    root = group(rig),
    m = artMaterials()
  const prism = { value: 1 }
  const panel = glovePanel()
  const support = hands(rig, root, m, panel)
  const updateHands = fieldHands(display, m, panel)
  let model, design, dot, lens, pose, paint, line, cycle
  let visual, inspectModel, framing, muzzleDistance
  function useArt(next, gear) {
    visual = lookKey(gear)
    if (model) releaseModel(model)
    design = next
    framing = framingFor(next, gear?.optic)
    model = group(root)
    const created = createVX(model, m, next, gear, true)
    muzzleDistance = effects.register(model, gear)
    support.fit(created.portrait)
    dot = created.dot
    line = created.line
    cycle = created.cycle
    lens = created.lens
    pose = createReloadPose(root, created.cartridge, support, model, eye)
    paint = finishRig(model, prism)
    inspectModel = createInspection(eye, inspectClip(model, eye), created.cartridge)
  }
  const released = new V(),
    magGrip = new V()
  const effects = frontEffects(rig, root, m)
  const setLivery = finishRig(display, prism)
  root.rotation.order = 'YXZ'
  support.hand.rotation.order = 'YXZ'
  return {
    root,
    hand: support.hand,
    effects,
    update(p, time = 0) {
      const pistol = p.slot === 2
      const gear = pistol ? undefined : activeGear(p)
      const style =
        (pistol ? designOf('sidearm', p.gear?.sidearm) : designOf('weapon', gear?.weapon)) ??
        selected(p, pistol ? 'sidearm' : 'primary')
      if (style !== design || visual !== lookKey(gear)) useArt(style, gear)
      const skin = !pistol && slotSkin(p, gearId('weapon', gear?.weapon), p.slot === 3 ? 'secondary' : 'weapon')
      prism.value = Number(!skin && p.finish === 'prism')
      setLivery(p.livery)
      paint(skin ? null : p.livery, skin, time, p)
      const tuck = p.climbTime ? hold(p.climbTime, 0, 0.14, 0.74, 1) : 0
      updateHands(p, time, tuck)
      rig.position.y = 0
      rig.visible = p.slot !== 1 && zoomAlpha(p) < 0.7 && tuck < 1
      if (p.slot === 1 || tuck >= 1) return foregroundLens(eye, 1, 0)
      const a = p.aim,
        b = p.bob,
        step = p.phase,
        rest = 1 - a
      const reload = p.reload ? 1 - p.reload : 0,
        empty = p.reloadEmpty ?? false
      const inspect = p.inspectWeight || 0
      // Recover the normal pose and foreground zoom together as the hand
      // returns to the guard, starting at 1.8 s on both rifle clips.
      const recover = style.family === 'rifle' && p.reloadTime > 1.8
        ? 1.8 / p.reloadTime
        : (empty ? 0.879 : 0.922)
      const maneuver = (p.reloadBlend ?? 1) * hold(reload, 0, empty ? 0.043 : 0.062, recover, 1)
      const low = Math.sin(PI * p.switching) + Math.sin(PI * p.heal)
      const kick = p.travel ?? p.kick,
        twist = p.twist || 0,
        lift = p.settle ?? p.lift ?? 0
      const motion = rest * (1 - Math.max(maneuver, inspect))
      const drift = p.drift || 0,
        breath = p.breath || 0
      const arc = 4 * a * rest
      // Interpolate a single rigid hold. Both animations already blend to
      // their own absolute camera-space tracks, including when interrupted.
      const [x, y, depth, pitch, yaw, ratio] = framing
      const raised = (1 - curve(tuck, 0, 0.24)) * (1 - Math.min(1, low))
      const run = (p.carry ?? p.sprint) * raised * rest * rest
      const held = rest * raised
      const lowered = rest - held
      const aimDepth = pistol ? 0.421 : line ? sightDepth(design) : 0.369
      const sight = line || EYE_LINE
      foregroundLens(eye, ratio, (raised - run) * (1 - inspect) * (1 - maneuver))
      root.position.set(
        x * held +
          0.141 * lowered +
          0.01 * arc +
          motion * (0.012 * Math.cos(step) * b + p.swayX - 0.013 * p.strafe + 0.0045 * drift) +
          twist * (0.004 - 0.003 * a),
        y * held -
          (pistol ? 0.141 : 0.158) * lowered -
          sight * a -
          0.012 * arc +
          motion * (0.005 * breath - 0.009 * b * Math.sin(step * 2 - 0.41) + p.swayY + p.land * 0.026) +
          kick * (0.006 - 0.005 * a),
        -depth * held -
          (pistol ? 0.525 : 0.461) * lowered -
          aimDepth * a +
          motion * 0.014 * b * Math.cos(step) +
          kick * (0.037 - 0.023 * a) +
          lift * 0.007,
      )
      const tiltZ = 0.013 * drift * motion - 0.035 * p.strafe * motion
      root.rotation.set(
        pitch * held +
          0.068 * lowered +
          motion * (p.swayY + 0.014 * b * Math.cos(2 * step) - p.land * 0.045) +
          0.055 * kick * (1 - 0.89 * a) +
          lift * (0.019 - 0.012 * a),
        yaw * held +
          0.125 * lowered +
          motion * (p.swayX - 0.019 * p.strafe) +
          twist * (0.012 - 0.008 * a),
        -0.036 * rest + tiltZ - 0.071 * arc + twist * (0.046 - 0.029 * a),
      )
      sprintPose(root, p, style.family, muzzleDistance, eye.aspect, run)
      if (inspect) inspectModel(root, p, inspect)
      pose(p, maneuver, inspect, low)
      cycle?.(p)
      rig.position.y = -0.65 * tuck
      if (lens) lens.material.opacity = 0.072 + 0.13 * rest
      dot.visible = !line && a > 0.67
      if (dot.visible) {
        root.updateWorldMatrix(true, false)
        // The luminous mark follows the aiming ray while the housing moves around it.
        dot.parent.updateWorldMatrix(true, false)
        const inv = dot.parent.matrixWorld.clone().invert()
        const o = released.set(0, 0, 0).applyMatrix4(inv)
        const d = magGrip.set(0, 0, -1).transformDirection(inv)
        dot.position.copy(o).addScaledVector(d, (-0.002 - o.z) / d.z)
        dot.visible = Math.abs(dot.position.x) < 0.029 && Math.abs(dot.position.y - EYE_LINE) < 0.022
      }
    },
  }
}
