import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { beginRun, finishRun } from '../src/application/expedition.js'
import { newPlayer } from '../src/simulation/player.js'
import { inventoryChange } from '../server/inventoryChanges.js'
import { prices, worth, warehouse, personal, personalCapacity, fits, insert, deposit } from '../src/cargo.js'
import { slotCount, dividedCarrier } from '../src/compartments.js'
import { planMoves, packingList, validPacking } from '../src/packingList.js'
import { planEntries, writeTemplate } from '../src/planLibrary.js'
import {
  applyKit,
  selectCopy,
  outfit,
  encodeKit,
  decodeKit,
  previewKit,
  appearanceOf,
  kitQuote,
} from '../src/kit.js'
import { gearId } from '../src/kitCatalog.js'
import { library } from '../src/armory.js'
import { sortInventory, moveInventory } from '../src/packingRoom.js'
import {
  metrics,
  modifySupply,
  rebaseDraft,
  recall,
  saveRow,
  choices,
  tryChoice,
} from '../src/fitting/data.js'
import { checkout } from '../src/fitting/receipt.js'
import { snapshot } from '../server/view.js'
function fresh(divided = false) {
  const { profile: q } = loadProfile()
  q.credits = 200000
  if (divided) q.carrierLayout = dividedCarrier
  return q
}
function apply(q, draft) {
  const stage = previewKit(q, draft)
  assert.ok(stage?.report.ready, stage?.report.reason || '没有有效改动')
  assert.ok(applyKit(q, draft, stage.report))
  return stage.report
}
function rigged() {
  const q = fresh(true)
  const draft = outfit(q)
  draft.gear.rig = 1
  apply(q, draft)
  return q
}
const sorted = (q) =>
  packingList(q)
    .map((row) => row.join(':'))
    .sort()
const check = (q, draft, omitted = []) =>
  checkout({ ...metrics(q, draft), q, draft, ui: { omitted: new Set(omitted) } })

test('容器由档案确定。常规存档保持原有格数，分区胸挂按真实有效格计数', () => {
  const q = fresh(),
    special = rigged()
  assert.deepEqual(personal(q).map(slotCount), [8, 4, 12, 4])
  assert.deepEqual(personal(special).map(slotCount), [13, 5, 12, 9])
  assert.equal(personalCapacity(special), 30)
  const [rig, pocket, , safe] = personal(special)
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 5; x++) assert.equal(fits(rig, 'aid', x, y), y !== 2 || (x !== 0 && x !== 4))
  assert.equal(fits(rig, 'plate', 1, 0, false), false)
  assert.equal(fits(rig, 'plate', 1, 0, true), true)
  assert.equal(fits(rig, 'plate', 1, 1, false), true)
  assert.equal(fits(rig, 'plate', 3, 0, true), false)
  assert.equal(fits(rig, 'kit', 1, 1, false), false)
  assert.equal(fits(pocket, 'plate', 1, 0, true), false)
  assert.equal(fits(safe, 'kit', 1, 1, false), true)
})

test('分区放入物资会按容器转向。撤回并换位只修改草稿，拒绝跨栏与重叠', () => {
  const q = rigged(),
    before = structuredClone(q)
  let draft = modifySupply(q, outfit(q), { add: 'plate', to: 'rig', x: 3, y: 0 }).plan
  let current = previewKit(q, draft)
  assert.deepEqual(packingList(current.next), [['plate', 'rig', 1, 0, 1]])
  assert.ok(modifySupply(q, draft, { add: 'ammo', to: 'rig', x: 1, y: 0 }).error)
  assert.ok(modifySupply(q, draft, { add: 'kit', to: 'rig', x: 1, y: 1 }).error)
  draft = modifySupply(q, draft, { key: 'prepared', i: 0, to: 'rig', x: 4, y: 1 }).plan
  assert.deepEqual(packingList(previewKit(q, draft).next), [['plate', 'rig', 4, 0]])
  draft = modifySupply(q, draft, { key: 'prepared', i: 0, to: 'stash' }).plan
  assert.deepEqual(draft.moves, [])
  assert.deepEqual(q, before)
})

test('整套方案保存五个位置，保留旧版第四格，单件模板独立且不携带物品归属', () => {
  const q = fresh()
  q.kitPlans = [null, null, null, encodeKit(outfit(q))]
  const draft = modifySupply(q, outfit(q), { add: 'aid', to: 'pack', x: 2, y: 1 }).plan
  const row = saveRow(q, draft, 4, '雨区')
  assert.equal(writeTemplate(q, row), true)
  assert.equal(writeTemplate(q, { ...row, index: 5 }), false)
  assert.equal(writeTemplate(q, { ...row, index: 4, weapon: 1 }), false)
  assert.equal(writeTemplate(q, { ...row, index: 3, weapon: 1 }), true)
  assert.equal(planEntries(q).length, 5)
  assert.ok(planEntries(q)[3])
  assert.equal(planEntries(q, 1).length, 4)
  assert.equal(planEntries(q, 1)[3].supplies, undefined)
  row.supplies[0][2] = 1
  const reload = loadProfile(JSON.parse(JSON.stringify(q))).profile
  const saved = planEntries(reload)[4]
  assert.deepEqual(saved.supplies, [['aid', 'pack', 2, 1]])
  assert.equal(saved.name, '雨区')
  assert.equal(saved.pick, undefined)
  assert.deepEqual(reload.prepared, [])
  assert.deepEqual(recall(q, draft, planEntries(q)[3]).moves, draft.moves)
})

test('同一方案再次取用时重新寻找库存，同类补给优先复用原格位，锁定件原位保留', () => {
  const q = fresh()
  const list = [
    ['aid', 'safe', 1, 0],
    ['aid', 'pocket', 1, 0],
    ['aid', 'rig', 3, 0],
  ]
  const draft = { ...outfit(q), moves: planMoves(q, list, q.gear) }
  const receipt = apply(q, draft)
  assert.equal(receipt.cost, prices.aid)
  const index = q.layout.prepared.findIndex((p) => p.zone === 'rig')
  assert.equal(q.layout.prepared[index].source, 'shop')
  assert.equal(q.layout.prepared[index].bound, true)
  q.layout.secured[0].locked = true
  assert.deepEqual(planMoves(q, [...list].reverse(), q.gear), [])
  assert.equal(planMoves(q, list.slice(1), q.gear), null)
  const moves = planMoves(q, [list[0], list[2], ['aid', 'pack', 0, 1]], q.gear)
  assert.equal(moves.length, 1)
  assert.equal(moves[0].from, 'prepared')
  assert.equal(kitQuote(q, { ...outfit(q), moves }).cost, 0)
})

test('紧凑模板拒绝越界、伪造物品、重复占格和不支持的转向标记', () => {
  const q = rigged()
  const data = { weapon: 0, index: 0, name: '测试', code: encodeKit(outfit(q)) }
  for (const supplies of [
    [null],
    [12],
    [['aid', 'rig', 0, 2]],
    [['aid', 'rig', 0.1, 0]],
    [['kit', 'safe', 2, 0]],
    [['kit', 'pocket', 0, 0]],
    [['part', 'pack', 0, 0]],
    [['watch', 'stash', 0, 1]],
    [['aid', 'safe', 0, 0, true]],
    [
      ['aid', 'rig', 0, 0],
      ['plate', 'rig', 0, 0],
    ],
    [['plate', 'rig', 2, 0]],
  ]) {
    assert.equal(validPacking(supplies, q, q.gear), false)
    assert.equal(writeTemplate(q, { ...data, supplies }), false)
  }
  assert.equal(q.templates, undefined)
})

test('缺件按实际数量补购，失效报价、余额不足与非法目标均不能部分入库', () => {
  const q = fresh()
  const list = [
    ['pass', 'pocket', 0, 0],
    ['aid', 'safe', 1, 1],
  ]
  const draft = { ...outfit(q), moves: planMoves(q, list, q.gear) }
  const quote = kitQuote(q, draft)
  assert.equal(quote.cost, prices.pass)
  const before = structuredClone(q)
  assert.equal(applyKit(q, draft, { ...quote, cost: 0 }), false)
  assert.deepEqual(q, before)
  q.credits = prices.pass - 1
  assert.match(kitQuote(q, draft).reason, /余额不足/)
  assert.equal(applyKit(q, draft, quote), false)
  assert.deepEqual(q, { ...before, credits: prices.pass - 1 })
  for (const bad of [
    { from: 'shop', id: 'watch', to: 'pack' },
    { from: 'shop', id: 'aid', to: 'stash' },
    { from: 'shop', id: 'aid', to: 'rig', at: { x: 0, y: 0, rot: 7 } },
    { from: ['stash'], i: 0, to: 'safe' },
  ])
    assert.equal(previewKit(q, { ...outfit(q), moves: [bad] }), null)
})

test('复核时可以只要库存物品，退出或切换勾选不会改动原草稿', () => {
  const q = fresh(),
    draft = {
      ...outfit(q),
      moves: planMoves(
        q,
        [
          ['pass', 'rig', 1, 0],
          ['aid', 'safe', 0, 1],
        ],
        q.gear,
      ),
    }
  const before = structuredClone(draft)
  const quote = check(q, draft)
  const paid = quote.lines.find((line) => line.cost)
  assert.equal(paid.cost, prices.pass)
  const subset = check(q, draft, [paid.key])
  assert.equal(subset.report.cost, 0)
  assert.equal(
    check(
      q,
      draft,
      quote.lines.map((l) => l.key),
    ).report.changed,
    false,
  )
  const wallet = q.credits
  assert.ok(applyKit(q, subset.draft, subset.report))
  assert.equal(q.credits, wallet)
  assert.deepEqual(q.prepared, [])
  assert.deepEqual(q.secured, ['aid'])
  assert.deepEqual(draft, before)
})

test('实物选择区分成色与格位，换回原件的复核不产生第二笔收费', () => {
  const q = fresh()
  for (const condition of [34, 91, 70]) deposit(q, gearId('vest', 3), { condition, locked: condition === 70 })
  const rows = choices(q, outfit(q), 'vest').filter((r) => r.t === 3)
  assert.deepEqual(
    rows.map((row) => row.life),
    [91, 34],
  )
  const draft = tryChoice(q, outfit(q), 'vest', rows[1])
  assert.equal(check(q, draft, ['vest']).report.changed, false)
  assert.match(check(q, draft).lines[0].note, /34%/)
  assert.equal(apply(q, draft).cost, 0)
  assert.equal(q.condition.vest, 34)
})

test('外观变化在确认清单中可撤回，不会凭空写入仓库', () => {
  const q = fresh(),
    worn = appearanceOf(q),
    other = library.find((s) => s.slot === 'melee' && s.id !== worn.melee)
  const draft = { ...outfit(q), appearance: { ...worn, melee: other.id } }
  assert.equal(check(q, draft, ['melee']).report.changed, false)
  const order = check(q, draft)
  assert.equal(order.lines[0].design.id, other.id)
  const before = [q.credits, q.stash.length]
  assert.ok(applyKit(q, draft, order.report))
  assert.equal(appearanceOf(q).melee, other.id)
  assert.equal(appearanceOf(q).special, null)
  assert.deepEqual([q.credits, q.stash.length], before)
  for (const bad of [
    { special: other.id, melee: 0 },
    { melee: '32', special: null },
    { melee: worn.melee, special: -1 },
  ])
    assert.equal(previewKit(q, { ...outfit(q), appearance: bad }), null)
})

test('分区形状及格位同步至局内和网络快照，结算后可重建上次配装', () => {
  const q = rigged()
  const list = [
    ['plate', 'rig', 1, 0, 1],
    ['aid', 'rig', 4, 1],
    ['ammo', 'pocket', 4, 0],
    ['ammo', 'safe', 2, 2],
  ]
  const draft = { ...outfit(q), moves: planMoves(q, list, q.gear) }
  apply(q, draft)
  const before = sorted(q),
    p = newPlayer(q)
  assert.deepEqual(sorted(p), before)
  beginRun(q, p)
  const area = { around: () => [] }
  const frame = snapshot({ p, receipts: [] }, { actors: area, crates: area, tick: 1, id: 'room' })
  assert.deepEqual(personal(frame.self).map(slotCount), [13, 5, 12, 9])
  assert.deepEqual(sorted(frame.self), before)
  assert.deepEqual(q.lastSupplies, list)
  finishRun(q, p, false)
  const reload = loadProfile(JSON.parse(JSON.stringify(q))).profile
  const previous = recall(reload, outfit(reload), {
    ...decodeKit(reload.lastKit),
    supplies: reload.lastSupplies,
    appearance: reload.lastAppearance,
  })
  const staged = previewKit(reload, previous)
  assert.deepEqual(sorted(staged.next), before)
  assert.equal(staged.next.carrierLayout, dividedCarrier)
})

test('个人背包跟随出战外观，旧背挂展示开关失效，涂装不改变物资', () => {
  const q = fresh()
  q.collection.special = library.filter((v) => v.slot === 'special').at(-1).id
  q.collection.melee = library.filter((v) => v.slot === 'melee').at(-1).id
  q.finish = 'graphite'
  q.livery = { pattern: 2, accent: 1 }
  for (const enabled of [true, false]) {
    q.showSpecial = enabled
    const p = newPlayer(q)
    const area = { around: () => [] }
    const { self } = snapshot({ p, receipts: [] }, { actors: area, crates: area, tick: 1, id: 'room' })
    assert.deepEqual(self.cosmetics, appearanceOf(q))
    assert.equal(self.finish, q.finish)
    assert.deepEqual(self.livery, q.livery)
    assert.deepEqual(self.bag, q.prepared)
    assert.ok(!('collection' in self))
  }
})

test('不能通过切换小型携具隐式搬动锁定物资', () => {
  const q = rigged()
  assert.equal(insert(personal(q)[0], 'ammo', { x: 4, y: 1, locked: true }), true)
  const plan = outfit(q)
  plan.gear.rig = 0
  const quote = kitQuote(q, plan)
  assert.equal(quote.ready, false)
  assert.match(quote.reason, /锁定/)
  assert.equal(applyKit(q, plan, quote), false)
  assert.equal(q.layout.prepared[0].x, 4)
})

test('复核的恢复耐久与穿戴分开勾选，取消来源时不会对留在身上的旧件收费', () => {
  const q = fresh()
  const wear = outfit(q)
  wear.gear.vest = 1
  wear.orderLife = { vest: 55 }
  apply(q, wear)
  const repair = { ...outfit(q), refresh: { vest: true } }
  const intact = structuredClone(q)
  const before = check(q, repair)
  assert.equal(before.lines[0].key, 'refresh:vest')
  assert.ok(before.report.cost > 0)
  const skip = check(q, repair, ['refresh:vest'])
  assert.equal(skip.report.cost, 0)
  assert.equal(skip.report.ready, false)
  assert.equal(skip.report.condition.vest, 55)
  const replace = structuredClone(repair)
  replace.gear.vest = 3
  replace.orderLife = { vest: 85 }
  const full = check(q, replace)
  assert.equal(full.report.condition.vest, 100)
  const order = check(q, replace, ['refresh:vest'])
  assert.equal(order.report.condition.vest, 85)
  assert.ok(order.report.cost > 0 && order.report.cost < full.report.cost)
  const keep = check(q, replace, ['vest'])
  assert.equal(keep.report.cost, 0)
  assert.equal(keep.report.ready, false)
  assert.equal(keep.report.condition.vest, 55)
  assert.ok(keep.lines.find((l) => l.key === 'refresh:vest').blocked)
  assert.deepEqual(q, intact)
})

test('售罄项可单独取消，保留其余可购买物资', () => {
  const q = fresh()
  const draft = outfit(q)
  draft.gear.helmet = 4
  draft.gear.rig = 1
  q.exchange.purchased[gearId('helmet', 4)] = 999
  const all = check(q, draft)
  assert.equal(all.report.ready, false)
  assert.match(all.lines.find((row) => row.key === 'helmet').note, /售罄/)
  const order = check(q, draft, ['helmet'])
  assert.equal(order.report.ready, true)
  assert.ok(applyKit(q, order.draft, order.report))
  assert.equal(q.gear.helmet, 0)
  assert.equal(q.gear.rig, 1)
})

test('随整件入库的配件跟随主件勾选，单独取消退回后可以重新勾选', () => {
  const q = fresh()
  const first = outfit(q)
  first.gear.mag = 2
  apply(q, first)
  const next = outfit(q)
  selectCopy(q, next, 'weapon', 2)
  apply(q, next)
  const back = outfit(q)
  selectCopy(q, back, 'weapon', 1)
  const child = (order) => order.lines.find((l) => l.key === 'mag')
  assert.equal(back.gear.mag, 2)
  assert.equal(child(check(q, back)).blocked, true)
  assert.equal(child(check(q, back)).checked, true)
  assert.equal(child(check(q, back, ['weapon'])).checked, false)
  const drop = structuredClone(back)
  drop.gear.mag = 0
  assert.equal(child(check(q, drop)).checked, true)
  const keep = check(q, drop, ['mag'])
  assert.equal(child(keep).blocked, false)
  assert.equal(child(keep).checked, false)
  assert.equal(keep.draft.gear.mag, 2)
  assert.equal(check(q, drop).draft.gear.mag, 0)
  assert.equal(check(q, drop, ['weapon', 'mag']).report.ready, false)
})

test('全满容器整套切换可在一张订单中退回全部随身物资并装入新模板', () => {
  for (const divided of [false, true]) {
    const q = fresh(divided)
    q.levels[0] = 3
    const gear = { ...q.gear, rig: 3, pack: 3 }
    apply(q, { gear })
    const list = []
    for (const d of personal(q, 6)) {
      for (let y = 0; y < d.rows; y++)
        for (let x = 0; x < d.cols; x++) {
          assert.ok(insert(d, 'aid', { x, y }))
          list.push(['ammo', d.zone, x, y])
        }
    }
    const moves = planMoves(q, list, gear)
    assert.equal(moves.length, divided ? 140 : 128)
    assert.ok(JSON.stringify({ moves }).length < 14000)
    const draft = { gear, moves }
    const before = structuredClone(q)
    const order = check(q, draft)
    assert.equal(order.report.moves.length, moves.length)
    assert.deepEqual(before, q)
    assert.ok(applyKit(q, draft, order.report), order.report.reason)
    assert.deepEqual(packingList(q), list)
    assert.equal(
      q.stash.filter((id) => id === 'aid').length,
      before.stash.filter((id) => id === 'aid').length + list.length,
    )
  }
})

test('未应用的草稿在整理、移入物资后仍指向原件，不会因为同名物品错位而增加采购', () => {
  const q = fresh()
  deposit(q, gearId('helmet', 1))
  const plan = outfit(q)
  selectCopy(q, plan, 'helmet', 1, q.stash.length - 1)
  plan.moves = [{ from: 'stash', i: q.stash.indexOf('ammo'), to: 'pocket' }]
  const copy = q.layout.stash[plan.pick.helmet].uid
  const sorted = structuredClone(q)
  assert.equal(sortInventory(sorted), '')
  assert.deepEqual(rebaseDraft(q, sorted, plan), plan)
  const moved = structuredClone(sorted)
  assert.equal(moveInventory(moved, { from: 'stash', index: 0, to: 'pack' }), '')
  const next = rebaseDraft(sorted, moved, plan)
  assert.equal(moved.layout.stash[next.pick.helmet].uid, copy)
  assert.equal(moved.stash[next.moves[0].i], 'ammo')
  assert.equal(kitQuote(moved, next).cost, 0)
  assert.equal(q.stash[plan.moves[0].i], 'ammo')
  const locked = structuredClone(moved)
  locked.layout.stash[next.pick.helmet].locked = true
  assert.equal(rebaseDraft(moved, locked, next), null)
  const taken = structuredClone(moved)
  assert.equal(moveInventory(taken, { from: 'stash', index: next.moves[0].i, to: 'pack' }), '')
  assert.equal(rebaseDraft(moved, taken, next), null)
  const finished = structuredClone(moved)
  finished.runs++
  assert.equal(rebaseDraft(moved, finished, next), null)
})

for (const slot of ['rig', 'pack']) {
  test(slot + ' 卸下和出售只转移本容器内容，仓满或锁定整笔撤销', () => {
    const q = fresh(true)
    const plan = outfit(q)
    plan.gear[slot] = 1
    apply(q, plan)
    const zones = personal(q)
    const src = zones.find((z) => z.zone === slot)
    assert.ok(insert(src, 'aid', { x: 0, y: 0, bound: true, source: 'shop' }))
    assert.ok(insert(src, 'ammo', { x: 1, y: 0 }))
    assert.ok(insert(zones[1], 'ammo'))
    assert.ok(insert(zones[3], 'aid'))
    const uid = q.gearUids[slot]
    const id = gearId(slot, 1)
    const total = worth([id])
    const stow = { kind: 'stow', uid, slot }
    const sale = { kind: 'sellWorn', uid, slot, total }
    for (const command of [stow, sale]) {
      const next = structuredClone(q)
      assert.equal(inventoryChange(next, command), '')
      assert.equal(next.gear[slot], 0)
      assert.equal(next.credits, q.credits + (command === sale ? total : 0))
      assert.deepEqual(next.prepared, ['ammo'])
      assert.equal(next.layout.prepared[0].zone, 'pocket')
      assert.deepEqual(next.layout.secured, q.layout.secured)
      assert.deepEqual(next.stash.slice(-2), ['ammo', 'aid'])
      assert.equal(next.layout.stash.at(-1).bound, true)
      assert.equal(next.layout.stash.at(-1).source, 'shop')
      assert.equal(
        next.layout.stash.some((p) => p.uid === uid),
        command === stow,
      )
      const locked = structuredClone(q)
      locked.layout.prepared[0].locked = true
      const snapshot = structuredClone(locked)
      assert.ok(inventoryChange(locked, command))
      assert.deepEqual(locked, snapshot)
    }
    while (insert(warehouse(q), 'aid')) {}
    const full = structuredClone(q)
    for (const command of [stow, sale]) {
      assert.ok(inventoryChange(q, command))
      assert.deepEqual(q, full)
    }
  })
}

test('仓库卸下当前装备后，未提交的其他栏位保持原选择，确认时不会自动买回或穿回', () => {
  const q = fresh()
  const prev = structuredClone(q)
  const draft = outfit(q)
  draft.gear.helmet = 2
  assert.equal(inventoryChange(q, { kind: 'stow', slot: 'weapon', uid: q.gearUids.weapon }), '')
  const result = rebaseDraft(prev, q, draft)
  assert.equal(result.gear.weapon, 0)
  assert.equal(result.gear.helmet, 2)
  assert.ok(kitQuote(q, result).lines.every((v) => v.k !== 'weapon'))
  draft.gear.mag = 1
  assert.equal(rebaseDraft(prev, q, draft), null)
})
