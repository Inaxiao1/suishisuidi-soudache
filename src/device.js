import { displayKey, MINIMAL_QUALITY } from './graphics.js'

export const inputModeKey = 'spillway17.input.mode.v1'
export function inputMode() {
  try {
    const mode = localStorage.getItem(inputModeKey)
    if (mode === 'mobile' || mode === 'desktop') return mode
  } catch {}
  return 'auto'
}

export function detectDevice(
  nav = globalThis.navigator,
  coarse = globalThis.matchMedia?.('(pointer: coarse)').matches,
) {
  const ua = nav?.userAgent ?? ''
  const touch = nav?.maxTouchPoints > 0
  const tablet = touch && /Macintosh|MacIntel/.test(ua + ' ' + nav?.platform)
  if (nav?.userAgentData?.mobile || tablet || /Android|iPhone|iPod|iPad|Mobile/i.test(ua)) return 'mobile'
  return touch && coarse && !/Windows/i.test(ua) ? 'mobile' : 'desktop'
}

function numeric(value) {
  return Number.isFinite(value) && value > 0 ? value : null
}

function heapLimit(perf) {
  const bytes = numeric(Number(perf?.memory?.jsHeapSizeLimit))
  return bytes === null ? null : bytes / 1024 ** 3
}

// Chrome exposes live heap counters while most Safari and Firefox builds do
// not. Returning zero for unavailable counters keeps this probe optional.
export function memoryPressure(perf = globalThis.performance) {
  const used = numeric(Number(perf?.memory?.usedJSHeapSize))
  const limit = numeric(Number(perf?.memory?.jsHeapSizeLimit))
  return used === null || limit === null ? 0 : Math.min(1, used / limit)
}

// Browser deviceMemory is deliberately coarse. Unknown mobile devices stay
// on the compact path because iOS does not expose a reliable memory value.
export function deviceProfile(
  nav = globalThis.navigator,
  coarse = globalThis.matchMedia?.('(pointer: coarse)').matches,
  perf = globalThis.performance,
  recovering = false,
) {
  const kind = detectDevice(nav, coarse)
  const memory = numeric(Number(nav?.deviceMemory))
  const cores = numeric(Number(nav?.hardwareConcurrency))
  const heap = heapLimit(perf)
  const saveData = nav?.connection?.saveData === true
  const lowMemory = recovering || kind === 'mobile' ||
    (memory !== null && memory <= 2) ||
    (heap !== null && heap <= 0.512) ||
    (cores !== null && cores <= 2)
  const mediumMemory = !lowMemory && (
    (memory !== null && memory <= 4) ||
    (heap !== null && heap <= 0.768) ||
    (cores !== null && cores <= 4)
  )
  const compact = kind === 'mobile' || lowMemory || mediumMemory
  const tier = lowMemory ? 'low' : mediumMemory ? 'medium' : memory >= 8 && cores >= 8 ? 'high' : 'standard'
  return {
    kind,
    memory,
    cores,
    heap,
    lowMemory,
    compact,
    tier,
    saveData,
    // Save-Data is a network preference. Keep the GPU tier intact, but avoid
    // starting enough decodes at once to make a WebView spike memory.
    loadConcurrency: saveData ? 2 : lowMemory ? 2 : mediumMemory ? 3 : 8,
    activeDistance: lowMemory ? 128 : mediumMemory ? 160 : 330,
    propDistance: lowMemory ? 40 : mediumMemory ? 46 : 68,
    contactMap: lowMemory ? 768 : mediumMemory ? 1024 : 2048,
    staticCadence: lowMemory ? 4 : mediumMemory ? 3 : 1,
    cellCadence: lowMemory ? 3 : mediumMemory ? 2 : 1,
    anisotropy: lowMemory ? 1 : mediumMemory ? 2 : 4,
  }
}

// These values are fixed for the lifetime of a page. A Bluetooth keyboard or
// an in-game input preference must not change the graphics resource tier.
// One compact retry after a lost WebGL context. Never persist a quality change.
function retryGraphics() {
  try {
    const stamp = Number(sessionStorage.getItem('zhou.graphics.retry'))
    sessionStorage.removeItem('zhou.graphics.retry')
    return Date.now() - stamp >= 0 && Date.now() - stamp < 300000
  } catch { return false }
}
export const graphicsRetry = retryGraphics()
export const graphicsProfile = deviceProfile(undefined, undefined, undefined, graphicsRetry)
export const phoneGraphics = graphicsProfile.kind === 'mobile'
// Choose the texture set before the asset table is expanded. Only an explicit
// minimal preset can opt a desktop into smaller assets. Keep hardware defaults
// independent so resetting settings still restores the original preset.
export function minimalAssets(kind, mode, storage) {
  try {
    const touch = (mode === 'auto' ? kind : mode) === 'mobile'
    return JSON.parse(storage.getItem(displayKey(touch)))?.quality === MINIMAL_QUALITY
  } catch { return false }
}
function savedMinimal() {
  try { return minimalAssets(graphicsProfile.kind, inputMode(), localStorage) } catch { return false }
}
export const compactGraphics = graphicsProfile.compact || savedMinimal()
