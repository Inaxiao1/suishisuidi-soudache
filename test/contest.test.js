import { initAmmo, refreshAmmo } from '../src/simulation/ammo.js'
import { dispatch, escortLoops } from '../src/dispatch.js'
import { patrols } from '../src/content/maps/patrols.js'
import { floorAt, nearRect } from '../src/simulation/geometry.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { cycleKey, resizeMagazine, loadWeapons, advanceSwitch, startSwitch } from '../src/simulation/weaponSlots.js'
import { gameStats, canRepeat } from '../src/simulation/gameStats.js'
import { gearId } from '../src/kitCatalog.js'
import { encodeFrame, decodeFrame } from '../src/simulation/replication.js'

const world = spillwayWorld()
const fresh = () => loadProfile().profile
const create = (options = {}) => createRoom({ world, id: 'arena', seed: 12, ...options })
const send = (p, seq, action, args) => p.send(command('arena', seq, action, args))
const move = { dx: 0, dz: 1, yaw: 0, run: true, crouch: false }
const look = { yaw: 0, pitch: -0.25 }
const a = { x: 0, z: 34.7, yaw: 0 }
const b = { x: 0, z: 32.7, yaw: Math.PI }
function advance(room, frames = 1) {
  for (let i = 0; i < frames; i++) room.step()
}
function perform(room, actor, seq, name, args, code = 'ok') {
  assert.equal(send(actor, seq, name, args), 'queued')
  advance(room)
  assert.deepEqual(actor.read().receipts.at(-1), { seq, code })
}

test('扩展移动与动作协议兼容俯视客户端，拒绝额外参数和无效出生位置', () => {
  const valid = (type, args) => isCommand(command('arena', 1, type, args))
  assert.ok(valid('move', move))
  assert.ok(valid('move', { ...move, aim: true, pitch: 0.28 }))
  assert.ok(!valid('move', { ...move, aim: 1 }))
  assert.ok(!valid('move', { ...move, pitch: Infinity }))
  assert.ok(!valid('move', { ...move, aim: true, pitch: 0.28, radius: 1 }))
  assert.ok(valid('fire', look))
  assert.ok(!valid('fire', { ...look, target: 'B' }))
  assert.ok(!valid('fire', { ...look, damage: 1 }))
  assert.ok(!valid('fire', { ...look, pitch: Math.PI }))
  assert.ok(valid('switch', { slot: 2 }))
  assert.ok(valid('switch', { slot: 3 }))
  assert.ok(valid('equip', { index: 0, inventory: 1, gun: 'secondary' }))
  assert.ok(!valid('equip', { index: 0, inventory: 1, gun: 'special' }))
  assert.ok(!valid('switch', { slot: 4 }))
  assert.ok(!valid('use', { index: 0, inventory: 1, key: 'stash' }))
  const room = create(),
    profile = fresh()
  for (const spawn of [
    { x: 1e5, z: 0 },
    { ...a, x: NaN },
    { ...a, pitch: Math.PI },
  ]) {
    assert.throws(() => room.admit('A', profile, 0, spawn), /spawn/)
    assert.equal(profile.pending, undefined)
  }
  const actor = room.admit('A', profile, 0, a)
  const observer = room.admit('B', fresh(), 0, b)
  assert.equal(observer.read().players[0].z, a.z)
  perform(room, actor, 1, 'move', { ...move, aim: true, pitch: 0.35 })
  assert.ok(actor.read().self.aim > 0)
  assert.equal(observer.read().players[0].pitch, 0.35)
  assert.equal(actor.read().self.sprint, 0)
  perform(room, actor, 2, 'slide', {}, 'denied')
  perform(room, actor, 3, 'move', move)
  advance(room, 8)
  perform(room, actor, 4, 'slide')
  const state = actor.read()
  assert.ok(state.self.slide > 0)
  assert.deepEqual(state.self.slideDir, { x: 0, z: -1 })
  assert.ok(state.self.stamina < 84)
  perform(room, actor, 5, 'jump')
  assert.equal(actor.read().self.ground, false)
  assert.equal(actor.read().self.slide, 0)
  assert.equal(observer.read().players[0].ground, false)
  const packet = JSON.parse(JSON.stringify(encodeFrame(state, actor.read())))
  assert.deepEqual(decodeFrame(state, packet), actor.read())
})

test('移动、遮挡与同步半径由房间裁定，地下两层不会被虚拟地面误选', () => {
  const wall = { left: -1, right: 1, top: 33.4, bottom: 33.8, y: 0, h: 3, w: 2, d: 0.4, x: 0, z: 33.6 }
  for (const options of [
    { world: { ...world, solids: [wall] } },
    { radius: 1.5 },
    { world: { ...world, solids: Object.assign([], { terrain: { valley: false } }) } },
  ]) {
    const room = create(options)
    const y = options.world?.solids.terrain ? -6 : 0
    const first = room.admit('A', fresh(), 0, { ...a, y })
    const other = room.admit('B', fresh(), 0, { ...b, y })
    perform(room, first, 1, 'fire', y ? { ...look, yaw: Math.PI } : look)
    assert.equal(other.read().self.hp, 100)
    assert.equal(first.read().self.hits, 0)
    assert.equal(first.read().self.ammo, 29)
    assert.equal(first.read().self.action, 'fire')
    if (y) {
      advance(room, 5)
      perform(room, first, 2, 'fire', look)
      assert.equal(other.read().self.hp, 64)
    }
  }
})

test('相邻动作按服务端时步缓冲，断线不会继续执行未生效动作，恢复动作不重复消耗', () => {
  const room = create()
  let first = room.admit('A', fresh(), 0, a)
  const other = room.admit('B', fresh(), 0, b)
  perform(room, first, 1, 'fire', look)
  assert.equal(first.read().self.hitTick, 1)
  assert.equal(other.read().self.hurtTick, 1)
  assert.equal(other.read().self.hp, 64)
  perform(room, first, 2, 'fire', look)
  assert.equal(first.read().self.shotsFired, 1)
  perform(room, first, 3, 'fire', look, 'denied')
  first = room.connect('A')
  advance(room, 10)
  assert.equal(first.read().self.shotsFired, 1)
  perform(room, other, 1, 'heal')
  assert.equal(other.read().self.action, 'heal')
  perform(room, other, 2, 'heal', {}, 'denied')
  perform(room, first, 4, 'reload')
  assert.equal(first.read().self.action, 'reload')
  perform(room, first, 5, 'fire', look, 'denied')
  advance(room, 140)
  assert.equal(other.read().self.hp, 100)
  assert.equal(other.read().self.meds, 1)
  assert.equal(first.read().self.ammo, 30)
  assert.equal(first.read().self.reserve, 89)
  perform(room, first, 6, 'switch', { slot: 1 })
  advance(room, 21)
  assert.equal(first.read().self.slot, 1)
  assert.equal(other.read().players[0].slot, 1)
  perform(room, first, 7, 'fire', look)
  assert.equal(other.read().self.hp, 25)
  assert.equal(first.read().self.ammo, 30)
})

test('真实场景淘汰仅结算一次，保留保险格，掉落品跨人转移保留耐久、解除原所有者的带入标记', () => {
  const room = create(),
    profile = fresh()
  const wearable = gearId('vest', 2)
  profile.prepared = ['wire', wearable]
  profile.layout.prepared = [{ bound: true }, { condition: 62 }]
  profile.secured = ['gold']
  const first = room.admit('A', fresh(), 0, a)
  const other = room.admit('B', profile, 0, b)
  const before = [...profile.stash]
  const observer = room.admit('C', fresh(), 0, { ...a, x: 1 })
  for (let i = 1; i <= 3; i++) {
    perform(room, first, i, 'fire', look)
    advance(room, 3)
  }
  assert.equal(other.read().result.reason, 'eliminated')
  assert.equal(other.read().result.win, false)
  assert.equal(first.read().self.kills, 1)
  assert.equal(first.read().self.shotsFired, 3)
  assert.deepEqual(profile.stash, [...before, 'gold'])
  const again = room.connect('B')
  assert.equal(again.read().finished, true)
  assert.equal(profile.runs, 1)
  assert.deepEqual(
    first.read().players.map((p) => p.id),
    ['C'],
  )
  const drop = first.read().containers.find((c) => c.dynamic)
  assert.deepEqual(drop, {
    id: 'drop.1',
    x: b.x,
    z: b.z,
    base: 0,
    name: '干员背包',
    opened: false,
    dynamic: true,
    revision: 0,
    empty: false,
    shipment: false,
  })
  perform(room, first, 4, 'open', { box: drop.id })
  assert.equal(first.read().search.total, 3)
  assert.deepEqual(first.read().search.layout, [])
  advance(room, 200)
  assert.equal(observer.read().search, null)
  const search = first.read().search
  assert.equal(search.layout.length, 3)
  assert.ok(search.layout.every((pos) => Object.keys(pos).sort().join() === 'rot,x,y'))
  assert.deepEqual([...search.items].sort(), [gearId('weapon', 1), 'wire', wearable].sort())
  for (let n = 0; n < 3; n++) perform(room, first, n + 5, 'take', { box: drop.id, revision: n, index: 0 })
  const end = first.read()
  assert.equal(end.search, null)
  assert.ok(!end.containers.some((c) => c.dynamic))
  const pos = (id) => end.self.layout.bag[end.self.bag.indexOf(id)]
  assert.equal(pos(wearable).condition, 62)
  assert.equal(pos('wire').bound, true)
  assert.ok(end.self.layout.bag.every((at) => !at.brought && !at.locked))
  perform(room, first, 8, 'open', { box: drop.id }, 'out-of-range')
})

test('同帧交换先在同一场景判定，再统一结算，双方可同时离场', () => {
  const room = create()
  const A = fresh(),
    B = fresh()
  const first = room.admit('A', A, 0, a),
    other = room.admit('B', B, 0, b)
  for (let i = 1; i <= 3; i++) {
    send(first, i, 'fire', look)
    send(other, i, 'fire', { ...look, yaw: Math.PI })
    advance(room, 6)
  }
  for (const actor of [first, other]) {
    assert.equal(actor.read().result.reason, 'eliminated')
    assert.equal(actor.read().result.kills, 1)
    assert.equal(actor.read().result.hits, 3)
  }
  assert.equal(room.active, 0)
  assert.equal(A.runs, 1)
  assert.equal(B.runs, 1)
})

test('个人补给使用遵守版本、状态与锁定约束，护具吸收损耗后可恢复护甲', () => {
  const room = create(),
    profile = fresh()
  profile.prepared = ['ammo', 'plate', 'aid']
  profile.layout.prepared = [{}, {}, { locked: true }]
  profile.secured = ['kit']
  profile.gear.vest = 2
  const first = room.admit('A', fresh(), 0, a)
  const other = room.admit('B', profile, 0, b)
  const use = (seq, index, inventory, key = 'bag', code = 'ok') =>
    perform(room, other, seq, 'use', { index, inventory, key }, code)
  use(1, 0, 0)
  assert.equal(other.read().self.reserve, 120)
  use(2, 0, 0, 'bag', 'stale')
  use(3, 1, 1, 'bag', 'denied')
  use(4, 0, 1, 'bag', 'denied')
  perform(room, first, 1, 'fire', look)
  const hurt = other.read().self
  assert.ok(hurt.hp > 64 && hurt.hp < 100 && hurt.armor < hurt.maxArmor)
  assert.ok(hurt.condition.vest < 100)
  use(5, 0, 1)
  assert.equal(other.read().self.armor, hurt.maxArmor)
  use(6, 0, 2, 'secured')
  assert.equal(other.read().self.meds, 5)
  assert.deepEqual(profile.pending.secured, [])
})

test('巡逻员按房间开关创建，同步统一位置、动作和掉落，搜索和淘汰不能重复记账', () => {
  const lobby = create()
  const via = { x: -2, z: 4, yaw: 0 }
  assert.deepEqual(lobby.admit('only', fresh(), 0, via).read().players, [])
  const room = create({ patrols: true })
  const A = fresh(),
    B = fresh()
  assert.throws(() => room.admit('npc:0', fresh()), /invalid/)
  const first = room.admit('A', A, 0, via)
  const other = room.admit('B', B, 0, { ...via, x: -1 })
  const target = (actor) => actor.read().players.find((p) => p.id === 'npc:0')
  const original = target(first)
  assert.ok(original.bot)
  assert.deepEqual(original, target(other))
  assert.ok(!('target' in original) && !('hp' in original) && !('rng' in original))
  advance(room, 10)
  assert.notEqual(target(first).yaw, original.yaw)
  assert.deepEqual(target(first), target(other))
  for (let n = 1; n <= 3; n++) {
    perform(room, first, n, 'fire', look)
    advance(room, 4)
  }
  assert.equal(target(first), undefined)
  assert.equal(target(other), undefined)
  assert.equal(first.read().self.botKills, 1)
  assert.equal(first.read().self.kills, 1)
  assert.equal(other.read().self.kills, 0)
  const drops = (actor) => actor.read().containers.filter((c) => c.dynamic)
  const boxes = drops(first)
  assert.equal(boxes.length, 1)
  assert.equal(boxes[0].name, '巡逻背包')
  assert.deepEqual(boxes, drops(other))
  const box = boxes[0].id
  send(first, 4, 'open', { box })
  send(other, 1, 'open', { box })
  advance(room, 85)
  assert.deepEqual(first.read().search, other.read().search)
  assert.ok(first.read().search.items.length > 0)
  const claim = { box, index: 0, revision: 0 }
  send(first, 5, 'take', claim)
  send(other, 2, 'take', claim)
  advance(room)
  assert.deepEqual([first, other].map((p) => p.read().receipts.at(-1).code).sort(), ['ok', 'stale'])
  assert.equal(first.read().self.bag.length + other.read().self.bag.length, 1)
  send(first, 6, 'abandon')
  send(other, 3, 'abandon')
  advance(room)
  assert.equal(room.active, 0)
  assert.equal(first.read().result.botKills, 1)
  assert.equal(first.read().result.kills, 1)
  assert.equal(room.connect('A').read().result.kills, 1)
  assert.equal(A.kills, 1)
  assert.equal(B.kills, 0)
  assert.equal(A.runs, 1)
  assert.equal(B.runs, 1)
})

test('同种子巡逻与伤害可重现，独立房间无共享目标或进度，最后一人离场后不计活跃 AI', () => {
  const scenario = () => {
    const room = create({ patrols: true })
    const profile = fresh()
    // Stand ahead of the patrol. A stationary actor behind a guard no
    // longer generates a sound that would force it to turn around.
    const player = room.admit('A', profile, 0, { x: -2, z: 0, yaw: Math.PI })
    return { room, player, profile }
  }
  const x = scenario(),
    y = scenario()
  advance(x.room, 200)
  assert.equal(y.room.tick, 0)
  assert.equal(y.player.read().self.hp, 100)
  assert.ok(x.player.read().self.hp < 100)
  advance(y.room, 200)
  assert.deepEqual(x.player.read(), y.player.read())
  while (x.room.active && x.room.tick < 1800) advance(x.room)
  assert.equal(x.room.active, 0)
  assert.equal(x.player.read().result.reason, 'eliminated')
  assert.equal(x.profile.runs, 1)
  assert.equal(y.profile.runs, 0)
})

test('巡逻员与货运护送在可信地图路点落地，十二个班次没有重叠或穿入建筑', () => {
  const sites = new Set()
  for (let seed = 0; seed < 500 && sites.size < 12; seed++) {
    const manifest = dispatch(seed)
    if (sites.has(manifest.site)) continue
    sites.add(manifest.site)
    const room = create({ seed, patrols: true, radius: 2000 })
    const p = room.admit('auditor', fresh())
    const bots = p.read().players
    const routes = [...patrols, ...escortLoops(manifest)]
    assert.equal(bots.length, routes.length)
    assert.equal(new Set(bots.map((b) => [b.x, b.y, b.z].join(':'))).size, bots.length)
    for (const bot of bots) {
      const [x, z] = routes[Number(bot.id.split(':')[1])][0]
      assert.ok(bot.bot && world.inside(bot.x, bot.z))
      assert.ok(Math.hypot(bot.x - x, bot.z - z) < 8)
      assert.ok(Math.abs(floorAt(bot, world.solids) - bot.y) < 0.05)
      assert.ok(
        !world.solids
          .local(bot.x, bot.z)
          .some((b) => nearRect(bot.x, bot.z, 0.32, b) && b.y + b.h > bot.y + 0.05 && b.y < bot.y + 1.69),
      )
    }
  }
  assert.equal(sites.size, 12)
})

for (const [tier, size, damage] of [[1, 17, 24], [2, 8, 35], [3, 15, 27], [4, 7, 47]]) {
  test('空主武器以手枪出战，开火命中、换弹、断线与近战切换 · ' + tier, () => {
    const room = create()
    const profile = fresh()
    profile.gear.weapon = 0
    profile.gear.sidearm = tier
    let player = room.admit('A', profile, 0, a)
    const target = room.admit('B', fresh(), 0, b)
    const self = () => player.read().self
    assert.equal(self().slot, 2)
    assert.equal(self().ammo, size)
    assert.equal(self().magSize, size)
    perform(room, player, 1, 'switch', { slot: 0 }, 'denied')
    perform(room, player, 2, 'fire', look)
    assert.equal(self().ammo, size - 1)
    assert.equal(target.read().self.hp, 100 - damage)
    assert.equal(target.read().players[0].slot, 2)
    assert.equal(target.read().players[0].appearance.sidearm, tier)
    assert.ok(!('otherAmmo' in target.read().players[0]))
    perform(room, player, 3, 'switch', { slot: 1 })
    player = room.connect('A')
    assert.equal(self().switchTarget, 1)
    advance(room, 21)
    assert.equal(self().slot, 1)
    assert.equal(self().otherAmmo, size - 1)
    perform(room, player, 4, 'switch', { slot: 2 })
    advance(room, 21)
    assert.equal(self().ammo, size - 1)
    perform(room, player, 5, 'reload')
    advance(room, 140)
    assert.equal(self().ammo, size)
    assert.equal(self().reserve, 89)
    perform(room, player, 6, 'move', { ...move, dz: 0, run: false, aim: true })
    advance(room, 10)
    assert.equal(self().aim, 1)
  })
}

test('双持切换期间不重复装填，主武器配件和余弹不影响手枪，空栏不可切入', () => {
  const room = create()
  const profile = fresh()
  Object.assign(profile.gear, { sidearm: 1, mag: 1, muzzle: 1 })
  const player = room.admit('A', profile, 0, a)
  const other = room.admit('B', fresh(), 0, b)
  const self = () => player.read().self
  perform(room, other, 1, 'switch', { slot: 2 }, 'denied')
  perform(room, player, 1, 'fire', look)
  const rounds = self().ammo
  assert.equal(rounds, 34)
  perform(room, player, 2, 'reload')
  perform(room, player, 3, 'switch', { slot: 2 })
  perform(room, player, 4, 'reload', {}, 'denied')
  perform(room, player, 5, 'switch', { slot: 1 }, 'denied')
  advance(room, 21)
  assert.equal(self().magSize, 17)
  assert.equal(self().otherAmmo, rounds)
  perform(room, player, 6, 'fire', look)
  assert.equal(self().ammo, 16)
  perform(room, player, 7, 'switch', { slot: 0 })
  advance(room, 21)
  assert.equal(self().ammo, rounds)
  assert.equal(self().otherAmmo, 16)
  assert.equal(self().reserve, 90)
})

test('手枪独立于主武器配件，滚轮跳过空栏，换装只调整对应弹匣且不增弹', () => {
  const gear = { weapon: 1, sidearm: 1, mag: 1, device: 1, muzzle: 1 }
  const p = { ...loadWeapons(gear), gear, bag: [] }
  initAmmo(p, 0)
  assert.equal(cycleKey(p, -1), 'Digit3')
  assert.ok(startSwitch(p, 2))
  advanceSwitch(p, 0.4)
  assert.equal(canRepeat(p), false)
  assert.deepEqual(gameStats(gear, true, 2), gameStats({ sidearm: 1 }, false, 2))
  assert.equal(gameStats(gear, true, 2).hasModule, false)
  gear.mag = 0
  resizeMagazine(p, gear, false)
  refreshAmmo(p)
  assert.deepEqual([p.ammo, p.magSize, p.otherAmmo, p.reserve], [17, 17, 30, 90])
  assert.equal(p.rounds.ammo, 95)
  const previous = p.magAmmo.sidearm
  gear.sidearm = 2
  resizeMagazine(p, gear, true)
  refreshAmmo(p)
  assert.deepEqual([p.ammo, p.magSize, p.otherAmmo, p.reserve], [0, 8, 30, 0])
  assert.equal(p.rounds[previous], 107)
  gear.weapon = 0
  assert.equal(cycleKey(p, 1), 'Digit2')
  assert.equal(cycleKey(p, -1), 'Digit2')
  assert.equal(cycleKey({ slot: 1, gear: {} }, 1), undefined)
})

test('自定义房淘汰掉落仅留在训练局内，结算不发放物资', () => {
  const room = create({ practice: true })
  const first = room.admit('A', fresh(), 0, a)
  const victim = fresh()
  victim.secured = ['gold']
  const target = room.admit('B', victim, 0, b)
  for (let i = 1; i <= 3; i++) {
    perform(room, first, i, 'fire', look)
    advance(room, 4)
  }
  const { result } = target.read()
  assert.equal(result.reason, 'eliminated')
  assert.equal(result.practice, true)
  assert.equal(result.value, 0)
  assert.deepEqual(result.found, [])
})

test('双长枪和手枪各自保留弹匣，副武器的伤害、他人视角、重连与换弹服从服务端', () => {
  const room = create()
  const q = fresh()
  q.gear.sidearm = 1
  q.gear.secondary = 5
  let player = room.admit('A', q, 0, a)
  const target = room.admit('B', fresh(), 0, b)
  const self = () => player.read().self
  const swap = (seq, slot) => {
    perform(room, player, seq, 'switch', { slot })
    advance(room, 21)
    assert.equal(self().slot, slot)
  }
  const primary = self().ammo
  swap(1, 3)
  assert.equal(self().magSize, 25)
  perform(room, player, 2, 'fire', look)
  assert.equal(target.read().self.hp, 72)
  const visible = target.read().players[0]
  assert.equal(visible.appearance.weapon, 5)
  assert.ok(!('secondaryAmmo' in visible))
  swap(3, 2)
  assert.equal(self().ammo, 17)
  swap(4, 1)
  swap(5, 0)
  assert.equal(self().ammo, primary)
  swap(6, 3)
  player = room.connect('A')
  assert.equal(self().ammo, 24)
  perform(room, player, 7, 'reload')
  advance(room, 140)
  assert.equal(self().ammo, 25)
  assert.equal(self().reserve, 89)
})

test('实战按规格校验，满匣可换高级弹，打断不拆盒，切枪与重连保留等级和备弹', () => {
  const q = fresh(), room = create()
  q.gear.secondary = 2
  q.prepared = ['ammo556_3', 'ammo762s_2', 'ammo556_2']
  q.layout.prepared = [{}, {}, { locked: true }]
  q.secured = ['ammo762s_3']
  let player = room.admit('A', q, 0, a)
  const self = () => player.read().self
  assert.equal(self().reserve, 120)
  assert.equal(self().ammoLevel, 1)
  perform(room, player, 1, 'use', { index: 1, inventory: 0, key: 'bag' }, 'denied')
  perform(room, player, 2, 'reload')
  perform(room, player, 3, 'switch', { slot: 3 })
  advance(room, 140)
  assert.equal(self().inventory, 0)
  assert.equal(self().bag.length, 3)
  assert.equal(self().reserve, 120)
  perform(room, player, 4, 'reload')
  advance(room, 140)
  assert.equal(self().ammoLevel, 2)
  assert.equal(self().inventory, 1)
  assert.deepEqual(self().secured, ['ammo762s_3'])
  perform(room, player, 5, 'switch', { slot: 0 })
  advance(room, 30)
  assert.equal(self().ammoLevel, 1)
  perform(room, player, 6, 'reload')
  advance(room, 140)
  player = room.connect('A')
  assert.equal(self().ammoLevel, 3)
  assert.equal(self().inventory, 2)
  assert.equal(self().ammo, 30)
  assert.equal(self().reserve, 120)
  assert.deepEqual(self().bag, ['ammo556_2'])
  perform(room, player, 7, 'use', { index: 0, inventory: 1, key: 'bag' }, 'stale')
  perform(room, player, 8, 'use', { index: 0, inventory: 2, key: 'bag' }, 'denied')
  perform(room, player, 9, 'switch', { slot: 3 })
  advance(room, 30)
  assert.equal(self().ammoLevel, 2)
})
