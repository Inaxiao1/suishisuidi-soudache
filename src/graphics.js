// Only the 3D buffer is scaled. HUD, sights and pointer coordinates remain in CSS pixels.
export const HIGH_QUALITY = 100
export const LOW_QUALITY = 50
export const MINIMAL_QUALITY = 25
export const displayKey = (touch) => 'spillway17.display.v1' + (touch ? '.touch' : '')

export function recoveryQuality(quality) {
  return quality === MINIMAL_QUALITY ? MINIMAL_QUALITY : LOW_QUALITY
}

export function renderBudget(quality, width, height, dpr, maxSamples, maxTextureSize, profile = null) {
  const low = quality === LOW_QUALITY
  // Medium devices share the constrained render target. This keeps a 4 GB
  // browser tab from allocating the desktop shadow atlas and MSAA target at
  // the same time while leaving unknown profiles on the historical budget.
  const constrained = profile?.lowMemory === true || profile?.tier === 'medium'
  const compact = profile?.compact === true
  const high = profile?.tier === 'high'
  if (quality === MINIMAL_QUALITY) {
    // Keep the reticle and controls at CSS resolution. On a short phone
    // screen reserve more pixels per CSS pixel than on a large display.
    const pixels = compact ? 720 * 405 : 960 * 540
    const ratio = Math.min(dpr, Math.min(width, height) < 440 ? 0.78 : 0.7, Math.sqrt(pixels / (width * height)))
    return { low: true, ratio, samples: 0, shadowSize: 0 }
  }
  const pixels = low
    ? compact
      ? 960 * 540
      : 1280 * 720
    : constrained
      ? 1600 * 900
      : high
        ? 4200000
        : 3200000
  // Small phone viewports would be unreadable at three quarters of a CSS pixel.
  const scale = low
    ? Math.min(1, Math.max(compact ? 0.7 : 0.75, 540 / Math.min(width, height)))
    : constrained
      ? 1
      : 1
  const maxRatio = low ? (compact ? 0.95 : 1) : constrained ? 1.2 : high ? 1.75 : 1.65
  return {
    low,
    ratio: Math.min(dpr * scale, maxRatio, Math.sqrt(pixels / (width * height))),
    samples: low ? 0 : Math.min(constrained ? 2 : 4, maxSamples),
    shadowSize: Math.min(maxTextureSize, low ? 1024 : constrained ? 2048 : 4096),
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
  function sample(dt, pressure = 0) {
    if (!(dt > 0 && dt < 0.32)) {
      elapsed = missed = stable = 0
      return
    }
    if (delay > 0) {
      delay -= dt
      return
    }
    elapsed += dt
    if (dt > 0.021) missed += Math.min(dt - 1 / 60, 0.08)
    // A high live heap is a second pressure signal on browsers that expose it.
    // It contributes gradually, so a short allocation spike cannot change the
    // render scale by itself.
    // At sustained 94% heap use, shed one level even at 60 fps.
    if (pressure > 0.88) missed += Math.min((pressure - 0.88) * 2.1, 0.25) * dt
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
