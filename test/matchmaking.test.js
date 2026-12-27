import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join as pathJoin } from 'node:path'
import { tmpdir } from 'node:os'
import { openLobby } from '../server/onlineLobby.js'
import { createMatchmaker } from '../server/matchmaking.js'
import { spillwayWorld } from '../server/map.js'

const world = spillwayWorld()
function setup(t, opts = {}) {
  const dir = mkdtempSync(pathJoin(tmpdir(), 'spillway-queue-'))
  let clock = 0
  const lobby = openLobby({
    world,
    profileFile: pathJoin(dir, 'store.sqlite'),
    now: () => clock,
    loadMs: 60000,
    ...opts,
  })
  t.after(async () => {
    await lobby.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const act = (i, op = 'state', data = {}) => lobby.action({ id: 'account-' + i, name: '游隼' + i }, op, data)
  const join = (i, n) => {
    const { room } = act(i, 'create', { mode: 'squad', capacity: n })
    for (let j = i + 1; j < i + n; j++) act(j, 'join', { code: room.code })
    for (let j = i; j < i + n; j++) act(j, 'ready', { ready: true, revision: act(j).revision })
    return room.code
  }
  const advance = (ms) => {
    clock += ms
    lobby.sweep()
  }
  const waitWithHeartbeat = (ms, players) => {
    let left = ms
    while (left > 0) {
      const step = Math.min(left, 10000)
      advance(step)
      left -= step
      if (left > 0) for (const id of players) act(id)
    }
  }
  return { act, join, advance, waitWithHeartbeat, lobby }
}

test('排队每组按人数独立，最早报名的队伍不被跳过，单局最多六队', () => {
  let time = 0
  const q = createMatchmaker({ now: () => time, draw: (n) => n - 1 })
  const squads = Array.from({ length: 10 }, () => ({ capacity: 3 }))
  for (const s of squads) q.enqueue(s)
  assert.equal(q.next(5), null)
  const group = q.next(48)
  assert.equal(group.length, 6)
  assert.ok(group.includes(squads[0]))
  group.forEach((s) => q.remove(s, { launched: true }))
  assert.equal(q.next(48), null)
  time = 60000
  assert.equal(q.next(6).length, 2)
  assert.equal(q.next(48).length, 4)
})

test('同规模小队自动匹配，房号独立，队员看到装备但看不到对方档案、房码和票据', (t) => {
  const { act, join, advance, waitWithHeartbeat, lobby } = setup(t)
  const red = join(0, 2)
  const blue = join(2, 2)
  const solo = join(4, 1)
  const triples = join(5, 3)
  for (const i of [0, 2, 4, 5]) act(i, 'queue')
  assert.equal(act(1).room.queue.players, 4)
  waitWithHeartbeat(59999, [0, 1, 2, 3, 4, 5, 6, 7])
  assert.equal(act(1).room.phase, 'queued')
  advance(1)
  const a = act(0),
    b = act(3)
  assert.equal(lobby.active(), 3)
  assert.equal(a.room.phase, 'loading')
  assert.equal(a.room.matchId, b.room.matchId)
  assert.equal(a.room.matchTeams, 6)
  assert.equal(a.room.matchPlayers, 12)
  assert.equal(a.room.botTeams, 4)
  assert.equal(a.room.botPlayers, 8)
  assert.equal(a.room.members.length, 2)
  assert.ok(a.room.members[1].gear.weapon)
  assert.equal(a.room.code, red)
  assert.equal(b.room.code, blue)
  assert.equal(act(4).room.code, solo)
  assert.equal(act(4).room.phase, 'loading')
  assert.equal(act(4).room.botTeams, 5)
  assert.equal(act(6).room.code, triples)
  assert.equal(act(6).room.phase, 'loading')
  assert.equal(act(6).room.botTeams, 5)
  const state = JSON.stringify(a)
  assert.ok(!state.includes(blue) && !state.includes('account-3'))
  const ticket = act(0, 'seat', { matchId: a.room.matchId })
  assert.equal(ticket.count, 4)
  assert.equal(ticket.botTeams, 4)
  assert.ok(!JSON.stringify(b).includes(ticket.ticket))
  assert.throws(() => act(5, 'seat', { matchId: a.room.matchId }))
  act(1, 'leave', { matchId: a.room.matchId })
  assert.equal(lobby.active(), 3)
  assert.equal(act(1).room, null)
  assert.equal(act(1).profile.runs, 0)
  assert.throws(() => act(1, 'seat', { matchId: a.room.matchId }))
  assert.equal(act(0).room.phase, 'loading')
  assert.equal(act(0).room.members.length, 1)
  assert.equal(act(0).room.matchPlayers, 11)
  assert.equal(act(0, 'seat', { matchId: a.room.matchId }).count, 3)
  assert.equal(act(2).room.code, blue)
  assert.equal(act(2).room.phase, 'loading')
  assert.equal(act(2).room.matchPlayers, 11)
  for (const i of [0, 2, 3]) act(i, 'leave', { matchId: a.room.matchId })
  for (const i of [4, 5, 6, 7]) act(i, 'leave')
  assert.equal(lobby.active(), 0)
  assert.equal(act(2).profile.runs, 0)
  assert.equal(act(0).profile.gear.weapon, 1)
  assert.throws(() => act(0, 'seat', { matchId: a.room.matchId }))
})

test('匹配要满员且全员准备，队员可以取消，不能重复排队、插队或改装', (t) => {
  const { act, join, advance } = setup(t)
  for (const capacity of [0, 4, 1.5, '2']) assert.throws(() => act(0, 'create', { mode: 'squad', capacity }))
  const { room } = act(0, 'create', { mode: 'squad', capacity: 2 })
  act(0, 'ready', { ready: true, revision: act(0).revision })
  assert.throws(() => act(0, 'queue'))
  act(1, 'join', { code: room.code })
  assert.throws(() => act(0, 'queue'))
  act(1, 'ready', { ready: true, revision: act(1).revision })
  assert.throws(() => act(1, 'queue'))
  const queued = act(0, 'queue')
  for (const op of ['ready', 'queue', 'start', 'sell', 'kit'])
    assert.throws(() => act(0, op, { ready: false, revision: queued.revision, index: 0 }))
  assert.throws(() => act(2, 'join', { code: room.code }))
  assert.equal(act(1, 'dequeue').room.phase, 'lobby')
  assert.ok(act(0).room.members.every((m) => m.ready))
  assert.throws(() => act(0, 'start', { stamp: queued.room.stamp }))
  act(0, 'queue')
  advance(14000)
  act(0)
  advance(7000)
  assert.equal(act(0).room.phase, 'lobby')
  assert.equal(act(0).room.members[1].ready, false)
  assert.equal(act(0).profile.runs, 0)
  join(4, 1)
  act(4, 'queue')
  advance(5000)
  assert.equal(act(4).room.phase, 'queued')
})

test('满载下完整队伍留在队列，超时后归还原队且不产生行动记录', (t) => {
  const { act, join, advance, lobby } = setup(t, { maxPlayers: 4, queueMs: 0 })
  for (const i of [0, 2, 4, 6]) {
    join(i, 2)
    act(i, 'queue')
  }
  advance(1)
  assert.equal(lobby.active(), 1)
  const waiting = [0, 2, 4, 6].filter((i) => act(i).room.phase === 'queued')
  assert.equal(waiting.length, 2)
  const ids = [0, 2, 4, 6].filter((i) => !waiting.includes(i))
  const fullIds = ids.flatMap((i) => [i, i + 1])
  act(fullIds[0], 'leave')
  advance(5)
  assert.equal(lobby.active(), 1)
  assert.equal(act(fullIds[1]).room.matchPlayers, 3)
  for (const i of waiting) assert.equal(act(i).room.phase, 'queued')
  for (const i of fullIds.slice(1)) act(i, 'leave')
  advance(5)
  assert.equal(lobby.active(), 1)
  for (const i of waiting) assert.equal(act(i).room.phase, 'loading')
  advance(61000)
  assert.equal(lobby.active(), 0)
  for (const i of waiting) {
    const row = act(i)
    assert.equal(row.profile.runs, 0)
    assert.equal(row.room.phase, 'lobby')
    assert.equal(row.room.members.length, 2)
  }
})

test('单人公开匹配等待 60 秒后补五支 AI 队，只给本人分配连接票据', (t) => {
  const { act, advance, waitWithHeartbeat } = setup(t)
  const { revision, profile } = act(0)
  const entry = { mode: 'squad', capacity: 1, entry: 2, revision }
  const queued = act(0, 'create', { ...entry, launch: 'queue' })
  assert.equal(queued.room.queue.fallbackIn, 60)
  waitWithHeartbeat(16000, [0])
  assert.equal(act(0).room.queue.fallbackIn, 44)
  waitWithHeartbeat(43999, [0])
  assert.equal(act(0).room.queue.fallbackIn, 1)
  advance(1)
  const { room } = act(0)
  assert.equal(room.phase, 'loading')
  assert.equal(room.members.length, 1)
  assert.equal(room.entry, 2)
  assert.equal(room.connected, 0)
  assert.deepEqual([room.matchTeams, room.matchPlayers, room.botTeams, room.botPlayers], [6, 6, 5, 5])
  const ticket = act(0, 'seat', { matchId: room.matchId })
  assert.equal(ticket.count, 1)
  assert.equal(ticket.botTeams, 5)
  assert.equal(ticket.practice, false)
  assert.throws(() => act(1, 'seat', { matchId: room.matchId }))
  act(0, 'leave', { matchId: room.matchId })
  assert.deepEqual(act(0).profile, profile)
  const immediate = act(0, 'create', { ...entry, launch: 'start' })
  assert.equal(immediate.room.matchPlayers, 1)
  assert.equal(immediate.room.botTeams, 0)
})

test('排队中频繁进进出出不重置 60 秒池倒计时，满 60 秒按当前真人队伍补满 6 队', (t) => {
  const { act, join, advance } = setup(t)
  join(0, 1)
  act(0, 'queue')
  assert.equal(act(0).room.queue.fallbackIn, 60)
  advance(10000)
  join(1, 1)
  act(1, 'queue')
  assert.equal(act(0).room.queue.fallbackIn, 50)
  assert.equal(act(1).room.queue.fallbackIn, 50)
  advance(10000)
  act(1, 'dequeue')
  assert.equal(act(0).room.queue.fallbackIn, 40)
  advance(15000)
  join(2, 1)
  act(2, 'queue')
  assert.equal(act(0).room.queue.fallbackIn, 25)
  advance(10000)
  act(2, 'leave')
  assert.equal(act(0).room.queue.fallbackIn, 15)
  advance(13000)
  join(3, 1)
  act(3, 'queue')
  assert.equal(act(0).room.queue.fallbackIn, 2)
  assert.equal(act(3).room.queue.fallbackIn, 2)
  advance(1999)
  assert.equal(act(0).room.phase, 'queued')
  assert.equal(act(3).room.phase, 'queued')
  assert.equal(act(0).room.queue.fallbackIn, 1)
  advance(1)
  const a = act(0),
    b = act(3)
  assert.equal(a.room.phase, 'loading')
  assert.equal(a.room.matchId, b.room.matchId)
  assert.deepEqual([a.room.matchTeams, a.room.matchPlayers, a.room.botTeams, a.room.botPlayers], [6, 6, 4, 4])
})

test('满 6 支真人队立即开局不补 AI，溢出的第 7 队重新以自身入队时间计时', (t) => {
  const { act, join, advance, waitWithHeartbeat } = setup(t)
  for (let i = 0; i < 6; i++) {
    join(i, 1)
    act(i, 'queue')
  }
  advance(10000)
  join(6, 1)
  act(6, 'queue')
  assert.equal(act(6).room.phase, 'queued')
  advance(1)
  for (let i = 0; i < 6; i++) {
    assert.equal(act(i).room.phase, 'loading')
    assert.equal(act(i).room.matchTeams, 6)
    assert.equal(act(i).room.botTeams, 0)
  }
  assert.equal(act(6).room.phase, 'queued')
  assert.equal(act(6).room.queue.fallbackIn, 60)
  waitWithHeartbeat(59998, [6])
  assert.equal(act(6).room.phase, 'queued')
  advance(1)
  assert.equal(act(6).room.phase, 'loading')
  assert.equal(act(6).room.botTeams, 5)
})

test('补位按完整小队占用服务器容量，释放后再调度候场队伍', (t) => {
  const { act, join, advance } = setup(t, { maxPlayers: 4, botWaitMs: 5000 })
  join(0, 1)
  act(0, 'queue')
  advance(4000)
  for (const id of [1, 3]) {
    join(id, 2)
    act(id, 'queue')
  }
  advance(1000)
  assert.equal(act(0).room.phase, 'loading')
  assert.equal(act(0).room.botPlayers, 3)
  assert.equal(act(0).room.matchPlayers, 4)
  assert.equal(act(1).room.phase, 'queued')
  assert.equal(act(3).room.phase, 'queued')
  act(0, 'leave')
  advance(4000)
  assert.equal(act(1).room.phase, 'loading')
  assert.equal(act(1).room.matchId, act(3).room.matchId)
  assert.equal(act(1).room.botTeams, 0)
  assert.equal(act(1).room.matchPlayers, 4)
  for (const id of [1, 2, 3, 4]) act(id, 'leave')
  join(3, 2)
  act(3, 'queue')
  advance(5000)
  const { room } = act(3)
  assert.equal(room.botTeams, 1)
  assert.equal(room.botPlayers, 2)
  assert.equal(room.matchPlayers, 4)
  assert.equal(act(4, 'seat', { matchId: room.matchId }).count, 2)
})

test('三人匹配最多补满 6 队共 15 名 AI，撤销排队后重新计时，排空模式拒绝新开局', (t) => {
  const { act, join, advance, lobby } = setup(t, { botWaitMs: 1500 })
  join(0, 3)
  act(0, 'queue')
  advance(1000)
  act(1, 'dequeue')
  advance(1000)
  assert.equal(act(0).room.phase, 'lobby')
  act(0, 'queue')
  advance(1499)
  assert.equal(act(0).room.phase, 'queued')
  advance(1)
  const { room } = act(2)
  assert.deepEqual([room.matchTeams, room.matchPlayers, room.botTeams, room.botPlayers], [6, 18, 5, 15])
  act(3, 'create', { mode: 'custom', capacity: 2, patrols: true, spread: true })
  act(3, 'ready', { ready: true, revision: act(3).revision })
  act(3, 'start')
  advance(2000)
  assert.equal(act(3).room.botPlayers, 0)
  assert.equal(act(3).room.matchPlayers, 1)
  lobby.drain()
  join(4, 1)
  assert.throws(() => act(4, 'queue'), { status: 503 })
  assert.throws(() => act(4, 'start'), { status: 503 })
})

test('本地节点满载时，队列里的旧客户端不会阻塞支持多节点的新客户端分流到远端', () => {
  let time = 0
  const q = createMatchmaker({ now: () => time, botWaitMs: 60000, duelBotWaitMs: 16000, draw: () => 0 })
  const legacy = { capacity: 1, mode: 'squad', multiNode: false }
  const modernA = { capacity: 1, mode: 'squad', multiNode: true }
  const modernB = { capacity: 1, mode: 'squad', multiNode: true }
  q.enqueue(legacy)
  q.enqueue(modernA)
  q.enqueue(modernB)

  // Local is full (0), remote has 24 free; after waitMs modern parties must launch instead of starving
  time = 60000
  const picked = q.next({ local: 0, remote: 24, canRemote: (p) => p.multiNode })
  assert.deepEqual(picked?.sort((a, b) => (a === modernA ? -1 : 1)), [modernA, modernB])
  assert.ok(!picked.includes(legacy))
  for (const p of picked) q.remove(p, { launched: true })

  // Legacy still waits while local is 0, then launches once local frees up
  assert.equal(q.next({ local: 0, remote: 24, canRemote: (p) => p.multiNode }), null)
  assert.deepEqual(q.next({ local: 12, remote: 24, canRemote: (p) => p.multiNode }), [legacy])

  // Duel pool: 1 legacy + 2 modern players with local=0 must pair the 2 modern players immediately
  const dLegacy = { capacity: 1, mode: 'duel', rating: 1000, multiNode: false }
  const dMod1 = { capacity: 1, mode: 'duel', rating: 1010, multiNode: true }
  const dMod2 = { capacity: 1, mode: 'duel', rating: 1020, multiNode: true }
  q.enqueue(dLegacy)
  q.enqueue(dMod1)
  q.enqueue(dMod2)
  const duelPair = q.next({ local: 0, remote: 24, canRemote: (p) => p.multiNode })
  assert.equal(duelPair?.length, 2)
  assert.ok(duelPair.includes(dMod1) && duelPair.includes(dMod2))
})
