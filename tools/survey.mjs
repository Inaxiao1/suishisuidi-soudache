// Reproducible tuning report. Uses the same case planner as the game.
import { dispatch, loadCases, stream } from '../src/dispatch.js'
import { currentMap } from '../src/content/maps/index.js'
import { items, worth } from '../src/cargo.js'
import { area, inside, elevation } from '../src/valley.js'
import { entries, outlets } from '../src/basin.js'

const count = 1000
const rng = stream(61214)
const sockets = currentMap.containers
const stocked = [],
  sums = new Map(),
  shifts = {},
  events = {}
let height = 0
for (let x = -548; x < 550; x += 4)
  for (let z = -548; z < 550; z += 4) {
    if (inside(x, z)) height = Math.max(height, elevation(x, z))
  }
for (let i = 0; i < count; i++) {
  const plan = dispatch(Math.floor(rng() * 4294967296))
  const cargo = loadCases(sockets, plan)
  stocked.push(cargo.filter((c) => c.contents.length).length)
  shifts[plan.road] = (shifts[plan.road] || 0) + 1
  events[plan.name] = (events[plan.name] || 0) + 1
  for (const c of cargo) {
    if (!c.contents.length) continue
    const s = sums.get(c.name) || { n: 0, total: 0, rare: 0, gear: 0 }
    s.n++
    s.total += worth(c.contents)
    if (c.contents.some((id) => id.startsWith('mod'))) s.gear++
    if (c.contents.some((id) => items[id][3] >= 4)) s.rare++
    sums.set(c.name, s)
  }
}
console.log('边界面积 m²', area, '网格最大地面高程 m', height)
console.log('入场点', entries.length, '撤离点', outlets.length, '多层建筑', currentMap.buildings.filter((b) => b[6] > 1).length)
console.log(
  '模拟局数',
  count,
  '候选容器',
  sockets.length,
  '平均有货',
  stocked.reduce((a, b) => a + b) / count,
  '最少',
  Math.min(...stocked),
  '最多',
  Math.max(...stocked),
)
console.log('山口班次', shifts, '货运事件', events)
console.table(
  [...sums].map(([name, s]) => ({
    容器: name,
    有货次数: s.n,
    平均总价: Math.round(s.total / s.n),
    '至少一件装备': ((100 * s.gear) / s.n).toFixed(2) + '%',
    '至少一件等级 ≥ 4': ((100 * s.rare) / s.n).toFixed(2) + '%',
  })),
)
