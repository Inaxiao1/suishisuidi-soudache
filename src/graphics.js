// Only the 3D buffer is scaled. HUD, sights and pointer coordinates remain in CSS pixels.
export const HIGH_QUALITY = 100
export const LOW_QUALITY = 50

export function renderBudget(quality, width, height, dpr, maxSamples, maxTextureSize) {
  const low = quality === LOW_QUALITY
  const pixels = low ? 1280 * 720 : 3200000
  // Small phone viewports would be unreadable at three quarters of a CSS pixel.
  const scale = low ? Math.min(1, Math.max(0.75, 540 / Math.min(width, height))) : 1
  return {
    low,
    ratio: Math.min(dpr * scale, low ? 1 : 1.65, Math.sqrt(pixels / (width * height))),
    samples: low ? 0 : Math.min(4, maxSamples),
    shadowSize: Math.min(maxTextureSize, low ? 1024 : 4096),
  }
}

// Only sustained foreground gameplay is a useful load signal. Use a real
// time window (not a fixed number of frames) for 60, 90 and 144 Hz screens.
// Recover much more slowly than we shed load to avoid thrashing the GPU.
export function adaptiveResolution() {
  const steps = [1, 0.91, 0.82, 0.76]
  let index = 0, elapsed = 0, missed = 0, stable = 0, delay = 0
  function reset() {
    index = elapsed = missed = stable = delay = 0
  }
  function sample(dt) {
    if (!(dt > 0 && dt < 0.15)) {
      elapsed = missed = stable = 0
      return
    }
    if (delay > 0) {
      delay -= dt
      return
    }
    elapsed += dt
    if (dt > 0.021) missed += Math.min(dt - 1 / 60, 0.04)
    if (elapsed < 1.25) return
    const load = missed / elapsed
    stable = load < 0.016 ? stable + elapsed : 0
    elapsed = missed = 0
    if (load > 0.115 && index < steps.length - 1) index++
    else if (stable >= 10 && index > 0) index--
    else return
    stable = 0
    delay = 1.8
    return steps[index]
  }
  return { reset, sample }
}
