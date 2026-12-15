// Regenerate the server snapshot from the geometry link on /tools/orthophoto.html.
// Usage: node tools/pack-map.mjs /path/to/spillway-geometry.json
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { currentMap as map } from '../src/content/maps/index.js'
import { verifyBake } from '../server/collision.js'

import { validateGeometry as validate } from '../src/content/maps/geometry.js'
export const validateGeometry = (snapshot) => validate(snapshot, map)

async function pack(path) {
  if (!path || process.argv.length !== 3) throw Error('用法 node tools/pack-map.mjs <导出的 JSON 文件路径>')
  const snapshot = JSON.parse(await readFile(path, 'utf8'))
  console.log(`导出文件中有 ${snapshot.boxes?.length} 个碰撞盒，${snapshot.steps?.length} 段楼梯`)
  const bytes = gzipSync(verifyBake(snapshot, map), { level: 9 })
  const dir = new URL('../server/maps/', import.meta.url)
  const file = fileURLToPath(new URL(`${map.id}.v${map.version}.json.gz`, dir))
  const previous = await readFile(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  const changed = !previous?.equals(bytes)
  if (changed) {
    await mkdir(dir, { recursive: true })
    const temporary = `${file}.${process.pid}.tmp`
    try {
      await writeFile(temporary, bytes)
      await rename(temporary, file)
    } finally {
      await rm(temporary, { force: true })
    }
  }
  console.log(`${changed ? '写入成功' : '内容一致，未覆盖'} ${file}`)
  console.log(
    `${snapshot.boxes.length} 个碰撞盒，${snapshot.steps.length} 段楼梯，${map.containers.length} 个物资箱，${bytes.length} 字节`,
  )
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  pack(process.argv[2]).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
