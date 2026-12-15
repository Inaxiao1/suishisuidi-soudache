import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const names = JSON.parse(await readFile('tools/gallery-sources.json', 'utf8'))
export const hash = (data) => createHash('sha256').update(data).digest('hex')
export async function original(id) {
  const { file, hash: expected } = names[id]
  const data = await readFile(resolve(process.env.GALLERY_CACHE || 'art-source/Quaternius', file + '.glb'))
  assert.equal(hash(data), expected)
  const source = 'q-guns50-' + file + '.glb'
  const url = 'https://touhid-hz.github.io/shooter-asset-library/viewer.html?src=assets/weapons/' + source
  return { source, url, hash: expected, glb: data.toString('base64') }
}
