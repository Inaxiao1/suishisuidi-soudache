import { Matrix4, Vector2, Vector3 } from 'three'

// Record the last displayed transforms, not the last simulation step.
// The foreground is rendered with a fixed eye at the origin. Project each
// point back into that same eye using its own rigid motion, including roll.
export function gestureShutter(eye) {
  const uniforms = {
    armHistory: { value: new Matrix4() },
    palmHistory: { value: new Matrix4() },
    palmCenter: { value: new Vector3() },
    armLens: { value: new Vector2(1, 1) },
    shutter: { value: 0 },
  }
  const arm = new Matrix4(),
    palm = new Matrix4()
  const projection = new Matrix4()
  let lastZoom = 1
  let previous,
    last = -Infinity
  let root, hand, time, scale
  function reset() {
    previous = null
    root = hand = null
    scale = uniforms.shutter.value = 0
    last = -Infinity
  }
  function track(model, wrist, seconds, amount) {
    root = model
    hand = wrist
    time = seconds
    scale = amount
  }
  function present() {
    if (!scale || !root || !hand || !root.parent?.visible) return reset()
    const dt = time - last
    const exposed = dt > 1e-5 && dt < 0.092 && root === previous
    uniforms.shutter.value = 0
    if (exposed) {
      uniforms.armHistory.value.copy(root.matrixWorld).invert().premultiply(arm)
      uniforms.palmHistory.value.copy(hand.matrixWorld).invert().premultiply(palm)
      // Reprojection compares the current UV to the previous focal length.
      // Both histories map into the previous frame before the perspective divide.
      if (lastZoom !== eye.zoom) {
        const ratio = lastZoom / eye.zoom
        projection.makeScale(ratio, ratio, 1)
        uniforms.armHistory.value.premultiply(projection)
        uniforms.palmHistory.value.premultiply(projection)
      }
      uniforms.palmCenter.value.setFromMatrixPosition(hand.matrixWorld)
      const lens = eye.projectionMatrixInverse.elements
      uniforms.armLens.value.set(lens[0], lens[5])
      // Short exposure in seconds, not a fixed number of display frames.
      uniforms.shutter.value = scale * Math.min(1.1, 0.0068 / dt)
    }
    arm.copy(root.matrixWorld)
    palm.copy(hand.matrixWorld)
    lastZoom = eye.zoom
    last = time
    previous = root
  }
  return { uniforms, track, present, reset }
}
