import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, deposit } from '../src/cargo.js'
import { fieldProgress, goalText, initOutpost, need } from '../src/outpost.js'
import { base, newPlayer } from '../src/rules.js'

function account() {
  const q = initOutpost(base())
  q.stash = []
  catalog(q)
  return q
}

test('局内进度只计可用库存和随身物资，背包换到保险箱不重复计数，交易所缺口仍只看仓库', () => {
  const q = account()
  deposit(q, 'relay', { locked: true })
  deposit(q, 'relay', { bound: true })
  const p = newPlayer(q)
  assert.equal(need(q, 'relay'), 2)
  assert.match(goalText(q, p), /东湖泵站.*F 搜索登记.*控制继电器 还缺 2/)
  p.bag.push('relay')
  assert.equal(need(q, 'relay', p), 1)
  p.secured.push(p.bag.pop())
  assert.equal(need(q, 'relay', p), 1)
  p.inspections = [4]
  assert.match(goalText(q, p), /已登记.*控制继电器 还缺 1/)
  p.bag.push('relay')
  assert.match(goalText(q, p), /已登记.*材料齐备/)
  assert.equal(need(q, 'relay', p), 0)
  assert.equal(need(q, 'relay'), 2)
  p.secured.pop()
  assert.equal(need(q, 'relay', p), 1)
})

test('多项材料显示首个缺口并保留全部进度，取消跟踪后隐藏', () => {
  const q = account()
  q.baseLevels.store = 1
  q.stamps[5] = 1
  const p = newPlayer(q)
  p.bag.push('part', 'part', 'part', 'part')
  p.secured.push('board')
  const progress = fieldProgress(q, p)
  assert.equal(progress.materials.length, 3)
  assert.match(goalText(q, p), /已持验收单.*主控电路板 还缺 1/)
  assert.equal(need(q, 'wire', p), 5)
  q.goal = null
  assert.equal(fieldProgress(q, p), null)
  assert.equal(need(q, 'wire', p), 0)
  assert.equal(goalText(q, p), '')
})
