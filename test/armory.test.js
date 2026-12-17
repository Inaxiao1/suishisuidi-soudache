import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultRack,
  families,
  favorites,
  galleryList,
  install,
  isDesign,
  library,
  newGallery,
  rackOf,
  selected,
  star,
} from '../src/armory.js'
import { armoryAction, armoryPage, galleryKey } from '../src/armoryUI.js'
import { base, newPlayer } from '../src/rules.js'

function openGallery(profile = base()) {
  const state = { page: 'ready', raid: { profile } }
  const notices = []
  const context = {
    go(page) {
      state.page = page
    },
    done(message) {
      notices.push(message)
    },
    repaint() {},
    info(message) {
      assert.fail(message)
    },
  }
  const act = (action, value) =>
    armoryAction(state, action, value === undefined ? undefined : String(value), context)
  const cards = () => [...armoryPage(state).matchAll(/data-design="(\d+)"/g)].map((m) => Number(m[1]))
  assert.ok(act('armory'))
  return { profile, state, act, cards, notices }
}

test('图鉴含九类，支持不等长分页，存档编号、代号与名称唯一，分类卡片对应真实条目', () => {
  assert.equal(families.length, 9)
  assert.equal(new Set(families.map((row) => row.family)).size, 9)
  assert.equal(library.length, 89)
  for (const field of ['id', 'code', 'name']) assert.equal(new Set(library.map((v) => v[field])).size, library.length)
  const { act, cards } = openGallery()
  for (const [group, row] of families.entries()) {
    assert.equal(row.entries.length, [26,13,7,10,7,6,4,8,8][group])
    act('arGroup', group)
    for(let i=0;i<row.entries.length;i+=4){
      act('arItem', row.entries[i].id)
      assert.deepEqual(cards(),row.entries.slice(i,i+4).map((entry)=>entry.id))
    }
    for (const [index, entry] of row.entries.entries()) {
      assert.equal(entry.group, group)
      assert.equal(entry.index, index)
      assert.equal(entry.family, row.family)
      assert.equal(entry.slot, row.slot)
      assert.equal(library[entry.id], entry)
    }
  }
})

test('旧档不写入默认款式，损坏或串槽的条目独立回退，无效编号不改变库存', () => {
  const q = base()
  delete q.collection
  const before = structuredClone(q)
  assert.deepEqual(rackOf(q), defaultRack)
  assert.equal(newGallery(q).id, defaultRack.primary)
  assert.deepEqual(q, before)
  q.collection = { primary: 32, sidearm: 30, special: -1, melee: '33' }
  q.starredDesigns = [0, null, 0, 35, false, '4', library.length]
  assert.deepEqual(rackOf(q), { ...defaultRack, sidearm: 30 })
  assert.deepEqual(favorites(q), [0, 35])
  const snapshot = structuredClone(q)
  for (const id of [null, false, '0', -1, 0.5, library.length, NaN, Infinity]) {
    assert.equal(isDesign(id), false)
    assert.equal(star(q, id), false)
    assert.equal(install(q, id), false)
  }
  assert.deepEqual(q, snapshot)
})

test('跨分类收藏每页四件，箭头跨页和循环，移除最后一项后恢复分类列表', () => {
  const { profile, state, act, cards } = openGallery()
  const ids = [2, 4, 12, 30, 35]
  for (const id of ids) {
    act('arGroup', library[id].group)
    act('arItem', id)
    act('arStar')
  }
  act('arStars')
  assert.deepEqual(cards(), [35])
  act('arNext')
  assert.equal(state.gallery.id, 2)
  assert.deepEqual(cards(), ids.slice(0, 4))
  act('arPrev')
  assert.equal(state.gallery.id, 35)
  for (let n = ids.length; n > 0; n--) {
    act('arStar')
    assert.equal(favorites(profile).length, n - 1)
    assert.ok(cards().includes(state.gallery.id))
  }
  assert.equal(state.gallery.stars, false)
  assert.equal(cards().length, 4)
})

test('双款对照可以互换、跨分类、退出，只有一个收藏时也能对照不同条目', () => {
  const { profile, state, act } = openGallery()
  const g = state.gallery
  act('arStar')
  act('arStars')
  assert.equal(galleryList(profile, g).length, 1)
  act('arCompare')
  assert.equal(g.compare, 0)
  assert.notEqual(g.compare, g.id)
  assert.match(armoryPage(state), /class="ar-pair"/)
  const other = g.id
  act('arItem', 0)
  assert.equal(g.id, 0)
  assert.equal(g.compare, other)
  act('arGroup', 7)
  assert.equal(g.compare, other)
  assert.equal(library[g.id].group, 7)
  act('arCompare')
  assert.equal(g.compare, null)
  assert.doesNotMatch(armoryPage(state), /class="ar-pair"/)
})

test('预览不改存档，主副武器必须核对实物，外观选择和入场快照相互独立', () => {
  const { profile, state, act, notices } = openGallery({
    ...base(),
    gear: { weapon: 6, sidearm: 2 },
    collection: { ...defaultRack, primary: 5, sidearm: 29 },
    stash: ['wire'],
    livery: { pattern: 1, accent: 2 },
  })
  const before = structuredClone(profile)
  act('arGroup', 2)
  act('arPaint')
  act('arNext')
  act('arShow')
  assert.equal(state.page, 'armory')
  assert.deepEqual(profile, before)
  const expected = { ...before.collection }
  for (const id of [9, 29, 4]) {
    act('arGroup', library[id].group)
    act('arItem', id)
    assert.ok(armoryPage(state).includes('data-action="bench-' + id + '"'))
    assert.doesNotMatch(armoryPage(state), /arEquip/)
    const messages = []
    assert.ok(armoryAction(state, 'arEquip', undefined, { info: (m) => messages.push(m) }))
    assert.match(messages[0], /改装台/)
    assert.deepEqual(profile, before)
  }
  for (const id of [25, 34]) {
    act('arGroup', library[id].group)
    act('arItem', id)
    act('arEquip')
    expected[library[id].slot] = id
    assert.equal(selected(profile, library[id].slot).id, id)
    assert.deepEqual(profile, { ...before, collection: expected })
  }
  assert.equal(notices.length, 2)
  act('arGroup', 1)
  act('arItem', 5)
  const restored = JSON.parse(JSON.stringify(profile))
  const player = newPlayer(restored)
  assert.deepEqual(player.collection, expected)
  player.collection.primary = 0
  assert.equal(selected(restored).id, 5)
  assert.equal(selected(profile).id, 5)
  act('arShow')
  assert.equal(state.page, 'operator')
  assert.equal(act('arNext'), false)
  assert.equal(galleryKey(state, 'ArrowRight'), null)
  act('armory')
  assert.equal(state.gallery.id, 5)
  assert.equal(state.gallery.painted, false)
})

test('全屏检视退出时先恢复图鉴，再交还大厅返回键，视图复位保留已选外观', () => {
  const { state, act } = openGallery()
  const g = state.gallery
  const first = g.id
  act(galleryKey(state, 'ArrowRight'))
  const id = g.id
  assert.notEqual(id, first)
  act(galleryKey(state, 'Space'))
  assert.ok(g.auto)
  act('arFlat')
  assert.ok(g.flat && !g.auto)
  act(galleryKey(state, 'KeyV'))
  assert.match(armoryPage(state), /ar-full/)
  act(galleryKey(state, 'Escape'))
  assert.equal(g.full, false)
  assert.equal(galleryKey(state, 'Escape'), null)
  act(galleryKey(state, 'KeyR'))
  assert.ok(!g.flat && !g.auto)
  assert.equal(g.id, id)
})

test('配装共享清单只导出背挂、近战外观，旧四槽清单在导入时排除主副武器', async () => {
  const { formatPlan, parsePlan } = await import('../src/loadouts.js')
  const rack = { primary: 5, sidearm: 30, melee: 32, special: 24 }
  const look = { finish: 'graphite', livery: { pattern: 1, accent: 1 } }
  const text = formatPlan('峡谷清单', ['aid'], look, rack)
  const copied = parsePlan(text)
  assert.deepEqual(copied, { name: '峡谷清单', ids: ['aid'], look, collection: { special: 24, melee: 32 } })
  assert.ok(!text.includes(library[rack.primary].code))
  assert.ok(!text.includes(library[rack.sidearm].code))
  const legacy = text.replace('背挂与近战 OR-01 · KD-01', '外观款式 RS-26 / OR-01 / LR-08 / KD-01')
  assert.notEqual(legacy, text)
  assert.deepEqual(parsePlan(legacy), copied)
  assert.equal(parsePlan(legacy.replace('LR-08', 'VX-17')), null)
  assert.equal(parsePlan(text.replace(library[rack.special].code, library[0].code)), null)
  assert.equal(parsePlan(text + '\n余额 +99999'), null)
  assert.deepEqual(parsePlan(formatPlan('旧清单', [])), { name: '旧清单', ids: [] })
})
test('通过配装进入图鉴保留编辑中的数量，选择外观不改写之前保存的方案', () => {
  const { state, act, profile } = openGallery()
  const before = { name: '曙光', ids: ['aid', 'pass'], collection: { ...defaultRack } }
  profile.planBook = [before]
  state.page = 'loadout'
  state.lo = { draft: before }
  act('armory', 24)
  act('arNext')
  act('arEquip')
  assert.equal(state.gallery.origin, 'loadout')
  assert.deepEqual(state.gallery.draft.ids, ['aid', 'pass'])
  assert.equal(state.gallery.draft.collection.special, 25)
  assert.equal(profile.planBook[0].collection.special, 24)
})

test('武器库在对照和全屏两种视图中同步翻面，复位清除方向且不保存', () => {
  const { state, act } = openGallery()
  const g = state.gallery
  const profile = structuredClone(state.raid.profile)
  act('arCompare')
  const pair = [g.id, g.compare]
  act('arSpin')
  act(galleryKey(state, 'KeyF'))
  assert.ok(g.reverse && !g.auto)
  act('arFlat')
  act('arFull')
  assert.match(armoryPage(state), /class="ar-restore"/)
  assert.ok(g.reverse && g.flat && g.full)
  act('arFlip')
  assert.ok(!g.reverse && g.flat)
  act('arFlip')
  act('arReset')
  assert.ok(!g.reverse && !g.flat && !g.auto)
  assert.deepEqual([g.id, g.compare], pair)
  assert.deepEqual(state.raid.profile, profile)
})
