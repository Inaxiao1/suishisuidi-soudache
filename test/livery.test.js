import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../src/cargo.js'
import { base, deploy, newPlayer, settle } from '../src/rules.js'
import {
  lookOf,
  validLook,
  lookQuote,
  applyLook,
  formatLook,
  parseLook,
  validLookName,
  lookBook,
  saveLook,
  eraseLook,
} from '../src/livery.js'

const look = (pattern = 0, accent = 0, finish = 'prism') => ({ finish, livery: { pattern, accent } })
function fresh(stash = []) {
  const q = { ...base(), stash }
  catalog(q)
  return q
}

test('旧档保留原底色，入场与上次方案保留独立的涂装快照', () => {
  const q = fresh(['part'])
  q.finish = 'graphite'
  assert.deepEqual(lookOf(q), look(0, 0, 'graphite'))
  assert.deepEqual(newPlayer(q).livery, look().livery)
  const view = look(0, 1, 'graphite')
  assert.equal(applyLook(q, view, true), true)
  const p = newPlayer(q)
  deploy(q, p)
  assert.deepEqual(q.lastLook, view)
  view.livery.accent = 2
  p.livery.accent = 3
  assert.equal(q.livery.accent, 1)
  settle(q, p, false)
  assert.equal(applyLook(q, look()), true)
  assert.deepEqual(q.lastLook, look(0, 1, 'graphite'))
  assert.equal(applyLook(JSON.parse(JSON.stringify(q)), look(0, 1)), true)
})

test('重复用料先合并再计量，优先消耗绑定品，保留锁定品', () => {
  const q = fresh(['wire', 'cell', 'wire', 'wire', 'wire'])
  q.layout.stash[2].locked = true
  q.layout.stash[4].bound = true
  const view = look(1, 2)
  const before = structuredClone(q)
  assert.deepEqual(lookQuote(q, view), {
    valid: true,
    unlocked: false,
    ready: true,
    cost: { wire: 2, cell: 1 },
  })
  assert.equal(applyLook(q, view), false)
  assert.equal(applyLook(q, view, 'yes'), false)
  assert.deepEqual(q, before)
  assert.equal(applyLook(q, view, true), true)
  assert.deepEqual(q.stash, ['wire', 'wire'])
  assert.deepEqual(q.layout.stash, [before.layout.stash[2], before.layout.stash[3]])
  const paid = structuredClone(q)
  assert.equal(applyLook(q, view, true), true)
  assert.deepEqual(q, paid)
  assert.deepEqual(lookQuote(q, look(1, 0, 'graphite')), { valid: true, unlocked: true, ready: true, cost: {} })
  assert.deepEqual(lookQuote(q, look(2, 2)).cost, { board: 1 })
  assert.deepEqual(lookQuote(q, look(3, 1)).cost, { part: 2, cable: 1 })
})

test('预览后锁定或库存不足不会部分解锁，也不会挪用收件区或陈列品', () => {
  const q = fresh(['part', 'cable', 'gold'])
  const view = look(3, 3)
  assert.equal(lookQuote(q, view).ready, true)
  q.layout.stash[2].locked = true
  q.inbox.push({ id: 'gold' })
  q.exhibits = { gold: { id: 'gold' } }
  const before = structuredClone(q)
  assert.deepEqual(lookQuote(q, view), {
    valid: true,
    unlocked: false,
    ready: false,
    cost: { part: 1, cable: 1, gold: 1 },
  })
  assert.equal(applyLook(q, view, true), false)
  assert.deepEqual(q, before)
  assert.equal(lookQuote(fresh(['wire', 'cell']), look(1, 2)).ready, false)
})

test('分享只交换样式和名字，所有 32 种组合均可往返，导入未解锁样式不赠送物资', () => {
  const q = fresh()
  const before = structuredClone(q)
  for (const base of ['prism', 'graphite'])
    for (let pattern = 0; pattern < 4; pattern++)
      for (let accent = 0; accent < 4; accent++) {
        const v = look(pattern, accent, base)
        const text = formatLook('暮光', { ...v, unlockedLooks: { accent3: true }, credits: 9000 })
        const parsed = parseLook(text.replaceAll('\n', '\r\n'))
        assert.deepEqual(parsed, { name: '暮光', ...v })
        if (pattern || accent) assert.equal(applyLook(q, parsed, true), false)
      }
  assert.deepEqual(q, before)
  const text = formatLook('云海', look(2, 3))
  for (const input of [
    null,
    0,
    '',
    text + '\ncredits 900',
    text.replace('V1', 'V2'),
    text.replace('鎏金', '黄金'),
    text.replace('云海', '<i>'),
    text.replace('冰裂', ''),
    text.replace('棱镜', '__proto__'),
  ])
    assert.equal(parseLook(input), null)
})

test('非法样式、名称与索引不改变资产，方案可独立覆盖、删除、过滤并最多保存五项', () => {
  const q = fresh(['board', 'gold'])
  const view = look(2, 3)
  const before = structuredClone(q)
  for (const input of [
    null,
    [],
    {},
    'prism',
    { finish: 'prism' },
    look(-1),
    look(0, 0.5),
    look(4),
    look(1, 4),
    look('1'),
    look(0, true),
    look(2, 3, ['prism']),
    look(2, 3, 'toString'),
  ]) {
    assert.equal(validLook(input), false)
    assert.deepEqual(lookQuote(q, input), { valid: false, unlocked: false, ready: false, cost: {} })
    assert.equal(formatLook('云海', input), '')
    assert.equal(applyLook(q, input, true), false)
    assert.equal(saveLook(q, '云海', input), false)
  }
  for (const name of [null, 1, '  ', '<b>', 'a\nb', 'a'.repeat(17)]) assert.equal(validLookName(name), false)
  assert.deepEqual(q, before)
  for (let i = 0; i < 5; i++) assert.equal(saveLook(q, '方案' + i, view), true)
  view.livery.accent = 1
  const book = lookBook(q)
  book[0].livery.accent = 2
  assert.equal(lookBook(q)[0].livery.accent, 3)
  assert.equal(saveLook(q, '溢出', view), false)
  for (const invalid of ['1', null, -1, 5, 1.5]) {
    assert.equal(saveLook(q, '覆盖', view, invalid), false)
    assert.equal(eraseLook(q, invalid), false)
  }
  assert.equal(saveLook(q, '新名', view, 2), true)
  assert.deepEqual(lookBook(q)[2], { name: '新名', ...view })
  assert.equal(eraseLook(q, 1), true)
  q.lookBook.unshift(null, { name: '无效', ...look(4) })
  assert.deepEqual(
    lookBook(q).map((v) => v.name),
    ['方案0', '新名', '方案3', '方案4'],
  )
  delete q.lookBook
  assert.deepEqual(q, before)
})
