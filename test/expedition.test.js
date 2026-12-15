import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile, PROFILE_VERSION, PROFILE_KEY } from '../src/application/profile.js'
import { beginRun, saveRun, finishRun } from '../src/application/expedition.js'
import { localProfile } from '../src/adapters/localProfile.js'
import { newPlayer } from '../src/simulation/player.js'
import { buildCharacters, characterSource, characterOf } from '../src/content/characters.js'
import { STEP, createFrameClock } from '../src/simulation/timing.js'
import { advanceMovement } from '../src/simulation/locomotion.js'
import { SpatialGrid } from '../src/simulation/spatial.js'
import { inReach, nearbyRelay, OBSERVATION_RADIUS, LOOT_RADIUS } from '../src/simulation/interaction.js'
import { takeLoot } from '../src/simulation/loot.js'
function memory(bytes = null) {
  let changes = 0
  return {
    get changes() {
      return changes
    },
    getItem(key) {
      assert.equal(key, PROFILE_KEY)
      return bytes
    },
    setItem(key, next) {
      assert.equal(key, PROFILE_KEY)
      bytes = next
      changes++
    },
  }
}
test('旧档升级不改原对象，离线存储拒绝并发覆盖、损坏数据和未知版本', () => {
  const { profile: q } = loadProfile()
  delete q.schemaVersion
  delete q.characterId
  const bytes = JSON.stringify(q)
  const storage = memory(bytes),
    repo = localProfile(() => storage)
  const { profile } = repo.open()
  assert.equal(profile.schemaVersion, PROFILE_VERSION)
  assert.equal(profile.characterId, 'falcon')
  assert.equal(repo.save(profile), 'saved')
  assert.equal(repo.save(profile), 'saved')
  assert.equal(storage.changes, 1)
  storage.setItem(PROFILE_KEY, bytes)
  assert.equal(repo.save(profile), 'conflict')
  assert.equal(storage.getItem(PROFILE_KEY), bytes)
  for (const raw of ['null', '{bad', JSON.stringify({ ...q, schemaVersion: PROFILE_VERSION + 1 })]) {
    const file = memory(raw),
      bad = localProfile(() => file)
    assert.throws(() => bad.open())
    assert.equal(bad.save(profile), 'incompatible')
    assert.equal(file.changes, 0)
  }
  const blocked = localProfile(() => {
    throw Error()
  })
  assert.ok(blocked.open().profile)
  assert.equal(blocked.save(q), 'offline')
})
test('受损计数和未知条目在转换之前被拒绝，源数据仍可恢复', () => {
  const { profile: q } = loadProfile()
  for (const change of [
    { levels: [] },
    { levels: [0, 1, -1, 1] },
    { credits: '1234' },
    { gear: { weapon: 100 } },
    { stash: ['unknown'] },
    { characterId: 'retired' },
  ]) {
    const bytes = JSON.stringify({ ...q, ...change })
    const store = memory(bytes),
      repo = localProfile(() => store)
    assert.throws(() => repo.open())
    assert.equal(repo.save(q), 'incompatible')
    assert.equal(store.getItem(PROFILE_KEY), bytes)
  }
})
test('在线重连与离线中断恢复分开，旧局回调不能结算新局或重复发奖', () => {
  const { profile: q } = loadProfile()
  const p = newPlayer(q)
  const runId = beginRun(q, p)
  assert.throws(() => beginRun(q, newPlayer(q)))
  p.secured = ['wire']
  p.layout.secured = [{ x: 0, y: 0, zone: 'safe' }]
  assert.equal(saveRun(q, p), true)
  const saved = structuredClone(q)
  assert.equal(loadProfile(saved).profile.pending.runId, runId)
  const { profile: restored, interrupted } = loadProfile(saved, { recover: true })
  assert.deepEqual(interrupted.recovered, ['wire'])
  assert.equal(restored.runs, 1)
  assert.equal(loadProfile(restored, { recover: true }).interrupted, null)
  assert.deepEqual(q, saved)
  const result = finishRun(q, p, true)
  assert.equal(result.runId, runId)
  assert.equal(finishRun(q, p, true), null)
  assert.throws(() => beginRun(q, p), /独立角色/)
  assert.equal(q.wins, 1)
  const next = newPlayer(q)
  assert.notEqual(beginRun(q, next), runId)
  const before = structuredClone(q)
  assert.equal(saveRun(q, p), false)
  assert.equal(finishRun(q, p, false), null)
  assert.deepEqual(q, before)
  assert.equal(finishRun(q, next, false).win, false)
  assert.equal(q.runs, 2)
})
test('角色定义可扩展，多个对局实例互不共享可变字段', () => {
  const copy = { ...characterSource[0], id: 'sample', name: '样例', maxHp: 108 }
  const roster = buildCharacters([...characterSource, copy])
  copy.maxHp = 115
  assert.equal(roster.sample.maxHp, 108)
  assert.throws(() => buildCharacters([...characterSource, { ...copy, height: -1 }]))
  assert.throws(() => buildCharacters([...characterSource, copy, copy]))
  const { profile } = loadProfile()
  const a = newPlayer(profile),
    b = newPlayer(profile)
  assert.equal(characterOf(a).height, a.height)
  a.gear.weapon = 0
  a.bag.push('cell')
  a.hp = 1
  assert.equal(b.gear.weapon, 1)
  assert.equal(profile.gear.weapon, 1)
  assert.equal(b.bag.length, 0)
  assert.equal(b.hp, b.maxHp)
})
test('30、60、144 Hz 画面使用相同 60 Hz 规则，低帧有界追赶且结束时立即停止', () => {
  const q = loadProfile().profile
  function simulate(fps) {
    const player = newPlayer(q),
      clock = createFrameClock()
    let ticks = 0
    for (let i = 0; i < fps * 2; i++)
      clock.advance(1 / fps, (dt) => {
        assert.equal(dt, STEP)
        ticks++
        advanceMovement(player, [], dt, { dx: 1, dz: 1 })
      })
    assert.equal(ticks, 120)
    return [player.x, player.y, player.z, player.phase, player.stamina]
  }
  assert.deepEqual(simulate(30), simulate(60))
  assert.deepEqual(simulate(144), simulate(60))
  const clock = createFrameClock()
  assert.equal(
    clock.advance(2, () => {}),
    8,
  )
  assert.equal(
    clock.advance(0.1, () => false),
    1,
  )
  assert.equal(
    clock.advance(0, () => {}),
    0,
  )
  assert.throws(() => clock.advance(NaN, () => {}))
})
test('负坐标、跨区移动和删除后的范围查询与逐个测距结果一致', () => {
  const grid = new SpatialGrid(16),
    all = Array.from({ length: 400 }, (_, i) => ({ x: (i % 20) * 5 - 50, z: Math.floor(i / 20) * 5 - 50 }))
  all.forEach((v) => grid.update(v))
  for (let i = 0; i < 60; i++) {
    const p = all[i]
    p.x += 90
    p.z -= 3
    grid.update(p)
  }
  grid.remove(all.pop())
  const pos = { x: -16, z: 0 }
  for (const r of [0, 1, 15, 16, 24, 300])
    assert.deepEqual(
      grid.around(pos, r),
      all.filter((p) => Math.hypot(p.x - pos.x, p.z - pos.z) <= r),
    )
})

test('近处交互和远距离观察都核对楼层及遮挡，过期版本不会误取最后一格', () => {
  const p = { x: 0, z: 0, y: 0, height: 1.69 }
  const box = { x: 2, z: 0, base: 0 }
  const wall = { left: 0.5, right: 1, top: -1, bottom: 1, y: 0, h: 3 }
  assert.equal(inReach(p, box, []), true)
  assert.equal(inReach(p, box, [wall]), false)
  assert.equal(inReach(p, box, [wall], OBSERVATION_RADIUS), false)
  assert.equal(inReach(p, { ...box, base: 4.2 }, []), false)
  assert.equal(inReach(p, { ...box, x: LOOT_RADIUS }, []), false)
  assert.equal(inReach(p, { ...box, x: LOOT_RADIUS }, [], OBSERVATION_RADIUS), true)
  assert.equal(nearbyRelay(p, [{ x: 0, z: 0, y: -6 }]), undefined)
  const emptied = { opened: true, revision: 1, revealed: 0, contents: [] }
  assert.equal(takeLoot(p, emptied, 0, 0), 'stale')
  assert.equal(takeLoot(p, emptied, 0, 1), 'hidden')
})
