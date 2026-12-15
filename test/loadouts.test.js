import { test } from 'node:test'
import assert from 'node:assert/strict'
import { base, deploy, newPlayer } from '../src/rules.js'
import { catalog, plans, prices, worth } from '../src/cargo.js'
import { gearOf, kitValue } from '../src/kitCatalog.js'
import { loadoutPane, loadoutAction, loadoutKeys, formatPlan, parsePlan } from '../src/loadouts.js'

function prepare(overrides = {}) {
  const q = { ...base(), ...overrides }
  catalog(q)
  const state = { page: 'loadout', raid: { profile: q } }
  const notices = []
  const notice = (text) => notices.push(text)
  const action = (name, raw) => {
    assert.ok(loadoutAction(state, name, raw, { done: notice, info: notice, repaint() {} }), name)
  }
  return { q, state, action, notices, draw: () => loadoutPane(state) }
}

function mockField(t) {
  const old = globalThis.document
  const field = { value: '', focus() {}, select() {} }
  globalThis.document = { getElementById: (id) => (id === 'lo-data' ? field : null) }
  t.after(() => {
    if (old === undefined) delete globalThis.document
    else globalThis.document = old
  })
  return field
}

test('Changing quantities is a preview, and only confirmed deficits can debit the wallet', () => {
  const { q, action, draw } = prepare({ prepared: ['aid'], stash: ['plate', 'ammo'], secured: ['pass'] })
  q.layout.stash[1].locked = true
  const initial = structuredClone(q)
  action('loPlan', '1')
  action('loAdd', 'ammo')
  const preview = draw()
  assert.match(preview, /补购 2 件/)
  assert.ok(preview.includes((worth([...plans[1], 'ammo']) + kitValue(q.gear)).toLocaleString('en-US')))
  assert.ok(preview.includes('1,840'))
  action('loApply')
  assert.match(draw(), /补购后余额/)
  action('loClose')
  assert.deepEqual(q, initial)
  action('loApply')
  action('loConfirm')
  assert.equal(q.credits, initial.credits - 2 * prices.ammo)
  assert.deepEqual(q.stash, ['ammo'])
  assert.equal(q.layout.stash[0].locked, true)
  assert.deepEqual(q.secured, ['pass'])
  assert.deepEqual(q.prepared, [...plans[1], 'ammo'])
  action('loConfirm')
  assert.equal(q.credits, initial.credits - 2 * prices.ammo)
})

test('A failed order keeps the current inventory, and the basic loadout works at zero credits', () => {
  const { q, action, draw } = prepare({ credits: 0, prepared: ['kit'], secured: ['pass'] })
  const before = structuredClone(q)
  action('loPlan', '2')
  assert.match(draw(), /余额还差/)
  action('loApply')
  action('loConfirm')
  assert.deepEqual(q, before)
  action('loPlan', '0')
  action('loApply')
  action('loConfirm')
  assert.deepEqual(q.prepared, [])
  assert.deepEqual(q.stash, ['kit'])
  assert.deepEqual(q.secured, ['pass'])
  assert.equal(q.credits, 0)
  assert.match(draw(), /data-action="play"/)
})

test('The previous sortie is a copy and its protected contents are never ordered', () => {
  const { q, state, action } = prepare({ prepared: ['aid', 'ammo'], secured: ['kit'] })
  deploy(q, newPlayer(q))
  assert.deepEqual(q.lastPlan, ['aid', 'ammo'])
  action('loPlan', '3')
  action('loSub', 'ammo')
  assert.deepEqual(state.lo.draft.ids, ['aid'])
  assert.deepEqual(q.lastPlan, ['aid', 'ammo'])
})

test('A shared checklist carries only the name and allowed quantities, including a zero-cost set', () => {
  for (const ids of [...plans, ['aid', 'aid', 'pass', 'kit']]) {
    const code = formatPlan('河口补给', ids)
    const plan = parsePlan(code.replaceAll('\n', '\r\n'))
    assert.equal(plan.name, '河口补给')
    assert.deepEqual(plan.ids.sort(), ids.slice().sort())
  }
  const text = formatPlan('保存', ['aid'])
  for (const invalid of [
    text.replace('保存', '<script>'),
    text.replace('急救包', '水文数据库'),
    text + '\n急救包 × 1',
    text.replace('× 1', '× 0'),
    text.replace('× 1', '× 37'),
    text.replace('V1', 'V2'),
    text + '\ncredits=1',
    ' '.repeat(513),
    null,
  ]) {
    assert.equal(parsePlan(invalid), null)
  }
  assert.equal(formatPlan('不允许', ['core']), '')
})

test('旧版四位清单只带入补给与两种外观，导入、另存和确认都不会替换主副枪或配件', (t) => {
  const field = mockField(t)
  const gear = { ...gearOf({}), weapon: 2, sidearm: 1, mag: 2, vest: 4 }
  const equipped = { primary: 1, sidearm: 28, melee: 32, special: 24 }
  const { q, state, action, draw } = prepare({
    gear: structuredClone(gear),
    collection: { ...equipped },
    stash: ['aid'],
    condition: { vest: 46 },
  })
  action('loImport')
  field.value = '断流行动 / 配装清单 V1\n旧记录\n急救包 × 1\n外观款式 RS-26 / OR-02 / LR-08 / KD-03'
  action('loConfirm')
  const cosmetics = { special: 25, melee: 34 }
  assert.deepEqual(state.lo.draft.collection, cosmetics)
  assert.match(draw(), /改装台/)
  assert.ok(draw().includes((worth(['aid']) + kitValue(gear)).toLocaleString('en-US')))
  action('loSave')
  field.value = '仅补给'
  action('loConfirm')
  assert.deepEqual(q.planBook[0].collection, cosmetics)
  assert.deepEqual(q.collection, equipped)
  action('loShare')
  assert.doesNotMatch(draw(), /RS-26|LR-08|VX-24|LR-02/)
  assert.match(draw(), /背挂与近战 OR-02 \/ KD-03/)
  action('loClose')
  action('loApply')
  assert.match(draw(), /枪械、配件、护具和保险箱保持不变/)
  action('loConfirm')
  assert.deepEqual(q.collection, { ...equipped, ...cosmetics })
  assert.deepEqual(q.gear, gear)
  assert.deepEqual(q.condition, { vest: 46 })
  assert.deepEqual(q.prepared, ['aid'])
  assert.equal(q.credits, base().credits)
})

test('旧存档中上次配装和旧收藏清单不能让已失去的枪械回到空槽', () => {
  const obsolete = { primary: 17, sidearm: 29, special: 26, melee: 35 }
  const { q, state, action } = prepare({
    gear: gearOf({}),
    collection: { special: 24, melee: 32 },
    lastPlan: [],
    lastCollection: obsolete,
    planBook: [{ name: '历史记录', ids: [], collection: obsolete }],
    credits: 0,
  })
  for (const [method, index] of [['loPlan', '3'], ['loChoose', '0']]) {
    action(method, index)
    assert.deepEqual(state.lo.draft.collection, { special: 26, melee: 35 })
    action('loApply')
    action('loConfirm')
    assert.deepEqual(q.collection, { special: 26, melee: 35 })
    assert.deepEqual(q.gear, gearOf({}))
    assert.equal(q.credits, 0)
    assert.deepEqual(q.stash, [])
  }
  assert.equal(parsePlan('断流行动 / 配装清单 V1\n旧版\n基础装备\n背挂与近战 OR-03 / LR-08'), null)
  assert.deepEqual(parsePlan('断流行动 / 配装清单 V1\n旧版\n基础装备'), { name: '旧版', ids: [] })
})

test('Plan import, storage, renaming, updating and removal never create inventory or change the wallet', (t) => {
  const field = mockField(t)
  const { q, state, draw, action } = prepare({ secured: ['kit'] })
  action('loImport')
  field.value = formatPlan('渡船', ['aid', 'aid', 'pass'])
  action('loConfirm')
  assert.ok(draw().includes('渡船'))
  action('loSave')
  field.value = '水道'
  action('loConfirm')
  assert.deepEqual(q.planBook, [{ name: '水道', ids: ['aid', 'aid', 'pass'] }])
  action('loBook')
  action('loRename', '0')
  field.value = '东线'
  action('loConfirm')
  assert.ok(draw().includes('东线'))
  action('loChoose', '0')
  action('loSub', 'pass')
  action('loSave')
  field.value = '东线'
  action('loOverwrite')
  assert.deepEqual(q.planBook, [{ name: '东线', ids: ['aid', 'aid'] }])
  action('loBook')
  action('loErase', '0')
  action('loClose')
  assert.equal(q.planBook.length, 1)
  action('loErase', '0')
  action('loConfirm')
  assert.deepEqual(q.planBook, [])
  assert.equal(state.lo.draft.index, undefined)
  assert.deepEqual(q.prepared, [])
  assert.deepEqual(q.stash, [])
  assert.deepEqual(q.secured, ['kit'])
  assert.equal(q.credits, base().credits)
})

test('Workshop previews both views, supports favorites and commits only on explicit application', () => {
  const { q, state, action, draw } = prepare()
  action('loStudio')
  action('loFinish', 'graphite')
  action('loStar')
  assert.equal(q.finish, 'prism')
  assert.deepEqual(q.finishStars, ['graphite'])
  action('loView', 'role')
  action('loSpin')
  assert.equal(state.lo.studio.role, true)
  assert.equal(state.lo.studio.auto, true)
  assert.ok(draw().includes('停止旋转'))
  assert.ok(loadoutKeys(state, { isComposing: true }))
  action('loLeave')
  assert.equal(q.finish, 'prism')
  action('loStudio')
  action('loFinish', 'graphite')
  action('loWear')
  assert.equal(q.finish, 'graphite')
  action('loStar')
  assert.deepEqual(q.finishStars, [])
  action('loLeave')
  assert.equal(loadoutKeys(state, { code: 'Escape' }), false)
  assert.equal(q.credits, base().credits)
})

test('A full plan book needs an explicit target and keeps unrelated plans untouched', (t) => {
  const field = mockField(t)
  const initial = Array.from({ length: 5 }, (_, i) => ({ name: '原清单 ' + i, ids: ['aid'] }))
  const { q, action, draw } = prepare({ planBook: structuredClone(initial) })
  action('loPlan', '1')
  action('loSave')
  field.value = '西河'
  action('loConfirm')
  assert.deepEqual(q.planBook, initial)
  action('loTarget', '3')
  assert.ok(draw().includes('更新「原清单 3」'))
  action('loOverwrite')
  const expected = structuredClone(initial)
  expected[3] = { name: '西河', ids: plans[1] }
  assert.deepEqual(q.planBook, expected)
  assert.deepEqual(q.prepared, [])
})

test('When the quote changes before confirmation the new total requires another click', () => {
  const { q, action, draw } = prepare({ stash: ['aid'] })
  action('loPlan', '1')
  action('loApply')
  q.stash = []
  q.layout.stash = []
  action('loConfirm')
  assert.equal(q.credits, base().credits)
  assert.deepEqual(q.prepared, [])
  assert.ok(draw().includes('确认补购'))
  action('loConfirm')
  assert.equal(q.credits, base().credits - prices.aid - prices.ammo - prices.plate)
})

test('涂装可以单独保存和分享，缺料的清单只预览，移除涂装后可整备', (t) => {
  const field = mockField(t)
  const { q, action, draw, state } = prepare({ stash: ['aid'] })
  const before = structuredClone(q)
  action('loPlan', '1')
  action('loStudio')
  action('loFinish', 'graphite')
  action('loPattern', '2')
  action('loAccent', '3')
  action('loPaintSave')
  field.value = '冰裂鎏金'
  action('loConfirm')
  assert.equal(q.lookBook[0].name, '冰裂鎏金')
  assert.deepEqual(q.stash, before.stash)
  action('loPaintLink')
  const draft = state.lo.draft
  const plan = formatPlan('东线', draft.ids, draft.look)
  assert.deepEqual(parsePlan(plan), { name: '东线', ids: plans[1], look: draft.look })
  assert.equal(parsePlan(plan + '\n额外字段'), null)
  assert.equal(parsePlan(plan.replace('点缀 鎏金', '点缀 越界')), null)
  action('loCurrent')
  action('loImport')
  field.value = plan
  action('loConfirm')
  assert.match(draw(), /前往工坊解锁/)
  action('loApply')
  action('loConfirm')
  assert.deepEqual(q.prepared, [])
  assert.equal(q.credits, before.credits)
  assert.equal(q.finish, 'prism')
  assert(!q.unlockedLooks)
  action('loUnlink')
  action('loApply')
  action('loConfirm')
  assert.deepEqual(q.prepared, plans[1])
  assert(!q.unlockedLooks)
})

test('确认解锁后重用整套清单，方案独立保存，重复使用不再扣料', (t) => {
  const field = mockField(t)
  const { q, action, state, draw } = prepare({ stash: ['part', 'wire', ...plans[1]] })
  action('loPlan', '1')
  action('loStudio')
  action('loFinish', 'graphite')
  action('loPattern', '1')
  action('loAccent', '1')
  action('loWear')
  assert.match(draw(), /确认消耗并应用/)
  action('loClose')
  assert.equal(q.stash.length, 5)
  action('loWear')
  action('loConfirm')
  assert.deepEqual(q.stash, plans[1])
  action('loPaintLink')
  action('loSave')
  field.value = '霞光'
  action('loConfirm')
  action('loStudio')
  action('loFinish', 'prism')
  action('loPattern', '0')
  action('loAccent', '0')
  action('loWear')
  assert.equal(q.finish, 'prism')
  action('loLeave')
  action('loChoose', '0')
  assert.equal(state.lo.draft.look.finish, 'graphite')
  action('loApply')
  action('loConfirm')
  assert.equal(q.finish, 'graphite')
  assert.deepEqual(q.livery, { pattern: 1, accent: 1 })
  assert.equal(q.credits, base().credits)
  assert.deepEqual(q.stash, [])
  assert.deepEqual(q.prepared, plans[1])
  deploy(q, newPlayer(q))
  action('loPlan', '3')
  assert.deepEqual(state.lo.draft.look, q.planBook[0].look)
})
