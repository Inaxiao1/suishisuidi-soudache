import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { beginRun, finishRun } from '../src/application/expedition.js'
import { applyKit, kitQuote, outfit } from '../src/kit.js'
import { ensureCopies } from '../src/equipmentCopies.js'
import { insert, packs } from '../src/cargo.js'
import { newPlayer } from '../src/simulation/player.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { fallenPack, interact } from '../server/inventory.js'
import { checkpointInteraction } from '../server/checkpoints.js'
import { advanceActions, initActions, resolveContact, resolveLanding } from '../server/contest.js'
import { armorBonus } from '../src/kitCatalog.js'
const spawn = { x: 0, z: 34.7, y: 0, yaw: 0 }
function player(gear = {}, supplies = []) {
  const { profile } = loadProfile()
  profile.credits = 1e6
  const plan = outfit(profile)
  Object.assign(plan.gear, gear)
  if (Object.keys(gear).length) assert.ok(applyKit(profile, plan, kitQuote(profile, plan)))
  profile.prepared = supplies
  const p = newPlayer(profile, spawn)
  initActions(p)
  beginRun(profile, p)
  return { profile, p, inventory: 0 }
}
function loot() {
  const { p } = player({ weapon: 2, mag: 1, optic: 1, muzzle: 1, helmet: 1 })
  const box = fallenPack(p, [])
  return Object.assign(box, { opened: true, revealed: box.contents.length, id: 'drop' })
}
const equip = { from: 'contents', index: 0, part: 'mag', target: 'weapon', box: 'drop', revision: 0 }
const put = { to: 'pack', x: 0, y: 0, rot: false }
function run(seat, fields, persist = () => true) {
  const { type = 'gear', ...rest } = fields
  const msg = command('map', 1, type, { inventory: seat.inventory, ...rest })
  assert.ok(isCommand(msg), JSON.stringify(msg))
  const boxes = new Map()
  return checkpointInteraction(seat, msg, boxes, persist, () => interact(seat, msg, boxes, [], 1))
}
test('多人同时拆件只交给第一位，落盘失败后原枪和旧件完全回滚，撤离保留实物编号', () => {
  const a = player({ mag: 2 }),
    b = player()
  const box = (a.focus = b.focus = loot())
  const before = structuredClone(box),
    old = a.p.gearUids.mag
  const { uid, attached } = box.layout.contents[0],
    child = attached.mag.uid
  assert.equal(
    run(a, equip, () => false),
    'storage',
  )
  assert.deepEqual(box, before)
  assert.equal(a.p.gearUids.mag, old)
  assert.equal(a.inventory, 0)
  assert.equal(run(a, equip), 'ok')
  assert.equal(a.p.gearUids.mag, child)
  assert.equal(a.p.bag.length, 0)
  assert.equal(box.layout.contents[0].attached.mag.uid, old)
  assert.equal(run(b, equip), 'stale')
  assert.equal(run(b, { ...equip, part: 'stock', revision: 1 }), 'denied')
  assert.equal(b.p.gear.mag, 0)
  assert.equal(run(a, { from: 'contents', index: 0, box: 'drop', revision: 1, target: 'secondary' }), 'ok')
  assert.equal(a.p.gearUids.secondary, uid)
  assert.equal(a.p.gear['secondary.mag'], 2)
  assert.equal(a.p.gearUids['secondary.mag'], old)
  assert.equal(a.p.gearUids['secondary.optic'], before.layout.contents[0].attached.optic.uid)
  assert.ok(finishRun(a.profile, a.p, true))
  assert.equal(a.profile.gearUids.mag, child)
  assert.equal(a.profile.gearUids.secondary, uid)
  ensureCopies(a.profile)
})
test('隐藏、距离、旧版本、锁定、满包均不能吞掉配件', () => {
  const a = player({ mag: 2 })
  const box = (a.focus = loot())
  box.revealed = 0
  assert.equal(run(a, equip), 'hidden')
  box.revealed = 2
  assert.equal(run(a, { ...equip, inventory: 1 }), 'stale')
  a.p.x = 100
  assert.equal(run(a, equip), 'out-of-range')
  a.p.x = 0
  box.layout.contents[0].locked = true
  assert.equal(run(a, equip), 'denied')
  box.layout.contents[0].locked = false
  for (const d of packs(a.p)) while (insert(d, 'aid')) {}
  const old = a.p.gearUids.mag
  const items = [...a.p.bag]
  assert.equal(run(a, equip), 'ok')
  assert.equal(a.p.gear.mag, 1)
  assert.equal(box.layout.contents[0].attached.mag.uid, old)
  assert.deepEqual(a.p.bag, items)
  assert.equal(run(a, { ...equip, part: 'optic', revision: 1 }), 'ok')
  assert.equal(a.p.gear.optic, 1)
})
test('卸下正在手持的枪，配件随枪，切到可用武器，包内拆件再装备不重复弹药', () => {
  const a = player({ mag: 1, muzzle: 1 })
  const { weapon, mag, muzzle } = a.p.gearUids
  const rounds = a.p.reserve + a.p.ammo
  assert.equal(run(a, { from: 'equipped', slot: 'weapon', ...put }), 'ok')
  assert.equal(a.p.slot, 1)
  assert.equal(a.p.gear.weapon, 0)
  assert.equal(a.p.layout.bag[0].attached.muzzle.uid, muzzle)
  assert.equal(run(a, { from: 'bag', index: 0, part: 'mag', ...put, to: 'pocket' }), 'ok')
  assert.equal(a.p.layout.bag[1].uid, mag)
  assert.equal(run(a, { from: 'bag', index: 0, target: 'weapon' }), 'ok')
  assert.equal(a.p.gearUids.weapon, weapon)
  assert.equal(a.p.gearUids.muzzle, muzzle)
  assert.equal(a.p.gear.mag, 0)
  assert.equal(a.p.reserve + a.p.ammo, rounds)
})
test('3 米内无伤，6 米损失 36，致命坠落清除输入，落地只结算一次', () => {
  for (const [height, hp] of [
    [3, 100],
    [6, 64],
    [13, 0],
  ]) {
    const { p } = player({ helmet: 1 })
    const armor = p.armor
    p.ground = false
    resolveLanding(p, 1, height)
    p.ground = true
    resolveLanding(p, 2, 0.01)
    resolveLanding(p, 3, 0)
    assert.equal(p.hp, hp)
    assert.equal(p.armor, armor)
    assert.equal(p.fallLoss ?? 0, 100 - hp)
  }
})
test('满血不消耗，治疗在计时结束后结算一次，医疗箱保留余量', () => {
  for (const [item, left] of [
    ['kit', 2],
    ['aid', 0],
  ]) {
    const s = player({}, [item])
    const use = { type: 'use', key: 'bag', index: 0 }
    s.p.meds = 0
    assert.equal(run(s, use), 'denied')
    s.p.hp = 32
    assert.equal(
      run(s, use, () => false),
      'storage',
    )
    assert.equal(s.p.heal, 0)
    assert.equal(s.p.meds, 0)
    assert.equal(run(s, use), 'ok')
    assert.equal(s.p.bag.length, 0)
    for (let i = 0; i < Math.ceil(TICK_HZ * 2.25) - 1; i++) advanceActions(s.p)
    assert.equal(s.p.hp, 32)
    advanceActions(s.p)
    assert.equal(s.p.hp, 87)
    assert.equal(s.p.meds, left)
  }
})

test('受击后换枪不会二次扣甲，换上完整同级头盔只恢复该件的实际防护差', () => {
  const a = player({ helmet: 1, vest: 1 })
  const { p } = a
  const box = a.focus = loot()
  const max = p.maxArmor
  resolveContact({ from: { x: 1, z: 0, hits: 0 }, to: p, points: 21, armorPoints: 16 }, 8)
  const before = armorBonus(p.gear, p.condition)
  assert.ok(before < max && p.condition.helmet < 100)
  const damaged = p.armor
  const gun = { from: 'contents', index: 0, box: box.id, revision: 0, target: 'weapon' }
  assert.equal(run(a, gun), 'ok')
  assert.equal(p.armor, damaged)
  assert.equal(p.maxArmor, max)
  const index = box.contents.indexOf('modhelmet1')
  assert.equal(run(a, { ...gun, index, target: 'helmet', revision: 1 }), 'ok')
  assert.equal(p.condition.helmet, 100)
  assert.ok(p.armor > damaged && p.armor < max)
  assert.equal(p.armor, damaged + armorBonus(p.gear, p.condition) - before)
})

test('满包直接交换搜刮物、枪和护甲，物品编号、耐久和已装配件跟随实物', () => {
  const a = player({ helmet: 2, mag: 2 }, ['aid'])
  const box = a.focus = loot()
  for (const d of packs(a.p)) while (insert(d, 'aid')) {}
  const before = structuredClone(a.p.gearUids)
  const found = structuredClone(box.layout.contents[0])
  const gun = { from: 'contents', index: 0, box: box.id, revision: 0, target: 'weapon' }
  assert.equal(run(a, gun), 'ok')
  assert.equal(a.p.gearUids.weapon, found.uid)
  assert.equal(a.p.gearUids.mag, found.attached.mag.uid)
  assert.equal(box.layout.contents[0].uid, before.weapon)
  assert.equal(box.layout.contents[0].attached.mag.uid, before.mag)
  const helmet = box.layout.contents.findIndex(it => it.uid && !it.attached)
  box.layout.contents[helmet].condition = 47
  assert.equal(run(a, { ...gun, index: helmet, target: 'helmet', revision: 1 }), 'ok')
  assert.equal(a.p.condition.helmet, 47)
  assert.equal(box.layout.contents[helmet].uid, before.helmet)
  assert.equal(a.p.bag.every(id => id === 'aid'), true)
  const src = { key: 'bag', index: 0 }, dst = { key: 'contents', index: 0 }
  const swap = { type: 'swap', src, dst, box: box.id, revision: 2 }
  const full = structuredClone(box)
  assert.equal(run(a, swap), 'full')
  assert.deepEqual(box, full)
  assert.equal(a.p.bag[0], 'aid')
  box.contents[0] = 'ammo'
  box.layout.contents[0] = { x: 0, y: 0, rot: false }
  assert.equal(run(a, swap, () => false), 'storage')
  assert.equal(a.p.bag[0], 'aid')
  assert.equal(box.contents[0], 'ammo')
  assert.equal(run(a, swap), 'ok')
  assert.equal(a.p.bag[0], 'ammo')
  assert.equal(box.contents[0], 'aid')
  assert.equal(run(a, swap), 'stale')
})

test('在主副武器之间直接互换，保留两支枪的弹匣、装填数和备弹', () => {
  const a = player({ mag: 2 })
  const box = a.focus = loot()
  const first = a.p.gearUids.weapon, second = box.layout.contents[0].uid
  assert.equal(run(a, { from: 'contents', box: box.id, revision: 0, index: 0, target: 'secondary' }), 'ok')
  a.p.ammo = 7
  a.p.secondaryAmmo = 13
  const reserve = a.p.reserve
  assert.equal(run(a, { from: 'equipped', slot: 'weapon', target: 'secondary' }), 'ok')
  assert.deepEqual([a.p.gearUids.weapon, a.p.gearUids.secondary], [second, first])
  assert.deepEqual([a.p.gear.mag, a.p.gear['secondary.mag']], [1, 2])
  // The scavenged AK has no reserve. The M4 rounds remain available on the secondary.
  assert.deepEqual([a.p.ammo, a.p.secondaryAmmo, a.p.reserve], [13, 7, 0])
  assert.equal(a.p.rounds[a.p.magAmmo.secondary], reserve)
  assert.equal(a.p.bag.length, 0)
})

test('双击收取配件不带走枪，拒绝直接丢弃他人的东西和伪造物品', () => {
  const a = player()
  const box = a.focus = loot()
  const { uid, attached } = box.layout.contents[0]
  const src = { key: 'contents', index: 0, part: 'optic' }
  const args = { type: 'swap', src, dst: { key: 'collect' }, box: box.id, revision: 0 }
  assert.equal(run(a, { ...args, dst: { key: 'ground' } }), 'denied')
  assert.equal(run(a, args), 'ok')
  assert.equal(box.layout.contents[0].uid, uid)
  assert.equal(box.layout.contents[0].attached.optic, undefined)
  assert.equal(a.p.layout.bag[0].uid, attached.optic.uid)
  const base = { inventory: 1, src: { key: 'bag', index: 0 }, dst: { key: 'ground' } }
  for (const extra of [{ src: { ...src, id: 'aid' } }, { dst: { key: 'ground', x: 5 } },
    { src: { key: 'ground' } }, { src: { key: 'bag', index: -1 } }, { src: { key: 'contents', index: 0 } },
    { src: { ...base.src, uid } }])
    assert.equal(isCommand(command('map', 1, 'swap', { ...base, ...extra })), false)
})

test('线上房间地面物资保存成功才可见，附近合并，队友可拾取，最后一件取走即移除', () => {
  let save = false
  const room = createRoom({ world: spillwayWorld(), id: 'map', seed: 12,
    persistAll: () => true, persist: () => save })
  const { profile: first } = loadProfile()
  first.prepared = ['aid', 'ammo']
  const a = room.admit('A', first, 0, spawn)
  const b = room.admit('B', loadProfile().profile, 1, { ...spawn, z: 32.7 })
  room.step()
  function act(peer, type, fields, code = 'ok') {
    const seq = peer.read().ack + 1
    assert.equal(peer.send(command('map', seq, type, fields)), 'queued')
    room.step()
    assert.deepEqual(peer.read().receipts.at(-1), { seq, code })
  }
  const piles = () => b.read().containers.filter(it => it.dynamic && it.name === '地面物资')
  const drop = { inventory: 0, src: { key: 'bag', index: 0 }, dst: { key: 'ground' } }
  act(a, 'swap', drop, 'storage')
  assert.deepEqual(a.read().self.bag, ['aid', 'ammo'])
  assert.equal(piles().length, 0)
  save = true
  act(a, 'swap', drop)
  assert.equal(piles().length, 1)
  assert.equal(piles()[0].loose, true)
  const box = piles()[0].id
  assert.equal(a.read().search.id, box)
  act(b, 'open', { box })
  const revision = b.read().search.revision
  save = false
  act(a, 'swap', { ...drop, inventory: 1 }, 'storage')
  assert.equal(b.read().search.revision, revision)
  assert.deepEqual(b.read().search.items, ['aid'])
  save = true
  act(a, 'swap', { ...drop, inventory: 1 })
  assert.equal(piles().length, 1)
  assert.deepEqual(b.read().search.items, ['aid', 'ammo'])
  assert.equal(a.read().self.searches + b.read().self.searches, 0)
  act(b, 'take', { box, index: 0, revision }, 'stale')
  act(b, 'take', { box, index: 0, revision: revision + 1 })
  act(a, 'take', { box, index: 0, revision: revision + 1 }, 'stale')
  assert.deepEqual(b.read().self.bag, ['aid'])
  act(a, 'take', { box, index: 0, revision: revision + 2 })
  assert.deepEqual(a.read().self.bag, ['ammo'])
  assert.equal(piles().length, 0)
  assert.equal(a.read().search, null)
  assert.equal(b.read().search, null)
})

test('来源枪不支持换下的枪管时，旧枪管作为散件留在来源容器', () => {
  const a = player({ barrel: 3 })
  const other = player({ weapon: 2, barrel: 1 })
  const box = a.focus = fallenPack(other.p, [])
  Object.assign(box, { id: 'drop', revealed: 1, opened: true })
  const old = a.p.gearUids.barrel
  const next = box.layout.contents[0].attached.barrel.uid
  for (const grid of packs(a.p)) while (insert(grid, 'aid')) {}
  assert.equal(run(a, { ...equip, part: 'barrel' }), 'ok')
  assert.equal(a.p.gearUids.barrel, next)
  assert.equal(box.layout.contents[0].attached, undefined)
  assert.equal(box.layout.contents[1].uid, old)
  assert.equal(box.revealed, 2)
  assert.ok(Number.isInteger(box.layout.contents[1].y))
})

test('背包和安全箱按实物格互换，锁定和容量不足不改变原位置', () => {
  const a = player({}, ['aid', 'ammo'])
  assert.equal(run(a, { type: 'secure', index: 1 }), 'ok')
  const src = { key: 'bag', index: 0 }, dst = { key: 'secured', index: 0 }
  a.p.layout.secured[0].locked = true
  const before = structuredClone(a.p.layout)
  assert.equal(run(a, { type: 'swap', src, dst }), 'denied')
  assert.deepEqual(a.p.layout, before)
  a.p.layout.secured[0].locked = false
  assert.equal(run(a, { type: 'swap', src, dst }), 'ok')
  assert.deepEqual(a.p.bag, ['ammo'])
  assert.deepEqual(a.p.secured, ['aid'])
  assert.deepEqual(a.profile.pending.secured, ['aid'])
  const box = a.focus = loot()
  const old = structuredClone(box)
  const give = { type: 'swap', src: { key: 'contents', index: 0 }, dst, box: box.id, revision: 0 }
  assert.equal(run(a, give), 'full')
  assert.deepEqual(box, old)
  assert.deepEqual(a.profile.pending.secured, ['aid'])
})
