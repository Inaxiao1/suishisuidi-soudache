import test from 'node:test'
import assert from 'node:assert/strict'
import {
  stockGroups,
  splitStock,
  collectMail,
  confirmReturn,
  deliver,
  desks,
  displayItems,
  disposal,
  goalText,
  ids,
  initOutpost,
  matches,
  nearbyDesk,
  need,
  nextProject,
  produce,
  readyProject,
  recipes,
  remainingCraft,
  requisition,
  reserved,
  showcaseLimit,
  stock,
  suggestions,
  toggleExhibit,
  upgradeProject,
  visit,
} from '../src/outpost.js'
import {
  catalog,
  deposit,
  items,
  metadata,
  personal,
  storeLoot,
  transfer,
  warehouse,
  withdraw,
  worth,
} from '../src/cargo.js'
import { base, buy, deploy, newPlayer, settle } from '../src/rules.js'
import { points } from '../src/world.js'
import { sites } from '../src/valley.js'

function account() {
  const q = initOutpost(base())
  catalog(q)
  return q
}
const field = { source: 'raid', bound: false, locked: false }
const market = { source: 'market', bound: true, locked: false }
function put(q, bill, meta = field) {
  for (const [id, count] of Object.entries(bill)) {
    for (let i = 0; i < count; i++) assert.ok(deposit(q, id, meta), '放入仓库失败 ' + id)
  }
}
function refused(q, fn, expected = false) {
  const before = structuredClone(q)
  assert.equal(fn(), expected)
  assert.deepEqual(q, before)
}

test('基地初始化兼容旧整备，修正无效设施等级，重载不会重置在建目标或收件', () => {
  const q = base()
  q.levels = [3, 2, 1, 0]
  q.baseLevels = { store: 1, tech: 1.25, med: -1, archive: 5 }
  q.inbox = [{ id: 'watch', ...market }]
  initOutpost(q)
  assert.deepEqual(q.levels, [3, 2, 1, 0])
  assert.equal(q.goal, 'store')
  assert.equal(warehouse(q).rows, 12)
  for (const key of ids) assert.equal(q.baseLevels[key], key === 'store' ? 1 : 0)
  q.goal = 'med'
  q.stamps[2] = 2
  const restored = initOutpost(JSON.parse(JSON.stringify(q)))
  assert.deepEqual(restored, q)
})

test('多个地点的验收单仅在成功撤离后按地点入账，背包和保险箱不占凭证格', () => {
  for (const win of [false, true]) {
    const q = account()
    q.stamps[4] = 1
    q.secured = ['aid']
    catalog(q)
    const p = newPlayer(q)
    deploy(q, p)
    assert.ok(storeLoot(p, 'relay'))
    assert.ok(storeLoot(p, 'relay'))
    const [bag, , , safe] = personal(p)
    assert.ok(transfer(bag, 1, safe))
    for (const site of [4, 9]) {
      const [x, z, name, y = 0] = points[desks[site]]
      Object.assign(p, { x, z, y })
      assert.ok(visit(q, p, site, { x, z, name, base: y }))
    }
    assert.deepEqual(q.stamps, { 4: 1 })
    // A repeated or obsolete site in an old save cannot mint extra stamps.
    p.inspections.push(4, -1, desks.length, '4')
    const report = confirmReturn(q, p, settle(q, p, win))
    assert.deepEqual(report.verified, win ? [4, 9] : [])
    assert.deepEqual(q.stamps, win ? { 4: 2, 9: 1 } : { 4: 1 })
    assert.equal(report.safe, 2)
    assert.equal(report.returned, 1)
    assert.equal(report.target, win ? 2 : 1)
    assert.equal(q.stash.length, win ? 3 : 2)
    const verified = structuredClone(q.stamps)
    confirmReturn(q, p, report)
    assert.deepEqual(q.stamps, verified)
  }
})

test('目标追踪依次显示地点、登记状态与材料进度，试用、跨层和已登记地点不重复提示', () => {
  const q = account()
  const p = newPlayer(q)
  const { site } = nextProject(q)
  const crates = points.map(([x, z, name, base = 0]) => ({ x, z, name, base, contents: [] }))
  const raid = { crates, p }
  const box = crates[desks[site]]
  assert.ok(goalText(q, p).includes(sites[site][2]))
  Object.assign(p, { x: box.x, z: box.z, y: box.base + 4.2 })
  assert.equal(nearbyDesk(raid), -1)
  p.y = box.base
  assert.equal(nearbyDesk({ ...raid, trial: true }), -1)
  assert.equal(nearbyDesk(raid), site)
  assert.ok(visit(q, p, site, box))
  assert.equal(nearbyDesk(raid), -1)
  assert.match(goalText(q, p), /已登记/)
  confirmReturn(q, p, settle(q, p, true))
  const next = newPlayer(q)
  put(q, { relay: 1 })
  assert.ok(storeLoot(next, 'relay'))
  assert.ok(goalText(q, next).includes(items.relay[0]))
  assert.match(goalText(q, next), /2\s*\/\s*3/)
  put(q, { relay: 1 })
  assert.match(goalText(q, next), /齐备/)
  q.goal = null
  assert.equal(goalText(q, next), '')
})

test('首次仓库升级需三枚继电器和东湖验收单，优先消耗绑定件，解锁二级整备', () => {
  const q = account()
  q.credits = 50000
  assert.ok(buy(q, 0))
  refused(q, () => buy(q, 0))
  const plan = nextProject(q)
  assert.equal(plan.site, 4)
  assert.deepEqual(plan.materials, { relay: 3 })
  put(q, { relay: 1 })
  put(q, { relay: 1 }, { ...field, locked: true })
  put(q, { relay: 1 }, market)
  assert.equal(stock(q, 'relay'), 2)
  assert.equal(need(q, 'relay'), 1)
  q.stamps[4] = 2
  refused(q, () => upgradeProject(q, 'store', 1))
  put(q, { relay: 2 }, market)
  assert.equal(need(q, 'relay'), 0)
  assert.ok(upgradeProject(q, 'store', 1))
  assert.equal(q.stamps[4], 1)
  assert.equal(stock(q, 'relay', true), 1)
  assert.deepEqual(
    q.layout.stash.map((at) => metadata(at)),
    [field, { ...field, locked: true }],
  )
  assert.equal(warehouse(q).rows, 12)
  assert.ok(buy(q, 0))
  assert.equal(q.levels[0], 2)
})

test('各设施逐级验资、扣料和核销一次凭证，拒绝跳级、过期报价和重复升级', () => {
  for (const key of ids) {
    const q = account()
    q.goal = key
    for (const level of [1, 2, 3]) {
      const plan = nextProject(q)
      assert.equal(plan.level, level)
      q.credits = plan.price
      q.stamps[plan.site] = 1
      assert.equal(readyProject(q, key), false)
      refused(q, () => upgradeProject(q, key, level))
      put(q, plan.materials)
      q.stamps[plan.site] = 0
      refused(q, () => upgradeProject(q, key, level))
      q.stamps[plan.site] = 1
      if (plan.price) {
        q.credits--
        refused(q, () => upgradeProject(q, key, level))
        q.credits++
      }
      refused(q, () => upgradeProject(q, key, level + 1))
      assert.ok(readyProject(q, key))
      assert.ok(upgradeProject(q, key, level))
      assert.equal(q.baseLevels[key], level)
      assert.equal(q.credits, 0)
      assert.equal(q.stamps[plan.site], 0)
      assert.deepEqual(q.stash, [])
      assert.deepEqual(q.layout.stash, [])
      refused(q, () => upgradeProject(q, key, level))
    }
    assert.equal(q.goal, null)
    assert.equal(nextProject(q, key), null)
    assert.equal(readyProject(q, key), false)
    refused(q, () => upgradeProject(q, key, 4))
  }
})

test('所有配方先验设施与材料，产量与配方一致，产物绑定且消耗一次生产额度', () => {
  for (const [i, [key, level, cost, output, count]] of recipes.entries()) {
    const q = account()
    q.baseLevels[key] = level
    refused(q, () => produce(q, i))
    put(q, cost)
    if (level > 0) {
      q.baseLevels[key]--
      refused(q, () => produce(q, i))
      q.baseLevels[key]++
    }
    const quota = remainingCraft(q)
    assert.ok(produce(q, i))
    assert.equal(remainingCraft(q), quota - 1)
    assert.deepEqual(q.stash, Array(count).fill(output))
    for (const at of q.layout.stash) {
      assert.deepEqual(metadata(at), { source: 'craft', bound: true, locked: false })
    }
  }
})

test('制造受锁定、连续仓位及额度限制，只有成功撤离能刷新生产额度', () => {
  const q = account()
  put(q, { wire: 1 }, { ...field, locked: true })
  refused(q, () => produce(q, 0))
  q.layout.stash[0].locked = false
  put(q, { cell: 1, aid: 87 })
  // Three input cells cannot accommodate four output cells in a full store.
  refused(q, () => produce(q, 1))
  assert.ok(produce(q, 0))
  assert.equal(remainingCraft(q), 0)
  const again = initOutpost(JSON.parse(JSON.stringify(q)))
  assert.equal(remainingCraft(again), 0)
  withdraw(again, 1)
  put(again, { wire: 1 })
  refused(again, () => produce(again, 0))
  settle(again, newPlayer(again), false)
  assert.equal(remainingCraft(again), 0)
  refused(again, () => produce(again, 0))
  settle(again, newPlayer(again), true)
  assert.equal(remainingCraft(again), 1)
  again.baseLevels.work = 3
  assert.equal(remainingCraft(again), 4)
  assert.ok(produce(again, 0))
  assert.equal(remainingCraft(again), 3)
})

test('收藏上架占用独立展位，满仓取下先寄存，领取保持来源且不能重复领取', () => {
  const q = account()
  put(q, { gold: 1 }, { ...field, locked: true })
  refused(q, () => toggleExhibit(q, 'gold'))
  put(q, { wire: 1 })
  refused(q, () => toggleExhibit(q, 'wire'))
  put(q, { horse: 1, watch: 1 }, market)
  assert.ok(toggleExhibit(q, 'horse'))
  assert.equal(showcaseLimit(q), 1)
  refused(q, () => toggleExhibit(q, 'horse'))
  refused(q, () => toggleExhibit(q, 'watch'))
  q.baseLevels.gallery = 1
  assert.equal(showcaseLimit(q), 2)
  assert.ok(toggleExhibit(q, 'watch'))
  put(q, { wire: 88 })
  assert.ok(toggleExhibit(q, 'horse', true))
  assert.equal(q.exhibits.horse, undefined)
  assert.deepEqual(q.inbox, [{ id: 'horse', ...market }])
  refused(q, () => toggleExhibit(q, 'horse', true))
  refused(q, () => collectMail(q, 0))
  q.baseLevels.store = 1
  assert.ok(collectMail(q, 0))
  assert.deepEqual(q.inbox, [])
  assert.equal(q.stash.at(-1), 'horse')
  assert.deepEqual(metadata(q.layout.stash.at(-1)), market)
  refused(q, () => collectMail(q, 0))
  assert.ok(toggleExhibit(q, 'watch', true))
  assert.equal(q.stash.at(-1), 'watch')
})

test('批量建议按设施需求和手动保留量的较大值留料，跳过锁定、补给及不匹配搜索的物资', () => {
  const q = account()
  put(q, { relay: 3 })
  put(q, { relay: 2 }, market)
  put(q, { relay: 1 }, { ...field, locked: true })
  put(q, { aid: 1, wire: 2 })
  for (const id of displayItems) put(q, { [id]: 1 })
  q.reserves = { relay: 1, wire: 1 }
  assert.deepEqual(reserved(q), new Set([3, 4, 0, 7]))
  q.reserves.relay = 4
  assert.deepEqual(reserved(q), new Set([3, 4, 0, 1, 7]))
  assert.deepEqual(suggestions(q), [2, 8])
  assert.deepEqual(suggestions(q, 'wanted'), [2])
  assert.deepEqual(suggestions(q, 'goods', '铜线'), [8])
  assert.deepEqual(suggestions(q, 'rare'), [])
  assert.ok(matches(q, 5, 'locked'))
  assert.ok(matches(q, 6, 'supplies'))
  for (const bad of [[2, 2], [2, 5], [2, q.stash.length], [-1, 2], [1.5], []]) {
    refused(q, () => disposal(q, bad), 0)
  }
  const expected = worth(['relay', 'wire'])
  const before = q.credits
  assert.equal(disposal(q, suggestions(q)), expected)
  assert.equal(q.credits, before + expected)
  assert.deepEqual(suggestions(q), [])
  assert.equal(stock(q, 'relay'), 4)
  assert.equal(stock(q, 'wire'), 1)
  assert.equal(stock(q, 'aid'), 1)
  for (const id of displayItems) assert.equal(stock(q, id), 1)
})

test('征集只接受未绑定且未锁定的物资，档案室增加报酬，每期只能交付一次', () => {
  const q = account()
  const first = requisition(q)
  put(q, first.cost, market)
  put(q, first.cost, { ...field, locked: true })
  assert.equal(requisition(q).can, false)
  refused(q, () => deliver(q, first.period))
  put(q, first.cost)
  assert.ok(requisition(q).can)
  const face = Object.entries(first.cost).reduce((sum, [id, n]) => sum + items[id][1] * n, 0)
  assert.equal(first.amount, Math.round(face * 1.65))
  q.baseLevels.archive = 2
  const bonus = requisition(q)
  assert.equal(bonus.amount, Math.round(face * 1.95))
  refused(q, () => deliver(q, first.period + 1))
  const before = q.credits
  assert.ok(deliver(q, first.period))
  assert.equal(q.credits, before + bonus.amount)
  assert.ok(q.layout.stash.every((at) => at.bound || at.locked))
  put(q, first.cost)
  q.runs = 1
  assert.equal(requisition(q).paid, true)
  refused(q, () => deliver(q, first.period))
  q.runs = 2
  const next = requisition(q)
  assert.equal(next.period, first.period + 1)
  assert.equal(next.paid, false)
  put(q, next.cost)
  refused(q, () => deliver(q, first.period))
  assert.ok(deliver(q, next.period))
})

test('按绑定与锁定状态合并同类物资，拆分带入保留每一件的来源和格位', () => {
  const q = account()
  put(q, { aid: 1 }, { ...field, locked: true })
  put(q, { aid: 2 }, market)
  put(q, { aid: 2 }, field)
  assert.equal(stockGroups(q, 'supplies', '急救').length, 3)
  assert.equal(stockGroups(q, 'goods').length, 0)
  refused(q, () => splitStock(q, 0, 1, 'sell'))
  refused(q, () => splitStock(q, 1, 3, 'pack'))
  assert.ok(splitStock(q, 1, 1, 'pack'))
  assert.equal(q.prepared.length, 1)
  assert.equal(q.layout.prepared[0].bound, true)
  assert.ok(q.layout.stash[0].locked)
  const credits = q.credits
  assert.ok(splitStock(q, 2, 2, 'sell'))
  assert.equal(q.credits - credits, items.aid[1] * 2)
  assert.equal(q.stash.length, 2)
  assert.ok(q.layout.stash.at(-1).bound)
})
test('按组带入最多只剩一格时整批回滚，保险箱不参与装填', () => {
  const q = account()
  q.prepared = Array(23).fill('aid')
  catalog(q)
  put(q, { aid: 2 }, field)
  refused(q, () => splitStock(q, 0, 2, 'pack'))
  assert.deepEqual(q.secured, [])
  assert.ok(splitStock(q, 0, 1, 'pack'))
  assert.equal(q.prepared.length, 24)
  assert.equal(q.stash.length, 1)
})
