import * as T from 'three'
import { readFile } from 'node:fs/promises'
import { installGallery } from '../../src/galleryArchive.js'
import { mountGallery } from '../../src/galleryArt.js'
import { library } from '../../src/armory.js'
import { accessorySlots, compatible, designOf, levels } from '../../src/kitCatalog.js'
import { addStudioOverlays, createVX } from '../../src/vx.js'
import { project, screenIslands } from './islands.mjs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

export function variants(id, exhaustive = false) {
  const weapon = Array.from({ length: levels.weapon }, (_, j) => j + 1).find(
    (j) => designOf('weapon', j)?.id === id,
  )
  if (!weapon) return []
  const combinations = []
  const all = { weapon },
    max = { weapon }
  for (const slot of accessorySlots) {
    if (!compatible(weapon, slot, 1)) continue
    all[slot] = 1
    combinations.push({ weapon, [slot]: 1 })
    if (exhaustive) {
      max[slot] = 1
      for (let n = 2; n <= levels[slot]; n++)
        if (compatible(weapon, slot, n)) {
          max[slot] = n
          combinations.push({ weapon, [slot]: n })
        }
    }
  }
  if (!exhaustive)
    for (const optic of [2, 3, 4, 5, 6]) {
      if (compatible(weapon, 'optic', optic)) combinations.push({ weapon, optic })
    }
  combinations.push(all)
  if (exhaustive) combinations.push(max)
  return combinations
}
export function swatches() {
  const materials = {}
  return new Proxy(materials, { get: (t, name) => (t[name] ??= new T.MeshStandardMaterial()) })
}
export function visual(id, gear, mode) {
  const root = new T.Group(),
    m = swatches()
  if (mode === 'studio') {
    const layer = mountGallery(root, m, library[id], gear)
    addStudioOverlays(root, m, library[id], gear, layer.frame)
  } else createVX(root, m, library[id], gear, mode === 'player')
  return root
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) }
  const bytes = await readFile('assets/gallery.bin')
  installGallery(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const mode = process.argv[2] || 'studio',
    failing = {}
  let cases = 0
  for (const item of library.filter((v) => v.slot === 'primary')) {
    for (const gear of variants(item.id, process.argv.includes('--all'))) {
      const model = visual(item.id, gear, mode)
      const blobs = screenIslands(project(model), 736)
      cases++
      if (blobs.length > 1 && blobs[1].size > 12) {
        const k = Object.keys(gear).length > 2 ? 'stack' : Object.keys(gear)[1] + Object.values(gear)[1]
        const row = (failing[k] ??= [])
        row.push(item.id)
        if (process.env.VERBOSE) console.log(item.id, k, JSON.stringify(blobs.slice(1, 3)))
      }
    }
  }
  console.log(mode, cases, 'cases')
  for (const [k, v] of Object.entries(failing)) console.log(k, v.join(','))
  if (Object.keys(failing).length && process.argv.includes('--strict')) process.exitCode = 1
}
