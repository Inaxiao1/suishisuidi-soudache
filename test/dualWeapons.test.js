import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { choices, tryChoice, metrics } from '../src/fitting/data.js'
import { checkout } from '../src/fitting/receipt.js'
import {
  appearanceOf,
  outfit,
  applyKit,
  kitQuote,
  decodeKit,
  encodeKit,
  selectCopy,
  resolveCopies,
  equipLoot,
  embark,
  finishKit,
} from '../src/kit.js'
import { gearId, asWeapon, validGear, kitValue, partName, primaryOrder } from '../src/kitCatalog.js'
import { deposit, worth } from '../src/cargo.js'
import { packedGear, ensureCopies } from '../src/equipmentCopies.js'
import { planEntries, writeTemplate } from '../src/planLibrary.js'
import { benchRows, benchSelection } from '../src/online/benchCatalog.js'
import { workshopTarget, readEditor, setChoice, editorGear, clearAssembly } from '../src/online/editor.js'
import { inventoryChange } from '../server/inventoryChanges.js'
import { fallenPack } from '../server/inventory.js'
import { newPlayer } from '../src/simulation/player.js'
import { gameStats } from '../src/simulation/gameStats.js'
import { opticalPower } from '../src/opticView.js'
import { imageFor } from '../src/fitting/art.js'
import { kitArt } from '../src/kitArt.js'

const fresh = () => ({ ...loadProfile().profile, credits: 500000 })
function commit(q, plan) {
  const report = kitQuote(q, plan)
  assert.ok(report.ready, report.reason)
  assert.ok(applyKit(q, plan, report))
}
function pair() {
  const q = fresh()
  const plan = outfit(q)
  selectCopy(q, plan, 'secondary', 1)
  Object.assign(plan.gear, { optic: 1, mag: 1, 'secondary.optic': 3, 'secondary.mag': 2 })
  commit(q, plan)
  return q
}

test('配装和仓库首次绘制即使用同一张装备缩略图，不再创建等待替换的画布', () => {
  const icons = new Set()
  for (const [slot, max] of Object.entries({ pack: 3, rig: 3, vest: 6, helmet: 6, safe: 1 })) {
    for (let tier = 1; tier <= max; tier++) {
      const html = imageFor(slot, tier)
      assert.doesNotMatch(html, /canvas/)
      assert.ok(html.includes(kitArt(slot, tier)))
      const data = /data:image\/webp;base64,([^"]+)/.exec(html)[1]
      assert.ok(data.length > 1000)
      icons.add(data)
    }
  }
  assert.equal(icons.size, 19)
})

test('副武器与主武器共用完整目录，旧背挂不会获得枪或恢复显示，手枪单独选择', () => {
  const q = fresh()
  q.showSpecial = true
  q.collection.special = 25
  const old = loadProfile(q).profile
  assert.equal(appearanceOf(old).special, null)
  assert.ok(!old.gear.secondary)
  const plan = outfit(old)
  const ids = (slot) => choices(old, plan, slot).map((r) => r.id)
  assert.deepEqual(ids('weapon'), ids('secondary'))
  assert.equal(ids('secondary').length, primaryOrder.length)
  assert.equal(ids('sidearm').length, 8)
  assert.equal(imageFor('secondary', 5), imageFor('weapon', 5))
  assert.deepEqual(choices(old, plan, 'special'), [])
  for (const t of primaryOrder) {
    assert.equal(gearId('weapon', t), gearId('secondary', t))
    assert.equal(partName('weapon', t), partName('secondary', t))
    const draft = tryChoice(
      old,
      plan,
      'secondary',
      choices(old, plan, 'secondary').find((r) => r.t === t),
    )
    assert.equal(draft.gear.weapon, old.gear.weapon)
    assert.equal(draft.gear.secondary, t)
    assert.deepEqual(gameStats(draft.gear, false, 3), gameStats({ weapon: t }))
  }
})

test('双枪方案码与自定义方案保留两套配件，兼容单枪方案，禁止孤立配件与重复编号', () => {
  const q = pair()
  const plan = outfit(q)
  const code = encodeKit(plan)
  assert.match(code, /^DL4-/)
  assert.deepEqual(decodeKit(code), plan)
  assert.equal(decodeKit(code + '0'), null)
  assert.equal(decodeKit(code.replace('DL4-01-', 'DL4-99-')), null)
  assert.ok(!validGear({ ...plan.gear, secondary: 0 }))
  assert.ok(!validGear({ ...plan.gear, 'secondary.mag': 9 }))
  assert.ok(writeTemplate(q, { index: 0, weapon: 0, code }))
  assert.deepEqual(planEntries(q)[0].gear, plan.gear)
  assert.ok(!decodeKit('DL2-01-00000000').gear.secondary)
  assert.deepEqual(loadProfile(q).profile.gearUids, q.gearUids)
  assert.notEqual(q.gearUids.weapon, q.gearUids.secondary)
  assert.ok(deposit(q, gearId('weapon', 1)))
  const uid = q.layout.stash.at(-1).uid
  assert.equal(resolveCopies(q, plan, { weapon: uid, secondary: uid }), false)
  const duplicate = structuredClone(q)
  duplicate.gearUids.secondary = q.gearUids.weapon
  assert.throws(() => ensureCopies(duplicate))
})

test('同型号副武器按实物编号改装、整件卸回、重穿和出售，主武器不变', () => {
  const q = pair()
  const main = packedGear(q, 'weapon'),
    second = packedGear(q, 'secondary')
  const { uid } = second
  assert.equal(benchRows(q).filter((r) => r.worn && r.k === 'weapon').length, 2)
  const chosen = benchSelection(q, { target: uid, group: 0 })
  assert.equal(chosen.profile.gear.optic, 3)
  const editor = workshopTarget(q, uid)
  const model = { editor, data: { profile: q } }
  editor.slot = 'optic'
  assert.ok(setChoice(model, 'buy:' + gearId('optic', 2)))
  model.report = readEditor(model)
  assert.equal(editorGear(model, model.report).optic, 2)
  assert.equal(editor.plan.gear.optic, 1)
  assert.equal(model.report.cost, kitQuote(q, editor.plan).cost)
  commit(q, editor.plan)
  const edited = packedGear(q, 'secondary')
  assert.equal(edited.uid, uid)
  assert.equal(edited.attached.mag.uid, second.attached.mag.uid)
  assert.ok(q.layout.stash.some((row) => row.uid === second.attached.optic.uid))
  clearAssembly(model)
  assert.equal(editor.plan.gear['secondary.mag'], 0)
  assert.equal(editor.plan.gear.mag, 1)
  const change = (kind, extra) => inventoryChange(q, { kind, slot: 'secondary', uid, ...extra })
  assert.equal(change('stow'), '')
  assert.equal(q.layout.stash.find((row) => row.uid === uid).attached.optic.uid, edited.attached.optic.uid)
  assert.equal(change('equip'), '')
  assert.deepEqual(packedGear(q, 'secondary'), edited)
  const total = worth([edited.id], [edited]),
    before = q.credits
  assert.equal(change('sellWorn', { total }), '')
  assert.equal(q.credits, before + total)
  assert.ok(!q.gear.secondary)
  assert.deepEqual(packedGear(q, 'weapon'), main)
  ensureCopies(q)
})

test('双枪重复采购只收一次同一玩家挂单，撤销副武器同时撤销该枪配件', () => {
  const q = fresh()
  const id = gearId('optic', 1)
  q.marketOffers = {
    [id]: {
      new: [
        { price: 1, order: 'A', life: 100 },
        { price: 2, order: 'B', life: 100 },
      ],
    },
  }
  const draft = outfit(q)
  selectCopy(q, draft, 'secondary', 5)
  draft.gear.optic = draft.gear['secondary.optic'] = 1
  const ctx = { q, draft, ...metrics(q, draft), ui: { omitted: new Set(['secondary']) } }
  assert.deepEqual(
    ctx.report.lines.filter((r) => r.marketOrder).map((r) => r.marketOrder),
    ['A', 'B'],
  )
  const checked = checkout(ctx)
  assert.equal(checked.report.cost, 1)
  assert.equal(checked.draft.gear.optic, 1)
  assert.equal(checked.draft.gear['secondary.optic'], 0)
  assert.equal(q.marketOffers[id].new.length, 2)
})

test('背包、击败掉落与撤离均按两件独立实物结算，配件不重复掉落', () => {
  const q = pair()
  const p = newPlayer(q)
  const ids = { ...q.gearUids }
  const box = fallenPack(p, [])
  assert.deepEqual(box.contents, [gearId('weapon', 1), gearId('weapon', 1)])
  assert.deepEqual(
    box.layout.contents.map((r) => r.attached.optic.uid),
    [ids.optic, ids['secondary.optic']],
  )
  embark(q, p)
  assert.deepEqual(q.gearUids, {})
  assert.equal(finishKit(q, p, true).value, kitValue(p.gear))
  assert.deepEqual(q.gearUids, ids)
  const only = outfit(q)
  selectCopy(q, only, 'weapon', 0)
  commit(q, only)
  const active = newPlayer(q)
  assert.equal(active.slot, 3)
  assert.equal(opticalPower(active), 3)
  assert.deepEqual(gameStats(active.gear, false, 3), gameStats(asWeapon(active.gear, 'secondary')))
  active.bag = [gearId('optic', 1)]
  active.layout.bag = [{ x: 0, y: 0, rot: false, zone: 'pocket', uid: 'a'.repeat(32) }]
  assert.equal(equipLoot(active, 0), '')
  assert.equal(active.gearUids['secondary.optic'], 'a'.repeat(32))
  assert.equal(active.layout.bag[0].uid, ids['secondary.optic'])
})

test('局内可指定装到空副武器，给未持有的枪换配件不会改动手里的枪', () => {
  const q = fresh()
  const p = newPlayer(q)
  const main = packedGear(p, 'weapon', true)
  const mag = p.ammo
  p.bag = [gearId('weapon', 5), gearId('optic', 1)]
  p.layout.bag = [
    { x: 0, y: 0, rot: false, zone: 'pack', uid: 'b'.repeat(32) },
    { x: 0, y: 0, rot: false, zone: 'pocket', uid: 'd'.repeat(32) },
  ]
  assert.notEqual(equipLoot(p, 0, 'special'), '')
  assert.notEqual(equipLoot(p, 1, 'secondary'), '')
  assert.equal(equipLoot(p, 0, 'secondary'), '')
  assert.equal(equipLoot(p, 0, 'secondary'), '')
  assert.equal(p.ammo, mag)
  assert.equal(p.secondaryAmmo, 0)
  assert.equal(p.gear.secondary, 5)
  assert.equal(p.gear['secondary.optic'], 1)
  assert.deepEqual(packedGear(p, 'weapon', true), main)
  assert.deepEqual(p.bag, [])
  const result = finishKit(q, p, true)
  assert.deepEqual(result.found, [gearId('weapon', 5), gearId('optic', 1)])
  ensureCopies(q)
})
