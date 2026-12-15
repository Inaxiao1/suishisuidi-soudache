// Rebuild the existing material catalog without stale names or thumbnails.
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { library } from '../src/armory.js'

const dir = resolve(process.env.ART_QA || 'output/online-test/art-refresh/current/onscreen')
const views = JSON.parse(await readFile(join(dir, 'observations.json'), 'utf8'))
const designs = library.map(({ id, code, subtitle: name, group, index, family, label, slotName, slot }) => ({
  id,
  code,
  name,
  group,
  index,
  family,
  label,
  slotName,
  slot,
}))
const shots = []
for (const it of designs) {
  const obs = views.find((row) => row.current === it.id)
  assert.ok(obs?.heading.includes(it.code))
  const capture = async (kind) => {
    const frame = await readFile(join(dir, kind + '-' + it.id + '.jpg'))
    assert.ok(frame.readUInt16BE(0) === 0xffd8 && frame.length > 4096)
    return 'data:image/jpeg;base64,' + frame.toString('base64')
  }
  const pair = await Promise.all([capture('neutral'), capture('prism')])
  assert.notEqual(pair[0], pair[1])
  shots.push(pair)
}
const template = await readFile('tools/catalog/appearance.html', 'utf8')
const page = template
  .replace('/*MODELS*/', () => JSON.stringify(designs))
  .replace('/*IMAGES*/', () => JSON.stringify(shots))
await writeFile('装备外观图鉴.html', page)
console.log('Appearance catalog', shots.length, 'designs,', shots.length * 2, 'screenshots')
