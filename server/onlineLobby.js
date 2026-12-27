import { visibleSkins } from '../src/content/weaponSkins.js'
import { arenaZoneById, pickStealthOpponent } from '../src/content/arena.js'
import { ARENA_START_RP, normalizeArenaStats } from '../src/content/rank.js'
import { edit } from '../src/application/editProfile.js'
import { programs as programConfig, offerings, settleCareer, rollTicket, redeem } from './career.js'
import { createMatchmaker } from './matchmaking.js'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { openProfiles } from './profiles.js'
import { provision } from './roster.js'
import { attachGateway } from './gateway.js'
import { createWorkerPool } from './workerPool.js'
import { TICK_HZ, reconnectSeconds } from '../src/simulation/timing.js'

const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const invite = () => Array.from({ length: 6 }, () => letters[randomInt(letters.length)]).join('')
function fail(message, status = 409) {
  throw Object.assign(new Error(message), { status })
}

// The room code only locates a waiting lobby. A user belongs to at most one
// party. Deployment creates a new match ID and privately mapped seats, all
// of which are discarded before the next vote on the same invitation.
export function openLobby({
  world,
  profileFile,
  now = Date.now,
  loadMs = 180000,
  readyWaitMs = Math.min(loadMs, 60000),
  maxPlayers = 48,
  maxMatches = 6,
  queueMs,
  botWaitMs,
  workers = [],
  nodeToken = '',
  workerPollMs = 5000,
  programs = programConfig(),
}) {
  const pool = createWorkerPool({ workers, nodeToken, pollMs: workerPollMs, now })
  let draining = false
  const profiles = openProfiles(profileFile, { trading: true, now })
  const invites = new Map()
  function invitation(id) {
    const entry = invites.get(id)
    if (!entry) return null
    const { r, from, until } = entry
    if (
      now() >= until ||
      byUser.has(id) ||
      byUser.get(from) !== r ||
      r.match ||
      queue.pending(r) ||
      r.members.size >= r.capacity
    ) {
      invites.delete(id)
      return null
    }
    return entry
  }
  function describe(state) {
    if (!state.profile) return state
    const { user, profile } = state
    const rev = profiles.social.note(user, profile)
    const item = invitation(user.id)
    return {
      ...state,
      hub: {
        ...offerings(profile, user, programs(), now()),
        rev,
        contacts: profiles.social.contacts(user.id),
        invitation: item ? { id: item.id, name: item.name, until: item.until, ...(item.r.mode === 'duel' && { duel: true }) } : null,
      },
    }
  }
  const rooms = new Map()
  const byUser = new Map()
  const matches = new Set()
  const closing = new Set()
  const queue = createMatchmaker({ now, waitMs: queueMs, botWaitMs })
  const online = (m) => now() - m.last <= 20000
  const prepared = (r) => [...r.members.values()].every((m) => online(m) && m.ready)
  const localUsage = () => {
    let count = 0,
      players = 0
    for (const match of matches) {
      if (!match.remote) {
        count++
        players += match.players
      }
    }
    return { matches: count, players, maxMatches, maxPlayers }
  }
  const remoteUsage = (workerId) => {
    let count = 0,
      players = 0
    for (const match of matches) {
      if (match.remote?.worker.id === workerId) {
        count++
        players += match.players
      }
    }
    return { matches: count, players }
  }
  const allMultiNode = (parties) => parties.every((r) => [...r.members.values()].every((m) => m.multiNode))
  const remaining = () => maxPlayers - localUsage().players

  // A party is retained after the match. Retire only its current binding:
  // the same party may already be in a new game when another team finishes.
  function release(r, match, notice = '') {
    if (r.match !== match) return
    r.match = null
    // A finished solo action has no party to reunite. Keep real parties and
    // preserve the recovery notice if loading timed out.
    if ((r.mode === 'squad' || r.mode === 'duel') && r.capacity === 1 && !notice) {
      if (byUser.get(r.host) === r) remove(r, r.host)
      return
    }
    r.notice = notice
    r.stamp = randomUUID()
    for (const m of r.members.values()) {
      m.ready = false
      m.last = now()
      m.preview = null
    }
  }
  function finish(match, notice = '') {
    if (!matches.delete(match)) return
    for (const r of match.parties) release(r, match, notice)
    const task = match.gateway.close()
    closing.add(task)
    task.finally(() => closing.delete(task))
    match.store.close()
  }
  function cancel(r, notice = '') {
    if (!queue.remove(r)) return
    r.notice = notice
    r.stamp = randomUUID()
  }
  function remove(r, id) {
    cancel(r, '有成员离队，匹配已取消')
    r.stamp = randomUUID()
    byUser.delete(id)
    r.members.delete(id)
    if (!r.members.size) rooms.delete(r.code)
    else if (r.host === id) r.host = r.members.keys().next().value
  }
  function add(r, user, multiNode = false) {
    r.stamp = randomUUID()
    r.members.set(user.id, { id: user.id, name: user.name, last: now(), ready: false, multiNode: !!multiNode })
    byUser.set(user.id, r)
  }
  function settled(match, id) {
    if (!match) return false
    const entry = match.seats.get(id)
    if (!entry) return true
    return match.remote ? match.remote.settled.has(id) : match.room.settled(entry.seat)
  }
  function pruneParties(match, notice = '', { leaveRoom = null } = {}) {
    const remainingParties = []
    for (const party of match.parties) {
      const active = [...party.members.keys()].some((mId) => match.seats.has(mId))
      if (active) {
        if (!leaveRoom && [...party.members.keys()].some((mId) => match.dropped.has(mId))) {
          party.stamp = randomUUID()
        }
        remainingParties.push(party)
      } else if (party.members.size) {
        release(party, match, notice)
      } else {
        party.match = null
      }
    }
    match.parties = remainingParties
  }
  function applyConfirmedDrop(match, actors, { notice = '', forLeave = false } = {}) {
    const droppedSet = new Set(actors)
    const removed = []
    for (const [userId, entry] of match.seats) {
      if (!droppedSet.has(entry.seat)) continue
      if (match.remote?.deployedAccounts.has(userId)) continue
      removed.push([userId, entry])
    }
    if (!removed.length) return
    if (!forLeave && match.arena && match.seats.size > 1) {
      finish(match, notice || '对手退出候场，对局已取消，不计积分')
      return
    }
    if (!forLeave && removed.length === match.seats.size) {
      finish(match, notice)
      return
    }
    for (const [userId] of removed) {
      match.store.release(userId)
      match.remote?.leased.delete(userId)
      match.seats.delete(userId)
      match.dropped.add(userId)
      match.players = Math.max(0, match.players - 1)
    }
    if (!forLeave) pruneParties(match, notice)
  }
  function requestRemoteDrop(match, userIds, { notice = '', onlyDisconnected = false, cancelAll = false } = {}) {
    const remote = match.remote
    if (!remote || remote.aborted || remote.status !== 'active' || remote.dropInFlight) return
    const actors = cancelAll
      ? [...match.seats.values()].map((s) => s.seat)
      : userIds.map((id) => match.seats.get(id)?.seat).filter(Boolean)
    if (!actors.length) return
    remote.dropInFlight = true
    pool
      .dropSeats(remote.worker, match.id, actors, { onlyDisconnected, cancelAll })
      .then((res) => {
        if (remote.aborted || !matches.has(match)) return
        if (Array.isArray(res?.connected)) {
          remote.connected = new Set(res.connected.filter((a) => typeof a === 'string'))
        }
        if (res?.started) {
          match.phase = 'playing'
          return
        }
        const dropped = Array.isArray(res?.dropped) ? res.dropped : actors
        if (dropped.length) {
          applyConfirmedDrop(match, dropped, { notice })
        }
        if (res?.postStarted && matches.has(match)) {
          match.phase = 'playing'
        } else if (
          !dropped.length &&
          matches.has(match) &&
          match.phase === 'loading' &&
          match.seats.size > 0 &&
          [...match.seats.values()].every((s) => remote.connected.has(s.seat))
        ) {
          match.gateway.start()
        }
      })
      .catch(() => {})
      .finally(() => {
        remote.dropInFlight = false
      })
  }
  function withdrawLoading(match, userIds, { leaveRoom = null, notice = '' } = {}) {
    if (match.phase !== 'loading') return
    const removed = []
    for (const userId of userIds) {
      const entry = match.seats.get(userId)
      if (entry) removed.push([userId, entry])
    }
    if (!removed.length) return
    // Unlike a raid, a duel must never auto-start with a missing opponent.
    if (match.arena && match.seats.size > 1) {
      finish(match, notice || '对手退出候场，对局已取消，不计积分')
      return
    }
    if (removed.length === match.seats.size) {
      finish(match, notice)
      return
    }
    const seats = []
    for (const [userId, entry] of removed) {
      if (match.room) match.room.withdraw(entry.seat)
      match.store.release(userId)
      match.remote?.leased.delete(userId)
      match.seats.delete(userId)
      match.dropped.add(userId)
      match.players--
      seats.push(entry.seat)
    }
    if (leaveRoom) {
      for (const [userId] of removed) if (byUser.get(userId) === leaveRoom) remove(leaveRoom, userId)
    }
    pruneParties(match, notice, { leaveRoom })
    // Drop from gateway LAST so all room/store/lobby state is consistent if
    // dropping triggers an immediate auto-start (step + start).
    match.gateway.drop(seats)
  }
  const pendingRewards = new Map()
  let lastExpiryWarning = -Infinity
  function sweep() {
    const time = now()
    for (const reward of [...pendingRewards.values()]) grantArenaReward(...reward)
    profiles.social.sweep()
    for (const id of invites.keys()) invitation(id)
    try {
      profiles.expire()
    } catch (error) {
      // A maintenance fault must not interrupt live raids. Do not log
      // personal identifiers, SQL or inventory payloads.
      if (time - lastExpiryWarning >= 60000) {
        console.warn('交易行到期清理暂时失败', error.code || 'storage')
        lastExpiryWarning = time
      }
    }
    for (const match of [...matches]) {
      if (match.remote?.status === 'active') {
        const w = match.remote.worker
        if (
          (w.healthy && !w.matchIds.has(match.id) && time - match.remote.startedAt > 10000) ||
          (!w.healthy && w.lastSeen > 0 && time - w.lastSeen > 30000)
        ) {
          finish(match, match.phase === 'loading' ? '战场节点离线，装备已保留' : '')
          continue
        }
        if (match.phase === 'loading' && w.healthy) {
          if (w.startedMatchIds.has(match.id)) {
            match.phase = 'playing'
          } else if (w.loadingConnected.has(match.id)) {
            match.remote.connected = new Set(w.loadingConnected.get(match.id))
            if (!match.waitStarted && match.remote.connected.size > 0 && match.seats.size > 1) {
              match.waitStarted = true
              match.deadline = Math.min(match.deadline, time + readyWaitMs)
            }
          }
        }
      }
      if (match.phase === 'loading' && time >= match.deadline) {
        const absent = [...match.seats.entries()]
          .filter(([, { seat }]) => !match.gateway.isConnected(seat))
          .map(([id]) => id)
        if (!absent.length) {
          match.gateway.step()
          match.gateway.start()
        } else if (match.remote?.status === 'active') {
          requestRemoteDrop(match, absent, {
            notice: '载入超时，装备已保留',
            onlyDisconnected: true,
            cancelAll: !!match.arena && match.seats.size > 1,
          })
        } else if (absent.length === match.seats.size) {
          finish(match, '载入超时，装备已保留')
        } else {
          withdrawLoading(match, absent, { notice: '载入超时，装备已保留' })
        }
      }
      if (match.phase === 'playing' && match.parties.length > 1) {
        for (const r of match.parties) {
          if (r.match === match && [...r.members.keys()].every((id) => settled(match, id))) release(r, match)
        }
      }
    }
    for (const r of rooms.values()) {
      if (r.match) continue
      for (const m of r.members.values()) {
        if (!online(m)) {
          m.ready = false
          cancel(r, '队员离线，匹配已取消')
        }
        if (time - m.last > 120000) remove(r, m.id)
      }
      const host = r.members.get(r.host)
      if (host && time - host.last > 45000) {
        const next = [...r.members.values()].find(online)
        if (next) {
          r.host = next.id
          r.stamp = randomUUID()
        }
      }
    }
    while (!draining) {
      const local = localUsage()
      const localFree = local.matches < local.maxMatches ? Math.max(0, local.maxPlayers - local.players) : 0
      const parties = queue.next({
        local: localFree,
        remote: pool.remoteMaxFree(remoteUsage),
        canRemote: (party) => allMultiNode([party]),
      })
      if (!parties) break
      try {
        // Fill remaining teams up to 6 squads (or 2 teams for 1v1 duel) once
        // the pool deadline has elapsed.
        const isDuel = parties[0].mode === 'duel'
        const size = parties[0].capacity
        const nodeFree = pool.maxFree(localUsage(), remoteUsage, allMultiNode(parties))
        const targetTeams = isDuel ? 2 : Math.min(6, Math.floor(nodeFree / size))
        const botTeams = Math.max(0, targetTeams - parties.length)
        deploy(parties, botTeams)
      } catch {
        for (const r of parties) cancel(r, '档案或席位暂不可用，请重新匹配')
      }
    }
  }
  function begin(r, id, op) {
    if (r.host !== id) fail('仅房主可以开始行动', 403)
    if (draining) fail('服务器即将更新，请稍候再试', 503)
    if (op === 'queue') {
      if (r.mode === 'duel') {
        if (r.capacity !== 1 || r.members.size !== 1) fail('好友约战请直接开始')
        r.members.get(id).ready = true
        r.arenaZone = 'random'
        r.ranked = true
        r.rating = normalizeArenaStats(profiles.visit(id).profile?.arena).rp
      } else {
        if (r.mode !== 'squad' || r.members.size !== r.capacity) fail('请组成满员小队后开始匹配')
        if (!prepared(r)) fail('请等待全员准备完成')
      }
      const clusterMax = Math.max(maxPlayers, pool.clusterMaxPlayers())
      if (clusterMax < 2 * r.capacity) fail('当前服务器不支持该队伍人数')
      r.stamp = randomUUID()
      r.notice = ''
      queue.enqueue(r)
    } else {
      if (r.mode === 'duel') {
        if (r.capacity === 2 && r.members.size !== 2) fail('请等待好友加入后开战')
        r.ranked = false
      }
      deploy([r], r.mode === 'duel' && r.members.size === 1 ? 1 : 0)
    }
  }
  function replaceProfile(target, incoming) {
    const backup = structuredClone(target)
    for (const key of Object.keys(target)) delete target[key]
    Object.assign(target, incoming)
    return () => {
      for (const key of Object.keys(target)) delete target[key]
      Object.assign(target, backup)
    }
  }
  function grantArenaReward(match, account, rewardCredits, win, summary = null) {
    if (!match.arena || !match.seats.has(account)) return
    const credits = Math.max(0, Math.floor(rewardCredits || 0))
    const hasRankUpdate = !!(summary?.ranked && summary?.rank && Number.isFinite(summary.rank.afterRp))
    if (!credits && !hasRankUpdate) return
    match.rewarded ??= new Set()
    if (match.rewarded.has(account)) return
    try {
      const record = profiles.arenaReward(
        account, match.id,
        (q) => {
          if (credits > 0) {
            q.credits = (q.credits || 0) + credits
            if (q.career) q.career.xp = (q.career.xp || 0) + (win ? 80 : 35)
          }
          if (hasRankUpdate) {
            const a = normalizeArenaStats(q.arena)
            a.rp = Math.max(0, Math.round(summary.rank.afterRp))
            a.peakRp = Math.max(a.peakRp, a.rp)
            a.games += 1
            if (win) {
              a.wins += 1
              a.streak += 1
            } else {
              a.streak = 0
            }
            if (summary.stats) {
              a.shots += Math.max(0, Math.round(summary.stats.shots || 0))
              a.hits += Math.max(0, Math.round(summary.stats.hits || 0))
              a.headshots += Math.max(0, Math.round(summary.stats.headshots || 0))
            }
            q.arena = a
          }
        },
      )
      pendingRewards.delete(account)
      match.rewarded.add(account)
      if (hasRankUpdate && record?.profile) {
        let memberName = null
        for (const party of match.parties || []) {
          const m = party.members?.get(account)
          if (m?.name) {
            memberName = m.name
            break
          }
        }
        if (memberName) profiles.social.note({ id: account, name: memberName }, record.profile)
      }
    } catch (error) {
      if (match.rewarded.has(account)) return // Ranking cache refresh is independent.
      if (match.remote) throw error // Worker retries the same receipt before completion.
      if (pendingRewards.has(account)) return
      pendingRewards.set(account, [match, account, credits, win, summary])
      console.warn('1v1 奖励发放暂时失败', error?.code || error?.message || 'storage')
    }
  }
  function attachLocal(match, reusedStore, seed, tickets, { first, accounts, squads, botTeams, dropPercent, arena }) {
    const isDuel = !!arena
    const room = provision(world, {
      roomId: match.id,
      seed,
      onResult: settleCareer,
      onSearch: (seat, box) => rollTicket(seat, box, dropPercent),
      onArenaReward: isDuel
        ? (account, credits, win, summary) => grantArenaReward(match, account, credits, win, summary)
        : null,
      count: accounts.length,
      accounts,
      store: reusedStore,
      practice: first.mode === 'custom' || isDuel,
      arena,
      spread: first.spread,
      entry: squads ? null : first.entry,
      patrols: isDuel ? false : first.patrols,
      graceTicks: reconnectSeconds(first.mode) * TICK_HZ,
      squads,
      botTeams,
    })
    match.room = room
    match.gateway = attachGateway(room, tickets, {
      persistent: first.mode !== 'custom' && !isDuel,
      onConnected() {
        if (match.phase === 'loading' && !match.waitStarted && match.seats.size > 1) {
          match.waitStarted = true
          match.deadline = Math.min(match.deadline, now() + readyWaitMs)
        }
      },
      onStarted() {
        match.phase = 'playing'
      },
      onComplete() {
        finish(match)
      },
    })
  }
  function deploy(parties, botTeams = 0) {
    const first = parties[0]
    const isDuel = first.mode === 'duel'
    const accounts = parties.flatMap((r) => [...r.members.keys()])
    if (isDuel && parties.length === 1 && accounts.length === 1 && botTeams === 0) botTeams = 1
    const botPlayers = botTeams * (isDuel ? 1 : first.capacity)
    const players = accounts.length + botPlayers
    const targetWorker = pool.choose(localUsage(), remoteUsage, players, allMultiNode(parties))
    if (targetWorker === undefined) fail('当前行动席位已满，请稍后开始', 503)
    if (!parties.every(prepared)) fail('请等待所有在线成员准备完成')
    const squads = isDuel
      ? parties.length === 1 && accounts.length === 2
        ? [...first.members.values()].map((m, i) => ({
            id: 's' + (i + 1),
            entry: 0,
            members: [{ name: m.name }],
          }))
        : parties.map((r, i) => ({
            id: 's' + (i + 1),
            entry: 0,
            members: [...r.members.values()].map(({ name }) => ({ name })),
          }))
      : first.mode === 'squad'
        ? parties.map((r, i) => ({
            id: 's' + (i + 1),
            entry: r.entry,
            members: [...r.members.values()].map(({ name }) => ({ name })),
          }))
        : undefined
    const isRankedDuel = isDuel && parties.every((r) => !!r.ranked)
    const store = openProfiles(profileFile)
    try {
      const { dropPercent } = programs()
      const practice = first.mode === 'custom' || isDuel
      const matchId = randomUUID()
      const seed = randomInt(2 ** 32)
      const leased = new Map()
      for (const id of accounts) {
        leased.set(id, practice ? store.practiceCopy(id) : store.acquire(id))
      }
      let arenaConfig = null
      if (isDuel) {
        const ratings = {}
        const humanNames = []
        for (const [i, id] of accounts.entries()) {
          const sId = squads[i]?.id || 's' + (i + 1)
          ratings[sId] = normalizeArenaStats(leased.get(id)?.arena).rp
          const mName = squads[i]?.members?.[0]?.name
          if (mName) humanNames.push(mName)
        }
        let stealthName = null
        let botRp = ratings[squads[0]?.id || 's1'] ?? ARENA_START_RP
        if (botTeams > 0) {
          if (isRankedDuel) {
            const persona = pickStealthOpponent(seed, botRp, humanNames)
            stealthName = persona.name
            botRp = persona.rp
          }
          ratings['ai-1'] = botRp
        }
        arenaConfig = {
          zoneId: first.arenaZone && first.arenaZone !== 'random' ? first.arenaZone : null,
          rewardTier: isRankedDuel ? 'pvp' : botTeams > 0 ? 'ai' : 'private',
          ranked: isRankedDuel,
          ratings,
          botRp,
          ...(stealthName ? { stealthName } : null),
          teamSize: 1,
          teamCount: 2,
        }
      }
      const reusedStore = {
        acquire: (id) => leased.get(id),
        practiceCopy: (id) => leased.get(id),
        commit: (id, profile) => store.commit(id, profile),
        commitAll: (entries) => store.commitAll(entries),
      }
      const seats = new Map()
      const tickets = new Map()
      const remoteSeats = []
      for (const [i, id] of accounts.entries()) {
        const seat = 'player-' + (i + 1)
        const ticket = randomUUID()
        const upgradeToken = targetWorker ? randomBytes(32).toString('base64url') : null
        tickets.set(ticket, seat)
        seats.set(id, { seat, ticket, ...(upgradeToken ? { upgradeToken } : null) })
        if (targetWorker) {
          remoteSeats.push({
            actor: seat,
            account: id,
            ticket,
            upgradeToken,
            profile: structuredClone(leased.get(id)),
          })
        }
      }
      const match = {
        room: null,
        remote: null,
        gateway: null,
        store,
        seats,
        arena: arenaConfig,
        dropped: new Set(),
        waitStarted: false,
        parties,
        players,
        botTeams,
        botPlayers,
        phase: 'loading',
        id: matchId,
        deadline: now() + loadMs,
      }
      if (!targetWorker) {
        attachLocal(match, reusedStore, seed, tickets, { first, accounts, squads, botTeams, dropPercent, arena: arenaConfig })
      } else {
        const remote = {
          worker: targetWorker,
          status: 'starting',
          startedAt: now(),
          leased,
          deployed: false,
          deployedAccounts: new Set(),
          connected: new Set(),
          settled: new Set(),
          pendingDrops: [],
          dropInFlight: false,
          preCancelled: false,
          aborted: false,
          ready: null,
        }
        match.remote = remote
        match.gateway = {
          isConnected: (seat) => remote.connected.has(seat),
          connected: () => remote.connected.size,
          drop(actors) {
            if (remote.aborted || !actors.length) return false
            if (remote.status === 'starting') {
              remote.pendingDrops.push(...actors)
              return true
            }
            pool.dropSeats(targetWorker, match.id, actors).catch(() => {})
            return true
          },
          step() {},
          start() {
            if (!remote.aborted && remote.status === 'active') {
              pool.startMatch(targetWorker, match.id).catch(() => {})
            }
          },
          close() {
            remote.aborted = true
            if (remote.preCancelled) return Promise.resolve()
            return pool.deleteMatch(targetWorker, match.id).catch(() => {})
          },
        }
        const payload = {
          matchId,
          seed,
          practice,
          arena: arenaConfig,
          spread: first.spread,
          entry: squads ? null : first.entry,
          patrols: isDuel ? false : first.patrols,
          graceTicks: reconnectSeconds(first.mode) * TICK_HZ,
          dropPercent,
          squads,
          botTeams,
          seats: remoteSeats,
        }
        remote.ready = pool.createMatch(targetWorker, payload).then(
          () => {
            if (remote.aborted || !matches.has(match)) {
              pool.deleteMatch(targetWorker, match.id).catch(() => {})
              return
            }
            remote.status = 'active'
            if (remote.pendingDrops.length) {
              pool.dropSeats(targetWorker, match.id, remote.pendingDrops.splice(0)).catch(() => {})
            }
          },
          () => {
            if (remote.aborted || !matches.has(match)) return
            const droppedActors = remote.pendingDrops.splice(0)
            match.remote = null
            for (const entry of match.seats.values()) delete entry.upgradeToken
            try {
              attachLocal(match, reusedStore, seed, tickets, { first, accounts, squads, botTeams, dropPercent, arena: arenaConfig })
              if (droppedActors.length) {
                for (const actor of droppedActors) match.room.withdraw(actor)
                match.gateway.drop(droppedActors)
              }
            } catch {
              finish(match, '战场节点暂时不可用，装备已保留')
            }
          },
        )
      }
      for (const r of parties) {
        queue.remove(r, { launched: true })
        r.stamp = randomUUID()
        r.notice = ''
        r.match = match
      }
      matches.add(match)
    } catch (error) {
      store.close()
      throw error
    }
  }
  function view(user, r, record) {
    const match = r?.match
    const done = settled(match, user.id)
    const data =
      record ??
      (match && !done ? { profile: null, revision: 0 } : profiles.visit(user.id, null, { notify: true }))
    if (!r) return { user, ...data, room: null }
    const squad = r.mode === 'squad'
    const listing = queue.status(r)
    function member(m) {
      if (squad && !match && (m.id === user.id || !m.preview)) {
        m.preview =
          m.id === user.id
            ? { gear: { ...data.profile.gear }, characterId: data.profile.characterId, ...visibleSkins(data.profile) }
            : profiles.preview(m.id)
      }
      return {
        id: m.id,
        name: m.name,
        ready: m.ready,
        online: online(m) || !!match?.gateway.isConnected(match.seats.get(m.id)?.seat),
        settled: settled(match, m.id),
        ...(match?.dropped.has(m.id) ? { dropped: true } : null),
        ...(squad ? m.preview : null),
      }
    }
    return {
      user,
      ...data,
      room: {
        code: r.code,
        stamp: r.stamp,
        host: r.host,
        mode: r.mode,
        capacity: r.capacity,
        spread: r.spread,
        entry: r.entry,
        ...(r.mode === 'duel' ? { arenaZone: r.arenaZone || 'random' } : null),
        patrols: r.patrols,
        phase: match?.phase ?? (listing ? 'queued' : 'lobby'),
        queue: listing,
        notice: r.notice,
        matchTeams: match ? match.parties.length + match.botTeams : 0,
        matchPlayers: match?.players ?? 0,
        botTeams: r.mode === 'duel' ? 0 : (match?.botTeams ?? 0),
        botPlayers: r.mode === 'duel' ? 0 : (match?.botPlayers ?? 0),
        matchId: match?.id ?? null,
        settled: done,
        connected: match?.gateway.connected() ?? 0,
        members: Array.from(r.members.values(), member),
      },
    }
  }
  function assigned(user, matchId) {
    const r = byUser.get(user.id)
    const match = r?.match
    if (!match || match.id !== matchId || !match.seats.has(user.id) || settled(match, user.id))
      fail('该行动已结束或席位不可用，请返回大厅', 403)
    return { r, match, ...match.seats.get(user.id) }
  }
  function entryOf(value) {
    if (value === null) return null
    if (!Number.isInteger(value) || !world.map.entries[value]) fail('出生点无效', 400)
    return value
  }
  function action(user, op, data = {}) {
    if (!user?.id) fail('请先登录', 401)
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail('操作无效', 400)
    const id = user.id
    let r = byUser.get(id)
    if (pendingRewards.has(id) && !['state', 'leave', 'seat'].includes(op))
      fail('上一场积分正在保存，请稍后重试', 503)
    const member = r?.members.get(id)
    if (member) {
      member.last = now()
      if (data.multiNode === true) member.multiNode = true
    }
    if (op === 'state' || op === 'market' || op === 'supply' || op === 'favorite') {
      const state = view(user, r)
      if (op === 'favorite') {
        if (!state.profile) fail('请返回大厅后修改收藏')
        state.market = profiles.favorite(id, data)
      }
      if (op === 'market' && state.profile) state.market = profiles.quotes(id, data)
      if (op === 'supply' && state.profile) state.offers = profiles.supply(id)
      return state
    }
    if (op === 'seat') {
      const { r, match, seat, ticket, upgradeToken } = assigned(user, data.matchId)
      return {
        seat,
        ticket,
        ...(match.remote && upgradeToken
          ? { wsUrl: match.remote.worker.publicWs + '/play/' + match.id, wsToken: upgradeToken }
          : null),
        practice: r.mode === 'custom' || !!match.arena,
        ...(match.arena ? { arena: true } : null),
        matchId: match.id,
        code: r.code,
        count: match.seats.size,
        botTeams: r.mode === 'duel' ? 0 : match.botTeams,
        user,
      }
    }
    if (data.stamp !== undefined && r?.stamp !== data.stamp) fail('房间成员或状态已变化，请重新确认')
    if (op === 'leave') {
      if (!r) fail('你已离开房间')
      if (data.matchId && data.matchId !== r.match?.id) fail('该行动已结束')
      if (r.match?.phase === 'playing' && !settled(r.match, id)) fail('请先完成行动或在局内放弃')
      if (r.match?.phase === 'loading') withdrawLoading(r.match, [id], { leaveRoom: r })
      if (byUser.get(id) === r) {
        const activeMatch = r.match
        remove(r, id)
        if (activeMatch && matches.has(activeMatch)) pruneParties(activeMatch, '', { leaveRoom: r })
      }
      return view(user, null)
    }
    // A persisted individual result releases that account's profile lease.
    // Keep the party together, but never grant room controls for a live match.
    const waitingForParty = settled(r?.match, id)
    if (r?.match && !waitingForParty) fail('当前对局尚未结束')
    if (op === 'dequeue') {
      if (!r || !queue.pending(r)) fail('当前未在匹配')
      cancel(r, '已取消匹配')
      if (r.mode === 'duel') {
        remove(r, id)
        return view(user, null)
      }
      return view(user, r)
    }
    if (op === 'rank') {
      const out = view(user, r)
      if (out.profile) profiles.social.note(user, out.profile)
      return { ...out, ranking: profiles.social.ranking(id) }
    }
    const queued = !!r && queue.pending(r)
    if (op === 'social') {
      if (queued && data.kind) fail('请先取消匹配')
      const results = data.query ? profiles.social.find(id, data.query) : []
      if (data.kind) profiles.contact(id, data.target, data.kind)
      return { ...view(user, r), results }
    }
    if (queued) {
      // Only warehouse purchases, trading and designs may coexist with a
      // search. Reject requests composed before this queue entry existed.
      const stockOnly = op === 'trade' || op === 'workshop' || op === 'template' ||
        (op === 'inventory' && data.kind === 'supply')
      if (!stockOnly) fail('请先取消匹配')
      if (data.stamp !== r.stamp) fail('匹配状态已变化，请重新确认')
    }
    if (op === 'reward') {
      if (member?.ready && !waitingForParty) fail('请先取消准备')
      let notice
      const record = profiles.visit(
        id,
        (q, revision) => {
          if (data.revision !== revision) fail('档案已更新，请重新确认')
          notice = redeem(q, user, programs(), data, now())
        },
        { reason: 'reward.' + data.kind },
      )
      return { ...view(user, r, record), notice }
    }
    if (op === 'invite') {
      const duel = r?.mode === 'duel' && r.capacity === 2
      if (r && (r.match || (!duel && r.mode !== 'squad') || r.capacity <= r.members.size))
        fail('当前房间没有可邀请的空位')
      if (byUser.has(data.target)) fail('对方已有队伍')
      if (invitation(data.target)) fail('对方有待处理的邀请')
      profiles.social.allowInvite(id, data.target)
      if (!r) {
        action(user, 'create', { mode: 'squad', capacity: 2, multiNode: data.multiNode })
        r = byUser.get(id)
      }
      invites.set(data.target, { id: randomUUID(), r, from: id, name: user.name, until: now() + 60000 })
      return { ...view(user, r), notice: duel ? '已发出 1v1 约战邀请' : '已发出组队邀请' }
    }
    if (op === 'respond') {
      const item = invitation(id)
      if (!item || item.id !== data.id || typeof data.accept !== 'boolean') fail('邀请已失效')
      const result = data.accept ? action(user, 'join', { code: item.r.code, multiNode: data.multiNode }) : view(user, r)
      invites.delete(id)
      return result
    }
    if (op === 'trade') {
      if (member?.ready && !waitingForParty && !queued) fail('取消准备后才可交易')
      // The room stamp was checked above. It is not a field of the market
      // order and must not change its idempotency key.
      const { stamp, ...order } = data
      const record = profiles.trade(id, order, { preserveLoadout: queued })
      return { ...view(user, r, record), market: profiles.quotes(id, record.receipt) }
    }
    if (
      op === 'kit' ||
      op === 'inventory' ||
      op === 'sell' ||
      op === 'claim' ||
      op === 'detach' ||
      op === 'workshop' ||
      op === 'template'
    ) {
      if (member?.ready && !waitingForParty && !queued) fail('取消准备后才可更改装备或物资')
      const change = (p, revision) => edit(p, revision, op, data)
      const record =
        op === 'kit' || op === 'workshop'
          ? profiles.procure(id, op, data, change, { preserveLoadout: queued })
          : profiles.visit(id, change, { reason: op, preserveLoadout: queued })
      return view(user, r, record)
    }
    if (r?.match) fail('当前对局尚未结束')
    if (op === 'create' || op === 'join') {
      if (r) fail('请先离开当前房间')
      if (op === 'create') {
        const { capacity, mode = 'custom' } = data
        const spread = mode === 'squad' ? true : mode === 'duel' ? false : data.spread
        const patrols = mode === 'squad' ? true : mode === 'duel' ? false : data.patrols
        const arenaZone = mode === 'duel' ? (data.arenaZone ?? 'random') : undefined
        if (mode === 'duel' && arenaZone !== 'random' && !arenaZoneById(arenaZone))
          fail('竞技场热区无效', 400)
        const valid =
          mode === 'squad'
            ? capacity >= 1 && capacity <= 3
            : mode === 'duel'
              ? capacity === 1 || capacity === 2
              : mode === 'custom' && capacity >= 2 && capacity <= 48
        if (
          !Number.isInteger(capacity) ||
          !valid ||
          typeof spread !== 'boolean' ||
          typeof patrols !== 'boolean'
        )
          fail('房间设置无效', 400)
        if (rooms.size >= 128) fail('等候房间已满，请稍后再试', 503)
        let code
        do code = invite()
        while (rooms.has(code))
        r = {
          code,
          mode,
          capacity,
          spread,
          patrols,
          ...(mode === 'duel' ? { arenaZone } : null),
          entry: mode === 'duel' ? null : entryOf(data.entry ?? null),
          host: id,
          members: new Map(),
          match: null,
          notice: '',
        }
      } else {
        const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : ''
        r = rooms.get(code)
        if (!r) fail('未找到该房间，请检查邀请码', 404)
        if (r.match || queue.pending(r)) fail('房间已在匹配或行动中')
        if (r.members.size >= r.capacity) fail('房间已满')
      }
      const record = profiles.visit(id)
      const launch = op === 'create' ? data.launch : undefined
      if (launch !== undefined) {
        if ((r.mode !== 'squad' && r.mode !== 'duel') || r.capacity !== 1 || !['queue', 'start'].includes(launch))
          fail('请选择单人行动方式', 400)
        if (r.mode === 'squad' && data.revision !== record.revision) fail('配装已变化，请重新确认')
      }
      rooms.set(r.code, r)
      add(r, user, data.multiNode)
      if (launch !== undefined) {
        // Only the explicitly confirmed profile may enter. Never leave a
        // readied one-person room behind if admission fails.
        r.members.get(id).ready = true
        try {
          begin(r, id, launch)
        } catch (error) {
          remove(r, id)
          throw error
        }
        return view(user, r)
      }
      return view(user, r, record)
    }
    if (!r) fail('请先加入房间')
    if (op === 'entry') {
      if (r.host !== id) fail('仅队长可以更改出生点', 403)
      if (r.match) fail('行动中无法更改出生点')
      const entry = entryOf(data.entry)
      if (entry !== r.entry) {
        r.entry = entry
        r.stamp = randomUUID()
      }
    } else if (op === 'arenaZone') {
      if (r.mode !== 'duel' || r.host !== id) fail('仅房主可以切换竞技场热区', 403)
      if (r.match) fail('行动中无法切换热区')
      if (data.arenaZone !== 'random' && !arenaZoneById(data.arenaZone)) fail('竞技场热区无效', 400)
      if (data.arenaZone !== r.arenaZone) {
        for (const m of r.members.values()) m.ready = false
        r.arenaZone = data.arenaZone
        r.stamp = randomUUID()
      }
    } else if (op === 'ready') {
      if (typeof data.ready !== 'boolean') fail('准备状态无效', 400)
      if (data.ready && r.mode !== 'duel' && profiles.visit(id).revision !== data.revision)
        fail('配装已变化，请重新确认')
      member.ready = data.ready
      r.notice = ''
    } else if (op === 'start' || op === 'queue') {
      begin(r, id, op)
    } else fail('未知大厅操作', 400)
    return view(user, r)
  }
  async function prepareSeat(user, matchId) {
    const r = user?.id ? byUser.get(user.id) : null
    const match = r?.match
    if (match && match.id === matchId && match.remote?.ready) await match.remote.ready
  }
  async function prepareLeave(user, data = {}) {
    const id = user?.id
    const r = id ? byUser.get(id) : null
    if (!r || !r.match) return
    if (data.stamp !== undefined && r.stamp !== data.stamp) return
    if (data.matchId && data.matchId !== r.match.id) return
    const match = r.match
    const remote = match.remote
    if (!remote || remote.aborted || remote.status !== 'active' || match.phase !== 'loading') return
    const entry = match.seats.get(id)
    if (!entry) return
    const cancelAll = (!!match.arena && match.seats.size > 1) || match.seats.size === 1
    const actors = cancelAll ? [...match.seats.values()].map((s) => s.seat) : [entry.seat]
    let res
    try {
      res = await pool.dropSeats(remote.worker, match.id, actors, { cancelAll })
    } catch {
      fail('战场节点响应超时，请稍后重试', 503)
    }
    if (remote.aborted || !matches.has(match)) return
    if (res?.started) {
      match.phase = 'playing'
      return
    }
    if (cancelAll) {
      remote.preCancelled = true
      return
    }
    const dropped = Array.isArray(res?.dropped) ? res.dropped : actors
    if (dropped.length) {
      applyConfirmedDrop(match, dropped, { forLeave: true })
    }
    if (res?.postStarted) match.phase = 'playing'
  }
  function handleWorkerEvent(event) {
    if (!event || typeof event !== 'object' || typeof event.matchId !== 'string') return { ok: true }
    let match = null
    for (const item of matches) {
      if (item.id === event.matchId) {
        match = item
        break
      }
    }
    if (!match?.remote) return { ok: true }
    const remote = match.remote
    if (event.type === 'connected' && typeof event.actor === 'string') {
      remote.connected.add(event.actor)
      if (match.phase === 'loading' && !match.waitStarted && match.seats.size > 1) {
        match.waitStarted = true
        match.deadline = Math.min(match.deadline, now() + readyWaitMs)
      }
      return { ok: true }
    }
    if (event.type === 'disconnected' && typeof event.actor === 'string') {
      remote.connected.delete(event.actor)
      return { ok: true }
    }
    if (event.type === 'started') {
      match.phase = 'playing'
      return { ok: true }
    }
    if (event.type === 'deploy') {
      if (remote.deployed || !Array.isArray(event.entries)) return { ok: true }
      const rollbacks = []
      const batch = []
      try {
        for (const pair of event.entries) {
          if (!Array.isArray(pair) || pair.length !== 2) continue
          const [account, profile] = pair
          if (!match.seats.has(account)) continue
          const leased = remote.leased.get(account)
          if (!leased || !profile || typeof profile !== 'object') continue
          rollbacks.push(replaceProfile(leased, profile))
          batch.push([account, leased])
        }
        if (batch.length && match.store.commitAll(batch)) {
          for (const [account] of batch) remote.deployedAccounts.add(account)
          remote.deployed = true
          match.phase = 'playing'
        } else if (batch.length) {
          for (const undo of rollbacks) undo()
        }
      } catch (error) {
        for (const undo of rollbacks) undo()
        throw error
      }
      return { ok: true }
    }
    if (event.type === 'checkpoint') {
      if (
        !remote.deployed ||
        typeof event.account !== 'string' ||
        remote.settled.has(event.account) ||
        !event.profile ||
        typeof event.profile !== 'object'
      )
        return { ok: true }
      const leased = remote.leased.get(event.account)
      if (!leased) return { ok: true }
      const undo = replaceProfile(leased, event.profile)
      try {
        if (!match.store.commit(event.account, leased)) undo()
      } catch (error) {
        undo()
        throw error
      }
      return { ok: true }
    }
    if (event.type === 'result') {
      if (
        typeof event.account !== 'string' ||
        remote.settled.has(event.account) ||
        !event.profile ||
        typeof event.profile !== 'object'
      )
        return { ok: true }
      const leased = remote.leased.get(event.account)
      if (!leased) return { ok: true }
      const undo = replaceProfile(leased, event.profile)
      try {
        if (!match.store.commit(event.account, leased)) {
          undo()
          return { ok: true }
        }
      } catch (error) {
        undo()
        throw error
      }
      remote.settled.add(event.account)
      if (match.parties.length > 1) {
        for (const r of match.parties) {
          if (r.match === match && [...r.members.keys()].every((id) => settled(match, id))) release(r, match)
        }
      }
      return { ok: true }
    }
    if (event.type === 'arenaReward') {
      if (match.arena && match.seats.has(event.account) && Number.isFinite(event.rewardCredits)) {
        grantArenaReward(
          match,
          event.account,
          Math.max(0, Math.floor(event.rewardCredits)),
          !!event.win,
          event.summary ?? null,
        )
      }
      return { ok: true }
    }
    if (event.type === 'complete') {
      finish(match)
      return { ok: true }
    }
    return { ok: true }
  }
  return {
    action,
    prepareSeat,
    prepareLeave,
    handleWorkerEvent,
    describe,
    restore: profiles.restore,
    restoreToy: profiles.restoreToy,
    cloudPending: profiles.cloudPending,
    backupContacts: profiles.social.backup,
    sweep,
    drain() {
      draining = true
    },
    workers: pool,
    upgrade(user, matchId, request, socket, head) {
      const { match, seat } = assigned(user, matchId)
      if (match.remote) fail('请前往对应战场节点连接', 409)
      match.gateway.upgrade(request, socket, head, seat)
    },
    active: () => matches.size,
    async close() {
      pool.close()
      for (const match of matches) finish(match)
      profiles.close()
      await Promise.allSettled([...closing])
    },
  }
}
