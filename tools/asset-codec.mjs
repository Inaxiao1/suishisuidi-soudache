// Build only. Do not modify the source art, skeleton, meshopt streams, or UVs.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { unpackGallery, packedVersion, archiveMagic } from '../src/galleryArchive.js'

const align = n => Math.ceil(n / 4) * 4
const webp = (source, quality) =>
  sharp(source).webp({ quality, alphaQuality: 100, effort: 4, smartSubsample: true }).toBuffer()

export async function texture(source, name) {
  // Keep small UI images pixel exact. Normal maps are sampled as vectors.
  if (source.length < 150 * 1024) return source
  const quality = name.endsWith('_n.jpg') || name.endsWith('.png') ? 90 : name === 'watershed.jpg' ? 84 : 86
  const result = await webp(source, quality)
  return result.length < source.length * 0.94 ? result : source
}

export async function model(source, compact = false, edge = 1024) {
  assert.equal(source.readUInt32LE(0), 0x46546c67)
  assert.equal(source.readUInt32LE(4), 2)
  assert.equal(source.readUInt32LE(8), source.length)
  const end = 20 + source.readUInt32LE(12)
  const scene = JSON.parse(source.subarray(20, end))
  if (!scene.images?.length) return source
  assert.equal(source.readUInt32LE(end + 4), 0x004e4942)
  const bin = source.subarray(end + 8)
  assert.equal(bin.length, source.readUInt32LE(end))
  const normals = new Set(scene.materials?.map(m => scene.textures[m.normalTexture?.index]?.source))
  const replacements = []
  for (const [index, image] of scene.images.entries()) {
    if (image.mimeType !== 'image/jpeg' || image.bufferView === undefined) continue
    const view = scene.bufferViews[image.bufferView]
    if (view.buffer !== 0 || (!compact && view.byteLength < 65536)) continue
    const start = view.byteOffset ?? 0
    const before = bin.subarray(start, start + view.byteLength)
    const after = compact
      ? await sharp(before).resize(edge, edge, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toBuffer()
      : await webp(before, normals.has(index) ? 89 : 86)
    if (!compact && after.length >= before.length * 0.94) continue
    replacements.push({ start, stop: align(start + before.length), after })
    view.byteLength = after.length
    image.mimeType = 'image/webp'
  }
  if (!replacements.length) return source
  for (const t of scene.textures) {
    if (scene.images[t.source]?.mimeType !== 'image/webp') continue
    t.extensions ??= {}
    t.extensions.EXT_texture_webp = { source: t.source }
    delete t.source
  }
  for (const list of ['extensionsUsed', 'extensionsRequired'])
    scene[list] = [...new Set([...(scene[list] ?? []), 'EXT_texture_webp'])]

  // Rebase only physical offsets. Meshopt references the BIN chunk from a
  // virtual decompressed buffer, which has a separate address space.
  replacements.sort((a, b) => a.start - b.start)
  const blocks = []
  let cursor = 0
  for (const { start, stop, after } of replacements) {
    assert.ok(start >= cursor && start % 4 === 0 && stop <= bin.length)
    blocks.push(bin.subarray(cursor, start), after, Buffer.alloc(align(after.length) - after.length))
    cursor = stop
  }
  blocks.push(bin.subarray(cursor))
  const data = Buffer.concat(blocks)
  function relocate(view) {
    if (view?.buffer !== 0) return
    const old = view.byteOffset ?? 0
    let offset = old
    for (const { start, stop, after } of replacements) {
      if (old <= start) break
      assert.ok(old >= stop)
      offset += align(after.length) - (stop - start)
    }
    assert.ok(offset >= 0 && offset + view.byteLength <= data.length)
    view.byteOffset = offset
  }
  for (const v of scene.bufferViews) {
    relocate(v)
    relocate(v.extensions?.EXT_meshopt_compression)
  }
  scene.buffers[0].byteLength = data.length
  const json = Buffer.from(JSON.stringify(scene))
  const header = Buffer.from(source.subarray(0, 20))
  const chunk = Buffer.from(source.subarray(end, end + 8))
  header.writeUInt32LE(28 + align(json.length) + data.length, 8)
  header.writeUInt32LE(align(json.length), 12)
  chunk.writeUInt32LE(data.length, 0)
  return Buffer.concat([header, json, Buffer.alloc(align(json.length) - json.length, 32), chunk, data])
}

// Reversible transform for the gallery: zigzag the per-component differences
// and group bytes of similar significance before HTTP compression.
export function packGallery(source) {
  assert.equal(source.readUInt16LE(2), archiveMagic[1])
  const models = unpackGallery(source.buffer.slice(source.byteOffset, source.byteOffset + source.length))
  const bytes = Buffer.from(source)
  bytes.writeUInt16LE(packedVersion, 2)
  function encode(words, stride) {
    let offset = words.byteOffset
    for (let c = 0; c < stride; c++) {
      let previous = 0
      for (let i = c; i < words.length; i += stride) {
        const d = ((words[i] - previous) << 16) >> 16
        previous = words[i]
        const n = (d << 1) ^ (d >> 15)
        bytes[offset] = n
        bytes[offset + words.length] = n >>> 8
        offset++
      }
    }
  }
  for (const { layers } of models.values()) for (const layer of layers) {
    encode(layer.points, 4)
    encode(layer.indices, 1)
  }
  return bytes
}
