// Run with node tools/economy-audit.mjs. No browser, user save, or disk writes.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import {
  base,
  buy,
  checkpoint,
  deploy,
  distance,
  newPlayer,
  recoverInterrupted,
  sell,
  settle,
  upgrades,
} from '../src/rules.js'
import { catalog, items, personal, prices, quote, transfer } from '../src/cargo.js'
import { dispatch, loadCases, stream } from '../src/dispatch.js'
import { currentMap } from '../src/content/maps/index.js'
import { entries } from '../src/basin.js'
import { initOutpost, confirmReturn, upgradeProject, desks, visit } from '../src/outpost.js'
import { Raid } from '../src/raid.js'

const seed = 61214
const samples = 1000
const limit = 18
const rng = stream(seed)
const sockets = currentMap.containers

// game.js starts the DOM and WebGL application at import time. Read only its
// literal first-run inventory and fail clearly if the initializer changes.
const game = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8')
const literal = game.match(/if\s*\(fresh\)\s*\{?\s*profile\.stash\s*=\s*\[([^\]]*)\]/)?.[1]
const starter =
  literal == null ? base().stash : [...literal.matchAll(/['"](\w+)['"]/g)].map((match) => match[1])
assert.ok(starter.length && starter.every((id) => items[id]), '请核对新档仓库初始化方式')

function fresh() {
  const q = base()
  q.stash = starter.slice()
  catalog(q)
  sell(q, 'all')
  return q
}

const fullCost = upgrades.reduce((sum, [, , rate, max]) => sum + (rate * max * (max + 1)) / 2, 0)
const start = fresh().credits
const empty = base()
console.log('对照组仅复算调研时的纯现金升级规则。现行设施条件与第一目标的结果列在末尾。')
console.log('经济基线　种子', seed, '　样本', samples, '　每个起始样本最多模拟', limit, '局')
console.log(
  '初始资金',
  empty.credits,
  '　赠品',
  starter.length,
  '件　全卖收入',
  start - empty.credits,
  '　可用资金',
  start,
)
console.log('永久整备合计', fullCost, '　首次全卖后还需', fullCost - start)
console.log('空仓整备报价', [0, 1, 2].map((i) => quote(empty, i).price).join(' / '))
console.table(
  Object.entries(prices).map(([id, buyPrice]) => ({
    补给: items[id][0],
    买入: buyPrice,
    卖出: items[id][1],
    买入后立即卖出净额: items[id][1] - buyPrice,
  })),
)

// These are zero-based indices into world.points. Keep a future map reordering
// from silently measuring a different itinerary.
assert.deepEqual(
  [2, 17, 10].map((i) => sockets[i].name),
  ['配电柜', '机密箱', '保险箱'],
)
const routes = [
  ['货场普通五箱', [0, 1, 2, 3, 4]],
  ['配电柜 → 机密箱', [2, 17]],
  ['配电柜 → 机密箱 → 保险箱', [2, 17, 10]],
  ['只搜控制中心保险箱', [10], true],
  ['配电柜 → 机密箱', [2, 17], true],
  ['配电柜 → 机密箱 → 保险箱', [2, 17, 10], true],
]
const local = entries.map((entry) => [
  entry.name,
  sockets
    .map((box, i) => ({ box, i, d: distance(entry, box) }))
    .filter(({ box, d }) => d < 80 && box.base === 0 && !['机密箱', '保险箱'].includes(box.name))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
    .map(({ i }) => i),
])
// Roll the complete map so the RNG stream matches the game. Retain only the
// visited cases. Each run operates on a copy, never the shared sample.
const eastLake = [113, 114, 221, 223, 112]
assert.deepEqual(
  eastLake.map((i) => sockets[i].name),
  ['补给箱', '配电柜', '工具箱', '补给箱', '配电柜'],
)
const visited = new Set([...eastLake, ...[...routes, ...local].flatMap(([, ids]) => ids)])
const worlds = Array.from({ length: samples }, () => {
  const manifest = dispatch(Math.floor(rng() * 4294967296))
  const boxes = loadCases(sockets, manifest)
  return { manifest, cargo: new Map([...visited].map((id) => [id, boxes[id]])) }
})

function play(q, world, indices, abandon, inspect = false) {
  const p = newPlayer(q)
  p.dispatch = world.manifest
  const raid = Object.assign(Object.create(Raid.prototype), {
    p,
    queue: [],
    emit() {},
    sound: { effect() {} },
  })
  deploy(q, p)
  for (const i of indices) {
    const source = world.cargo.get(i)
    const box = { ...source, contents: [...source.contents] }
    if (!box.contents.length || !raid.unlock(box)) continue
    raid.search(box)
    box.revealed = box.contents.length
    raid.takeAll(box)
  }
  if (inspect) {
    const desk = sockets[desks[4]]
    // Isolate carrying capacity from traversal, combat and the ability to reach an exit.
    Object.assign(p, { x: desk.x, y: 0, z: desk.z + 2 })
    assert.ok(visit(q, p, 4, desk))
    const report = confirmReturn(q, p, settle(q, p, !abandon))
    return { expanded: upgradeProject(q, 'store', 1), recovered: report.found }
  }
  if (abandon) {
    const [bag, , , secure] = personal(p)
    const perCell = (id) => items[id][1] / items[id][2]
    const order = [...p.bag].sort((a, b) => perCell(b) - perCell(a))
    for (const id of order) transfer(bag, p.bag.indexOf(id), secure)
    checkpoint(q, p)
    recoverInterrupted(q)
  } else {
    settle(q, p, true)
  }
  const sold = sell(q, 'all')
  for (const [index, [, , , max]] of upgrades.entries()) {
    while (q.levels[index] < max && buy(q, index)) {
      // Spend in menu order, then try the next affordable upgrade.
    }
  }
  return { sold, done: upgrades.every(([, , , max], i) => q.levels[i] === max) }
}

function audit([name, indices, abandon = false]) {
  const turns = [],
    income = []
  // Start once at each sample. Successive runs use successive map seeds
  // with wraparound, so each route gets exactly the same sequence.
  for (let i = 0; i < samples; i++) {
    const q = fresh()
    let n = 0,
      result
    do {
      result = play(q, worlds[(i + n) % samples], indices, abandon)
      if (n === 0) income.push(result.sold)
      n++
    } while (!result.done && n < limit)
    turns.push(result.done ? n : Infinity)
  }
  turns.sort((a, b) => a - b)
  const quantile = (fraction) => {
    const value = turns[Math.floor(samples * fraction)]
    return Number.isFinite(value) ? value : '>' + limit
  }
  const percent = (count) => ((100 * count) / samples).toFixed(1) + '%'
  return {
    路线: name,
    结果: abandon ? '中断' : '撤出',
    箱号: indices.join('→'),
    首局平均卖价: Math.round(income.reduce((a, b) => a + b, 0) / samples),
    仅首局货款可满级: percent(income.filter((x) => x + empty.credits >= fullCost).length),
    一局满级: percent(turns.filter((x) => x === 1).length),
    两局内满级: percent(turns.filter((x) => x <= 2).length),
    满级局数中位: quantile(0.5),
    满级局数P90: quantile(0.9),
  }
}

console.log('每条路线从全卖赠品的新档开始，免费入场，依次搜箱、自动收取，结算后全卖并按菜单顺序升级。')
console.log(
  '假定到达指定容器，解码成功，机密箱实际扣门卡，空箱跳过。撤出组假定成功，不模拟路程、战斗和生存率。',
)
console.log('中断组按单位格售价从高到低转移到随身保险箱，执行中断恢复。未计击败、额外任务和指定出口加成。')
console.log(
  '首局卖价只统计该局回库物资。仅首局货款可满级一列只计初始现金和本局货款，其余满级列含赠品和实际合约奖励。',
)
console.table(routes.map(audit))
console.log('各入口按直线距离选择 80 米内最近的五个地面普通容器，排除机密箱和保险箱。编号从 0 开始。')
console.table(local.map(audit))

// Measure availability separately from what fits in a player's bag.
console.log('仅统计箱内控制继电器出现情况，含空箱及货运，不要求携带、撤出或触发特定货运。')
function availability(name, ids) {
  const counts = worlds.map(
    ({ cargo }) => ids.flatMap((index) => cargo.get(index).contents).filter((id) => id === 'relay').length,
  )
  const atLeast = (n) => counts.filter((k) => k >= n).length
  return {
    区域: name,
    箱号: ids.join('、'),
    样本: counts.length,
    至少一件: atLeast(1),
    至少两件: atLeast(2),
    至少三件: atLeast(3),
    平均件数: counts.reduce((a, b) => a + b, 0) / counts.length,
  }
}
console.table([availability('东湖泵站', eastLake), availability('货场', routes[0][1])])

console.log(
  '现行版本，固定相同样本。三箱按调研口径清仓，只用资金升级。东湖组保留初始物资、免费入场、指定五箱自动收取并完成现场登记，不额外购料。',
)
let full = 0,
  ready = 0,
  unsigned = 0
for (const world of worlds) {
  const cashOnly = initOutpost(fresh())
  if (play(cashOnly, world, routes[2][1], false).done) full++
  for (const abort of [false, true]) {
    const q = initOutpost(base())
    q.stash = starter.slice()
    catalog(q)
    for (const at of q.layout.stash) Object.assign(at, { source: 'starter', bound: true })
    const result = play(q, world, eastLake, abort, true)
    if (!result.expanded) continue
    if (abort) unsigned++
    else ready++
  }
}
console.table([
  {
    样本: samples,
    三箱未验收纯现金升满: full,
    东湖登记且撤离后首局扩仓: ready,
    东湖登记后放弃仍能扩仓: unsigned,
  },
])
assert.equal(unsigned, 0)
assert.equal(full, 0)
assert.ok(ready > 0)
