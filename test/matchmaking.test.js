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
  return { act, join, advance, lobby }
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
  group.forEach(q.remove)
  assert.equal(q.next(48), null)
  time = 4000
  assert.equal(q.next(6).length, 2)
  assert.equal(q.next(48).length, 4)
})

test('同规模小队自动匹配，房号独立，队员看到装备但看不到对方档案、房码和票据', (t) => {
  const { act, join, advance, lobby } = setup(t)
  const red = join(0, 2)
  const blue = join(2, 2)
  const solo = join(4, 1)
  const triples = join(5, 3)
  for (const i of [0, 2, 4, 5]) act(i, 'queue')
  assert.equal(act(1).room.queue.players, 4)
  advance(3999)
  assert.equal(act(1).room.phase, 'queued')
  advance(1)
  const a = act(0),
    b = act(3)
  assert.equal(lobby.active(), 1)
  assert.equal(a.room.phase, 'loading')
  assert.equal(a.room.matchId, b.room.matchId)
  assert.equal(a.room.matchTeams, 2)
  assert.equal(a.room.matchPlayers, 4)
  assert.equal(a.room.members.length, 2)
  assert.ok(a.room.members[1].gear.weapon)
  assert.equal(a.room.code, red)
  assert.equal(b.room.code, blue)
  assert.equal(act(4).room.code, solo)
  assert.equal(act(4).room.phase, 'queued')
  assert.equal(act(6).room.code, triples)
  const state = JSON.stringify(a)
  assert.ok(!state.includes(blue) && !state.includes('account-3'))
  const ticket = act(0, 'seat', { matchId: a.room.matchId })
  assert.equal(ticket.count, 4)
  assert.ok(!JSON.stringify(b).includes(ticket.ticket))
  assert.throws(() => act(5, 'seat', { matchId: a.room.matchId }))
  act(1, 'leave', { matchId: a.room.matchId })
  assert.equal(lobby.active(), 0)
  assert.equal(act(2).room.code, blue)
  assert.equal(act(2).room.phase, 'lobby')
  assert.equal(act(2).profile.runs, 0)
  assert.equal(act(0).profile.gear.weapon, 1)
  assert.equal(
    act(2).room.members.some((m) => m.ready),
    false,
  )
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
  act(ids[0], 'leave')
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
