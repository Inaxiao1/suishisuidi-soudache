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
import { command, isCommand } from '../src/simulation/protocol.js'
import { dividedCarrier } from '../src/compartments.js'
import { ensureCopies, identify } from '../src/equipmentCopies.js'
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

test('拖放只接受明确的随身分区、整数格位和版本，不接受客户端提交的物品属性', () => {
  const pick = { box, index: 0, revision: 0 }
  const point = { inventory: 0, to: 'pack', x: 1, y: 1, rot: false }
  const move = { index: 0, from: 'rig', ...point }
  const valid = (type, args) => isCommand(command('db', 1, type, args))
  assert.ok(valid('take', pick))
  assert.ok(valid('take', { ...pick, ...point }))
  assert.ok(valid('repack', move))
  for (const key of Object.keys(point)) {
    const partial = { ...point }
    delete partial[key]
    assert.ok(!valid('take', { ...pick, ...partial }))
  }
  for (const bad of [{ x: -1 }, { y: 1.2 }, { rot: 1 }, { to: 'stash' }, { id: 'aid' }, { bound: false }]) {
    assert.ok(!valid('take', { ...pick, ...point, ...bad }))
    assert.ok(!valid('repack', { ...move, ...bad }))
  }
  assert.ok(!valid('repack', { ...move, from: 'contents' }))
})

test('定格拾取与移位原子生效，跨隔断、抢先移动、存档失败时物资和格位保持不变', () => {
  let fail = false
  const room = create({ persist: () => !fail })
  const q = fresh()
  q.gear.rig = 1
  q.carrierLayout = dividedCarrier
  const peer = room.admit('a', q, 0, near)
  act(room, peer, 1, 'open', { box })
  const claim = { box, index: 0, revision: 0, inventory: 0, to: 'rig', x: 1, y: 0, rot: false }
  act(room, peer, 2, 'take', claim, 'hidden')
  go(room, 240)
  const before = peer.read().search
  assert.equal(before.items[0], 'cell')
  act(room, peer, 3, 'take', { ...claim, x: 0 }, 'full')
  act(room, peer, 4, 'take', { ...claim, to: 'pocket' }, 'full')
  act(room, peer, 5, 'take', { ...claim, inventory: 1 }, 'stale')
  fail = true
  act(room, peer, 6, 'take', { ...claim, to: 'safe' }, 'storage')
  assert.deepEqual(peer.read().search, before)
  assert.deepEqual(q.pending.secured, [])
  assert.equal(peer.read().self.inventory, 0)
  fail = false
  act(room, peer, 7, 'take', claim)
  const { self: picked, search } = peer.read()
  assert.equal(search.revision, 1)
  assert.equal(picked.layout.bag[0].x, 1)
  assert.equal(picked.layout.bag[0].source, 'raid')
  const move = { from: 'rig', index: 0, inventory: 1, to: 'safe', x: 2, y: 1, rot: true }
  act(room, peer, 8, 'take', { ...claim, inventory: 1, revision: 1 }, 'full')
  act(room, peer, 9, 'repack', { ...move, from: 'pack' }, 'stale')
  act(room, peer, 10, 'repack', { ...move, y: 2 }, 'denied')
  fail = true
  act(room, peer, 11, 'repack', move, 'storage')
  assert.deepEqual(peer.read().self.layout, picked.layout)
  assert.equal(peer.read().self.inventory, 1)
  assert.deepEqual(peer.read().search, search)
  fail = false
  act(room, peer, 12, 'repack', move)
  act(room, peer, 13, 'repack', move, 'stale')
  assert.deepEqual(q.pending.secured, ['cell'])
  assert.deepEqual(q.pending.layout.secured, [
    { ...picked.layout.bag[0], zone: 'safe', x: 2, y: 1, rot: true },
  ])
  assert.deepEqual(room.connect('a').read().self.layout, { bag: [], secured: q.pending.layout.secured })
})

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

for (const retry of [false, true]) {
  test('换装时档案库写锁，撤离保留每件装备的原始编号' + (retry ? '（重试换装）' : '（直接撤离）'), (t) => {
    const { open, path } = database(t)
    const db = open()
    const initial = db.acquire('a')
    initial.gear.vest = 1
    ensureCopies(initial)
    const original = initial.gearUids.vest
    const gate = world.map.exits.find((e) => !e.mode)
    const crate = { id: 'test.vest', x: gate.x + 1, z: gate.z, name: '工具箱', contents: ['modvest2'] }
    const room = create({
      ...hook(db),
      world: { ...world, populate: (seed) => ({ manifest: world.populate(seed).manifest, boxes: [crate] }) },
    })
    const peer = room.admit('a', initial, 0, gate)
    act(room, peer, 1, 'open', { box: crate.id })
    go(room, 150)
    const found = identify('modvest2', crate.layout.contents[0]).uid
    assert.ok(found && found !== original)
    act(room, peer, 2, 'take', { box: crate.id, index: 0, revision: 0 })
    const swap = { index: 0, inventory: 1 }
    const lock = new DatabaseSync(path)
    try {
      lock.exec('BEGIN IMMEDIATE')
      act(room, peer, 3, 'equip', swap, 'storage')
      lock.exec('COMMIT')
    } finally {
      lock.close()
    }
    assert.equal(peer.read().self.gear.vest, 1)
    assert.equal(peer.read().self.inventory, 1)
    if (retry) act(room, peer, 4, 'equip', swap)
    go(room, 270)
    assert.equal(peer.read().result.reason, 'extracted')
    const result = db.acquire('a')
    assert.equal(result.runs, 1)
    assert.equal(result.wins, 1)
    assert.equal(result.gear.vest, retry ? 2 : 1)
    assert.equal(result.gearUids.vest, retry ? found : original)
    assert.equal(result.stash.at(-1), retry ? 'modvest1' : 'modvest2')
    assert.equal(result.layout.stash.at(-1).uid, retry ? original : found)
  })
}

test('训练撤离和保险格不写回仓库、合约、战绩、装备编号与交易来源', (t) => {
  const { open } = database(t)
  const db = open()
  const before = db.visit('a')
  assert.throws(() => create({ practice: true, ...hook(db) }), /storage hooks/)
  const gate = world.map.exits.find((e) => !e.mode)
  const crate = { id: 'practice.box', x: gate.x + 1, z: gate.z, name: '补给箱', contents: ['gold', 'wire'] }
  const room = create({
    practice: true,
    world: { ...world, populate: (seed) => ({ manifest: world.populate(seed).manifest, boxes: [crate] }) },
  })
  const peer = room.admit('a', db.practiceCopy('a'), 0, gate)
  act(room, peer, 1, 'open', { box: crate.id })
  go(room, 190)
  act(room, peer, 2, 'take', { box: crate.id, index: 0, revision: 0 })
  act(room, peer, 3, 'secure', { index: 0, inventory: 1 })
  act(room, peer, 4, 'take', { box: crate.id, index: 0, revision: 1 })
  assert.deepEqual(peer.read().self.secured, ['gold'])
  assert.deepEqual(peer.read().self.bag, ['wire'])
  assert.deepEqual(open().visit('a'), before)
  go(room, 200)
  const { result } = peer.read()
  assert.equal(result.reason, 'extracted')
  assert.equal(result.practice, true)
  assert.equal(result.value, 0)
  assert.deepEqual(result.found, [])
  assert.deepEqual(open().visit('a'), before)
})

for (const win of [true, false]) {
  test('正式行动中手枪实物只结算一次 · ' + (win ? '撤离' : '放弃'), (t) => {
    const db = database(t).open()
    const actor = db.acquire('a')
    actor.gear.sidearm = 2
    ensureCopies(actor)
    const uid = actor.gearUids.sidearm
    assert.ok(uid)
    const room = create(hook(db))
    const peer = room.admit('a', actor, 0, world.map.exits.find((e) => !e.mode))
    act(room, peer, 1, 'switch', { slot: 2 })
    go(room, 22)
    assert.equal(peer.read().self.slot, 2)
    if (!win) peer.send(command('db', 2, 'abandon'))
    go(room, 320)
    const after = db.acquire('a')
    assert.equal(after.gear.sidearm, win ? 2 : 0)
    assert.equal(after.gearUids.sidearm, win ? uid : undefined)
    assert.equal(after.runs, 1)
    assert.equal(after.wins, Number(win))
  })
}

test('开局前可释放租约并撤回席位，开局后拒绝释放和撤回', (t) => {
  const { open } = database(t)
  const db = open()
  const pa = db.acquire('a')
  const pb = db.acquire('b')
  const room = create(hook(db))
  const peerA = room.admit('a', pa, 0, undefined, { squadId: 's1', name: '甲' })
  const peerB = room.admit('b', pb, 0, undefined, { squadId: 's1', name: '乙' })
  assert.ok(pa.pending)
  assert.equal(room.withdraw('a'), true)
  assert.equal(room.withdraw('a'), false)
  assert.equal(pa.pending, undefined)
  assert.equal(pa.runs, 0)
  assert.equal(peerA.read(), null)
  assert.equal(peerB.read().squad.length, 1)
  assert.equal(db.release('a'), true)
  assert.equal(db.release('a'), false)
  // Released lease can be reacquired immediately in the same or another store.
  const reacquired = open().acquire('a')
  assert.equal(reacquired.runs, 0)
  assert.equal(reacquired.pending, undefined)
  // Remaining seat deploys and steps cleanly; post-start withdraw/release are refused.
  go(room)
  assert.equal(room.tick, 1)
  assert.throws(() => room.withdraw('b'), /roster closed/)
  assert.equal(db.release('b'), false)
})
