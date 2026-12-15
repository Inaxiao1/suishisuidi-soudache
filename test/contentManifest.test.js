import { test } from 'node:test'
import assert from 'node:assert/strict'
import { characterSource } from '../src/content/characters.js'
import { equipment, equipmentSource, createEquipmentCatalog } from '../src/content/equipment.js'
import { lootCatalog } from '../src/content/loot.js'
import { currentMap } from '../src/content/maps/index.js'
import { contentVersion, validateContent } from '../src/content/manifest.js'

// Functions close over internal tables. Drafts for the cross-reference check
// contain only the serializable part of the catalog.
function draftLoot() {
  const { roll, gearSources, ...definitions } = lootCatalog
  return structuredClone(definitions)
}

test('内容摘要与四份目录一致，显式传入数据或对象属性重排不影响结果', () => {
  const info = validateContent()
  assert.ok(Object.isFrozen(info))
  assert.equal(info.contentVersion, contentVersion)
  assert.match(contentVersion, /^c1-[a-f0-9]{16}$/)
  assert.equal(info.mapId, currentMap.id)
  assert.equal(info.mapVersion, currentMap.version)
  assert.equal(info.characters, characterSource.length)
  assert.equal(info.equipment, Object.keys(equipment.parts).length)
  assert.equal(info.designs, equipment.library.length)
  assert.equal(info.items, Object.keys(lootCatalog.byId).length)
  assert.equal(info.tradeItems, lootCatalog.tradeItems.length)
  assert.equal(info.pools, Object.keys(lootCatalog.pools).length)
  assert.equal(info.containers, currentMap.containers.length)
  assert.equal(info.entries, currentMap.entries.length)
  assert.equal(info.exits, currentMap.exits.length)
  const map = Object.fromEntries(Object.entries(currentMap).reverse())
  const loot = draftLoot()
  loot.byId = Object.fromEntries(Object.entries(loot.byId).reverse())
  assert.deepEqual(
    validateContent({
      characters: structuredClone(characterSource),
      equipment: createEquipmentCatalog(),
      map,
      loot,
    }),
    info,
  )
})

test('角色数值、装备条目、地图和抽取顺序的变更都产生独立版本', () => {
  const characters = structuredClone(characterSource)
  characters[0].maxStamina++
  const config = structuredClone(equipmentSource)
  config.items.find((p) => p.protection).protection++
  const map = structuredClone(currentMap)
  map.containers[0].x += 0.25
  const loot = draftLoot()
  const table = Object.values(loot.pools).find((p) => Object.keys(p.weights).length > 1)
  table.weights = Object.fromEntries(Object.entries(table.weights).reverse())
  const options = [{}, { characters }, { equipment: createEquipmentCatalog(config) }, { map }, { loot }]
  const versions = options.map((o) => validateContent(o).contentVersion)
  assert.equal(new Set(versions).size, options.length)
  assert.equal(validateContent().contentVersion, contentVersion)
})

test('跨表校验按实际装载的物资目录追踪地图箱型、额外物品、任务与货运引用', () => {
  const missing = draftLoot()
  const pool = currentMap.containers[0].name
  delete missing.pools[pool]
  assert.throws(() => validateContent({ loot: missing }), /unknown loot pool/)
  const map = structuredClone(currentMap)
  map.containers[0].bonus = 'missingBonus'
  assert.throws(() => validateContent({ map }), /missingBonus/)
  const badQuest = structuredClone(currentMap)
  badQuest.quest.missingQuest = badQuest.guaranteed[0]
  assert.throws(() => validateContent({ map: badQuest }), /missingQuest/)
  const badRoute = structuredClone(currentMap)
  badRoute.routes[0][2][0] = 'missingFreight'
  assert.throws(() => validateContent({ map: badRoute }), /missingFreight/)
})

test('装备和物资表需要双向一致，校验拒绝缺失、错价或孤立的装备', () => {
  const id = Object.keys(equipment.parts)[0]
  const missing = draftLoot()
  delete missing.byId[id]
  assert.throws(() => validateContent({ loot: missing }), /equipment unknown item/)
  const altered = draftLoot()
  altered.byId[id].value++
  assert.throws(() => validateContent({ loot: altered }), /mismatched value/)
  const extra = draftLoot()
  extra.byId.extra = { ...extra.byId[id], id: 'extra' }
  assert.throws(() => validateContent({ loot: extra }), /orphan equipment extra/)
})

test('非法角色、未知物品以及无效的池权重在内容发布前拒绝', () => {
  assert.throws(() => validateContent({ characters: [] }), /角色/)
  const bad = draftLoot()
  Object.values(bad.pools)[0].weights.unknownId = 1
  assert.throws(() => validateContent({ loot: bad }), /unknownId/)
  const broken = draftLoot()
  Object.values(broken.pools)[0].weights.aid = Infinity
  assert.throws(() => validateContent({ loot: broken }), /invalid weight/)
  const sale = draftLoot()
  sale.tradeItems.push('unknownSale')
  assert.throws(() => validateContent({ loot: sale }), /unknownSale/)
})

test('地区特产、装备与地图绑定，错误引用在生成房间之前被拦截', () => {
  const map = structuredClone(currentMap)
  const site = map.sites[0]
  site[4] = 'new-site'
  assert.throws(() => validateContent({ map }), /unknown site use new-site/)
  map.localLoot[site[4]] = []
  assert.throws(() => validateContent({ map }), /empty local loot/)
  map.localLoot[site[4]].push('unknownItem')
  assert.throws(() => validateContent({ map }), /unknown local item unknownItem/)
  map.localLoot[site[4]][0] = Object.keys(equipment.parts)[0]
  const original = validateContent({ map }).contentVersion
  map.localLoot[site[4]][0] = 'watch'
  assert.notEqual(validateContent({ map }).contentVersion, original)
})

test('值班出口和任务配置拒绝停运时无处交付或覆盖其他物资的变更', () => {
  const map = structuredClone(currentMap)
  map.shiftSchedule.F = 0
  assert.throws(() => validateContent({ map }), /invalid shift weight/)
  map.shiftSchedule.F = 65
  assert.notEqual(validateContent({ map }).contentVersion, contentVersion)
  map.routes[0][3] = 'F'
  assert.throws(() => validateContent({ map }), /no active delivery exit/)
  map.routes[0][3] = ['F', 'G']
  map.quest.pass = map.quest.core
  assert.throws(() => validateContent({ map }), /duplicate quest socket/)
})
