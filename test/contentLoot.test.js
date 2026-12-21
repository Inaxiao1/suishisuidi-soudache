import { ammoBoxes, ammunition } from '../src/content/ammunition.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { buildLootCatalog, lootCatalog, lootConfig, validateLoot } from '../src/content/loot.js'
import { items, prices, plans, gearSources, roll } from '../src/cargo.js'
import { tradeGroups, tradeItems } from '../src/exchange.js'
import { parts } from '../src/kitCatalog.js'

const draft = () => structuredClone(lootConfig)
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex')

test('具名物资、旧格子元组和交易分组共用一份只读目录，保留原有顺序', () => {
  assert.equal(validateLoot(), true)
  assert.equal(items, lootCatalog.items)
  assert.equal(tradeGroups, lootCatalog.tradeGroups)
  assert.equal(tradeItems, lootCatalog.tradeItems)
  assert.deepEqual(Object.keys(lootCatalog.byId), Object.keys(items))
  assert.deepEqual(Object.keys(items), [
    ...Object.keys(parts),
    'cell',
    'wire',
    'part',
    'watch',
    'relay',
    'board',
    'drive',
    'gold',
    'core',
    'horse',
    'aid',
    'ammo',
    'plate',
    'pass',
    'kit',
    'alloy',
    'chronos',
    'power',
    'cable',
    ...ammoBoxes.slice(1).map(b => b.id),
  ])
  assert.deepEqual(tradeItems, Object.values(tradeGroups).flat())
  for (const item of Object.values(lootCatalog.byId)) {
    const { id, name, value, area, width, height, grade, icon, tile, kg } = item
    assert.equal(area, width * height)
    assert.deepEqual(items[id], [name, value, area, grade, icon, tile, width, height, kg])
    if (item.category === 'gear') {
      assert.deepEqual(items[id], parts[id].spec)
      assert.equal(item.slot, parts[id].k)
      assert.equal(item.tier, parts[id].t)
    }
    if (item.tradeGroup) assert.ok(tradeGroups[item.tradeGroup].includes(id))
    else assert.ok(!tradeItems.includes(id))
    if (item.category === 'supplies') assert.equal(item.price, prices[id])
    assert.ok(Object.isFrozen(item))
    assert.ok(Object.isFrozen(items[id]))
  }
  for (const value of [
    lootConfig,
    lootConfig.goods[0],
    lootCatalog,
    lootCatalog.byId,
    tradeGroups.收藏,
    prices,
    plans[1],
    lootCatalog.pools.保险箱.weights,
  ]) {
    assert.ok(Object.isFrozen(value))
  }
  assert.throws(() => {
    lootCatalog.byId.watch.value = 1
  }, TypeError)
  assert.throws(() => {
    tradeItems.pop()
  }, TypeError)
  // The ammunition tab is part of the item and price snapshot.
  assert.equal(
    digest([items, tradeGroups, prices, plans, lootCatalog.displayItems]),
    '738d4dd075e91a2b3d84ed9aa1b37baa50d659ea9869e511506ffa13691d4ac9',
  )
})

test('扩展配件目录的固定种子序列、未知容器回退、每件装备的来源顺序和概率保持不变', () => {
  const names = [
    '随行包',
    '档案匣',
    '勘测包',
    '行李箱',
    '数据终端',
    '补给箱',
    '工具箱',
    '医疗箱',
    '配电柜',
    '设备箱',
    '巡逻背包',
    '保险箱',
    '机密箱',
  ]
  assert.deepEqual(Object.keys(lootCatalog.pools), names)
  for (const name of names) {
    const { min, max, weights } = lootCatalog.pools[name]
    assert.equal(roll(name, () => 0).length, min)
    assert.equal(roll(name, () => 1 - Number.EPSILON).length, max)
    assert.ok(Object.values(weights).every((w) => Number.isFinite(w) && w > 0))
  }
  assert.deepEqual(
    roll('未知容器', () => 0.6),
    roll('补给箱', () => 0.6),
  )
  assert.deepEqual(gearSources('watch'), [])
  let seed = 0xd00dfeed
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // One uninterrupted stream catches changes to draw counts and RNG consumption, too.
  const draws = [...names, '未知容器'].map((name) => Array.from({ length: 512 }, () => roll(name, random)))
  // The family chosen within an ammo drop must not change any other draw.
  const original = draws.map(pool => pool.map(row => row.map(id => ammunition[id] ? 'ammo' : id)))
  assert.equal(digest(original), '452aee3932e9e00db43f000293314db75528cde1fe2df90387ef06cc2d4681c9')
  assert.equal(
    digest(Object.keys(items).map(gearSources)),
    '77667fafe3cf2a0409b509c5e8180b76d3828e0cffa2890fb1b8b8af977fc406',
  )
})

test('仅追加配置即可登记、交易、陈列、抽取新收藏品，重复编译不改变原始权重', () => {
  const config = draft()
  const token = {
    id: 'souvenir',
    name: '纪念邮票',
    value: 9300,
    grade: 3,
    icon: 'card',
    tile: 7,
    width: 2,
    height: 1,
    kg: 0.03,
  }
  config.goods.push(token)
  config.displayItems.push(token.id)
  config.tradeGroups.收藏.push(token.id)
  config.pools.push({ name: '邮袋', min: 1, max: 1, weights: { wire: 3, souvenir: 1 } })
  const before = structuredClone(config)
  assert.equal(validateLoot(config), true)
  const next = buildLootCatalog(config)
  assert.deepEqual(config, before)
  assert.deepEqual(next.pools, buildLootCatalog(config).pools)
  assert.equal(next.byId.souvenir.category, 'rare')
  assert.deepEqual(next.items.souvenir, ['纪念邮票', 9300, 2, 3, 'card', 7, 2, 1, 0.03])
  assert.ok(next.tradeItems.includes(token.id))
  assert.equal(next.tradeGroups.收藏.at(-1), token.id)
  assert.equal(next.displayItems.at(-1), token.id)
  assert.deepEqual(
    next.roll('邮袋', () => 0.749),
    ['wire'],
  )
  assert.deepEqual(
    next.roll('邮袋', () => 0.75),
    ['souvenir'],
  )
  token.value = 1
  config.pools.at(-1).weights.souvenir = 100
  assert.equal(next.byId.souvenir.value, 9300)
  assert.deepEqual(
    next.roll('邮袋', () => 0.5),
    ['wire'],
  )
  assert.equal(lootCatalog.byId.souvenir, undefined)
  assert.equal(lootCatalog.pools.邮袋, undefined)
})

test('追加同栏携具自动继承交易分组与投放池，不稀释原有高价值物资', () => {
  const config = draft()
  const original = config.equipment.find((item) => item.slot === 'pack' && item.tier === 1)
  const extra = { ...original, id: 'fieldPack', tier: 4, name: '考察包' }
  config.equipment.push(extra)
  const base = config.pools.find((pool) => pool.name === '补给箱')
  config.pools.push({ ...base, name: '基础物资箱' })
  const next = buildLootCatalog(config)
  assert.equal(next.byId.fieldPack.tradeGroup, '护具')
  assert.ok(next.tradeGroups.护具.includes(extra.id))
  assert.deepEqual(next.gearSources(extra.id), next.gearSources(original.id))
  assert.deepEqual(next.pools.基础物资箱.weights, base.weights)
  assert.equal(next.pools.补给箱.weights.horse, base.weights.horse)
  assert.ok(next.pools.补给箱.weights.wire < lootCatalog.pools.补给箱.weights.wire)
  const total = (pool) => Object.values(pool.weights).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(total(next.pools.补给箱) - total(base)) < 1e-10)
})

function invalid(edit, reason) {
  const config = draft()
  edit(config)
  assert.throws(() => validateLoot(config), reason)
}

test('拒绝重复编号、保留键、栏位冲突和不符合格子或估价规则的定义', () => {
  invalid((c) => c.goods.push({ ...c.goods[0] }), /重复物品 cell/)
  invalid((c) => {
    c.goods[0].id = c.equipment[0].id
  }, /重复物品/)
  invalid((c) => {
    c.goods[0].id = 'constructor'
  }, /物品编号无效/)
  invalid((c) => {
    c.goods[0].id = 'wrong@85'
  }, /物品编号无效/)
  invalid((c) => {
    c.goods[0].width = 0
  }, /cell.*宽高/)
  invalid((c) => {
    c.goods[0].grade = 6
  }, /cell.grade/)
  invalid((c) => {
    c.goods[0].value = -1
  }, /cell.value/)
  invalid((c) => {
    c.goods[0].kg = NaN
  }, /cell.kg/)
  invalid((c) => {
    c.equipment[1].tier = c.equipment[0].tier
  }, /款式重复/)
  invalid((c) => c.gearGroups[0].slots.push(c.gearGroups[1].slots[0]), /装备栏未知或重复/)
  invalid((c) => {
    c.gearGroups[0].name = '工业'
  }, /交易分组无效或冲突/)
  invalid((c) => c.tradeGroups.收藏.push('cell'), /跨组重复 cell/)
  invalid((c) => c.displayItems.push('aid'), /分类冲突/)
  invalid((c) => c.plans[1].push('watch'), /不是补给品 watch/)
})

test('商品、补给、陈列和掉落池均检查引用，拒绝无效权重及压垮普通掉落的配置', () => {
  invalid((c) => c.tradeGroups.收藏.push('missing'), /tradeGroups.收藏.*missing/)
  invalid((c) => {
    c.prices.missing = 1
  }, /prices.*missing/)
  invalid((c) => c.displayItems.push('missing'), /displayItems.*missing/)
  invalid((c) => {
    c.pools[0].weights.missing = 1
  }, /随行包.*missing/)
  invalid((c) => {
    c.pools[0].weights[c.equipment[0].id] = 1
  }, /自动投放冲突/)
  invalid((c) => {
    c.pools[0].weights.wire = Infinity
  }, /weights.wire/)
  invalid((c) => {
    c.pools[0].weights.watch = 0
  }, /weights.watch/)
  invalid((c) => {
    c.pools[0].min = 4
  }, /抽取数量/)
  invalid((c) => c.pools.push({ ...c.pools[0] }), /池名无效或重复/)
  invalid((c) => {
    c.defaultPool = '没有此池'
  }, /defaultPool.*没有此池/)
  invalid((c) => c.gearGroups[0].pools.push('没有此池'), /未知掉落池/)
  invalid((c) => c.gearGroups[0].pools.push(c.rareGear.pool), /稀有掉落池冲突/)
  invalid((c) => {
    c.gearGroups[0].scale = 1000
  }, /权重不足/)
})
