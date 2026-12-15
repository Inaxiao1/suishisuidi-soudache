import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { openProfiles } from '../server/profiles.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { command } from '../src/simulation/protocol.js'
import { loadProfile } from '../src/application/profile.js'

const world = spillwayWorld()
function database(t) {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-profiles-'))
  const path = join(dir, 'local.sqlite')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const open = () => {
    const db = openProfiles(path)
    t.after(() => db.close())
    return db
  }
  return { path, open }
}
const fresh = () => loadProfile().profile
const create = (options = {}) => createRoom({ id: 'db', world, seed: 40, ...options })
const go = (r, n = 1) => {
  for (let i = 0; i < n; i++) r.step()
}
function act(r, peer, seq, type, args, code = 'ok') {
  assert.equal(peer.send(command('db', seq, type, args)), 'queued')
  go(r)
  assert.deepEqual(peer.read().receipts.at(-1), { seq, code })
}
const hook = (db) => ({ persist: db.commit, persistAll: db.commitAll })
const near = { x: -3.05, z: 27.96 }
const box = 'yard.south-supply'

test('独立进程按账号互斥，可同时占用不同账号，进程退出后租约自动释放', (t) => {
  const { path, open } = database(t)
  const first = open()
  const q = first.acquire('A')
  assert.throws(() => first.acquire('A'), /正在/)
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import {openProfiles} from '${new URL('../server/profiles.js', import.meta.url).href}'
    import assert from 'node:assert/strict'
    const db=openProfiles(process.argv[1])
    assert.throws(()=>db.acquire('A'),/正在/)
    const p=db.acquire('B')
    p.credits+=17
    assert.ok(db.commit('B',p))
    process.exit(0)
  `,
      path,
    ],
    { encoding: 'utf8' },
  )
  assert.equal(child.status, 0, child.stderr)
  const second = open()
  assert.equal(second.acquire('B').credits, q.credits + 17)
  first.close()
  const loaded = second.acquire('A')
  assert.equal(loaded.credits, q.credits)
  assert.equal(first.commit('A', q), false)
  assert.equal(second.commit('A', q), false)
})

test('候场退出不改库，开局后中断仅保留保险格，重新加载不重复结算', (t) => {
  const { open } = database(t)
  let db = open()
  const initial = db.acquire('a')
  create(hook(db)).admit('a', initial)
  assert.ok(initial.pending)
  db.close()
  db = open()
  const p = db.acquire('a')
  assert.equal(p.runs, 0)
  assert.equal(p.gear.weapon, 1)
  assert.equal(p.pending, undefined)
  const start = p.stash.slice()
  const room = create(hook(db))
  const side = room.admit('a', p, 0, near)
  act(room, side, 1, 'open', { box })
  go(room, 250)
  const item = side.read().search.items[0]
  act(room, side, 2, 'take', { box, index: 0, revision: 0 })
  act(room, side, 3, 'secure', { index: 0, inventory: 1 })
  db.close()
  for (let i = 0; i < 2; i++) {
    db = open()
    const restored = db.acquire('a')
    assert.equal(restored.runs, 1)
    assert.equal(restored.wins, 0)
    assert.equal(restored.gear.weapon, 0)
    assert.equal(restored.pending, undefined)
    assert.deepEqual(restored.stash, [...start, item])
    db.close()
  }
})

test('正常撤离只写一次，原对象、旧回调与重复批次不能覆盖下一局', (t) => {
  const { open } = database(t)
  const db = open()
  const initial = db.acquire('a')
  const room = create(hook(db))
  const gate = world.map.exits.find((e) => !e.mode)
  const peer = room.admit('a', initial, 0, gate)
  go(room, 300)
  assert.equal(peer.read().result.reason, 'extracted')
  assert.equal(db.commit('a', initial), false)
  const again = db.acquire('a')
  assert.equal(again.wins, 1)
  assert.equal(again.runs, 1)
  assert.equal(again.gear.weapon, 1)
  assert.equal(db.commit('a', initial), false)
  assert.equal(
    db.commitAll([
      ['a', again],
      ['a', again],
    ]),
    false,
  )
  assert.equal(db.commit('a', structuredClone(again)), false)
  const partner = open()
  assert.throws(() => partner.acquire('a'), /正在/)
  const room2 = create(hook(db))
  const peer2 = room2.admit('a', again)
  go(room2)
  const runId = again.pending.runId
  again.pending.runId = 'old-run'
  assert.equal(db.commit('a', again), false)
  again.pending.runId = runId
  act(room2, peer2, 1, 'abandon')
  const settled = partner.acquire('a')
  assert.equal(settled.wins, 1)
  assert.equal(settled.runs, 2)
  assert.equal(settled.pending, undefined)
})

test('多账号入场使用同一数据库事务，任一版本冲突会撤回整个批次', (t) => {
  const { open, path } = database(t)
  const db = open()
  const pa = db.acquire('a'),
    pb = db.acquire('b')
  const room = create(hook(db))
  const a = room.admit('a', pa)
  const b = room.admit('b', pb)
  const external = new DatabaseSync(path)
  try {
    external.exec("UPDATE room_profiles SET revision=revision+1 WHERE account='b'")
    go(room)
    for (const p of [a, b]) assert.equal(p.read().result.reason, 'storage')
    assert.equal(pa.gear.weapon, 1)
    assert.equal(pa.pending, undefined)
    assert.equal(pb.pending, undefined)
    const row = external.prepare("SELECT * FROM room_profiles WHERE account='a'").get()
    assert.equal(JSON.parse(row.data).pending, undefined)
    assert.equal(row.revision, 1)
  } finally {
    external.close()
  }
})

test('背包写入失败同时撤回容器变化，结算失败重试同一结果，空闲时步无磁盘回调', () => {
  let writes = 0,
    fail = false
  const persist = () => {
    writes++
    if (fail) throw Error('temporary failure')
    return true
  }
  const profile = fresh()
  const room = create({ persist })
  const p = room.admit('a', profile, 0, near)
  assert.equal(writes, 0)
  act(room, p, 1, 'open', { box })
  go(room, 215)
  assert.equal(writes, 1)
  const before = p.read().search
  const claim = { box, index: 0, revision: 0 }
  fail = true
  act(room, p, 2, 'take', claim, 'storage')
  assert.deepEqual(p.read().search, before)
  assert.deepEqual(p.read().self.bag, [])
  assert.equal(p.read().self.inventory, 0)
  fail = false
  act(room, p, 3, 'take', claim)
  fail = true
  act(room, p, 4, 'secure', { index: 0, inventory: 1 }, 'storage')
  assert.deepEqual(p.read().self.bag, [before.items[0]])
  assert.deepEqual(profile.pending.secured, [])
  fail = false
  act(room, p, 5, 'secure', { index: 0, inventory: 1 })
  const start = profile.stash.slice()
  fail = true
  act(room, p, 6, 'abandon')
  assert.equal(p.read().self.saving, true)
  assert.equal(profile.runs, 0)
  assert.deepEqual(profile.stash, start)
  const count = writes
  go(room, 14)
  assert.equal(writes, count)
  fail = false
  go(room, 1)
  assert.equal(p.read().result.reason, 'abandoned')
  assert.equal(profile.runs, 1)
  assert.deepEqual(profile.stash, [...start, before.items[0]])
  go(room, 100)
  assert.equal(writes, count + 1)
})

test('局时结束后仍按上限重试，持续写入失败不会宣告成功或把待恢复档案覆盖', () => {
  let calls = 0
  const room = create({ durationTicks: 2, persist: () => ++calls === 1 })
  const profile = fresh()
  const p = room.admit('a', profile)
  go(room, 100)
  assert.equal(calls, 4)
  assert.equal(p.read().result.reason, 'storage')
  assert.equal(p.read().result.win, false)
  assert.ok(profile.pending)
  assert.equal(profile.runs, 0)
  assert.equal(room.active, 0)
})

test('共库写锁超过旧重试期限，撤离结果保留到解锁，其他席位继续行动且不重复入账', (t) => {
  const { open, path } = database(t)
  const db = open()
  const room = create(hook(db))
  const profile = db.acquire('a')
  const gate = world.map.exits.find((e) => !e.mode)
  const a = room.admit('a', profile, 0, gate)
  const b = room.admit('b', db.acquire('b'))
  go(room, 299)
  const external = new DatabaseSync(path)
  try {
    external.exec('BEGIN IMMEDIATE')
    go(room, 180)
    assert.equal(a.read().self.saving, true)
    assert.equal(a.read().finished, false)
    assert.equal(profile.runs, 0)
    assert.equal(a.send(command('db', 1, 'abandon')), 'saving')
    act(room, b, 1, 'move', { dx: 0, dz: 1, run: false, crouch: false, yaw: 0 })
    external.exec('COMMIT')
    go(room, 60)
    assert.equal(a.read().result.reason, 'extracted')
    assert.equal(a.read().result.seconds, 5)
    assert.equal(room.active, 1)
    go(room, 180)
    const restored = db.acquire('a')
    assert.equal(restored.runs, 1)
    assert.equal(restored.wins, 1)
    assert.equal(restored.pending, undefined)
    assert.equal(restored.gear.weapon, 1)
  } finally {
    external.close()
  }
})

test('只有单席写入回调时，拒绝第二个持久化席位，避免部分档案被扣款', () => {
  const room = create({ persist: () => true })
  room.admit('a', fresh())
  const b = fresh()
  assert.throws(() => room.admit('b', b), /persistAll/)
  assert.equal(b.pending, undefined)
})
