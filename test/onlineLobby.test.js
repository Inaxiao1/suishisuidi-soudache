import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openLobby } from '../server/onlineLobby.js'
import { openProfiles } from '../server/profiles.js'
import { spillwayWorld } from '../server/map.js'
import { items, deposit } from '../src/cargo.js'
import { gearId } from '../src/kitCatalog.js'
import { decodeKit, kitQuote, encodeKit, outfit } from '../src/kit.js'

const world = spillwayWorld()
const [a, b, c, d] = ['江岸', '北峡', '山岚', '远山'].map((name) => ({ id: randomUUID(), name }))
const settings = { capacity: 2, spread: true, patrols: false }
const kit = 'DL2-01-01101100'

function setup(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-lobby-'))
  const profileFile = join(dir, 'profiles.sqlite')
  let time = 1000000
  const open = () => openLobby({ world, profileFile, now: () => time, loadMs: 3000, ...options })
  let lobby = open()
  t.after(async () => {
    await lobby.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const act = (user, op = 'state', data = {}) => lobby.action(user, op, data)
  const ready = (user, value = true) => act(user, 'ready', { ready: value })
  function pair(host = a, guest = b) {
    const { room } = act(host, 'create', settings)
    act(guest, 'join', { code: room.code })
    return room.code
  }
  function start(host = a, guest = b) {
    ready(guest)
    ready(host)
    return act(host, 'start').room.matchId
  }
  return {
    act,
    ready,
    pair,
    start,
    profileFile,
    advance(ms) {
      time += ms
      lobby.sweep()
    },
    async reopen() {
      await lobby.close()
      lobby = open()
    },
  }
}

test('房间码隔离、容量和单账号唯一归属，房主离开后交接，空房失效', (t) => {
  const { act, pair } = setup(t)
  for (const capacity of [1, 49, 2.5, '2']) {
    assert.throws(() => act(a, 'create', { ...settings, capacity }))
    assert.equal(act(a).room, null)
  }
  const first = pair()
  assert.throws(() => act(c, 'join', { code: first }))
  const second = act(c, 'create', { ...settings, capacity: 3, spread: false, patrols: true }).room
  assert.notEqual(first, second.code)
  assert.equal(second.capacity, 3)
  assert.equal(second.patrols, true)
  assert.equal(second.spread, false)
  assert.throws(() => act(b, 'join', { code: second.code }))
  assert.throws(() => act(a, 'create', settings))
  assert.equal(act(b).room.code, first)
  assert.deepEqual(
    act(c).room.members.map((m) => m.id),
    [c.id],
  )
  const snapshot = act(b).room
  assert.equal(snapshot.host, a.id)
  assert.equal(snapshot.members.length, 2)
  for (const m of snapshot.members) {
    assert.equal(m.online, true)
    for (const privateField of ['profile', 'credits', 'stash', 'ticket', 'key'])
      assert.equal(Object.hasOwn(m, privateField), false)
  }
  assert.equal(act(a, 'leave').room, null)
  assert.equal(act(b).room.host, b.id)
  act(b, 'leave')
  assert.throws(() => act(d, 'join', { code: first }))
  assert.equal(act(d).room, null)
  assert.equal(act(c).room.code, second.code)
})

test('全员准备和房主权限同时满足才可开局，加载时禁止插队和改动档案', (t) => {
  const { act, pair, ready } = setup(t)
  const before = act(a)
  const code = pair()
  assert.throws(() => act(a, 'start'))
  ready(a)
  assert.throws(() => act(a, 'start'))
  ready(b)
  assert.throws(() => act(b, 'start'))
  ready(b, false)
  assert.throws(() => act(a, 'start'))
  assert.equal(act(a).room.phase, 'lobby')
  ready(b)
  const loading = act(a, 'start')
  assert.equal(loading.room.phase, 'loading')
  assert.ok(loading.room.matchId)
  assert.equal(loading.room.connected, 0)
  assert.equal(loading.profile, null)
  assert.equal(act(b).profile, null)
  assert.throws(() => act(a, 'start'))
  assert.throws(() => act(c, 'join', { code }))
  assert.throws(() => act(a, 'sell', { revision: before.revision, index: 0 }))
  assert.throws(() => act(a, 'kit', { revision: before.revision, code: kit }))
  assert.throws(() => ready(b, false))
  assert.equal(act(a).room.matchId, loading.room.matchId)
})

test('独立对局只能领取本人席位，房间码和另一个对局的编号不能作为入场凭证', (t) => {
  const { act, pair, start } = setup(t)
  const first = pair()
  const second = pair(c, d)
  const x = start()
  const y = start(c, d)
  assert.notEqual(x, y)
  const seat = (user, matchId) => act(user, 'seat', { matchId })
  for (const [user, id] of [
    [a, y],
    [b, y],
    [c, x],
    [d, x],
    [a, first],
    [c, second],
    [d, randomUUID()],
  ])
    assert.throws(() => seat(user, id))
  const seats = [seat(a, x), seat(b, x), seat(c, y), seat(d, y)]
  assert.equal(new Set(seats.map((s) => s.ticket)).size, 4)
  assert.notEqual(seats[0].seat, seats[1].seat)
  for (const [i, s] of seats.entries()) {
    assert.equal(s.code, i < 2 ? first : second)
    assert.equal(s.matchId, i < 2 ? x : y)
    assert.equal(s.count, 2)
    assert.ok(s.ticket)
    assert.ok(!Object.hasOwn(s, 'profile'))
  }
  for (const player of [a, b, c, d]) {
    const json = JSON.stringify(act(player))
    assert.ok(seats.every((s) => !json.includes(s.ticket)))
  }
})

test('候场超时释放对局名额与档案锁，旧席位失效，保留先前库存和穿戴', (t) => {
  const { act, pair, start, advance } = setup(t, { maxMatches: 1 })
  const paid = act(a, 'kit', { code: kit, revision: act(a).revision })
  const guest = act(b)
  pair()
  pair(c, d)
  const matchId = start()
  act(a, 'seat', { matchId })
  assert.throws(() => start(c, d))
  assert.equal(act(c).room.phase, 'lobby')
  advance(3010)
  for (const [who, old] of [
    [a, paid],
    [b, guest],
  ]) {
    const current = act(who)
    assert.equal(current.room.phase, 'lobby')
    assert.equal(current.room.matchId, null)
    assert.ok(current.room.members.every((m) => !m.ready))
    assert.deepEqual(current.profile, old.profile)
    assert.equal(current.revision, old.revision)
    assert.throws(() => act(who, 'seat', { matchId }))
  }
  const next = start(c, d)
  assert.notEqual(next, matchId)
  assert.ok(act(c, 'seat', { matchId: next }).ticket)
})

test('个人配装由服务端核价，余额不足、编码无效和旧版本请求没有部分写入', async (t) => {
  const { act, reopen } = setup(t)
  const before = act(a)
  const other = act(b)
  const price = kitQuote(before.profile, decodeKit(kit))
  assert.ok(price.ready)
  for (const code of ['DL2-24-43216633', 'DL2-99-99999999', null]) {
    assert.throws(() => act(a, 'kit', { code, revision: before.revision }))
    assert.deepEqual(act(a), before)
  }
  const purchase = { code: kit, revision: before.revision }
  const after = act(a, 'kit', purchase)
  assert.ok(after.revision > before.revision)
  assert.equal(after.profile.credits, before.profile.credits - price.cost)
  assert.deepEqual(after.profile.gear, decodeKit(kit).gear)
  assert.throws(() => act(a, 'kit', purchase))
  assert.throws(() => act(a, 'sell', { index: 0, revision: before.revision }))
  assert.deepEqual(act(a), after)
  assert.deepEqual(act(b), other)
  await reopen()
  assert.deepEqual(act(a), after)
  assert.deepEqual(act(b), other)
})

test('回收同名物资只出售指定格，拒绝旧版本、越界、字符串和批量选择', (t) => {
  const { act } = setup(t)
  const { revision, profile } = act(a)
  assert.equal(profile.stash[0], profile.stash[1])
  for (const index of [-1, profile.stash.length, '0', 'all', 0.5]) {
    assert.throws(() => act(a, 'sell', { revision, index }))
    assert.deepEqual(act(a).profile, profile)
  }
  const after = act(a, 'sell', { revision, index: 0 })
  assert.ok(after.revision > revision)
  assert.deepEqual(after.profile.stash, profile.stash.slice(1))
  assert.equal(after.profile.credits, profile.credits + items[profile.stash[0]][1])
  assert.throws(() => act(a, 'sell', { revision, index: 0 }))
  assert.deepEqual(act(a), after)
})

test('相邻收件不能被重复领取，入库保留来源与绑定状态', (t) => {
  const { act, profileFile } = setup(t)
  const store = openProfiles(profileFile)
  try {
    store.visit(a.id, (p) => p.inbox.push({ id: 'cell', bound: true, source: 'raid' }, { id: 'aid' }))
  } finally {
    store.close()
  }
  const { revision, profile } = act(a)
  assert.equal(profile.inbox.length, 2)
  const after = act(a, 'claim', { revision, index: 0 })
  assert.ok(after.revision > revision)
  assert.deepEqual(after.profile.stash, [...profile.stash, 'cell'])
  assert.deepEqual(after.profile.inbox, [{ id: 'aid' }])
  assert.equal(after.profile.layout.stash.at(-1).source, 'raid')
  assert.equal(after.profile.layout.stash.at(-1).bound, true)
  assert.throws(() => act(a, 'claim', { revision, index: 0 }))
  assert.deepEqual(act(a), after)
})

test('候场中关闭大厅再重开，未开局的角色不会被记为中断失利', async (t) => {
  const { act, pair, start, reopen } = setup(t)
  const before = [act(a), act(b)]
  pair()
  start()
  await reopen()
  assert.deepEqual([act(a), act(b)], before)
})

test('同一服务按全部在局玩家限制席位，加载期间退出返还容量且旧票失效', (t) => {
  const { act, pair, start } = setup(t, { maxPlayers: 3, maxMatches: 2 })
  pair()
  pair(c, d)
  const matchId = start()
  const seat = act(b, 'seat', { matchId })
  assert.throws(() => start(c, d), { status: 503 })
  assert.equal(act(a, 'leave').room, null)
  assert.equal(act(b).room.host, b.id)
  assert.equal(act(b).room.phase, 'lobby')
  assert.equal(act(b).profile.runs, 0)
  assert.throws(() => act(b, 'seat', { matchId }), { status: 403 })
  const id2 = start(c, d)
  assert.notEqual(act(d, 'seat', { matchId: id2 }).ticket, seat.ticket)
})

test('成员离线后清除准备，房主转交在线成员，长期离线者释放名额', (t) => {
  const { act, pair, ready, advance } = setup(t)
  const code = pair()
  ready(a)
  ready(b)
  advance(15000)
  act(b)
  advance(6000)
  const absent = act(b).room.members.find((m) => m.id === a.id)
  assert.equal(absent.online, false)
  assert.equal(absent.ready, false)
  assert.equal(act(b).room.host, a.id)
  for (let i = 0; i < 2; i++) {
    advance(15000)
    act(b)
  }
  assert.equal(act(b).room.host, b.id)
  assert.throws(() => act(b, 'start'))
  for (let i = 0; i < 5; i++) {
    advance(15000)
    act(b)
  }
  assert.deepEqual(
    act(b).room.members.map((m) => m.id),
    [b.id],
  )
  assert.equal(act(a).room, null)
  assert.equal(act(c, 'join', { code: code.toLowerCase() }).room.host, b.id)
})

test('准备后禁止在其他页面改装或回收，取消准备后允许修改', (t) => {
  const { act, pair, ready } = setup(t)
  pair()
  const { profile, revision } = ready(a)
  assert.throws(() => act(a, 'sell', { revision, index: 0 }))
  assert.throws(() => act(a, 'kit', { revision, code: kit }))
  assert.deepEqual(act(a).profile, profile)
  ready(a, false)
  assert.equal(act(a, 'sell', { revision, index: 0 }).profile.stash.length, profile.stash.length - 1)
})

test('部分成员被另一房间占用时拒绝开局，已经取得的档案锁一并释放', (t) => {
  const { act, pair, start, profileFile } = setup(t)
  pair()
  const before = act(a)
  const other = openProfiles(profileFile)
  try {
    other.acquire(b.id)
    assert.throws(() => start())
    assert.equal(act(a).room.phase, 'lobby')
    assert.equal(act(a).revision, before.revision)
    assert.deepEqual(other.acquire(a.id), before.profile)
  } finally {
    other.close()
  }
  assert.ok(start())
})

test('两个大厅实例共用档案库，旧页面不能按先前版本再次出售相同位置', async (t) => {
  const { act, profileFile } = setup(t)
  const { revision, profile } = act(a)
  const elsewhere = openLobby({ world, profileFile })
  try {
    const old = elsewhere.action(a, 'state')
    assert.equal(old.revision, revision)
    const sold = act(a, 'sell', { revision, index: 0 })
    assert.throws(() => elsewhere.action(a, 'sell', { revision: old.revision, index: 0 }))
    const reloaded = elsewhere.action(a, 'state')
    assert.deepEqual(reloaded, sold)
    assert.equal(reloaded.profile.stash.length, profile.stash.length - 1)
  } finally {
    await elsewhere.close()
  }
})

test('联机点选 35% 的同款护甲，拒绝锁定、他人、错栏及过期请求，重启后仍是原件', async (t) => {
  const { act, profileFile, reopen } = setup(t)
  const store = openProfiles(profileFile)
  const id = gearId('vest', 3)
  try {
    store.visit(a.id, (p) => {
      for (const condition of [35, 90, 64]) deposit(p, id, { condition, locked: condition === 64 })
      const at = p.layout.stash.at(-3)
      const life = at.condition
      delete at.condition
      at.condition = life
    })
    store.visit(b.id, (p) => deposit(p, id))
  } finally {
    store.close()
  }
  const start = act(a)
  const { revision, profile } = start
  const pos = profile.layout.stash
  const plan = outfit(profile)
  plan.gear.vest = 3
  const data = { code: encodeKit(plan), revision }
  const uid = pos.at(-3).uid
  for (const copies of [
    null,
    [],
    { vest: 0 },
    { vest: pos.at(-1).uid },
    { vest: act(b).profile.layout.stash.at(-1).uid },
    { weapon: uid },
    { unlisted: uid },
    { vest: profile.gearUids.weapon },
  ]) {
    assert.throws(() => act(a, 'kit', { ...data, copies }), /所选库存/)
    assert.deepEqual(act(a), start)
  }
  const order = { ...data, copies: { vest: uid } }
  const result = act(a, 'kit', order)
  assert.equal(result.profile.gearUids.vest, uid)
  assert.equal(result.profile.condition.vest, 35)
  assert.equal(result.profile.credits, profile.credits)
  assert.equal(result.profile.layout.stash.at(-2).condition, 90)
  assert.throws(() => act(a, 'kit', order), /仓库已更新/)
  await reopen()
  assert.deepEqual(act(a), result)
})
test('单件调整遵守房间准备锁，装入后不可重复提交或跨账号取下', (t) => {
  const { act, profileFile, pair, ready } = setup(t)
  const store = openProfiles(profileFile)
  try {
    store.visit(a.id, (q) => {
      deposit(q, gearId('weapon', 1))
      deposit(q, gearId('mag', 2))
    })
  } finally {
    store.close()
  }
  pair()
  const { profile, revision } = act(a)
  const [parent, child] = profile.layout.stash.slice(-2).map((p) => p.uid)
  const edit = { parent, changes: { mag: child }, revision }
  ready(a)
  assert.throws(() => act(a, 'workshop', edit), /取消准备/)
  ready(a, false)
  const after = act(a, 'workshop', edit)
  assert.equal(after.profile.layout.stash.at(-1).attached.mag.uid, child)
  assert.deepEqual(after.profile.gearUids, profile.gearUids)
  assert.equal(after.profile.credits, profile.credits)
  assert.throws(() => act(a, 'workshop', edit), /仓库已更新/)
  assert.throws(() => act(b, 'detach', { parent, child, revision: act(b).revision }))
  const res = act(a, 'detach', { parent, child, revision: after.revision })
  assert.equal(res.profile.layout.stash.at(-1).uid, child)
  assert.throws(() => act(a, 'detach', { parent, child, revision: res.revision }))
})

test('单件与整套模板分别存档，模板保存不取货，补购成色和价格由服务器复核', (t) => {
  const { act } = setup(t)
  const start = act(a)
  const draft = outfit(start.profile)
  draft.gear.helmet = 1
  draft.gear.optic = 2
  const orderLife = { helmet: 85 }
  const data = {
    weapon: 1,
    index: 0,
    code: encodeKit(draft),
    name: '山间',
    orderLife,
    revision: start.revision,
  }
  for (const bad of [
    { weapon: 4 },
    { index: 4 },
    { name: '<em>' },
    { orderLife: { helmet: 99 } },
    { code: '???' },
  ]) {
    assert.throws(() => act(a, 'template', { ...data, ...bad }))
  }
  const single = act(a, 'template', data)
  assert.equal(single.profile.credits, start.profile.credits)
  assert.deepEqual(single.profile.stash, start.profile.stash)
  assert.deepEqual(single.profile.gearUids, start.profile.gearUids)
  const row = single.profile.templates[1][0]
  assert.equal(decodeKit(row.code).gear.helmet, 0)
  assert.equal(decodeKit(row.code).gear.optic, 2)
  assert.ok(!row.orderLife)
  assert.throws(() => act(a, 'template', data))
  const saved = act(a, 'template', { ...data, weapon: 0, revision: single.revision })
  assert.deepEqual(saved.profile.templates[0][0].orderLife, orderLife)
  assert.equal(saved.profile.templates[1][0].code, row.code)
  assert.deepEqual(act(a).profile, saved.profile)
  const quote = kitQuote(saved.profile, { ...draft, orderLife })
  const request = { code: encodeKit(draft), revision: saved.revision, orderLife, cost: quote.cost }
  assert.throws(() => act(a, 'kit', { ...request, cost: 1 }))
  assert.throws(() => act(a, 'kit', { ...request, orderLife: { helmet: 3 } }))
  const bought = act(a, 'kit', request)
  assert.equal(bought.profile.condition.helmet, 85)
  assert.equal(bought.profile.credits, start.profile.credits - quote.cost)
})

test('整套出战方案在服务器按存档格形复核，伪造分区、错价和重复提交不能改变仓库', (t) => {
  const { act, profileFile } = setup(t)
  const db = openProfiles(profileFile)
  try {
    db.visit(a.id, (q) => {
      q.carrierLayout = 'divided'
      q.credits = 100000
    })
  } finally {
    db.close()
  }
  const { profile, revision } = act(a)
  const draft = outfit(profile)
  draft.gear.rig = 1
  const code = encodeKit(draft)
  const supplies = [
    ['pass', 'pocket', 4, 0],
    ['ammo', 'safe', 2, 2],
    ['plate', 'rig', 1, 0, 1],
  ]
  const row = { code, revision, name: '分区五', index: 4, weapon: 0, supplies }
  const wrong = { ...row, supplies: [['aid', 'rig', 0, 2]] }
  assert.throws(() => act(a, 'template', wrong), /方案/)
  assert.deepEqual(act(a).profile, profile)
  const saved = act(a, 'template', row)
  assert.deepEqual(saved.profile.templates[0][4].supplies, supplies)
  assert.deepEqual(saved.profile.stash, profile.stash)
  assert.equal(saved.profile.credits, profile.credits)
  const moves = [
    { from: 'shop', id: 'pass', to: 'pocket', at: { x: 4, y: 0 } },
    { from: 'stash', i: profile.stash.indexOf('ammo'), to: 'safe', at: { x: 2, y: 2 } },
    { from: 'stash', i: profile.stash.indexOf('plate'), to: 'rig', at: { x: 1, y: 0, rot: true } },
  ]
  const quote = kitQuote(saved.profile, { ...draft, moves })
  assert.ok(quote.ready)
  const order = { revision: saved.revision, code, moves, cost: quote.cost }
  for (const payload of [
    { cost: undefined },
    { cost: 0 },
    { appearance: { melee: -1, special: null } },
    { moves: [{ ...moves[0], to: 'rig', at: { x: 4, y: 2 } }] },
  ]) {
    assert.throws(() => act(a, 'kit', { ...order, ...payload }))
    assert.deepEqual(act(a).profile, saved.profile)
  }
  const next = act(a, 'kit', order)
  assert.equal(next.profile.credits, profile.credits - quote.cost)
  assert.equal(next.profile.layout.secured[0].x, 2)
  assert.equal(next.profile.layout.secured[0].y, 2)
  assert.equal(next.profile.layout.prepared[1].rot, true)
  assert.equal(next.profile.layout.prepared[0].bound, true)
  assert.throws(() => act(a, 'kit', order), /仓库已更新/)
  assert.deepEqual(act(a).profile, next.profile)
  const other = act(b)
  assert.throws(
    () => act(b, 'template', { ...row, carrierLayout: 'divided', revision: other.revision }),
    /方案/,
  )
  assert.deepEqual(act(b).profile, other.profile)
})
