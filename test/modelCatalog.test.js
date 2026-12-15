import test from 'node:test'
import assert from 'node:assert/strict'
import { library, defaultRack, rackCode, readRack, searchDesigns } from '../src/armory.js'
import { equipment } from '../src/content/equipment.js'
import { lootCatalog } from '../src/content/loot.js'
import { partName, designOf } from '../src/kitCatalog.js'
import { encodeKit, decodeKit } from '../src/kit.js'

const oldPrimary =
  'VX-17 VX-24 CL-46 NW-09 RS-11 RS-26 VP-32 CX-05 HV-71 HV-82 YL-40 AE-91 DF-21 DF-33 HV-43 ARX-56 HKV-08 TR-27 ST-49 RL-18 TG-42 TG-66 OC-53 BX-80'.split(
    ' ',
  )
const oldSecondary = ['LR-02', 'LR-03', 'LR-08', 'LR-09']
const names = [...oldPrimary, ...oldSecondary]

test('主副武器展示名称、交易条目、库存条目与图鉴使用同一份目录', () => {
  const all = library.filter((d) => ['primary', 'sidearm'].includes(d.slot))
  assert.equal(all.length, 28)
  assert.equal(new Set(all.map((d) => d.code)).size, 28)
  assert.equal(library[0].code, 'M4A1')
  assert.equal(library[28].code, 'Glock 17')
  for (const d of all) {
    const item = equipment.byDesign[d.id]
    assert.equal(designOf(item.k, item.t), d)
    assert.ok(!names.includes(d.code))
    assert.equal(partName(item.k, item.t), d.title)
    assert.equal(item.spec[0], item.name)
    assert.equal(lootCatalog.byId[item.id].name, item.name)
  }
})
test('保留旧四槽文本和 DL2 编号，拒绝主副条目错位或未知型号', () => {
  for (const [i, primary] of oldPrimary.entries()) {
    for (const [j, secondary] of oldSecondary.entries()) {
      const rack = { ...defaultRack, primary: i, sidearm: j + 28 }
      const old = primary + ' / OR-01 / ' + secondary + ' / KD-01'
      assert.deepEqual(readRack(old), rack)
      assert.deepEqual(readRack(rackCode(rack)), rack)
      assert.ok(!rackCode(rack).includes(primary))
      assert.equal(readRack(secondary + ' / OR-01 / ' + primary + ' / KD-01'), null)
      const str = 'DL2-' + String(i + 1).padStart(2, '0') + '-' + (j + 1) + '0000000'
      assert.equal(encodeKit(decodeKit(str)), str)
    }
  }
  assert.equal(readRack('constructor / OR-01 / LR-02 / KD-01'), null)
  assert.equal(readRack('UNKNOWN / OR-01 / LR-02 / KD-01'), null)
})

test('名称检索兼容旧代号、全角字母、空格与短横，严格分享码仍单独解析', () => {
  const hits = (text) => searchDesigns(text, true).map((it) => it.id)
  assert.equal(hits('').length, 28)
  assert.equal(hits('近战').length, 0)
  assert.deepEqual(hits('ｇＬｏＣｋ１７'), [28])
  assert.deepEqual(hits('vx24'), [1])
  assert.deepEqual(hits('AK 47'), [1])
  assert.deepEqual(hits('  Desert_Eagle '), [31])
  assert.deepEqual(hits('  ---  '), [])
  for (const [i, name] of names.entries()) assert.deepEqual(hits(name), [i < 24 ? i : i + 4])
})
