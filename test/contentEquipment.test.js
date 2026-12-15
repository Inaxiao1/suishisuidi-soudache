import { test } from 'node:test'
import assert from 'node:assert/strict'
import { equipment, equipmentSource, createEquipmentCatalog } from '../src/content/equipment.js'
import { library, families, defaultRack, rackCode, readRack } from '../src/armory.js'
import { parts, designOf, itemForDesign, gearId, groupForPrimary, primaryGroups } from '../src/kitCatalog.js'
import { encodeKit, decodeKit, syncRack } from '../src/kit.js'
import { benchAction, benchPage } from '../src/kitUI.js'
import { kitArt } from '../src/kitArt.js'
import { base } from '../src/rules.js'
import { initOutpost } from '../src/outpost.js'

const copy = () => structuredClone(equipmentSource)

test('目录中的展示外观、库存条目和旧格式计划互相指向同一件物品', () => {
  assert.equal(library, equipment.library)
  assert.equal(families, equipment.families)
  assert.equal(parts, equipment.parts)
  for (const part of Object.values(parts)) {
    assert.equal(gearId(part.k, part.t), part.id)
    assert.equal(part, equipment.bySlot[part.k][part.t - 1])
    assert.deepEqual(part.spec, [
      part.name,
      part.value,
      part.width * part.height,
      part.grade,
      part.icon,
      part.tile,
      part.width,
      part.height,
      part.kg,
    ])
    if (part.designId == null) continue
    const design = designOf(part.k, part.t)
    assert.equal(design, library[part.designId])
    assert.equal(itemForDesign(design), part)
    if (part.k === 'weapon') assert.ok(primaryGroups[groupForPrimary(part.t)].tiers.includes(part.t))
  }
  const code = 'DL2-24-43216633'
  const q = decodeKit(code)
  syncRack(q)
  assert.deepEqual(q.collection, { ...defaultRack, primary: 23, sidearm: 31 })
  assert.equal(encodeKit(q), code)
  assert.deepEqual(readRack(rackCode(q.collection)), q.collection)
  assert.equal(decodeKit('DL17-25-00000000'), null)
  assert.equal(itemForDesign({ id: 'constructor', slot: 'primary' }), undefined)
})

test('重排配置只改变界面顺序，外观编号、库存编号、抽取顺序及美术变体保持不变', () => {
  const source = copy()
  source.items.reverse()
  source.families.reverse()
  source.slots = Object.fromEntries(Object.entries(source.slots).reverse())
  for (const family of source.families) family.entries.reverse()
  const rebuilt = createEquipmentCatalog(source)
  assert.deepEqual(Object.keys(rebuilt.parts), Object.keys(parts))
  assert.deepEqual(rebuilt.parts, parts)
  assert.deepEqual(rebuilt.byDesign, equipment.byDesign)
  assert.deepEqual(rebuilt.primaryGroups[0].tiers, [...primaryGroups.at(-1).tiers].reverse())
  for (const d of rebuilt.library) {
    const previous = library[d.id]
    assert.equal(d.code, previous.code)
    assert.equal(d.slot, previous.slot)
    assert.equal(d.index, previous.index)
    assert.notEqual(d.group, undefined)
    assert.ok(rebuilt.families[d.group].entries.includes(d))
  }
})

test('既有分类插入一款新物资不会重编号其后分类，新增编号不依赖固定每组四项', () => {
  const source = copy()
  const designId = library.length
  const tier = equipment.bySlot.weapon.length + 1
  const next = { id: designId, index: 0, code: 'TEST-01', name: '测试外观' }
  const group = source.families.find((g) => g.slot === 'primary')
  group.entries.unshift(next)
  source.items.unshift({ id: 'newStyle', slot: 'weapon', tier, grade: 0, value: 100, designId })
  const rebuilt = createEquipmentCatalog(source)
  assert.equal(rebuilt.library[designId].code, next.code)
  assert.equal(rebuilt.families[0].entries[0].id, designId)
  assert.equal(rebuilt.primaryGroups[0].tiers[0], tier)
  assert.equal(rebuilt.byDesign[designId].id, 'newStyle')
  assert.equal(rebuilt.bySlot.weapon.at(-1).t, tier)
  assert.deepEqual(rebuilt.bySlot.sidearm, equipment.bySlot.sidearm)
  assert.deepEqual(rebuilt.library.slice(0, library.length), library)
  group.entries[0].name = '外部变更'
  assert.equal(rebuilt.library[designId].name, '测试外观')
  assert.throws(() => {
    rebuilt.parts.newStyle.spec[1] = 0
  }, TypeError)
  assert.equal(parts.newStyle, undefined)
})

test('启动时拒绝配置冲突、损坏的展示引用和不能由当前版方案表示的数据', () => {
  const check = (mutate, pattern) => {
    const data = copy()
    mutate(data)
    assert.throws(() => createEquipmentCatalog(data), pattern)
  }
  check((s) => {
    s.items[1].id = s.items[0].id
  }, /duplicate item ID/)
  check((s) => {
    s.items[1].id = '__proto__'
  }, /item ID/)
  check((s) => {
    s.items[1].tier = s.items[0].tier
  }, /duplicate tier/)
  check((s) => {
    s.items[0].tier = 100
  }, /DL2 range/)
  check((s) => {
    s.items[0].slot = 'unknown'
  }, /unknown slot/)
  check((s) => {
    s.items[1].designId = 0
  }, /design for/)
  check((s) => {
    s.items[1].designId = defaultRack.sidearm
  }, /design for/)
  check((s) => {
    s.items[1].designId = 1e6
  }, /design for/)
  check((s) => {
    s.items[0].grade = Infinity
  }, /price or grade/)
  check((s) => {
    s.items[0].value = -1
  }, /price or grade/)
  check((s) => {
    s.slots.rig.width = 0
  }, /invalid slot/)
  check((s) => {
    s.defaultRack.primary = defaultRack.melee
  }, /default rack/)
  check((s) => {
    s.families[0].entries[0].id = 1
  }, /duplicate design ID/)
  check((s) => {
    s.families[0].entries[1].code = s.families[0].entries[0].code
  }, /duplicate design code/)
  check((s) => {
    s.items = s.items.filter((p) => p.id !== equipment.bySlot.weapon.at(-1).id)
  }, /unlinked/)
})

test('改装台按目录中的实际成员切换分类和跨组预览', () => {
  const profile = initOutpost(base())
  profile.gear = decodeKit('DL2-01-00000000').gear
  const s = { page: 'ready', raid: { profile } }
  const act = (a, v) =>
    benchAction(s, a, v, {
      go: (p) => {
        s.page = p
      },
      repaint() {},
      info: assert.fail,
    })
  act('bench')
  for (const group of primaryGroups) {
    const tiers = [...benchPage(s).matchAll(/data-action="ktTry-(\d+)"/g)].map((m) => +m[1]).filter(Boolean)
    assert.deepEqual(tiers, group.tiers)
    act('ktGroupNext')
  }
  act('ktPrev')
  assert.equal(s.bench.gear.weapon, primaryGroups.at(-1).tiers.at(-1))
  act('ktNext')
  assert.equal(s.bench.gear.weapon, primaryGroups[0].tiers[0])
})

test('物资缩略图跟随外观编号，替换引用时切换图片，未发布的图只显示本件代号', () => {
  const data = copy()
  const rows = data.items.filter((p) => p.slot === 'weapon')
  const a = rows[0],
    b = rows[1]
  const oldA = kitArt('weapon', a.tier)
  const oldB = kitArt('weapon', b.tier)
  assert.notEqual(oldA, oldB)
  const original = a.designId
  a.designId = b.designId
  b.designId = original
  const swapped = createEquipmentCatalog(data)
  assert.equal(kitArt('weapon', a.tier, swapped), oldB)
  assert.equal(kitArt('weapon', b.tier, swapped), oldA)
  const id = library.length
  const next = equipment.bySlot.sidearm.length + 1
  data.families
    .find((group) => group.slot === 'sidearm')
    .entries.unshift({ id, index: 0, code: 'ART-TEST', name: '测试展示卡' })
  data.items.push({ id: 'newUnpublished', slot: 'sidearm', tier: next, grade: 0, value: 100, designId: id })
  const extended = createEquipmentCatalog(data)
  const preview = kitArt('sidearm', next, extended)
  assert.match(preview, /ART-TEST/)
  assert.doesNotMatch(preview, /data:image|undefined/)
  assert.equal(kitArt('sidearm', 1), kitArt('sidearm', 1, extended))
  assert.equal(kitArt('sidearm', next + 1, extended), kitArt('sidearm', 0))
})
