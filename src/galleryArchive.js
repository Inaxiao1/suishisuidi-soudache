// Game render data. The archive contains normalized triangle artwork and
// surface lighting only. It has no simulation, prices or attachment rules.
export const pigmentNames = Object.freeze([
  'DarkWood',
  'Metal',
  'DarkMetal',
  'Black',
  'Wood',
  'MainLight',
  'MainDark',
  'Main',
  'Black2',
  'LightMetal',
  'Grey',
  'Glass',
  'Green',
])
export const archiveMagic = Object.freeze([0x4741, 0x3353])
let current
export function unpackGallery(buffer) {
  const words = new Uint16Array(buffer)
  let offset = 0
  const get = () => words[offset++]
  function check(ok) {
    if (!ok) throw new Error('Invalid gallery artwork')
  }
  const take = (n) => {
    check(offset + n <= words.length)
    const a = words.subarray(offset, offset + n)
    offset += n
    return a
  }
  check(get() === archiveMagic[0])
  const version = get(),
    legacy = version === 0x3253
  check(legacy || version === archiveMagic[1])
  const models = new Map(),
    count = get()
  check(count > 0 && count < 512)
  for (let i = 0; i < count; i++) {
    const id = get(),
      n = get(),
      h = get() / 65535,
      depth = get() / 65535
    check(!models.has(id) && n > 0 && n <= 48 && h > 0 && depth > 0)
    const layers = []
    for (let j = 0; j < n; j++) {
      // Variant 3 adds an illustration layer to the high byte. Variant 2
      // is kept readable so that art reviews can load archival comparisons.
      const tag = get(),
        region = tag >>> 8,
        pigment = pigmentNames[tag & 255],
        v = get(),
        t = get()
      check((legacy ? region === 0 : region < 3) && pigment && v > 0 && t > 0 && t % 3 === 0)
      const points = take(v * 4),
        indices = take(t)
      check(indices.every((index) => index < v))
      layers.push({ pigment, region, points, indices })
    }
    models.set(id, { layers, h, depth, legacy })
  }
  if (!legacy)
    for (const shape of models.values()) {
      shape.mark = Array.from(take(5), (x) => x / 65535)
      check(shape.mark.every((x) => x > 0 && x <= 1))
      const width = get(),
        height = get(),
        count = get() + 65536 * get()
      check(width > 0 && width <= 2048 && height > 0 && height <= width && count > 0)
      const pixels = width * height * 2
      check(count <= pixels)
      const data = take(Math.ceil(count / 2))
      const packed = new Uint8Array(data.buffer, data.byteOffset, count)
      let written = 0
      for (const token of packed) {
        if (token & 128) check(token & 15)
        written += 1 + (token & 128 ? (token >>> 4) & 7 : token)
      }
      check(written === pixels)
      shape.cavity = { width, height, packed }
    }
  check(offset === words.length)
  return models
}
// Keep inactive pictures packed. Expand only a texture about to be drawn.
export function unpackCavity({ width, height, packed }) {
  const half = width * height,
    pixels = new Uint8Array(2 * half)
  let i = 0
  for (const code of packed) {
    const n = 1 + (code & 128 ? (code >>> 4) & 7 : code)
    if (code & 128) pixels.fill(code & 15, i, i + n)
    i += n
  }
  for (let j = 0; j < half; j++) {
    pixels[half + j] = (pixels[half + j] ^ pixels[j]) * 17
    pixels[j] *= 17
  }
  return pixels
}
export function installGallery(buffer) {
  current = unpackGallery(buffer)
  return current
}
export const galleryMesh = (id) => current?.get(id)
