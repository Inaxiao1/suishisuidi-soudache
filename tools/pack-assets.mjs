// Build-time dependencies stay out of both the browser and the game server.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'
import sharp from 'sharp'
import { model, packGallery, texture } from './asset-codec.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const isAsset = /^[a-zA-Z0-9_-]+\.(jpg|glb|hdr|bin|png)$/
const cache = 'output/.asset-cache'
const recipe = hash(Buffer.concat([
  await readFile(new URL('./asset-codec.mjs', import.meta.url)),
  await readFile(new URL('./pack-assets.mjs', import.meta.url)),
  await readFile(new URL('../src/galleryArchive.js', import.meta.url)),
  Buffer.from(JSON.stringify([sharp.versions, process.versions.brotli])),
]))

async function encode(name, source) {
  let raw = source
  let file = name
  if (name.endsWith('.glb')) raw = await model(source, name.startsWith('touch-'), name.endsWith('-rig.glb') ? 1024 : 512)
  else if (name.startsWith('touch-') && name.endsWith('.jpg')) {
    const edge = name === 'touch-watershed.jpg' ? 1280 : 512
    raw = await sharp(source).resize(edge, edge, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer()
    file = name.slice(0, -4) + '.webp'
  }
  else if (name === 'gallery.bin') raw = packGallery(source)
  else if (/\.(jpg|png)$/.test(name)) {
    raw = await texture(source, name)
    if (raw !== source) file = name.slice(0, -extname(name).length) + '.webp'
  }
  const digest = hash(raw)
  let bytes = raw
  // Keep just one physical representation for large binary files. Clients
  // without Brotli are served a decompressed stream by the static server.
  if (/\.(glb|hdr|bin)$/.test(name) && raw.length >= 96 * 1024) {
    const compressed = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })
    if (raw.length - compressed.length >= Math.max(32 * 1024, raw.length * 0.035)) bytes = compressed
  }
  const disk = bytes === raw ? file : file + '.' + digest.slice(0, 16) + '.' + raw.length + '.br'
  return { meta: { file, disk, size: raw.length, digest, stored: hash(bytes) }, bytes }
}

async function cached(name, source) {
  const path = join(cache, name + '.' + hash(recipe + hash(source)).slice(0, 24))
  try {
    const data = await readFile(path)
    const split = data.indexOf(10)
    const meta = JSON.parse(data.subarray(0, split))
    const bytes = data.subarray(split + 1)
    if (hash(bytes) === meta.stored) return { meta, bytes }
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
  }
  const { meta, bytes } = await encode(name, source)
  const pending = path + '.' + process.pid + '.tmp'
  try {
    await writeFile(pending, Buffer.concat([Buffer.from(JSON.stringify(meta) + '\n'), bytes]))
    await rename(pending, path)
  } finally {
    await rm(pending, { force: true })
  }
  return { meta, bytes }
}

export async function packAssets(folder) {
  await mkdir(folder, { recursive: true })
  await mkdir(cache, { recursive: true })
  const names = (await readdir('assets')).sort().filter(n => isAsset.test(n) && !['hangar.png','falcon.png'].includes(n))
  const variants = new Map(names.filter(n => /[.](glb|jpg)$/.test(n) && n !== 'station.jpg').map(n => ['touch-' + n, n]))
  names.push(...variants.keys())
  const records = new Map()
  let original = 0
  const queue = [...names]
  async function worker() {
    while (queue.length) {
      const name = queue.shift()
      const source = await readFile(join('assets', variants.get(name) ?? name))
      if (!variants.has(name)) original += source.length
      const { meta, bytes } = await cached(name, source)
      if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp|glb|hdr|bin)$/.test(meta.file) ||
          (meta.disk !== meta.file && meta.disk !== meta.file + '.' + meta.digest.slice(0, 16) + '.' + meta.size + '.br'))
        throw Error('素材缓存文件名错误 ' + name)
      await writeFile(join(folder, meta.disk), bytes)
      records.set(name, { ...meta, transfer: bytes.length })
    }
  }
  await Promise.all([worker(), worker()])
  const assets = {}, sizes = {}, transfer = {}, stored = new Map()
  for (const name of names) {
    const item = records.get(name)
    if (stored.has(item.disk)) throw Error('发布素材重名 ' + item.disk)
    assets[name] = '/assets/' + item.file + '?v=' + item.digest.slice(0, 16)
    sizes[name] = item.size
    transfer[name] = item.transfer
    stored.set(item.disk, item.stored)
  }
  // Clean generated variants from previous builds, including old JPEGs
  // replaced by WebP. Never touch the source assets folder.
  for (const name of await readdir(folder)) {
    if (/^[a-zA-Z0-9_-]+\.(jpg|glb|hdr|bin|png|webp)(\.[a-f0-9]{16}(\.\d+)?\.br)?$/.test(name) && !stored.has(name))
      await rm(join(folder, name))
  }
  const total = Object.values(transfer).reduce((a, b) => a + b, 0)
  console.log('素材原件', original, '字节，发布素材', total, '字节')
  return { assets, sizes, transfer, stored }
}
