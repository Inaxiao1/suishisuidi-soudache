import { ammunition } from './ammunition.js'
import { freezeTree as freeze } from './immutable.js'
import { grades, parts } from '../kitCatalog.js'
import { lootDefinitions } from './lootConfig.js'

// Equipment fields come from the same named records as the loadout screen.
// Tier selects a slot entry. Grade controls rarity across all items.
export const lootConfig = freeze({
  ...lootDefinitions,
  equipment: Object.values(parts).map(
    ({ id, slot, tier, name, value, grade, icon, tile, width, height, kg }) => ({
      id,
      slot,
      tier,
      name,
      value,
      grade,
      icon,
      tile,
      width,
      height,
      kg,
    }),
  ),
})

function check(ok, path, message) {
  if (!ok) throw new Error('loot.' + path + ' ' + message)
}
const positive = (n) => Number.isFinite(n) && n > 0
const integer = (n) => Number.isSafeInteger(n) && n > 0
const nameOf = (s) => typeof s === 'string' && !!s.trim() && !Object.hasOwn(Object.prototype, s)
const record = (v) => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
function unique(list, path) {
  check(Array.isArray(list), path, '应为数组')
  const seen = new Set()
  for (const key of list) {
    check(!seen.has(key), path, '重复引用 ' + key)
    seen.add(key)
  }
  return list
}

function indexItems({
  goods,
  equipment,
  gradeWeights,
  prices,
  displayItems,
  plans,
  tradeGroups,
  gearGroups,
}) {
  const byId = {},
    items = {},
    tiers = new Set()
  function add(row, gear, path) {
    const id = row?.id
    check(nameOf(id) && /^[A-Za-z][A-Za-z0-9_]*$/.test(id), path + '.id', '物品编号无效')
    check(!Object.hasOwn(byId, id), path + '.id', '重复物品 ' + id)
    const { name, value, grade, icon, tile, width, height, kg } = row
    check(nameOf(name) && nameOf(icon), id, '物品名称或图标无效')
    check(integer(value), id + '.value', '价格应为正整数')
    check(Number.isInteger(grade) && grade >= 0 && grade < gradeWeights.length, id + '.grade', '稀有度越界')
    check(Number.isSafeInteger(tile) && tile >= 0, id + '.tile', '图块编号无效')
    const area = width * height
    check(integer(width) && integer(height) && integer(area), id, '占格宽高应为正整数')
    check(positive(kg), id + '.kg', '质量应为正数')
    const item = {
      id,
      name,
      value,
      grade,
      icon,
      tile,
      width,
      height,
      area,
      kg,
      category: gear ? 'gear' : 'goods',
    }
    if (gear) {
      const { slot, tier } = row
      check(nameOf(slot) && integer(tier), id, '装备栏或款式无效')
      const key = slot + '#' + tier
      check(!tiers.has(key), id, '装备栏款式重复 ' + key)
      tiers.add(key)
      Object.assign(item, { slot, tier })
    }
    byId[id] = item
    items[id] = [name, value, area, grade, icon, tile, width, height, kg]
  }
  equipment.forEach((row, i) => add(row, true, 'equipment[' + i + ']'))
  goods.forEach((row, i) => add(row, false, 'goods[' + i + ']'))

  function ref(id, path) {
    check(typeof id === 'string' && Object.hasOwn(byId, id), path, '未知物品 ' + id)
    return byId[id]
  }
  for (const [id, price] of Object.entries(prices)) {
    const item = ref(id, 'prices')
    check(item.category === 'goods' && integer(price), 'prices.' + id, '补给价格无效或物品类型冲突')
    Object.assign(item, { category: 'supplies', price })
  }
  for (const id of unique(displayItems, 'displayItems')) {
    const item = ref(id, 'displayItems')
    check(item.category === 'goods', 'displayItems.' + id, '陈列品与现有分类冲突')
    item.category = 'rare'
  }
  for (const [i, ids] of plans.entries()) {
    const path = 'plans[' + i + ']'
    check(Array.isArray(ids), path, '应为物品列表')
    for (const id of ids) check(ref(id, path).category === 'supplies', path, '不是补给品 ' + id)
  }

  const slots = new Map()
  const knownSlots = new Set(equipment.map((item) => item.slot))
  for (const rule of gearGroups) {
    const path = 'gearGroups.' + rule?.name
    check(nameOf(rule?.name) && !Object.hasOwn(tradeGroups, rule.name), path, '交易分组无效或冲突')
    check(positive(rule.scale), path + '.scale', '权重系数应为正数')
    for (const slot of unique(rule.slots, path + '.slots')) {
      check(knownSlots.has(slot) && !slots.has(slot), path, '装备栏未知或重复 ' + slot)
      slots.set(slot, rule)
    }
    tradeGroups[rule.name] = []
  }
  for (const item of equipment) {
    const rule = slots.get(item.slot)
    check(rule, item.id, '未配置装备栏 ' + item.slot)
    tradeGroups[rule.name].push(item.id)
  }
  for (const [group, ids] of Object.entries(tradeGroups)) {
    const path = 'tradeGroups.' + group
    check(nameOf(group), path, '交易分组名无效')
    for (const id of unique(ids, path)) {
      const item = ref(id, path)
      check(!item.tradeGroup, path, '物品跨组重复 ' + id)
      item.tradeGroup = group
    }
  }
  return { byId, items, slots }
}

function compilePools(config, byId, slots) {
  const { equipment, gradeWeights, rareGear, donorMaxGrade, defaultPool, gearGroups } = config
  const pools = {}
  for (const pool of config.pools) {
    const path = 'pools.' + pool?.name
    check(nameOf(pool?.name) && !Object.hasOwn(pools, pool.name), path, '池名无效或重复')
    const { name, min, max, weights } = pool
    check(integer(min) && integer(max) && min <= max, path, '抽取数量范围无效')
    check(record(weights) && Object.keys(weights).length, path + '.weights', '掉落池不能为空')
    for (const [id, weight] of Object.entries(weights)) {
      check(Object.hasOwn(byId, id), path, '未知物品 ' + id)
      check(byId[id].category !== 'gear', path, '与装备自动投放冲突 ' + id)
      check(positive(weight), path + '.weights.' + id, '掉落权重应为正数')
    }
    pools[name] = { name, min, max, weights: { ...weights } }
  }
  function checkPool(name, path) {
    check(typeof name === 'string' && Object.hasOwn(pools, name), path, '未知掉落池 ' + name)
  }
  checkPool(defaultPool, 'defaultPool')
  checkPool(rareGear.pool, 'rareGear.pool')
  check(positive(rareGear.scale), 'rareGear.scale', '权重系数应为正数')
  for (const [path, n] of [
    ['rareGear.minGrade', rareGear.minGrade],
    ['donorMaxGrade', donorMaxGrade],
  ]) {
    check(Number.isInteger(n) && n >= 0 && n < gradeWeights.length, path, '稀有度越界')
  }
  for (const rule of gearGroups) {
    const path = 'gearGroups.' + rule.name + '.pools'
    for (const name of unique(rule.pools, path)) {
      checkPool(name, path)
      check(name !== rareGear.pool, path, '与稀有掉落池冲突 ' + name)
    }
  }

  // Iterate in equipment order, not group order. The legacy random stream
  // selects items by subtracting each weight in insertion order.
  // Growing a group must not crowd the other drops out of its containers.
  const totals = new Map()
  for (const { grade, slot } of equipment) {
    const rule = slots.get(slot)
    const bucket = totals.get(rule) ?? { all: 0, rare: 0 }
    bucket.all += gradeWeights[grade]
    if (grade >= rareGear.minGrade) bucket.rare += gradeWeights[grade]
    totals.set(rule, bucket)
  }
  for (const { id, grade, slot } of equipment) {
    const rule = slots.get(slot)
    const weight = gradeWeights[grade] * rule.scale
    const { all, rare } = totals.get(rule)
    for (const name of rule.pools)
      pools[name].weights[id] = weight * (rule.weightBudget ? rule.weightBudget / all : 1)
    if (grade >= rareGear.minGrade)
      pools[rareGear.pool].weights[id] =
        weight * rareGear.scale * (rule.rareBudget ? rule.rareBudget / rare : 1)
  }
  const tables = new Map()
  for (const pool of Object.values(pools)) {
    const { name, weights } = pool
    const ids = Object.keys(weights)
    const incoming = ids.filter((id) => byId[id].category === 'gear')
    if (incoming.length) {
      // Only common rows donate probability. Keep the rare tail in its
      // original relative order and do not renormalise the whole pool.
      // All grades share the original ammo budget and remain contiguous.
      const common = id => byId[id].grade <= donorMaxGrade || !!ammunition[id]
      const donors = ids.filter((id) => byId[id].category !== 'gear' && common(id))
      const sum = (list) => list.reduce((n, id) => n + weights[id], 0)
      const scale = sum(incoming),
        mass = sum(donors)
      check(scale < mass, 'pools.' + name, '普通物资权重不足以分配给装备')
      for (const id of donors) weights[id] *= 1 - scale / mass
      for (const id of ids)
        if (byId[id].category !== 'gear' && !common(id)) {
          const value = weights[id]
          delete weights[id]
          weights[id] = value
        }
    }
    const entries = Object.entries(weights)
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0)
    check(positive(total) && entries.every(([, weight]) => positive(weight)), 'pools.' + name, '掉落权重无效')
    tables.set(name, { ...pool, entries, total })
  }

  function roll(name, rng = Math.random) {
    const { min, max, entries, total } = tables.get(name) ?? tables.get(defaultPool)
    const count = min + Math.floor(rng() * (max - min + 1))
    return Array.from({ length: count }, () => {
      let value = rng() * total
      for (const [id, w] of entries) if ((value -= w) < 0) return id
      return entries.at(-1)[0]
    })
  }
  function gearSources(id) {
    if (byId[id]?.category !== 'gear') return []
    return [...tables.values()]
      .filter((pool) => pool.weights[id] > 0)
      .map(({ name, weights, total }) => ({ name, chance: weights[id] / total }))
      .sort((a, b) => b.chance - a.chance)
  }
  return { pools, roll, gearSources }
}

// Build a private snapshot. Editors can extend a clone of lootConfig without
// changing a running raid, its market, or the caller's unscaled source weights.
export function buildLootCatalog(config = lootConfig) {
  check(record(config), 'config', '需要配置对象')
  for (const field of [
    'goods',
    'equipment',
    'pools',
    'gearGroups',
    'plans',
    'displayItems',
    'gradeWeights',
  ]) {
    check(Array.isArray(config[field]), field, '需要数组')
  }
  for (const field of ['tradeGroups', 'prices', 'rareGear'])
    check(record(config[field]), field, '需要配置对象')
  check(
    config.gradeWeights.length === grades.length && [...config.gradeWeights].every(positive),
    'gradeWeights',
    '需为每个稀有度提供正权重',
  )
  const copy = structuredClone(config)
  const { byId, items, slots } = indexItems(copy)
  const { prices, plans, displayItems, tradeGroups } = copy
  const tradeItems = Object.values(tradeGroups).flat()
  return freeze({
    byId,
    items,
    prices,
    plans,
    displayItems,
    tradeGroups,
    tradeItems,
    ...compilePools(copy, byId, slots),
  })
}

export function validateLoot(config = lootConfig) {
  buildLootCatalog(config)
  return true
}
export const lootCatalog = buildLootCatalog()
