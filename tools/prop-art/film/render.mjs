// macOS only. Validate both recordings before encoding a local comparison.
import { resolve, join } from 'node:path'
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
const root = resolve(import.meta.dirname, '../../..')
const qa = join(root, 'output/online-test/art-refresh')
const paired = join(qa, 'film/paired')
const deliver = join(root, '实机截图/美术升级')
const manifest = { clips: [], fps: 60, width: 2560, height: 900, sampleStep: 5, lead: 0.4 }
async function digest(path) {
  const hash = createHash('sha256')
  for await (const part of createReadStream(path)) hash.update(part)
  return hash.digest('hex')
}
for (const revision of ['before', 'after']) {
  const sha256 = await digest(revision === 'before' ? join(qa, 'previous', '断流行动.html') : join(root, '随时随地搜打撤.html'))
  for (let id = 0; id < 24; id++) {
    const folder = join(paired, revision, String(id))
    const record = JSON.parse(await readFile(join(folder, 'report.json'), 'utf8'))
    assert.equal(record.sha256, sha256)
    assert.equal(record.id, id)
    assert.equal(record.revision, revision)
    assert.ok(record.width === 1248 && record.height === 702 && record.count >= 293 && record.maxGap < 54)
    const shots = (await readFile(join(folder, 'frames.csv'), 'utf8')).trim().split('\n')
    const times = shots.map((row) => +row.split(',')[1])
    assert.ok(times.every((t, i) => Number.isFinite(t) && (!i || t >= times[i - 1])))
    const errors = Array.from({ length: 300 }, (_, i) =>
      times.reduce((e, t) => Math.min(e, Math.abs((i * 1000) / 60 - t)), Infinity),
    )
    const maxDeviation = Math.max(...errors)
    assert.ok(maxDeviation < 29)
    manifest.clips.push({ ...record, maxDeviation })
  }
}
console.log('Validated', manifest.clips.length, 'camera recordings')
await mkdir(deliver, { recursive: true })
const final = join(deliver, '24件检视动作对照.mp4')
const draft = join(paired, randomUUID() + '.mp4')
try {
  const result = spawnSync('swift', [join(import.meta.dirname, 'compose.swift'), paired, draft], {
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0)
  manifest.file = await digest(draft)
  await rename(draft, final)
  await writeFile(join(qa, 'current/qa/paired.json'), JSON.stringify(manifest, null, 2))
} finally {
  await rm(draft, { force: true })
}
