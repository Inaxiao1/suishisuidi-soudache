import { ammoFor } from '../src/content/ammunition.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoom } from '../server/room.js'
import { provision } from '../server/roster.js'
import { spillwayWorld } from '../server/map.js'
import { raiderProfile } from '../server/raiderProfile.js'
import { availableExit, extractionTime, guardMate, squadPlan } from '../server/raiderPlan.js'
import { createRaiders } from '../server/raiders.js'
import { chooseLoot, recover } from '../server/raiderLoot.js'
import { createRaiderMotion, spaceApproach } from '../server/raiderMotion.js'
import { loadProfile } from '../src/application/profile.js'
import { dispatch, stream } from '../src/dispatch.js'
import { personalCapacity, storeLoot } from '../src/cargo.js'
import { gearId, validGear } from '../src/kitCatalog.js'
import { newPlayer } from '../src/simulation/player.js'
import { advanceExtraction } from '../src/simulation/extraction.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { SpatialGrid } from '../src/simulation/spatial.js'
import { TICK_HZ, RAID_SECONDS, EXIT_SECONDS } from '../src/simulation/timing.js'

const fresh = () => loadProfile().profile
const seed = 103
const id = 'raid'

test('同层队友搜箱或急救时只有一人警戒，不隔墙接应，也不会一直等着', () => {
  const squad = [0, 1, 2].map(i => ({ p: newPlayer(fresh(), { x: 0, z: -i * 2 }) }))
  for (const s of squad) s.squad = squad
  const [one, two, three] = squad
  const plan = {}
  const wall = [{ left: -4, right: 4, top: -1.2, bottom: -1, y: 0, h: 3 }]
  assert.equal(guardMate(one, plan, 1, []), undefined)
  two.focus = { id: 'safe' }
  assert.equal(guardMate(one, plan, 2, wall), undefined)
  two.p.y = 4.2
  assert.equal(guardMate(one, plan, 3, []), undefined)
  two.p.y = 0
  const angle = guardMate(one, plan, 4, [])
  assert.ok(Math.cos(angle) < 0, '看向队友身后的另一侧，枪口避开队友')
  assert.equal(guardMate(three, plan, 5, []), undefined)
  assert.equal(guardMate(one, plan, 4 + 3 * TICK_HZ, []), undefined)
  two.focus = null
  two.p.heal = 1
  assert.ok(Number.isFinite(guardMate(three, plan, 4 + 6 * TICK_HZ, [])))
  two.p.heal = 0
  assert.equal(guardMate(three, plan, 5 + 6 * TICK_HZ, []), undefined)
})

function exercise({ from = 62, contents = ['drive'], duration = 72, ...options } = {}) {
  const box = { id: 'desk', x: 0, z: -0.95, name: '数据终端', contents, opened: false, revealed: 0, revision: 0 }
  const map = {
    id: 'test', version: 1, entries: [{ x: 0, z: 0, yaw: 0 }],
    exits: [{ id: 'C', x: 0, z: -10, mode: 'pass' }, { id: 'A', x: 0, z: -23 }], relays: [],
  }
  const world = { map, solids: [], inside: () => true, populate: () => ({ boxes: [box], manifest: dispatch(seed) }) }
  const room = createRoom({ world, id, seed, durationTicks: duration * TICK_HZ, ...options })
  const player = room.admit('human', fresh(), 0, { x: 0, z: from, yaw: 0 })
  const profile = raiderProfile(seed, 1)
  const original = profile.gear.weapon
  const member = { squadId: 'ai', name: '模拟干员', raider: true }
  assert.equal(room.admit('raider-1', profile, 0, undefined, member), undefined)
  const advance = (ticks = 1) => {
    for (let i = 0; i < ticks; i++) room.step()
  }
  let seq = 0
  function act(type, fields) {
    assert.equal(player.send(command(id, ++seq, type, fields)), 'queued')
    advance()
    return player.read().receipts.at(-1).code
  }
  return { room, player, profile, box, act, advance, original }
}

test('普通行动 30 分钟，同队共用截断正态撤离计划，种子可复跑，两个边界没有堆积', () => {
  assert.equal(RAID_SECONDS, 30 * 60)
  const rng = stream(82891)
  const times = Array.from({ length: 30000 }, () => extractionTime(RAID_SECONDS, rng) / 60)
  const mean = times.reduce((a, b) => a + b) / times.length
  const sigma = Math.sqrt(times.reduce((s, t) => s + (t - mean) ** 2, 0) / times.length)
  assert.ok(times.every(t => t > 6 && t < 28))
  assert.ok(Math.abs(mean - 18) < 0.25 && Math.abs(sigma - 4.26) < 0.12)
  const middle = times.filter(t => t > 13.5 && t < 22.5).length / times.length
  assert.ok(middle > 0.67 && middle < 0.72)
  const p = newPlayer(fresh()), { map } = spillwayWorld()
  const build = index => squadPlan(map, p, seed, index)
  assert.deepEqual(build(0), build(0))
  assert.notEqual(build(0).until, build(1).until)
})

test('撤离考虑全队门卡和赶路时间，途经个人出口不停留，时间不足则就近止损', () => {
  const card = { id: 'C', x: 0, z: -10, mode: 'pass' }
  const shared = { id: 'A', x: 0, z: -41 }
  const far = { id: 'B', x: 0, z: 35 }
  const map = { exits: [card, shared, far] }
  const state = { tick: 60 * TICK_HZ + 1, power: -1, actors: new SpatialGrid() }
  const squad = [0, -15].map(z => ({ p: newPlayer(fresh(), { x: 0, z }) }))
  const [runner, mate] = squad
  const { p } = runner
  p.secured.push('pass')
  p.clock = 60
  runner.squad = squad
  const pick = () => availableExit(map, p, state, {}, new Map(), squad)
  assert.equal(pick(), shared, '队友没有卡，另一侧的出口会让队友绕得更远')
  mate.p.bag.push('pass')
  assert.equal(pick(), card)
  mate.p.bag.pop()
  mate.report = { reason: 'eliminated' }
  assert.equal(pick(), card, '已离场的成员不再影响出口选择')
  mate.report = null
  const decide = createRaiders({ map, solids: [], inside: () => true }, seed, [])(runner)
  assert.ok(decide(state).dz > 0)
  p.z = card.z
  advanceExtraction(p, map.exits, state.power, 0.1)
  assert.equal(p.atExit, card.id)
  state.tick += 6
  assert.ok(decide(state).dz > 0, '走出门卡出口继续去全队的集合点')
  p.clock = 8
  state.tick += 6
  const hold = decide(state)
  assert.equal(hold.dz, 0)
  assert.equal(hold.crouch, true)
})

test('跟进队员在空地侧移、窄道收步，隔墙和跨层不触发避让', () => {
  const world = { solids: [], inside: () => true }
  const p = { id: 'a', x: 0, y: 0, z: 0, height: 1.69, ground: true }
  const mate = { p: { id: 'b', x: 0, y: 0, z: -1.3, hp: 100 } }
  const seat = { p, squad: [{ p }, mate] }
  const next = { x: 0, y: 0, z: -6 }
  const approach = () => spaceApproach(seat, next, world)
  assert.ok(approach().x < -0.8)
  world.solids.push({ left: -2, right: -0.61, top: -4, bottom: 1, y: 0, h: 3 })
  assert.ok(approach().x > 0.8)
  world.solids.push({ left: 0.61, right: 2, top: -4, bottom: 1, y: 0, h: 3 })
  const wait = approach()
  assert.ok(wait.x === 0 && wait.z < 0 && wait.z > -0.6)
  mate.p.y = 4.2
  assert.equal(approach(), undefined)
  mate.p.y = 0
  world.solids.push({ left: -2, right: 2, top: -0.85, bottom: -0.72, y: 0, h: 3 })
  assert.equal(approach(), undefined)
  assert.deepEqual([p.x, p.z, next.x, next.z], [0, 0, 0, -6])
})

test('三人并排进圈保持左右顺序，分向警戒并各自完成五秒撤离', () => {
  const exit = { id: 'A', x: 0, z: -23 }
  const map = { id: 'test', version: 1, entries: [{ x: 0, z: 0 }], exits: [exit], relays: [] }
  const world = { map, solids: [], inside: () => true, populate: () => ({ boxes: [], manifest: dispatch(seed) }) }
  const room = createRoom({ world, id, seed, durationTicks: TICK_HZ * 60 })
  const observer = room.admit('human', fresh(), 0, { x: 0, z: 64 })
  const profiles = [-1.5, 0, 1.5].map((x, i) => {
    const profile = raiderProfile(seed, i + 1)
    room.admit('raider-' + i, profile, 0, { x, z: 0 }, { squadId: 'ai', name: '队员' + i, raider: true })
    return profile
  })
  const ticks = new Map()
  let guarding = 0
  while (room.tick < 60 * TICK_HZ) {
    room.step()
    const live = observer.read().players
    if (!live.length) break
    for (const p of live) {
      if (Math.hypot(p.x - exit.x, p.z - exit.z) < 2.95) ticks.set(p.id, (ticks.get(p.id) ?? 0) + 1)
    }
    if (live.length < 3 || live.some(p => p.z > -18)) continue
    const [left, middle, right] = live.sort((a, b) => a.id.localeCompare(b.id))
    assert.ok(left.x < middle.x - 0.65 && right.x > middle.x + 0.65)
    if (live.every(p => p.attentive && p.crouch > 0.9 && !p.moving)) {
      assert.ok(Math.cos(left.yaw - right.yaw) < 0)
      guarding++
    }
  }
  assert.ok(guarding > TICK_HZ)
  assert.equal(ticks.size, 3)
  for (const held of ticks.values()) assert.equal(held, EXIT_SECONDS * TICK_HZ - 1)
  assert.ok(profiles.every(profile => profile.wins === 1))
})

test('补位干员走真实搜索、拾取和五秒撤离流程，机密出口缺卡会绕行，存储只接收真人', () => {
  const events = []
  const { room, player, profile, box, act, advance, original } = exercise({
    persist: (actor) => events.push(actor),
    persistAll: entries => events.push(...entries.map(([actor]) => actor)),
  })
  assert.equal(room.active, 1)
  assert.throws(() => room.connect('raider-1'), /unknown member/)
  const other = () => player.read().players.find(p => p.id === 'raider-1')
  assert.ok(other().raider && !other().bot)
  assert.equal(other().appearance.weapon, original)
  assert.ok(!('bag' in other()) && !('target' in other()))
  advance(10)
  assert.equal(other().action, 'idle')
  assert.ok(other().z < -0.1 && !box.opened, '先走近柜边，不能原地隔空取物')
  while (!box.opened && room.tick < 36) advance()
  assert.equal(other().action, 'search')
  assert.ok(other().z - box.z > 0.52 && other().z - box.z < 0.8)
  assert.equal(box.revealed, 0)
  assert.deepEqual(box.contents, ['drive'])
  advance(22)
  assert.equal(other().action, 'search')
  assert.ok(other().crouch > 0.9 && other().pitch < 0)
  advance(113)
  assert.equal(box.revision, 1)
  assert.deepEqual(box.contents, [])
  let entered = 0
  for (; room.tick <= 72 * TICK_HZ && !profile.runs; advance()) {
    if (!entered && other()?.z < -20.05) entered = room.tick
  }
  assert.ok(entered)
  assert.equal(room.tick - entered, EXIT_SECONDS * TICK_HZ - 1)
  assert.ok(profile.stash.includes('drive'))
  assert.equal(profile.wins, 1)
  assert.equal(profile.pending, undefined)
  assert.equal(other(), undefined)
  assert.deepEqual(events, ['human'])
  assert.equal(act('abandon'), 'ok')
  assert.equal(room.active, 0)
  assert.deepEqual(events, ['human', 'human'])
  advance(300)
  assert.equal(profile.runs, 1)
})

test('玩家先拾取时补位干员不能从同一个箱子再拿一次', () => {
  const { room, box, act, advance, profile, player } = exercise({ from: 1.6, contents: ['gold'] })
  assert.equal(act('open', { box: box.id }), 'ok')
  while (!box.revealed && !box.revision && room.tick < 120) advance()
  assert.equal(act('take', { box: box.id, revision: 0, index: 0 }), 'ok')
  advance(90)
  assert.deepEqual(player.read().self.bag, ['gold'])
  assert.equal(box.revision, 1)
  assert.equal(profile.stash.includes('gold'), false)
  assert.equal(act('abandon'), 'ok')
})

test('被击败的补位干员留下真实武器和搜获，取走后无法再次拾取，击杀不冒充真人', () => {
  const { room, player, profile, act, box, advance, original } = exercise({ from: 1.8, contents: ['drive'] })
  const weapon = gearId('weapon', original)
  while (!box.revision && room.tick < 120) advance()
  assert.equal(box.revision, 1)
  for (let n = 0; n < 9 && !profile.runs; n++) {
    const other = player.read().players[0]
    const yaw = Math.atan2(-other.x, 1.8 - other.z)
    const pitch = Math.atan2(-0.52 - other.crouch * 0.48, Math.hypot(other.x, 1.8 - other.z))
    act('fire', { yaw, pitch })
    advance(6)
  }
  assert.equal(profile.runs, 1)
  assert.equal(profile.wins, 0)
  const { self, containers } = player.read()
  assert.equal(self.kills, 1)
  assert.equal(self.botKills, 1)
  const drop = containers.find(c => c.dynamic)
  assert.equal(drop.name, '干员背包')
  assert.equal(act('open', { box: drop.id }), 'ok')
  advance(1050)
  const { items, revision } = player.read().search
  assert.ok(items.includes(weapon))
  assert.equal(items.filter(id => id === 'drive').length, 1)
  const claim = { box: drop.id, revision, index: items.indexOf('drive') }
  assert.equal(act('take', claim), 'ok')
  assert.equal(act('take', claim), 'stale')
  assert.deepEqual(player.read().self.bag, ['drive'])
})

test('真实账号与补位队隔离，玩家选点和档案租约不受影响，最后一名真人离场即释放', () => {
  const world = spillwayWorld()
  const saves = []
  const store = {
    acquire(account) { saves.push(account); return fresh() },
    commitAll(records) { saves.push(...records.map(([id]) => id)) },
    commit(account) { saves.push(account) },
  }
  const squad = { id: 'team', members: [{ name: '甲' }], entry: 5 }
  const opts = { seed, squads: [squad], store, accounts: ['real'], botTeams: 3 }
  const room = provision(world, opts)
  assert.deepEqual(saves, ['real'])
  const user = room.connect('player-1')
  assert.equal(user.read().self.x, world.map.entries[5].x)
  assert.equal(user.read().self.remaining, 1800)
  assert.equal(user.read().squad.length, 1)
  assert.equal(user.read().players.length, 0)
  assert.throws(() => room.connect('raider-1'))
  for (let n = 0; n < 80; n++) room.step()
  user.send(command(room.hello.room, 1, 'abandon'))
  room.step()
  assert.equal(room.active, 0)
  assert.deepEqual(saves, ['real', 'real', 'real'])
  assert.throws(() => provision(world, { ...opts, practice: true }), /无效/)
  const mixedRoom = provision(world, {
    ...opts,
    squads: [squad, { ...squad, id: 'team2' }],
    accounts: ['real', 'real2'],
    botTeams: 4,
  })
  assert.equal(mixedRoom.active, 2)
  assert.throws(() => mixedRoom.connect('raider-4'))
  assert.throws(() => provision(world, { ...opts, squads: [squad, { ...squad, id: 'team2' }], botTeams: 5 }), /无效/)
  assert.throws(() => provision(world, { ...opts, botTeams: 6 }), /无效/)
  assert.throws(
    () =>
      provision(world, {
        ...opts,
        squads: [squad, { id: 'duo', members: [{ name: '乙' }, { name: '丙' }] }],
        botTeams: 1,
      }),
    /无效/,
  )
})

test('物资取舍只读取已揭示物品，换甲、补给和动作遵守现有命令格式', () => {
  for (let i = 0; i < 80; i++) {
    const q = raiderProfile(3031 + i, i + 1)
    assert.ok(validGear(q.gear))
    assert.equal(new Set(Object.values(q.gearUids)).size, Object.keys(q.gearUids).length)
  }
  const p = newPlayer(raiderProfile(seed, 1))
  const seat = { p, inventory: 7 }
  const box = { id: 'real', revision: 3, revealed: 1, layout: { contents: [{}, {}] },
    contents: ['wire', 'modvest4'] }
  const choose = () => chooseLoot(seat, box, new Set(), personalCapacity(p))
  assert.ok(personalCapacity(p) > p.capacity)
  assert.equal(choose().type, 'take')
  box.revealed++
  assert.equal(choose().target, 'vest')
  const valid = action => isCommand(command(id, 1, action.type, action))
  assert.ok(valid(choose()))
  assert.ok(storeLoot(p, 'plate'))
  p.armor = 0
  assert.ok(valid(recover(seat, 0.6)))
  assert.equal(p.bag[recover(seat, 0.6).index], 'plate')
  p.hp = 15
  assert.equal(recover(seat, 0.6).type, 'heal')
  p.meds = 0
  assert.equal(p.bag[recover(seat, 0.6).index], 'aid')
})

test('满包时用普通物资换急需弹药，保留门卡，按实际防护更换同级护具', () => {
  const p = newPlayer(raiderProfile(seed, 1))
  p.bag = ['pass', 'wire']
  p.layout.bag = [{}, {}]
  p.reserve = 0
  const seat = { p, inventory: 7 }
  const row = {}
  const box = { id: 'loot', revision: 2, revealed: 1, layout: { contents: [row] }, contents: [ammoFor(p.gear)[0]] }
  const pick = () => chooseLoot(seat, box, new Set(), 2)
  assert.equal(pick().type, 'swap')
  assert.equal(pick().dst.index, 1)
  assert.ok(isCommand(command(id, 1, 'swap', pick())))
  p.gear.vest = 2
  p.condition.vest = 18
  box.contents[0] = 'modvest2'
  assert.equal(pick().target, 'vest')
  row.condition = 10
  box.contents[0] = 'modvest3'
  assert.equal(pick(), null)
})

test('补位滑铲与跳跃检查跑速、体力、落点和头顶空间，动作间有冷却', () => {
  const p = newPlayer(fresh(), { x: 0, z: 0, yaw: 0 })
  const world = { solids: [], inside: () => true }
  const state = { tick: 1, actors: new SpatialGrid() }
  const input = { type: 'move', dx: 0, dz: 1, yaw: 0, run: true, crouch: false }
  const run = createRaiderMotion(world, () => 0.5)
  assert.equal(run(p, state, input), input)
  p.vz = -6
  p.sprint = 1
  assert.equal(run(p, state, input).type, 'slide')
  assert.equal(run(p, state, input), input)
  const jump = () => createRaiderMotion(world, () => 0)(p, state, input)
  assert.equal(jump().type, 'jump')
  p.stamina = 22
  assert.equal(jump(), input)
  p.stamina = 70
  world.solids.push({ x: 0, z: -2, y: 2.3, w: 3, d: 2, h: 0.1, left: -1.5, right: 1.5, top: -3, bottom: -1 })
  assert.equal(jump(), input)
  world.solids[0].y = 0
  world.solids[0].h = 5
  assert.equal(createRaiderMotion(world, () => 0.5)(p, state, input), input)
})
