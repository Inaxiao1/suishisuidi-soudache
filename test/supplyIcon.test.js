import test from 'node:test'
import assert from 'node:assert/strict'
import { lootCatalog } from '../src/content/loot.js'
import { art } from '../src/online/inventoryView.js'
import { supplyArt } from '../src/fitting/art.js'
import { dressImages } from '../src/fitting/dressImages.js'
import { equipment } from '../src/content/equipment.js'

test('物资图标不复用同一格，配装和搜刮使用同一图集坐标', () => {
  const seen = new Set()
  for (const item of Object.values(lootCatalog.byId)) {
    if (item.slot) continue
    const markup = art(item.id)
    assert.equal(markup, supplyArt(item.id))
    assert.doesNotMatch(markup, /undefined|NaN/)
    assert.ok(!seen.has(markup), item.id)
    seen.add(markup)
  }
})

test('各级防具和携行具使用不同的缩略图，覆盖整个装备目录', () => {
  const seen = new Set()
  for (const slot of ['helmet', 'vest', 'rig', 'pack']) {
    assert.equal(dressImages[slot].length, equipment.bySlot[slot].length)
    for (const item of equipment.bySlot[slot]) {
      const image = dressImages[slot][item.tier - 1]
      assert.ok(!seen.has(image))
      assert.ok(art(item.id).includes(image) && supplyArt(item.id).includes(image))
      seen.add(image)
    }
  }
})
