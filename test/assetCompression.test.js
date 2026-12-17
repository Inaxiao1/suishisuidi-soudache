import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { unpackGallery } from '../src/galleryArchive.js'
import { model, packGallery } from '../tools/asset-codec.mjs'

const asset = name => readFile(new URL('../assets/' + name, import.meta.url))
const buffer = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)

test('武器库压缩前后每种武器的几何、材质、分层和光照记录逐字一致', async () => {
  const source = await asset('gallery.bin')
  const packed = packGallery(source)
  const original = unpackGallery(buffer(source))
  const restored = unpackGallery(buffer(packed))
  assert.deepEqual(restored, original)
  assert.throws(() => unpackGallery(buffer(packed.subarray(0, packed.length - 2))))
})

function parse(bytes) {
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const end = 20 + bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.subarray(20, end))
  const bin = bytes.subarray(end + 8)
  assert.equal(json.buffers[0].byteLength, bin.length)
  const data = i => {
    const v = json.bufferViews[i]
    const { byteOffset: start = 0, byteLength, buffer } = v.extensions?.EXT_meshopt_compression ?? v
    assert.equal(buffer, 0)
    assert.equal(start % 4, 0)
    assert.ok(start + byteLength <= bin.length)
    return bin.subarray(start, start + byteLength)
  }
  return { json, data }
}

test('普通模型与带骨架的 Meshopt 模型重新封装后，保持原贴图尺寸和全部非图片数据', async () => {
  for (const name of ['concrete_road_barrier.glb', 'escort-rig.glb']) {
    const source = await asset(name)
    const packed = await model(source)
    assert.ok(packed.length < source.length)
    const input = parse(source), output = parse(packed)
    for (const key of ['nodes', 'skins', 'meshes', 'animations', 'accessors', 'materials'])
      assert.deepEqual(output.json[key], input.json[key], name + ' ' + key)
    const images = new Set(input.json.images.map(i => i.bufferView))
    for (const [i] of input.json.bufferViews.entries()) {
      if (!images.has(i)) assert.deepEqual(output.data(i), input.data(i))
    }
    for (const [i, t] of output.json.textures.entries()) {
      const index = t.source ?? t.extensions.EXT_texture_webp.source
      assert.equal(index, input.json.textures[i].source)
      const image = output.json.images[index]
      const before = await sharp(input.data(image.bufferView)).metadata()
      const after = await sharp(output.data(image.bufferView)).metadata()
      assert.equal(image.mimeType, 'image/' + after.format)
      assert.deepEqual([after.width, after.height], [before.width, before.height])
    }
  }
})
