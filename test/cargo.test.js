import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  base,
  newPlayer,
  settle,
  sell,
  deploy,
  checkpoint,
  collected,
  recoverInterrupted,
} from '../src/rules.js'
import {
  items,
  prices,
  storage,
  layout,
  contents,
  size,
  slots,
  personal,
  warehouse,
  container,
  transfer,
  arrange,
  insert,
  fits,
  room,
  buySupply,
  quote,
  equipPlan,
  catalog,
  roll,
} from '../src/cargo.js'
function valid(grids) {
  const seen = new Set()
  for (const g of grids) {
    for (const [i, id] of contents(g).entries()) {
      const pos = layout(g)[i]
      assert.ok(pos)
      if (pos.zone !== g.zone) continue
      assert.ok(fits(g, id, pos.x, pos.y, pos.rot, i), id + ' ' + JSON.stringify(pos))
      seen.add(g.key + ':' + i)
    }
  }
  const unique = new Map(grids.map((g) => [g.key, contents(g).length]))
  assert.equal(
    seen.size,
    [...unique.values()].reduce((a, b) => a + b, 0),
  )
}
test('格子必须连续，重叠和越界的移动不改变物品或坐标', () => {
  const q = base(),
    d = storage(q, 'stash', 3, 3)
  insert(d, 'wire', { x: 1, y: 1, rot: false })
  assert.equal(slots(q.stash), 1)
  assert.equal(room(d, 'board'), undefined)
  assert.equal(insert(d, 'board'), false)
  insert(d, 'plate', { x: 0, y: 0, rot: false })
  const copy = structuredClone(q)
  assert.equal(transfer(d, 1, d, { x: 1, y: 0, rot: false }), false)
  assert.equal(transfer(d, 1, d, { x: 2, y: 0, rot: true }), false)
  assert.deepEqual(q, copy)
  assert.equal(transfer(d, 1, d, { x: 0, y: 2, rot: true }), true)
  assert.deepEqual(size('plate', layout(d)[1].rot), [2, 1])
  valid([d])
})
test('同一物品可跨区移动和旋转，口袋限单格，保险箱限制尺寸', () => {
  const p = newPlayer(base()),
    zones = personal(p),
    [rig, pocket, pack, safe] = zones
  assert.ok(insert(pack, 'horse'))
  assert.equal(transfer(pack, 0, safe), false)
  assert.ok(transfer(pack, 0, rig))
  assert.equal(layout(rig)[0].rot, true)
  assert.equal(transfer(rig, 0, pocket), false)
  assert.ok(insert(pocket, 'gold'))
  assert.ok(transfer(pocket, 1, safe))
  assert.deepEqual(p.bag, ['horse'])
  assert.deepEqual(p.secured, ['gold'])
  valid(zones)
})
test('旧存档自动补齐坐标，手动摆放和进局朝向保留', () => {
  const q = base()
  delete q.layout
  delete q.secured
  q.stash = ['wire', 'part', 'plate', 'watch', 'watch']
  q.prepared = ['aid']
  catalog(q)
  const [rig, pocket, pack] = personal(q)
  assert.ok(transfer(warehouse(q), 2, pack, { x: 2, y: 2, rot: true }))
  assert.ok(transfer(rig, 0, pocket))
  const load = JSON.parse(JSON.stringify(q))
  catalog(load)
  const p = newPlayer(load)
  assert.deepEqual(
    p.layout.bag.map(({ brought, ...pos }) => pos),
    q.layout.prepared,
  )
  assert.notEqual(
    p.layout.bag.map(({ brought, ...pos }) => pos),
    q.layout.prepared,
  )
  sell(load, 0)
  valid([warehouse(load), ...personal(load)])
})
test('批量采购和配装按差价扣费，撤回旧装备且不挪用保险箱', () => {
  const q = base()
  q.credits = 34000
  assert.ok(buySupply(q, 'ammo', 2))
  assert.equal(buySupply(q, 'pass', -1), false)
  assert.equal(buySupply(q, 'gold', 1), false)
  q.prepared = ['aid', 'kit']
  q.secured = ['pass']
  catalog(q)
  assert.equal(quote(q, 2).price, prices.pass)
  const initial = q.credits
  assert.ok(equipPlan(q, 2))
  assert.equal(q.credits, initial - prices.pass)
  assert.deepEqual(q.prepared, ['kit', 'ammo', 'ammo', 'pass'])
  assert.deepEqual(q.stash, ['aid'])
  assert.deepEqual(q.secured, ['pass'])
  assert.ok(equipPlan(q, 2))
  assert.equal(q.credits, initial - prices.pass)
  valid([warehouse(q), ...personal(q)])
  q.credits = 0
  const copy = structuredClone(q)
  assert.equal(equipPlan(q, 1), false)
  assert.deepEqual(q, copy)
})
test('保险箱保留多件物品，失利不保留普通背包', () => {
  const q = base(),
    p = newPlayer(q)
  const [, , pack, safe] = personal(p)
  assert.ok(insert(pack, 'wire'))
  for (const id of ['core', 'watch', 'gold']) assert.ok(insert(safe, id))
  assert.equal(insert(safe, 'aid'), false)
  assert.deepEqual(settle(q, p, false).recovered, ['core', 'watch', 'gold'])
  valid([warehouse(q)])
})
test('各类摸金池由随机源独立抽取，超大物品始终可显示', () => {
  assert.notDeepEqual(
    roll('补给箱', () => 0),
    roll('补给箱', () => 0.999),
  )
  assert.notDeepEqual(
    roll('医疗箱', () => 0),
    roll('设备箱', () => 0),
  )
  const rng = () => 0.9999
  const box = { contents: roll('补给箱', rng) }
  assert.ok(box.contents.every((id) => id === 'horse'))
  assert.ok(arrange([container(box)]))
  valid([container(box)])
  let seed = 2711
  for (let i = 0; i < 300; i++) {
    const name = ['保险箱', '机密箱', '补给箱', '巡逻背包', '医疗箱', '工具箱', '设备箱', '配电柜'][i % 8]
    const box = { contents: roll(name, () => (seed = (seed * 16807) % 2147483647) / 2147483647) }
    assert.ok(box.contents.length >= 2 && box.contents.every((id) => items[id]))
    assert.ok(arrange([container(box)]))
    valid([container(box)])
  }
})
test('同名自带物与新搜获物分别计价，丢回容器、整理和再拾取不改变来源', () => {
  const q = base()
  q.prepared = ['aid', 'aid', 'plate']
  catalog(q)
  const p = newPlayer(q),
    [rig, , pack, safe] = personal(p)
  deploy(q, p)
  const box = { contents: ['aid', 'gold'] }
  const d = container(box)
  arrange([d])
  assert.ok(transfer(rig, 0, d))
  assert.ok(transfer(d, 0, safe))
  assert.ok(transfer(d, 1, pack))
  assert.ok(transfer(d, 0, pack))
  assert.ok(arrange(personal(p), true))
  assert.deepEqual(collected(p).sort(), ['aid', 'gold'])
  const res = settle(q, p, true)
  assert.equal(res.recovered.length, 5)
  assert.equal(res.value, items.aid[1] + items.gold[1])
  assert.equal(res.bonus, 0)
  assert.equal(recoverInterrupted(q), null)
})
test('意外关闭按失利结算，最终保险箱快照只入库一次', () => {
  const q = base()
  q.prepared = ['plate']
  q.secured = ['aid']
  catalog(q)
  const p = newPlayer(q),
    [rig, , , safe] = personal(p)
  deploy(q, p)
  assert.deepEqual(q.prepared, [])
  assert.deepEqual(q.secured, [])
  assert.ok(transfer(safe, 0, rig))
  assert.ok(insert(safe, 'core'))
  checkpoint(q, p)
  const reopened = JSON.parse(JSON.stringify(q))
  const first = recoverInterrupted(reopened)
  assert.deepEqual(first.recovered, ['core'])
  assert.deepEqual(reopened.stash, ['core'])
  assert.equal(recoverInterrupted(reopened), null)
  assert.equal(reopened.runs, 1)
})
