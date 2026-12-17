import { tryChoice } from '../src/fitting/data.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { inventoryChange } from '../server/inventoryChanges.js'
import { loadProfile } from '../src/application/profile.js'
import { designOf, gearId } from '../src/kitCatalog.js'
import { decodeKit, outfit } from '../src/kit.js'
import { deposit } from '../src/cargo.js'
import { ensureCopies } from '../src/equipmentCopies.js'
import { benchSelection, benchRows } from '../src/online/benchCatalog.js'
import { readEditor, workshopTarget } from '../src/online/editor.js'
import { workshopControls } from '../src/online/workshopControls.js'
import { workshopView } from '../src/online/workshopView.js'
import { cameraPreferences, saveCamera, savePreference } from '../src/online/preferences.js'

function session(stored = false) {
  const { profile } = loadProfile()
  profile.credits = 200000
  const add = (id, props = {}) => {
    assert.ok(deposit(profile, id, props))
    ensureCopies(profile)
    return profile.layout.stash.at(-1).uid
  }
  const a = add(gearId('optic', 1)),
    b = add(gearId('optic', 1))
  const parent = stored && add(gearId('weapon', 1), { attached: { mag: { id: gearId('mag', 2) } } })
  const draft = outfit(profile)
  const editor = workshopTarget(profile, parent || 'draft', draft)
  const model = { editor, draft, data: { profile, revision: 2 }, index: profile.stash.length - 1 }
  const writes = []
  let page
  const paint = () => {
    model.report = readEditor(model)
  }
  const ui = workshopControls(model, {
    paint,
    view: (key) => (page = key),
    info: assert.fail,
    update: (k, body) => writes.push([k, body]),
  })
  const action = (id, dataset = {}) => ui.action('edit' + id, { dataset })
  paint()
  return { model, profile, a, b, parent, ui, action, writes, page: () => page }
}

for (const stored of [false, true])
  test((stored ? '仓库' : '配装') + '逐槽撤销恢复指定编号，保留之前的预安装', async () => {
    const { model, profile, a, b, ui, action, writes } = session(stored)
    const snapshot = structuredClone(profile)
    ui.openSlot('optic')
    await action('Copy', { uid: b })
    await action('Install')
    assert.equal(model.report.after.optic.uid, b)
    ui.openSlot('optic')
    await action('Copy', { uid: a })
    assert.equal(model.report.after.optic.uid, a)
    ui.back()
    assert.equal(model.report.after.optic.uid, b)
    ui.openSlot('guard')
    await action('Review')
    assert.match(workshopView(model).identity, /核对改装/)
    ui.back()
    assert.equal(model.editor.slot, 'guard')
    ui.back()
    assert.equal(model.report.after.guard, undefined)
    assert.equal(model.report.after.optic.uid, b)
    await action('Clear')
    assert.deepEqual(model.report.after, {})
    await action('Reset')
    assert.deepEqual(model.report.after, model.report.before)
    assert.deepEqual(writes, [])
    assert.deepEqual(profile, snapshot)
  })

test('仓库付费先核对，返回后需要再次确认，提交带有报价和仓库物品编号', async () => {
  const { model, ui, action, writes, parent } = session(true)
  ui.openSlot('guard')
  await action('Install')
  assert.ok(model.report.cost > 0)
  await action('Save')
  assert.equal(model.editor.panel, 'bill')
  ui.back()
  await action('Save')
  assert.deepEqual(writes, [])
  await action('Save')
  assert.equal(writes.length, 1)
  const [op, data] = writes[0]
  assert.equal(op, 'workshop')
  assert.equal(data.cost, model.report.cost)
  assert.equal(data.parent, parent)
  assert.equal(data.revision, 2)
})

test('图鉴定位不改变草稿，预装后带回配装台不发起扣款', async () => {
  const { model, ui, action, writes, page } = session()
  ui.openSlot('guard', true)
  assert.equal(model.report.changed, false)
  await action('Copy', { uid: 'buy:' + gearId('guard', 1) })
  await action('Review')
  await action('Save')
  assert.equal(page(), 'kit')
  assert.equal(model.draft.gear.guard, 1)
  assert.deepEqual(writes, [])
})

test('改枪台外观保存只能使用已解锁内容，不能代扣仓库原料', () => {
  const { profile } = session()
  deposit(profile, 'wire')
  const before = structuredClone(profile)
  const look = { finish: 'graphite', livery: { pattern: 1, accent: 0 } }
  assert.ok(inventoryChange(profile, { kind: 'look', look, unlock: true }))
  assert.deepEqual(profile, before)
  profile.unlockedLooks = { pattern1: true }
  assert.equal(inventoryChange(profile, { kind: 'look', look }), '')
  assert.deepEqual(profile.livery, look.livery)
  assert.deepEqual(profile.stash, before.stash)
  assert.equal(profile.credits, before.credits)
})

test('按型号设置视角，未单独设置的选项跟随本机全局设置', () => {
  const values = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem: (k, v) => values.set(k, v),
      getItem: (k) => values.get(k),
      removeItem: (k) => values.delete(k),
    },
  })
  try {
    savePreference('fov', 70)
    saveCamera(1, 'fov', 77)
    savePreference('motion', 25)
    assert.equal(cameraPreferences(1).fov, 77)
    assert.equal(cameraPreferences(2).fov, 70)
    assert.equal(cameraPreferences(1).motion, 25)
    saveCamera(1)
    assert.equal(cameraPreferences(1).fov, 70)
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  }
})

test('顶部改枪台只结算已装备实物，忽略未确认的另一个型号和头盔', async () => {
  const { profile, model, action, ui, writes } = session(true)
  model.draft.gear.weapon = 5
  model.draft.gear.helmet = 3
  const draft = structuredClone(model.draft)
  model.editor = workshopTarget(profile, 'current', model.draft)
  model.report = readEditor(model)
  assert.equal(model.report.id, gearId('weapon', profile.gear.weapon))
  assert.match(workshopView(model).identity, /已装备/)
  ui.openSlot('guard')
  await action('Install')
  await action('Save')
  assert.equal(writes.length, 0)
  assert.equal(model.editor.panel, 'bill')
  assert.ok(model.report.cost > 0)
  await action('Save')
  const [[op, fields]] = writes
  assert.equal(op, 'kit')
  assert.equal(fields.cost, model.report.cost)
  assert.equal(decodeKit(fields.code).gear.weapon, profile.gear.weapon)
  assert.equal(decodeKit(fields.code).gear.helmet, profile.gear.helmet)
  assert.deepEqual(model.draft, draft)
})

test('没有已装备主武器时打开选择列表，没有库存时允许预览型号，预览不会发放或扣款', () => {
  const { profile: q } = session()
  const slot = 'weapon'
  const uid = q.gearUids.weapon
  assert.equal(inventoryChange(q, { kind: 'stow', slot, uid }), '')
  const stored = benchSelection(q, {})
  assert.equal(stored.row.target, uid)
  assert.equal(workshopTarget(q), undefined)
  assert.equal(workshopTarget(q, uid).parent, uid)
  const index = q.layout.stash.findIndex((item) => item.uid === uid)
  assert.equal(inventoryChange(q, { kind: 'lock', index, locked: true }), '')
  assert.equal(workshopTarget(q, uid), undefined)
  q.layout.stash.splice(index, 1)
  q.stash.splice(index, 1)
  const before = structuredClone(q)
  assert.ok(benchSelection(q, {}).row.preview)
  assert.equal(benchRows(q).filter((item) => item.preview).length, 77)
  const preview = workshopTarget(q, gearId('weapon', 5))
  assert.equal(preview.preview, true)
  assert.equal(preview.plan.gear.weapon, 5)
  assert.deepEqual(q, before)
})

test('改枪台按编号区分穿戴、同型号库存和基础型号，预览及切换不改动存档', () => {
  const { profile: q, parent } = session(true)
  const before = structuredClone(q)
  const ui = { group: 0 }
  assert.equal(benchSelection(q, ui).row.target, q.gearUids.weapon)
  ui.target = parent
  assert.equal(benchSelection(q, ui).profile.gear.mag, 2)
  q.stash.reverse()
  q.layout.stash.reverse()
  assert.equal(benchSelection(q, ui).row.i, 0)
  q.stash.reverse()
  q.layout.stash.reverse()
  ui.target = gearId('weapon', 1)
  assert.equal(benchSelection(q, ui).profile.gear.mag, 0)
  ui.preset = { gear: { ...q.gear, mag: 1 } }
  assert.equal(benchSelection(q, ui).profile.gear.mag, 1)
  ui.group = 2
  const selected = benchSelection(q, ui)
  assert.equal(selected.row.t, 5)
  assert.equal(ui.preset, null)
  assert.ok(selected.rows.every((row) => row.k === 'weapon' && designOf('weapon', row.t)?.family === 'smg'))
  assert.deepEqual(q, before)
})

test('近战款式共用武器目录，预览和加入配装不修改当前装备、不创建库存副本', () => {
  const { profile: q } = session()
  const before = structuredClone(q)
  const rows = benchRows(q).filter((row) => row.k === 'melee')
  assert.deepEqual(rows.map((r) => r.t), [32, 33, 34, 35, 85, 86, 87, 88])
  assert.equal(rows.filter((r) => r.worn).length, 1)
  for (const { target, t } of rows) {
    const { row, profile } = benchSelection(q, { target })
    assert.equal(profile.collection.melee, t)
    const plan = tryChoice(q, outfit(q), row.k, row)
    assert.equal(plan.appearance.melee, t)
    assert.deepEqual(plan.gear, q.gear)
    assert.equal(row.permanent, true)
    assert.equal(row.i, undefined)
  }
  assert.deepEqual(q, before)
})
