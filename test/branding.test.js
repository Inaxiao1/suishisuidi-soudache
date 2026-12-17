import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gameName, launchFilename, lookHeader } from '../src/branding.js'
import { formatPlan, parsePlan } from '../src/loadouts.js'
import { formatLook, parseLook } from '../src/livery.js'
import { PROFILE_KEY } from '../src/application/profile.js'

const file = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')
const name = '随时随地搜打撤'
const old = '断流行动'
const look = { finish: 'prism', livery: { pattern: 1, accent: 2 } }

test('项目名、启动入口和载入界面使用相同的中文标题，保留旧进度', async () => {
  const manifest = JSON.parse(await file('package.json'))
  const lock = JSON.parse(await file('package-lock.json'))
  const html = await file('index.html')
  assert.equal(gameName, name)
  assert.equal(launchFilename, name + '.html')
  assert.equal(manifest.displayName, name)
  assert.equal(manifest.name, 'suishisuidi-soudache')
  assert.equal(lock.name, manifest.name)
  assert.equal(lock.packages[''].name, manifest.name)
  assert.ok(html.includes('<title>' + name + '</title>'))
  assert.ok(html.includes('<div class="brand">' + name + '</div>'))
  assert.ok(!html.includes(old))
  assert.equal(PROFILE_KEY, 'spillway17.profile.v1')
})

test('新方案使用新名称，旧版配装、扩容及内嵌涂装继续可读，玩家自定义名称不变', () => {
  const label = old + '·收藏/A'
  const text = formatLook(label, look)
  assert.equal(text.split('\n')[0], lookHeader)
  assert.equal(lookHeader, name + ' · 涂装方案 V1')
  assert.deepEqual(parseLook(text.replace(name, old)), { name: label, ...look })
  for (const [ids, kind] of [
    [['aid'], '配装'],
    [Array(10).fill('kit'), '扩容'],
  ]) {
    const body = formatPlan(label, ids, look)
    assert.equal(body.split('\n')[0], name + ' · ' + kind + '清单 V1')
    const expected = { name: label, ids, look }
    const legacy = body.replaceAll(' · ', ' / ')
    for (const version of [body, body.replaceAll(name, old), body.replace(name, old), legacy, legacy.replaceAll(name, old)]) {
      assert.deepEqual(parsePlan(version), expected)
    }
    assert.equal(parsePlan(body.replace(name, '未知项目')), null)
    assert.equal(parsePlan(body.replace('V1', 'V2')), null)
  }
})
