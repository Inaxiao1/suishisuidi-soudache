import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ARENA_LOADOUTS,
  ARENA_REWARDS,
  ARENA_ZONES,
  arenaZoneById,
  buildArenaGear,
  clampArenaPosition,
  inArenaBounds,
  pickArenaLoadouts,
  pickStealthOpponent,
} from '../src/content/arena.js'
import {
  ARENA_START_RP,
  RANK_TIERS,
  botSkillFromRp,
  calculateArenaRankDelta,
  rankOf,
} from '../src/content/rank.js'
import { validGear } from '../src/kitCatalog.js'
import { spillwayWorld } from '../server/map.js'
import { clearLine, floorAt } from '../src/simulation/geometry.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { command } from '../src/simulation/protocol.js'
import { provisionRoom } from '../src/application/provision.js'
import { createMatchmaker } from '../server/matchmaking.js'
import { openLobby } from '../server/onlineLobby.js'
import { loadProfile } from '../src/application/profile.js'
import { openProfiles } from '../server/profiles.js'

const world = spillwayWorld()

test('全部竞技场热区出生点、信标、航点均合法，无开局直视敌/点且跑点对称', () => {
  const blocked = (x, y, z) => {
    const f = floorAt({ x, y: y + 0.5, z }, world.solids)
    return world.solids.local(x, z).some((b) => {
      if (b.water || b.basin || b.stairs || b.slope) return false
      return (
        x + 0.4 > b.left &&
        x - 0.4 < b.right &&
        z + 0.4 > b.top &&
        z - 0.4 < b.bottom &&
        f + 0.25 < b.y + b.h &&
        f + 1.75 > b.y
      )
    })
  }
  assert.equal(arenaZoneById('courtyard')?.id, 'twin', 'legacy courtyard alias resolves to twin')
  for (const z of ARENA_ZONES) {
    assert.equal(z.spawns.length, 2)
    for (const s of z.spawns) {
      assert.ok(inArenaBounds(z.bounds, s.x, s.z, s.y), `${z.id} spawn out of bounds`)
      assert.equal(blocked(s.x, s.y, s.z), false, `${z.id} spawn blocked`)
      assert.ok(Math.abs(floorAt({ x: s.x, y: s.y + 0.5, z: s.z }, world.solids) - s.y) < 0.2)
      assert.equal(
        clearLine({ x: s.x, y: s.y + 1.5, z: s.z }, { x: z.point.x, y: z.point.y + 1.5, z: z.point.z }, world.solids),
        false,
        `${z.id} spawn must not have tick-0 LOS to beacon`,
      )
    }
    const [a, b] = z.spawns
    assert.equal(
      clearLine({ x: a.x, y: a.y + 1.5, z: a.z }, { x: b.x, y: b.y + 1.5, z: b.z }, world.solids),
      false,
      `${z.id} spawns must not have tick-0 LOS`,
    )
    assert.ok(inArenaBounds(z.bounds, z.point.x, z.point.z, z.point.y), `${z.id} point out of bounds`)
    assert.equal(blocked(z.point.x, z.point.y, z.point.z), false, `${z.id} point blocked`)
    assert.ok(Array.isArray(z.waypoints) && z.waypoints.length >= 4, `${z.id} needs authored waypoints`)
    for (const wp of z.waypoints) {
      assert.ok(inArenaBounds(z.bounds, wp.x, wp.z, wp.y), `${z.id} waypoint out of bounds`)
      assert.equal(blocked(wp.x, wp.y, wp.z), false, `${z.id} waypoint (${wp.x},${wp.z}) blocked`)
    }
    // BFS walkable distance from Spawn A and Spawn B to Point must be within 1.5m.
    const W = Math.floor(z.bounds.maxX - z.bounds.minX) + 1
    const H = Math.floor(z.bounds.maxZ - z.bounds.minZ) + 1
    const grid = new Array(W * H)
    for (let gz = 0; gz < H; gz++) {
      for (let gx = 0; gx < W; gx++) {
        const x = z.bounds.minX + gx, pz = z.bounds.minZ + gz
        const f = floorAt({ x, y: a.y + 1.2, z: pz }, world.solids)
        let ok = Number.isFinite(f) && f >= z.bounds.minY && f <= z.bounds.maxY
        if (ok) {
          for (const o of world.solids.local(x, pz)) {
            if (x + 0.38 > o.left && x - 0.38 < o.right && pz + 0.38 > o.top && pz - 0.38 < o.bottom) {
              if ((o.water || o.basin) && f >= -1) { ok = false; break }
              if (!o.water && !o.basin && !o.stairs && !o.slope && f + 0.35 < o.y + o.h && f + 1.72 > o.y) { ok = false; break }
            }
          }
        }
        grid[gz * W + gx] = { ok, f }
      }
    }
    const bfs = (sx, sz) => {
      const d = new Float32Array(W * H).fill(Infinity)
      const x0 = Math.round(sx - z.bounds.minX), z0 = Math.round(sz - z.bounds.minZ)
      const q = [x0, z0]
      d[z0 * W + x0] = 0
      const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[-1,1,1.414],[1,-1,1.414],[-1,-1,1.414]]
      for (let h = 0; h < q.length; ) {
        const cx = q[h++], cz = q[h++], ci = cz * W + cx
        for (const [dx, dz, c] of dirs) {
          const nx = cx + dx, nz = cz + dz
          if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue
          const ni = nz * W + nx
          if (!grid[ni].ok || Math.abs(grid[ni].f - grid[ci].f) > 1.15) continue
          if (d[ci] + c < d[ni]) { d[ni] = d[ci] + c; q.push(nx, nz) }
        }
      }
      return d
    }
    const pi = Math.round(z.point.z - z.bounds.minZ) * W + Math.round(z.point.x - z.bounds.minX)
    const dA = bfs(a.x, a.z)[pi]
    const dB = bfs(b.x, b.z)[pi]
    assert.ok(Number.isFinite(dA) && Number.isFinite(dB), `${z.id} point must be reachable`)
    assert.ok(Math.abs(dA - dB) <= 1.5, `${z.id} arrival diff too large: A=${dA.toFixed(1)} B=${dB.toFixed(1)}`)
  }
})

test('排位段位体系、综合加减分公式与梯度 AI 难度单调性', () => {
  assert.equal(RANK_TIERS.length, 7)
  assert.equal(rankOf(0).tierId, 'bronze')
  assert.equal(rankOf(ARENA_START_RP).tierId, 'silver')
  assert.equal(rankOf(1500).tierId, 'gold')
  assert.equal(rankOf(1900).tierId, 'platinum')
  assert.equal(rankOf(2300).tierId, 'diamond')
  assert.equal(rankOf(2700).tierId, 'blackhawk')
  assert.equal(rankOf(3200).tierId, 'marshal')
  assert.equal(rankOf(3200).isTop, true)

  // Sharp 3:0 win with high accuracy & headshots > sloppy 3:2 win.
  const sharpWin = calculateArenaRankDelta({
    myRp: 1400, opponentRp: 1400, win: true, myScore: 3, enemyScore: 0, rounds: 3,
    shots: 30, hits: 14, headshots: 7, damageDealt: 510,
  })
  const sloppyWin = calculateArenaRankDelta({
    myRp: 1400, opponentRp: 1400, win: true, myScore: 3, enemyScore: 2, rounds: 5,
    shots: 80, hits: 10, headshots: 0, damageDealt: 360,
  })
  assert.ok(sharpWin.delta > sloppyWin.delta, `sharp ${sharpWin.delta} > sloppy ${sloppyWin.delta}`)
  assert.ok(sharpWin.breakdown.accuracy > 0 && sharpWin.breakdown.headshot > 0)

  // Upset win against +350 RP opponent awards more than beating -350 RP opponent.
  const upset = calculateArenaRankDelta({ myRp: 1400, opponentRp: 1750, win: true, myScore: 3, enemyScore: 1, rounds: 4, shots: 30, hits: 10, headshots: 2, damageDealt: 450 })
  const favorite = calculateArenaRankDelta({ myRp: 1400, opponentRp: 1050, win: true, myScore: 3, enemyScore: 1, rounds: 4, shots: 30, hits: 10, headshots: 2, damageDealt: 450 })
  assert.ok(upset.delta > favorite.delta)

  // Close valiant loss drops less than 0:3 stomped loss, yet every loss decreases RP.
  const closeLoss = calculateArenaRankDelta({
    myRp: 1400, opponentRp: 1400, win: false, myScore: 2, enemyScore: 3, rounds: 5,
    shots: 40, hits: 18, headshots: 7, damageDealt: 760,
  })
  const heavyLoss = calculateArenaRankDelta({
    myRp: 1400, opponentRp: 1400, win: false, myScore: 0, enemyScore: 3, rounds: 3,
    shots: 30, hits: 3, headshots: 0, damageDealt: 120,
  })
  assert.ok(closeLoss.delta < 0 && heavyLoss.delta < 0)
  assert.ok(closeLoss.delta > heavyLoss.delta, `closeLoss ${closeLoss.delta} > heavyLoss ${heavyLoss.delta}`)

  // Abandoning applies harsh penalty with zero performance mitigation.
  const abandon = calculateArenaRankDelta({ myRp: 1400, opponentRp: 1400, win: false, reason: 'abandoned', myScore: 2, enemyScore: 2, rounds: 4, shots: 40, hits: 20, headshots: 10, damageDealt: 700 })
  assert.ok(abandon.delta <= -24 && abandon.breakdown.abandon < 0 && abandon.breakdown.headshot === 0)

  // Anti-farm: fewer than 8 shots or 3 hits gives 0 accuracy/headshot bonus.
  const cheese = calculateArenaRankDelta({ myRp: 1400, opponentRp: 1400, win: true, myScore: 3, enemyScore: 2, rounds: 5, shots: 2, hits: 2, headshots: 2, damageDealt: 120 })
  assert.equal(cheese.breakdown.accuracy, 0)
  assert.equal(cheese.breakdown.headshot, 0)

  // AI difficulty scales monotonically with RP.
  const lowBot = botSkillFromRp(700)
  const midBot = botSkillFromRp(1600)
  const highBot = botSkillFromRp(2900)
  assert.ok(highBot.reactionMin < midBot.reactionMin && midBot.reactionMin < lowBot.reactionMin)
  assert.ok(highBot.inaccuracyMin < midBot.inaccuracyMin && midBot.inaccuracyMin < lowBot.inaccuracyMin)
  assert.ok(highBot.headAimChance > midBot.headAimChance && midBot.headAimChance > lowBot.headAimChance)

  // Stealth personas never expose AI/Bot wording and avoid colliding with human name.
  const persona = pickStealthOpponent(777, 1850, ['凌霜夜行'])
  assert.ok(!/模拟|ai|bot/i.test(persona.name), `stealth name leaked AI: ${persona.name}`)
  assert.ok(Math.abs(persona.rp - 1850) <= 120)
})

test('全部 10 套随机预设装备合法，5 回合抽取确定且不重复', () => {
  assert.equal(ARENA_LOADOUTS.length, 10)
  for (const preset of ARENA_LOADOUTS) {
    assert.equal(validGear(buildArenaGear(preset)), true, `invalid arena preset: ${preset.id}`)
  }
  const a = pickArenaLoadouts(12345, 5)
  const b = pickArenaLoadouts(12345, 5)
  assert.deepEqual(
    a.map((x) => x.id),
    b.map((x) => x.id),
  )
  assert.equal(new Set(a.map((x) => x.id)).size, 5)
})

test('BO5 竞技场完整流程：冻结期、换边、公平换枪保留皮肤、占点、边界、BO5 结算及零战损', () => {
  const rewards = []
  const fakeStore = {
    practiceCopy: (id) => ({
      ...loadProfile().profile,
      wornSkins: { m4a1: 'm4-storm' },
      livery: { pattern: 2, accent: 1 },
    }),
  }
  const room = provisionRoom(world, {
    roomId: 'arena-sim-1',
    seed: 20261220,
    store: fakeStore,
    arena: {
      zoneId: 'courtyard',
      rewardTier: 'pvp',
      prepSeconds: 1,
      roundSeconds: 6,
      intermissionSeconds: 0.5,
      captureActivateAt: 1,
      captureSeconds: 1,
    },
    squads: [
      { id: 's1', entry: 0, members: [{ name: '甲方' }] },
      { id: 's2', entry: 0, members: [{ name: '乙方' }] },
    ],
    accounts: ['u1', 'u2'],
    onArenaReward: (acct, credits, win) => rewards.push({ acct, credits, win }),
  })
  const p1 = room.connect('player-1')
  const p2 = room.connect('player-2')
  room.step()
  let s1 = p1.read()
  let s2 = p2.read()
  assert.equal(s1.arena.phase, 'prep')
  assert.equal(s1.arena.round, 1)
  assert.equal(s1.arena.loadoutId, s2.arena.loadoutId)
  // Cannot fire or open loot during prep.
  assert.equal(p1.send(command('arena-sim-1', 1, 'fire', { yaw: 0, pitch: 0 })), 'queued')
  assert.equal(p1.send(command('arena-sim-1', 2, 'open', { box: 'fake' })), 'queued')
  assert.equal(p1.send(command('arena-sim-1', 3, 'move', { dx: 0, dz: 1, run: false, crouch: false, yaw: 0, pitch: 0 })), 'queued')
  const startX = s1.self.x, startZ = s1.self.z
  for (let i = 0; i < 10; i++) room.step()
  s1 = p1.read()
  assert.equal(s1.receipts.find((r) => r.seq === 1)?.code, 'denied')
  assert.equal(s1.receipts.find((r) => r.seq === 2)?.code, 'denied')
  assert.equal(s1.self.x, startX)
  assert.equal(s1.self.z, startZ)

  // Bounds clamp test.
  const bounds = s1.arena.bounds
  const probe = { x: bounds.maxX + 5, z: bounds.minZ - 3, y: 0, vx: 3, vy: 0, vz: -3 }
  assert.equal(clampArenaPosition(bounds, probe, 0, 0, 0), true)
  assert.equal(probe.x, bounds.maxX)
  assert.equal(probe.z, bounds.minZ)
  assert.equal(probe.vx, 0)
  assert.equal(probe.vz, 0)

  // Advance past prep into fight.
  for (let i = 0; i < TICK_HZ; i++) room.step()
  s1 = p1.read()
  assert.equal(s1.arena.phase, 'fight')

  // Wait for capture beacon activation & let player 1 win by capturing on timeout/capture or walk there.
  // Actually let's check both draw/timeout and BO5 completion via forfeit for deterministic speed.
  for (let i = 0; i < TICK_HZ * 6; i++) room.step()
  s1 = p1.read()
  assert.ok(s1.arena.point.active || s1.arena.phase === 'roundEnd', 'capture beacon should activate during fight')

  // Wait until round 2 starts and confirm spawn sides swapped and loadout rotated.
  const r1Loadout = s1.arena.loadoutId
  const r1SpawnX = startX
  for (let i = 0; i < TICK_HZ * 2 && p1.read().arena.round < 2; i++) room.step()
  const r2 = p1.read()
  assert.equal(r2.arena.round, 2)
  assert.notEqual(r2.arena.loadoutId, r1Loadout, 'round 2 must rotate to a new random loadout')
  assert.notEqual(Math.round(r2.self.x), Math.round(r1SpawnX), 'spawn sides must swap on round 2')
  assert.deepEqual(r2.self.wornSkins, { m4a1: 'm4-storm' }, 'player weapon skin must persist across round rotation')

  // Abandon player-2 -> player-1 wins match by forfeit and gets pvp win reward.
  p2.send(command('arena-sim-1', 1, 'abandon'))
  for (let i = 0; i < 4; i++) room.step()
  const f1 = p1.read()
  const f2 = p2.read()
  assert.equal(f1.finished, true)
  assert.equal(f1.result.win, true)
  assert.equal(f1.result.arena.rewardCredits, ARENA_REWARDS.pvp.win)
  assert.equal(f2.finished, true)
  assert.equal(f2.result.win, false)
  assert.equal(f2.result.arena.rewardCredits, 0)
  assert.deepEqual(rewards, [{ acct: 'u1', credits: ARENA_REWARDS.pvp.win, win: true }])
})

test('1v1 AI 实战可正常启动并由 AI 驱动移动', () => {
  const room = provisionRoom(world, {
    roomId: 'arena-ai-1',
    seed: 999,
    arena: { zoneId: 'b1', rewardTier: 'ai', prepSeconds: 0.2 },
    squads: [{ id: 's1', entry: 0, members: [{ name: '玩家' }] }],
    botTeams: 1,
    accounts: ['u1'],
  })
  const peer = room.connect('player-1')
  room.step()
  let snap = peer.read()
  assert.equal(snap.arena.zoneId, 'b1')
  assert.equal(snap.players.length, 1)
  const bx0 = snap.players[0].x, bz0 = snap.players[0].z
  for (let i = 0; i < TICK_HZ * 2; i++) room.step()
  snap = peer.read()
  assert.equal(snap.arena.phase, 'fight')
  const moved = Math.hypot(snap.players[0].x - bx0, snap.players[0].z - bz0)
  assert.ok(moved > 0.5, `arena AI should move during fight, moved=${moved}`)
})

test('三个热区的补位对手都能换边后继续交战或占点，正常结束整场', () => {
  for (const zone of ARENA_ZONES) {
    const room = provisionRoom(world, {
      roomId: 'arena-ai-' + zone.id, seed: 17,
      arena: { zoneId: zone.id, rewardTier: 'ai', prepSeconds: 0.2 },
      squads: [{ id: 's1', entry: 0, members: [{ name: '守方' }] }],
      botTeams: 1, accounts: ['u1'],
    })
    const peer = room.connect('player-1')
    // Keep the human at spawn. Each bot must reach the objective or hunt down
    // the defender on both sides without waiting out the round timer.
    const wins = new Map()
    for (let tick = 0; tick < 290 * TICK_HZ && room.active; tick++) {
      room.step()
      if (tick % 12) continue
      const { arena } = peer.read()
      if (arena.phase === 'roundEnd') wins.set(arena.round, arena.lastReason)
    }
    assert.equal(room.active, 0, zone.id)
    const { result } = peer.read()
    assert.deepEqual([result.arena.myScore, result.arena.enemyScore], [0, 3], zone.id)
    assert.equal(wins.size, 3, zone.id)
    for (const reason of wins.values()) assert.ok(['eliminated', 'captured'].includes(reason), zone.id)
    peer.close()
  }
})

test('匹配器 duel 池：同段位秒开、跨段位动态扩窗、隐形兜底且不暴露倒计时', () => {
  let clock = 0
  const mm = createMatchmaker({ now: () => clock, waitMs: 60000, botWaitMs: 60000, duelBotWaitMs: 16000, draw: () => 0 })
  const d1 = { mode: 'duel', capacity: 1, rating: 1200 }
  const d2 = { mode: 'duel', capacity: 1, rating: 1280 }
  const dFar = { mode: 'duel', capacity: 1, rating: 1700 }
  const q1 = { mode: 'squad', capacity: 1 }

  mm.enqueue(d1)
  mm.enqueue(q1)
  assert.equal(mm.status(d1).limit, 2)
  assert.equal(mm.status(d1).fallbackIn, undefined, 'duel status must never leak AI fallback timer')
  assert.equal(mm.status(q1).fallbackIn, 60)
  assert.equal(mm.next(12), null)

  // Far-rating player (500 RP gap) does not match at t=1s, but close-rating player (80 RP gap) matches immediately.
  clock = 1000
  mm.enqueue(dFar)
  assert.equal(mm.next(12), null)
  mm.enqueue(d2)
  const pair = mm.next(12)
  assert.equal(pair.length, 2)
  assert.ok(pair.includes(d1) && pair.includes(d2))
  assert.equal(mm.pending(q1), true)
  mm.remove(d1, { launched: true })
  mm.remove(d2, { launched: true })
  mm.remove(dFar)

  // Two players 450 RP apart match once wait reaches 12s band (±650 RP).
  clock = 2000
  mm.enqueue(d1)
  mm.enqueue(dFar)
  assert.equal(mm.next(12), null)
  clock = 14000
  const expanded = mm.next(12)
  assert.equal(expanded.length, 2)
  mm.remove(d1, { launched: true })
  mm.remove(dFar, { launched: true })

  // Single duel player triggers silent fallback at 16s without triggering 60s squad player.
  clock = 20000
  mm.enqueue(d1)
  clock = 35999
  assert.equal(mm.next(12), null)
  clock = 36000
  const solo = mm.next(12)
  assert.deepEqual(solo, [d1])
})

test('在线大厅 1v1 公开匹配、好友约战换图、零战损与奖励幂等入账', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-arena-'))
  const file = join(dir, 'profiles.sqlite')
  try {
    let clock = 1000
    const lobby = openLobby({
      world,
      profileFile: file,
      now: () => clock,
      queueMs: 60000,
      botWaitMs: 60000,
    })
    const u1 = { id: 'a1', name: '选手甲' }
    const u2 = { id: 'a2', name: '选手乙' }
    const init1 = lobby.action(u1, 'state')
    const init2 = lobby.action(u2, 'state')
    const c1 = init1.profile.credits, c2 = init2.profile.credits
    const stash1 = structuredClone(init1.profile.stash)

    // 1. Public 1v1 queue: 2 players match immediately.
    const r1 = lobby.action(u1, 'create', { mode: 'duel', capacity: 1, launch: 'queue' })
    assert.equal(r1.room.phase, 'queued')
    const r2 = lobby.action(u2, 'create', { mode: 'duel', capacity: 1, launch: 'queue' })
    assert.equal(r2.room.phase, 'queued')
    lobby.sweep()
    const s1 = lobby.action(u1, 'state')
    const s2 = lobby.action(u2, 'state')
    assert.equal(s1.room.phase, 'loading')
    assert.equal(s1.room.matchId, s2.room.matchId)
    const seat1 = lobby.action(u1, 'seat', { matchId: s1.room.matchId })
    assert.equal(seat1.arena, true)
    assert.equal(seat1.practice, true)
    lobby.action(u1, 'leave', { matchId: s1.room.matchId })
    const canceled = lobby.action(u2, 'state')
    assert.equal(canceled.room.phase, 'lobby')
    assert.equal(canceled.room.matchId, null)
    assert.equal(canceled.room.members[0].ready, false)
    assert.equal(lobby.active(), 0)
    assert.throws(() => lobby.action(u2, 'seat', { matchId: s2.room.matchId }))
    lobby.action(u2, 'leave', { stamp: canceled.room.stamp })

    // 2. Private 6-char friend duel room + zone selection + credit check (stash untouched).
    const room1 = lobby.action(u1, 'create', { mode: 'duel', capacity: 2, arenaZone: 'twin' })
    assert.equal(room1.room.arenaZone, 'twin')
    const switched = lobby.action(u1, 'arenaZone', { arenaZone: 'canal', stamp: room1.room.stamp })
    assert.equal(switched.room.arenaZone, 'canal')
    const joined = lobby.action(u2, 'join', { code: room1.room.code })
    assert.equal(joined.room.members.length, 2)
    const rd1 = lobby.action(u1, 'ready', { ready: true, stamp: joined.room.stamp })
    const rd2 = lobby.action(u2, 'ready', { ready: true, stamp: rd1.room.stamp })
    const started = lobby.action(u1, 'start', { stamp: rd2.room.stamp })
    assert.equal(started.room.phase, 'loading')
    const seatA = lobby.action(u1, 'seat', { matchId: started.room.matchId })
    assert.equal(seatA.arena, true)

    // Simulate idempotent worker arenaReward event (ignored for local match) and verify real DB balance + stash.
    lobby.handleWorkerEvent({ type: 'arenaReward', matchId: started.room.matchId, account: 'a1', rewardCredits: 1500, win: true })
    const dbCheck = openProfiles(file)
    assert.equal(dbCheck.visit('a1').profile.credits, c1)
    assert.deepEqual(dbCheck.visit('a1').profile.stash, stash1)
    assert.equal(dbCheck.visit('a2').profile.credits, c2)
    dbCheck.close()

    await lobby.close()

    // 3. Real local 1v1 duel completion via onlineLobby grants credit reward without mutating stash.
    const lobby2 = openLobby({
      world,
      profileFile: file,
      now: () => clock,
      queueMs: 60000,
      botWaitMs: 60000,
    })
    const solo = lobby2.action(u1, 'create', { mode: 'duel', capacity: 1, launch: 'start' })
    assert.equal(solo.room.phase, 'loading')
    const soloSeat = lobby2.action(u1, 'seat', { matchId: solo.room.matchId })
    // Verify via a direct provisionRoom backed by openProfiles that reward grant updates credits & keeps stash intact.
    const verifyStore = openProfiles(file)
    const before = verifyStore.visit('a1').profile
    const duelRoom = provisionRoom(world, {
      roomId: 'reward-verify-1',
      seed: 42,
      store: {
        practiceCopy: (id) => verifyStore.practiceCopy(id),
      },
      arena: { zoneId: 'twin', rewardTier: 'pvp', ranked: true, ratings: { s1: 1000, 'ai-1': 1020 }, stealthName: '凌霜夜行', botRp: 1020, prepSeconds: 0.2 },
      squads: [{ id: 's1', entry: 0, members: [{ name: '选手甲' }] }],
      botTeams: 1,
      accounts: ['a1'],
      onArenaReward: (acct, credits, win, summary) => {
        verifyStore.visit(acct, (q) => {
          q.credits += credits
          if (q.career) q.career.xp = (q.career.xp || 0) + (win ? 80 : 35)
          if (summary?.ranked && summary?.rank) {
            q.arena.rp = summary.rank.afterRp
            q.arena.games += 1
          }
        }, { reason: 'arena.reward' })
      },
    })
    assert.ok(soloSeat.arena)
    const dp = duelRoom.connect('player-1')
    duelRoom.step()
    const preSnap = dp.read()
    assert.equal(preSnap.arena.enemyName, '凌霜夜行')
    assert.equal(preSnap.arena.ranked, true)
    // Abandon gives 0 credit reward, preserves stash, and deducts RP cleanly.
    dp.send(command('reward-verify-1', 1, 'abandon'))
    duelRoom.step()
    const endSnap = dp.read()
    assert.ok(endSnap.result?.arena?.rank?.delta <= -24)
    const afterAbandon = verifyStore.visit('a1').profile
    assert.equal(afterAbandon.credits, before.credits)
    assert.deepEqual(afterAbandon.stash, before.stash)
    assert.ok(afterAbandon.arena.rp < 1000 && afterAbandon.arena.games === 1)
    verifyStore.close()

    // 4. Online rank endpoint exposes sorted 1v1 arena leaderboard.
    lobby2.action(u1, 'leave', { matchId: solo.room.matchId })
    lobby2.action(u1, 'state')
    const rankResp = lobby2.action(u1, 'rank')
    assert.ok(rankResp.ranking?.arena, 'ranking.arena should be returned')
    assert.equal(rankResp.ranking.arena.mine.games, 1)
    assert.equal(rankResp.ranking.arena.list[0]?.name, '选手甲')
    await lobby2.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('1v1 实时增量帧持续同步开战、倒计时、占点、换边与新回合装备', async () => {
  const { serializeFrame, applyWireFrame } = await import('../src/simulation/replication.js')
  const room = provisionRoom(world, {
    roomId: 'arena-sync',
    seed: 20261220,
    arena: { zoneId: 'twin', prepSeconds: 1, roundSeconds: 3, captureActivateAt: 1, intermissionSeconds: 1 },
    squads: ['s1', 's2'].map(id => ({ id, entry: 0, members: [{ name: id }] })),
  })
  const peers = [room.connect('player-1'), room.connect('player-2')]
  const previous = [], clients = [], phases = new Set()
  let active = false
  for (let tick = 0; tick <= 6 * TICK_HZ; tick += 4) {
    if (tick) for (let i = 0; i < 4; i++) room.step()
    for (const [i, peer] of peers.entries()) {
      const state = peer.read()
      const packet = JSON.parse(serializeFrame(previous[i], state, new Map(), !!i).data)
      if (tick) assert.equal(packet.type, 'delta')
      clients[i] = applyWireFrame(clients[i], packet)
      assert.deepEqual(clients[i].arena, JSON.parse(JSON.stringify(state.arena)), '同步帧 ' + tick)
      if (tick === 8) assert.deepEqual(Object.keys(packet.arena), ['phaseTimer'])
      phases.add(clients[i].arena.phase)
      active ||= clients[i].arena.point.active
      previous[i] = state
    }
  }
  assert.deepEqual([...phases], ['prep', 'fight', 'roundEnd'])
  assert.ok(active)
  assert.equal(clients[0].arena.round, 2)
  for (const peer of peers) peer.close()
})

function duelFixture(arena, onArenaReward, graceTicks = 60) {
  const room = provisionRoom(world, {
    roomId: 'duel-test', seed: 7, graceTicks, onArenaReward,
    arena: { zoneId: 'b1', prepSeconds: 0.3, intermissionSeconds: 0.3, ranked: true, ...arena },
    squads: ['s1', 's2'].map(id => ({ id, entry: 0, members: [{ name: id }] })),
  })
  const peers = [room.connect('player-1'), room.connect('player-2')]
  const seq = [0, 0]
  const send = (i, type, fields) =>
    assert.equal(peers[i].send(command('duel-test', ++seq[i], type, fields)), 'queued')
  const step = (n = 1) => { for (let i = 0; i < n; i++) room.step() }
  return { room, peers, send, step }
}

test('B1 实战五回合，双方换边、掩体绕行、开火击杀与复活，决胜后退出不改变比分', () => {
  const receipts = []
  const { peers, step, send, room } = duelFixture({}, (...args) => receipts.push(args))
  const loadouts = new Set()
  for (let round = 1; round <= 5; round++) {
    step(18)
    const winner = (round - 1) % 2
    const start = peers.map(p => p.read())
    assert.equal(start[0].arena.round, round)
    assert.equal(start[0].arena.phase, 'fight')
    assert.equal(start[winner].self.x, -28)
    assert.equal(start[1 - winner].self.x, 28)
    assert.deepEqual(start[0].self.gear, start[1].self.gear)
    for (const { self } of start) {
      assert.equal(self.hp, self.maxHp)
      assert.equal(self.armor, self.maxArmor)
      assert.equal(self.ammo, self.magSize)
      assert.equal(self.heal + self.reload + self.slide, 0)
      assert.deepEqual(self.bag, [])
    }
    loadouts.add(start[0].arena.loadoutId)
    const route = [0, 0]
    for (let n = 0; n < 320; n++) {
      const states = peers.map(p => p.read())
      if (states[0].arena.phase === 'roundEnd') break
      if (n === 35 && round === 2) {
        peers[1].close()
        peers[1] = room.connect('player-2')
        assert.equal(peers[1].read().arena.round, 2)
      }
      for (const i of [0, 1]) {
        const { x, z, ammo } = states[i].self
        const side = i === winner ? -1 : 1
        const [tx, tz] = [[14 * side, -119], [14 * side, -110], [2 * side, -110]][route[i]] ?? [x, z]
        const d = Math.hypot(x - tx, z - tz)
        if (d < 0.65 && route[i] < 3) route[i]++
        if (route[i] < 3) {
          send(i, 'move', { dx: 0, dz: 1, run: true, crouch: false, yaw: Math.atan2(x - tx, z - tz) })
        } else {
          const target = states[1 - i].self
          const pose = { yaw: Math.atan2(x - target.x, z - target.z), pitch: -0.08 }
          if (i === winner && route[1 - i] === 3 && n % 3 === 0) send(i, ammo ? 'fire' : 'reload', ammo ? pose : {})
          else send(i, 'move', { dx: 0, dz: 0, run: false, crouch: false, aim: true, ...pose })
        }
      }
      step(6)
    }
    const end = peers.map(p => p.read())
    assert.equal(end[winner].arena.lastReason, 'eliminated', JSON.stringify(end.map(s => [s.self.x, s.self.y, s.self.z, s.self.hp, s.arena.phase])))
    assert.equal(end[1 - winner].self.hp, 0)
    assert.equal(end[winner].arena.myScore, Math.ceil(round / 2))
    if (round === 5) send(winner, 'abandon')
    step(Math.round(end[winner].arena.phaseTimer * TICK_HZ))
  }
  assert.equal(loadouts.size, 5)
  assert.equal(room.active, 0)
  const [a, b] = peers.map(p => p.read().result)
  assert.deepEqual([a.win, b.win, a.arena.myScore, b.arena.myScore], [true, false, 3, 2])
  assert.equal(a.arena.rounds, 5)
  assert.ok(a.arena.stats.hits > 0 && b.arena.stats.hits > 0)
  step(120)
  assert.equal(receipts.length, 2)
})

test('五轮平局按时结束，不刷积分或奖励，断线超时单独判负', () => {
  const { peers, step, room } = duelFixture({ roundSeconds: 0.3 }, () => assert.fail('平局不发奖'))
  step(400)
  assert.equal(room.active, 0)
  for (const peer of peers) {
    const { result } = peer.read()
    assert.equal(result.reason, 'draw')
    assert.equal(result.arena.rounds, 5)
    assert.equal(result.arena.rank, null)
    assert.equal(result.arena.rewardCredits, 0)
  }
  const other = duelFixture({})
  other.step(30)
  other.peers[0].close()
  other.step(59)
  assert.equal(other.room.active, 2)
  other.step()
  assert.equal(other.peers[1].read().result.win, true)
  assert.equal(other.room.connect('player-1').read().result.reason, 'disconnected')
})

test('约战首回合前退出或断线只记胜负，不生成货币，排位弃赛规则仍生效', () => {
  for (const mode of ['quit', 'timeout', 'ranked']) {
    const ranked = mode === 'ranked'
    const paid = []
    const { peers, step, send } = duelFixture({ ranked, rewardTier: ranked ? 'pvp' : 'private' },
      (_, amount) => paid.push(amount))
    step(mode === 'quit' ? 2 : 30)
    if (mode === 'timeout') peers[1].close()
    else send(1, 'abandon')
    step(75)
    const { result } = peers[0].read()
    assert.equal(result.win, true)
    assert.equal(result.reason, 'victory')
    assert.equal(result.arena.forfeit, true)
    assert.equal(result.arena.rounds, 0)
    assert.equal(result.arena.rewardCredits, ranked ? ARENA_REWARDS.pvp.win : 0)
    assert.deepEqual(paid, ranked ? [0, ARENA_REWARDS.pvp.win] : [])
  }
})

test('竞技场禁用装备移动、交换和丢弃，回合配装不进入地面容器', () => {
  const { peers, step, send } = duelFixture({})
  step(20)
  const { inventory, gear } = peers[0].read().self
  send(0, 'swap', { src: { key: 'equipped', slot: 'weapon' }, dst: { key: 'ground' }, inventory })
  send(0, 'gear', { from: 'equipped', slot: 'weapon', inventory, to: 'pack', x: 0, y: 0, rot: false })
  step(2)
  const next = peers[0].read()
  assert.deepEqual(next.receipts.map(r => r.code), ['denied', 'denied'])
  assert.deepEqual(next.self.gear, gear)
  assert.deepEqual(next.containers, [])
})

test('约战换图取消双方准备，排位等待可取消，独自排队满 16 秒补位且不影响仓库', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'duel-match-'))
  let now = 1000
  const lobby = openLobby({ world, profileFile: join(dir, 'players.sqlite'), now: () => now })
  t.after(async () => { await lobby.close(); rmSync(dir, { force: true, recursive: true }) })
  const a = { id: 'u1', name: '春山' }, b = { id: 'u2', name: '夏雨' }
  const { room, profile } = lobby.action(a, 'create', { mode: 'duel', capacity: 2 })
  lobby.action(a, 'ready', { ready: true })
  assert.throws(() => lobby.action(a, 'start'), /等待好友/)
  lobby.action(b, 'join', { code: room.code })
  lobby.action(b, 'ready', { ready: true })
  const next = lobby.action(a, 'arenaZone', { arenaZone: 'b1' })
  assert.ok(next.room.members.every(m => !m.ready))
  assert.throws(() => lobby.action(a, 'start'), /准备/)
  for (const user of [a, b]) lobby.action(user, 'leave')
  const duel = { mode: 'duel', capacity: 1, launch: 'queue', arenaZone: 'b1' }
  const first = lobby.action(a, 'create', duel)
  assert.equal(first.room.arenaZone, 'random')
  assert.equal(lobby.action(a, 'dequeue').room, null)
  lobby.action(a, 'create', duel)
  now += 15999
  lobby.sweep()
  assert.equal(lobby.action(a, 'state').room.phase, 'queued')
  now++
  lobby.sweep()
  const found = lobby.action(a, 'state').room
  assert.equal(found.phase, 'loading')
  assert.equal(found.matchPlayers, 2)
  assert.equal(lobby.action(a, 'seat', { matchId: found.matchId }).count, 1)
  assert.deepEqual(lobby.action(a, 'leave', { matchId: found.matchId }).profile, profile)
})
