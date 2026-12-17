import { access, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { equipment } from '../src/content/equipment.js'
import { unpackGallery } from '../src/galleryArchive.js'
import { iconHash, meleeHash, renders } from '../src/galleryIcons.js'
import { characterSource } from '../src/content/characters.js'
import { validateContent } from '../src/content/manifest.js'
import { spillwayWorld } from '../server/map.js'
const report = validateContent()
for (const { model } of characterSource) await access(new URL('../assets/' + model + '.glb', import.meta.url))
const bytes = await readFile(new URL('../assets/gallery.bin', import.meta.url))
const archive = unpackGallery(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
const expected = equipment.library
  .filter((d) => d.slot === 'primary' || d.slot === 'sidearm')
  .map((d) => d.id)
assert.deepEqual([...archive.keys()], expected, 'Missing catalog model')
const catalogIds = Object.keys(equipment.catalogue).map(Number)
assert.equal(meleeHash, createHash('sha256').update(await readFile(new URL('../src/meleeArt.js', import.meta.url))).digest('hex'), 'Rebuild melee thumbnails with npm run gallery:icons')
assert.deepEqual(Object.keys(renders).map(Number), catalogIds, 'Missing inventory artwork')
assert.equal(
  iconHash,
  createHash('sha256').update(bytes).digest('hex'),
  'Rebuild inventory thumbnails with npm run gallery:icons',
)
assert.equal(new Set(Object.values(renders)).size, catalogIds.length, 'Duplicate inventory artwork')
for (const data of Object.values(renders))
  assert.equal(Buffer.from(data, 'base64').toString('ascii', 8, 12), 'WEBP')
const world = spillwayWorld()
console.log({
  ...report,
  catalogModels: catalogIds.length,
  collisionBoxes: world.solids.length,
  stairs: world.solids.terrain.steps.length,
})
