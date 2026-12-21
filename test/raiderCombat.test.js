import test from 'node:test'
import assert from 'node:assert/strict'
import { stream } from '../src/dispatch.js'
import { base, newPlayer } from '../src/rules.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { SpatialGrid } from '../src/simulation/spatial.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { initActions, requestAction, advanceContact, sweepContacts, resolveContact } from '../server/contest.js'
import { createRaiderCombat, findCover } from '../server/raiderCombat.js'

const wall = { left: -8, right: 8, top: -3.1, bottom: -2.9, y: 0, h: 3 }
function arena(distance = 9) {
  const solids = []
  const state = { actors: new SpatialGrid(), tick: 0, radius: 120, traces: [] }
  const decide = createRaiderCombat(solids, stream(18))
  function add(id, z, squadId) {
    const p = newPlayer(base(), { x: 0, z })
    initActions(p)
    Object.assign(p, { id, squadId, aim: 1 })
    state.actors.update(p)
    return p
  }
  const me = add('raider', 0, 'a'), other = add('contact', -distance, 'b')
  function act() {
    state.tick += 6
    const msg = decide(me, state)
    if (msg) assert.ok(isCommand(command('raid', state.tick, msg.type, msg)))
    if (msg?.type === 'move') Object.assign(me, { yaw: msg.yaw, pitch: msg.pitch })
    return msg
  }
  const series = (n) => Array.from({ length: n }, act)
  return { me, other, solids, state, act, add, series }
}

test('不锁定身后、远处和同队目标，队友挡在敌我之间时停火换位', () => {
  for (const distance of [-8, 80]) assert.equal(arena(distance).act(), null)
  const { me, other, add, series, act, state } = arena()
  other.squadId = me.squadId
  assert.equal(act(), null)
  other.squadId = 'b'
  const teammate = add('wing', -3, 'a')
  const cmds = series(20)
  assert.ok(cmds.every(m => m.type === 'move'))
  assert.ok(cmds.some(m => m.dx))
  state.actors.remove(teammate)
  assert.ok(series(10).some(m => m.type === 'fire'))
})

test('听见声音或受击只转身调查，失去视野后不继续追踪墙后的活人位置', () => {
  const { me, other, solids, act, series, state } = arena()
  solids.push(wall)
  assert.equal(act(), null)
  other.firedAt = state.tick
  other.audible = 40
  assert.equal(act().type, 'move')
  assert.ok(series(15).every(m => m?.type !== 'fire'))
  me.hurtTick = state.tick
  me.hurtAngle = Math.PI / 2
  const turn = act()
  assert.ok(turn.type === 'move' && turn.yaw < 0 && turn.yaw > -0.5)
  solids.pop()
  assert.ok(series(12).some(m => m.type === 'fire'))
  solids.push(wall)
  other.x = 6
  state.actors.update(other)
  assert.equal(act().yaw, 0)
  const lost = series(22)
  assert.ok(!lost.some(m => m?.type === 'fire'))
  assert.equal(lost.at(-1), null)
})

test('绕过远处未警觉的守卫，近距离接触或对方开枪会还击', () => {
  const { other, act, series } = arena(24)
  Object.assign(other, { id: 'npc:1', bot: true, mode: 'patrol', squadId: undefined })
  assert.equal(act(), null)
  other.firedAt = 9
  assert.ok(series(18).some(m => m?.type === 'fire'))
  const near = arena(9)
  Object.assign(near.other, { bot: true, mode: 'patrol' })
  assert.ok(near.series(15).some(m => m?.type === 'fire'))
})

test('短暂遮挡后在原位复现才缩短反应，隔墙停火，换人重新观察', () => {
  for (const replace of [false, true]) {
    const { act, series, state, solids, other, add } = arena(8)
    let fired = false
    for (let n = 0; n < 14 && !fired; n++) fired = act()?.type === 'fire'
    assert.ok(fired)
    solids.push(wall)
    assert.ok(series(3).every(m => m?.type !== 'fire'))
    if (replace) {
      state.actors.remove(other)
      add('replacement', -8, 'c')
    }
    solids.pop()
    const first = series(12).findIndex(m => m?.type === 'fire')
    assert.ok(replace ? first >= 4 : first >= 2 && first < 4)
  }
})

test('门口刚失去视野时先警戒，接触持续中断后再急救或补弹', () => {
  for (const type of ['heal', 'reload']) {
    const { me, act, series, solids } = arena(6)
    if (type === 'heal') me.hp = 30
    else me.ammo = 2
    assert.equal(act().type, 'move')
    solids.push(wall)
    assert.ok(series(9).every(m => m?.type === 'move'))
    assert.ok(series(6).some(m => m?.type === type))
  }
})

test('听见柜门和落地只查看声源，实墙削弱声音，换楼层或开箱后静止不重复报点', () => {
  for (const sound of [{ actionTick: 1, searching: true }, { landedAt: 1 }, { slide: 0.62 }]) {
    const { other, act, series, solids } = arena(3.15)
    Object.assign(other, sound)
    solids.push(wall)
    assert.equal(act()?.type, 'move')
    other.slide = 0
    assert.ok(series(20).every(m => m?.type !== 'fire'))
    assert.equal(act(), null)
  }
  for (const z of [6, 9]) {
    const { other, act, solids } = arena(z)
    solids.push(wall)
    Object.assign(other, { actionTick: 3, searching: true })
    assert.equal(act(), null)
  }
  const { other, act } = arena(-3)
  Object.assign(other, { landedAt: 3, y: 4.2 })
  assert.equal(act(), null)
})

test('警觉的守卫与玩家都可遭遇，先观察再点射，远处持续对峙后主动脱离', () => {
  for (const patrol of [false, true]) {
    const { me, other, series } = arena(24)
    if (patrol) Object.assign(other, { id: 'npc:1', bot: true, mode: 'track', squadId: undefined })
    const cmds = series(110)
    const first = cmds.findIndex(m => m?.type === 'fire')
    assert.ok(first >= 3 && first < 11)
    assert.ok(cmds.slice(0, first).every(m => m.type === 'move' && m.aim))
    assert.equal(cmds[first + 1].type, 'fire')
    assert.ok(cmds.slice(first + 2, first + 5).some(m => m.type === 'move'))
    assert.equal(cmds.at(-1), null)
    assert.equal(me.ammo, me.magSize)
    assert.equal(other.hp, other.maxHp)
  }
})

test('模拟玩家射击仅发普通开火请求，扣弹和命中由共享弹道决定', () => {
  const { me, other, state, act, solids } = arena(6)
  let first
  for (let i = 0; i < 12 && first?.type !== 'fire'; i++) first = act()
  assert.equal(first.type, 'fire')
  const mag = me.ammo
  assert.equal(requestAction(me, first, state.tick), 'ok')
  advanceContact(me, state, solids)
  assert.equal(me.ammo, mag - 1)
  assert.equal(state.traces.length, 1)
  const contacts = []
  for (let i = 0; i < TICK_HZ && state.traces.length; i++) sweepContacts(state, [{ p: me }], contacts)
  assert.equal(contacts.length, 1)
  assert.equal(other.hp, other.maxHp)
  resolveContact(contacts[0], state.tick)
  assert.ok(other.hp < other.maxHp)
})

test('残弹耗尽时根据库存换枪或换弹，失去视野时治疗，撤离读条中不乱跑', () => {
  const { me, other, act, state, series } = arena()
  me.ammo = 0
  me.gear.sidearm = 1
  me.otherAmmo = 5
  assert.deepEqual(act(), { type: 'switch', slot: 2 })
  me.otherAmmo = 0
  assert.deepEqual(act(), { type: 'reload' })
  me.ammo = me.magSize
  me.escape = 1
  assert.ok(series(TICK_HZ / 6).every(m => m.type === 'fire' || (!m.dx && !m.dz)))
  state.actors.remove(other)
  me.hp = 20
  assert.deepEqual(act(), { type: 'heal' })
  me.meds = 0
  assert.equal(act().type, 'move')
})

test('没有弹药也没有备用枪时放弃远射，贴身才切换近战', () => {
  const { me, other, act, state } = arena()
  me.ammo = me.reserve = me.otherAmmo = 0
  assert.equal(act(), null)
  other.z = -2
  state.actors.update(other)
  assert.deepEqual(act(), { type: 'switch', slot: 1 })
})

test('受伤后横移到能挡住头和躯干的掩体，不能穿墙或越界找掩护', () => {
  const { me, act, solids, state } = arena()
  const seen = { x: 0, z: -9, y: 1.05 }
  const world = { solids, inside: () => true }
  const barrier = { ...wall, left: 0.65, right: 3, top: -1.6, bottom: -1.3, h: 0.52 }
  solids.push(barrier)
  assert.equal(findCover(me, seen, world), undefined)
  barrier.h = 2
  const cover = findCover(me, seen, world)
  assert.ok(cover.x > 0 && !cover.z)
  assert.equal(findCover(me, seen, { solids, inside: x => x <= 0 }), undefined)
  solids.push({ left: 0.5, right: 0.65, top: -0.1, bottom: 5, y: 0, h: 3 })
  assert.equal(findCover(me, seen, world), undefined)
  solids.pop()
  me.hp = 42
  me.hurtTick = state.tick + 1
  assert.ok(act().dx > 0)
  Object.assign(me, cover)
  state.actors.update(me)
  assert.equal(act().type, 'heal')
})

test('受窗台遮挡时只在上胸部可见时射击', () => {
  const { solids, series } = arena()
  const sill = { ...wall, top: -7.9, bottom: -7.6, h: 1.32 }
  solids.push(sill)
  assert.ok(series(18).some(v => v?.type === 'fire'))
  sill.h = 3
  assert.ok(series(18).every(v => v?.type !== 'fire'))
})
