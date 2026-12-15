import { inspectClip } from './portraitPose.js'
import { zoomAlpha } from './opticView.js'
import { createReloadPose } from './reloadPose.js'
import { group, PI, clamp, V } from './render.js'
import { createVX, EYE_LINE } from './vx.js'
import { frontEffects } from './effects.js'
import { hands } from './gloves.js'
import { finishRig } from './finish.js'
import { artMaterials, releaseModel } from './modelArt.js'
import { lookKey } from './collectionArt.js'
import { selected } from './armory.js'

function curve(t, a, b) {
  const u = clamp((t - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}
const hold = (t, a, b, c, d) => curve(t, a, b) - curve(t, c, d)

export function createView(arms, eye) {
  const rig = group(arms),
    root = group(rig),
    m = artMaterials()
  const prism = { value: 1 }
  const support = hands(rig, root, m)
  let model, design, dot, lens, pose, paint
  let visual, inspectModel
  function useArt(next, gear) {
    visual = lookKey(gear)
    if (model) releaseModel(model)
    design = next
    model = group(root)
    const created = createVX(model, m, next, gear, true)
    support.fit(created.portrait)
    dot = created.dot
    lens = created.lens
    pose = createReloadPose(root, created.cartridge, support, model)
    paint = finishRig(model, prism)
    inspectModel = inspectClip(model, eye)
  }
  const released = new V(),
    magGrip = new V()
  const effects = frontEffects(rig, root, m)
  const setLivery = finishRig(rig, prism)
  root.rotation.order = 'YXZ'
  support.hand.rotation.order = 'YXZ'
  return {
    root,
    hand: support.hand,
    effects,
    update(p) {
      const style = selected(p)
      if (style !== design || visual !== lookKey(p.gear)) useArt(style, p.gear)
      prism.value = Number(p.finish === 'prism')
      setLivery(p.livery)
      paint(p.livery)
      rig.visible = !p.slot && zoomAlpha(p) < 0.7
      if (p.slot) return
      const a = p.aim,
        s = p.sprint * (1 - a) * (1 - a),
        b = p.bob,
        step = p.phase,
        rest = 1 - a
      const reload = p.reload ? 1 - p.reload : 0,
        empty = p.reloadEmpty ?? false
      const inspect = p.inspectWeight || 0,
        side = p.inspectTurn || 0
      const maneuver = (p.reloadBlend ?? 1) * hold(reload, 0, empty ? 0.043 : 0.062, empty ? 0.879 : 0.922, 1)
      const low = Math.sin(PI * p.switching) + Math.sin(PI * p.heal)
      const kick = p.kick,
        twist = p.twist || 0,
        lift = p.lift || 0
      const motion = rest * (1 - Math.max(maneuver, inspect))
      const drift = p.drift || 0,
        breath = p.breath || 0
      const run = Math.cos(step) * s * b
      const arc = 4 * a * rest
      root.position.set(
        0.141 * rest +
          0.01 * arc +
          motion *
            ((0.012 + 0.01 * s) * Math.cos(step) * b +
              p.swayX -
              0.047 * s -
              0.013 * p.strafe +
              0.0045 * drift) +
          twist * (0.004 - 0.003 * a),
        -EYE_LINE -
          0.072 * rest -
          0.012 * arc +
          motion *
            (0.005 * breath -
              (0.009 + 0.007 * s) * b * Math.sin(step * 2 - 0.41) -
              0.043 * s +
              p.swayY +
              p.land * 0.026) +
          kick * (0.006 - 0.005 * a),
        -0.571 +
          0.202 * a +
          motion * (0.014 * b * Math.cos(step) + 0.047 * s) +
          kick * (0.037 - 0.023 * a) +
          lift * 0.007,
      )
      const tiltZ = 0.013 * drift * motion + 0.05 * run - 0.035 * p.strafe * motion
      root.rotation.set(
        0.068 * rest +
          motion * (p.swayY + 0.23 * s + (0.014 + 0.015 * s) * b * Math.cos(2 * step) - p.land * 0.045) +
          0.055 * kick * (1 - 0.81 * a) +
          lift * 0.019,
        0.125 * rest + motion * (0.93 * s + p.swayX + 0.033 * run - 0.019 * p.strafe) + twist * 0.012,
        -0.036 * rest + tiltZ - 0.49 * s - 0.071 * arc + twist * 0.046,
      )
      if (inspect) inspectModel(root, inspect, side, p.inspectAge)
      pose(p, maneuver, inspect, low)
      if (lens) lens.material.opacity = 0.072 + 0.13 * rest
      dot.visible = a > 0.67
      if (dot.visible) {
        root.updateWorldMatrix(true, false)
        // The luminous mark follows the aiming ray while the housing moves around it.
        const inv = root.matrixWorld.clone().invert()
        const o = released.set(0, 0, 0).applyMatrix4(inv)
        const d = magGrip.set(0, 0, -1).transformDirection(inv)
        dot.position.copy(o).addScaledVector(d, (-0.002 - o.z) / d.z)
        dot.visible = Math.abs(dot.position.x) < 0.029 && Math.abs(dot.position.y - EYE_LINE) < 0.022
      }
    },
  }
}
