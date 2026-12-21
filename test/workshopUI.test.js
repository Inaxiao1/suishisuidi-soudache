import { rememberDesign, interruptedDesign, clearDesign } from '../src/online/interruptedDesign.js'
import { tryChoice } from '../src/fitting/data.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { inventoryChange } from '../server/inventoryChanges.js'
import { loadProfile } from '../src/application/profile.js'
import { edit } from '../src/application/editProfile.js'
import { gearOffer } from '../src/application/procurement.js'
import { designOf, gearId, socket } from '../src/kitCatalog.js'
import { decodeKit, outfit, selectCopy } from '../src/kit.js'
import { deposit } from '../src/cargo.js'
import { ensureCopies } from '../src/equipmentCopies.js'
import { benchSelection, benchRows } from '../src/online/benchCatalog.js'
import { readEditor, resumeWorkshop, slotOffers, workshopTarget } from '../src/online/editor.js'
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
    assert.match(workshopView(model).identity, /data-lobby="editCommit"/)
    assert.doesNotMatch(workshopView(model).identity, /核对改装|确认支付/)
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

test('仓库总览一次保存组合，提交带有报价和仓库物品编号', async () => {
  const { model, ui, action, writes, parent } = session(true)
  ui.openSlot('guard')
  await action('Install')
  assert.ok(model.report.cost > 0)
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
  await action('Install')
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
  assert.equal(writes.length, 1)
  assert.ok(model.report.cost > 0)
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

test('排队只允许改仓库实物，出战枪可预装和保存方案，进局暂存不记录库存编号', async (t) => {
  const cache = new Map()
  const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      setItem: (k, v) => cache.set(k, v),
      getItem: (k) => cache.get(k) ?? null,
      removeItem: (k) => cache.delete(k),
    },
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'sessionStorage', old)
    else delete globalThis.sessionStorage
  })
  for (const stored of [false, true]) {
    const { model, profile, a, parent, ui, action, writes } = session(stored)
    Object.assign(model, { view: 'workshop', locked: true, queued: true })
    model.data.user = { id: 'a' }
    model.data.room = { capacity: 1, queue: { elapsed: 7 } }
    if (!stored) model.editor = workshopTarget(profile, 'current', model.draft)
    ui.openSlot('optic')
    await action('Copy', { uid: a })
    assert.equal(rememberDesign(model), false)
    await action('Install')
    const markup = workshopView(model).identity
    assert.match(markup, /00:07/)
    if (!stored) assert.doesNotMatch(markup, /保存到当前装备/)
    await action('Save')
    assert.equal(writes.length, stored ? 1 : 0)
    if (stored) assert.equal(writes[0][1].parent, parent)
    ui.openSlot('guard')
    assert.equal(rememberDesign(model), true)
    assert.equal(cache.size, 1)
    assert.ok(![...cache.values()][0].includes(a))
    assert.equal(interruptedDesign('a').optic, 1)
    assert.equal(interruptedDesign('a').guard, 0)
    assert.ok(!interruptedDesign('b'))
    clearDesign('a')
    assert.equal(cache.size, 0)
  }
})

// Run a captured UI request through the same profile edit as the guest and lobby.
function applyWrite(model, [op, fields]) {
  const { profile, revision } = model.data
  const next = structuredClone(profile)
  edit(next, revision, op, fields)
  assert.ok(resumeWorkshop(model.editor, profile, next, fields))
  model.data = { profile: next, revision: revision + 1 }
  model.report = readEditor(model)
  return next
}

for (const gun of ['weapon', 'secondary']) {
  test(gun + ' 单件成交保留当前槽位，其他预装仅在总览主动保存时结算', async () => {
    const { model, profile, ui, action, writes, page } = session()
    if (gun === 'secondary') {
      profile.gear.secondary = 1
      ensureCopies(profile)
    }
    model.editor = workshopTarget(profile, 'current', outfit(profile), gun)
    Object.assign(model.editor, { returnView: 'bench', expanded: true })
    ui.openSlot('guard')
    await action('Copy', { uid: 'buy:modguard1' })
    await action('Install')
    ui.openSlot('stock')
    await action('Copy', { uid: 'buy:modstock1' })
    assert.match(workshopView(model).identity, /购买安装/)
    await action('Commit')
    assert.equal(writes.length, 1)
    const next = applyWrite(model, writes[0])
    assert.equal(profile.credits - next.credits, gearOffer(profile, 'modstock1').cost)
    assert.equal(next.gear[socket(gun, 'stock')], 1)
    assert.equal(next.gear[socket(gun, 'guard')], 0)
    if (gun === 'secondary') assert.equal(next.gear.stock, 0)
    assert.equal(next.gearUids[gun], profile.gearUids[gun])
    assert.equal(model.editor.slot, 'stock')
    assert.equal(slotOffers(model).reason, '已安装')
    await action('Commit')
    assert.equal(writes.length, 1)
    ui.back()
    assert.ok(model.editor.expanded)
    assert.equal(model.report.before.stock.uid, next.gearUids[socket(gun, 'stock')])
    assert.equal(model.report.after.guard.id, 'modguard1')
    await action('Save')
    const saved = applyWrite(model, writes[1])
    assert.equal(saved.gear[socket(gun, 'guard')], 1)
    assert.equal(next.credits - saved.credits, gearOffer(next, 'modguard1').cost)
    assert.equal(model.editor.slot, null)
    assert.equal(model.report.changed, false)
    assert.equal(page(), undefined)
    ui.back()
    assert.equal(page(), 'bench')
  })
}

for (const draft of [false, true]) {
  test((draft ? '配装指定仓库枪' : '仓库枪') + ' 只安装指定编号，取走前排散件后仍定位原枪，卸下原件归仓', async () => {
    const { profile, model, parent, a, b, ui, action, writes } = session(true)
    if (draft) {
      selectCopy(profile, model.draft, 'weapon', 1, model.index)
      model.editor = workshopTarget(profile, 'draft', model.draft)
    }
    ui.openSlot('guard')
    await action('Install')
    ui.openSlot('optic')
    await action('Copy', { uid: b })
    await action('Commit')
    assert.equal(writes[0][1].parent, parent)
    assert.deepEqual(writes[0][1].changes, { optic: b })
    const next = applyWrite(model, writes[0])
    assert.equal(next.credits, profile.credits)
    assert.deepEqual(next.gearUids, profile.gearUids)
    assert.ok(next.layout.stash.some((at) => at.uid === a))
    const gun = next.layout.stash.find((at) => at.uid === parent)
    assert.equal(gun.attached.optic.uid, b)
    assert.equal(gun.attached.guard, undefined)
    assert.equal(slotOffers(model).reason, '已安装')
    ui.back()
    assert.ok(model.report.after.guard)
    ui.openSlot('mag')
    await action('Copy', { uid: '' })
    await action('Commit')
    const removed = applyWrite(model, writes[1])
    assert.ok(removed.layout.stash.some((at) => at.uid === gun.attached.mag.uid))
    assert.equal(model.report.after.mag, undefined)
    assert.equal(model.report.after.optic.uid, b)
  })
}

test('未持有枪型单件购买只入库，不买枪，返回时保留原型号及实物，不能重复扣费', async () => {
  const { model, profile, ui, action, writes, page } = session()
  model.editor = workshopTarget(profile, 'modweapon2', model.draft)
  model.editor.returnView = 'bench'
  ui.openSlot('optic')
  await action('Copy', { uid: 'buy:modoptic2' })
  const { cost } = gearOffer(profile, 'modoptic2')
  const html = workshopView(model).identity
  assert.match(html, /购买入库/)
  assert.doesNotMatch(html, /核对改装|确认支付/)
  await action('Commit')
  assert.deepEqual(writes, [['workshop', { loose: 'modoptic2', cost, revision: 2, orders: [] }]])
  const next = applyWrite(model, writes[0])
  assert.equal(next.credits, profile.credits - cost)
  assert.deepEqual(next.gearUids, profile.gearUids)
  assert.deepEqual(next.stash, [...profile.stash, 'modoptic2'])
  assert.equal(model.report.id, 'modweapon2')
  assert.equal(slotOffers(model).active.uid, next.layout.stash.at(-1).uid)
  assert.equal(slotOffers(model).reason, '已入库')
  await action('Commit')
  assert.equal(writes.length, 1)
  ui.back()
  assert.equal(model.report.cost, 0)
  assert.equal(model.report.after.optic.uid, next.layout.stash.at(-1).uid)
  assert.equal(model.report.changed, false)
  ui.back()
  assert.equal(page(), 'bench')
})

test('单件余额不足或出战锁定时，点击不会下单，仍可免费试装', async () => {
  const { model, profile, ui, action, writes } = session()
  model.editor = workshopTarget(profile, 'current', model.draft)
  profile.credits = 0
  ui.openSlot('guard')
  assert.equal(slotOffers(model).reason, '余额不足')
  await action('Commit')
  profile.credits = 50000
  model.queued = model.locked = true
  await action('Commit')
  await action('Install')
  assert.ok(model.report.after.guard)
  assert.deepEqual(writes, [])
})
