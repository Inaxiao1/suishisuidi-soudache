import { inventoryChange } from './inventoryChanges.js'
import { writeTemplate, validOrderLife } from '../src/planLibrary.js'
import { createMatchmaker } from './matchmaking.js'
import { randomInt, randomUUID } from 'node:crypto'
import { openProfiles } from './profiles.js'
import { provision } from './roster.js'
import { attachGateway } from './gateway.js'
import { sell } from '../src/rules.js'
import { collectMail } from '../src/outpost.js'
import { applyKit, decodeKit, kitQuote, resolveCopies } from '../src/kit.js'
import { detachCopy, applyStored, previewStored } from '../src/workshop.js'
import { TICK_HZ } from '../src/simulation/timing.js'

const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const invite = () => Array.from({ length: 6 }, () => letters[randomInt(letters.length)]).join('')
function fail(message, status = 409) {
  throw Object.assign(new Error(message), { status })
}

function edit(profile, revision, op, data) {
  if (data.revision !== revision) fail('仓库已更新，请刷新后重新确认')
  if (op === 'inventory') {
    const reason = inventoryChange(profile, data)
    if (reason) fail(reason)
    return
  }
  if (op === 'template') {
    if (!writeTemplate(profile, data)) fail('方案或名称无效，请检查后重试')
    return
  }
  if (op === 'workshop') {
    const offer = previewStored(profile, data.parent, data.changes)
    if (!applyStored(profile, data.parent, data.changes, data.cost)) fail('所选装备已变化、已锁定或没有改动')
    return offer
  }
  if (op === 'detach') {
    if (!detachCopy(profile, data.parent, data.child)) fail('所选装备已变化或已锁定，请重新确认')
    return
  }
  if (op === 'kit') {
    const plan = decodeKit(data.code)
    if (plan && data.copies !== undefined && !resolveCopies(profile, plan, data.copies))
      fail('所选库存已变化或已锁定，请重新确认')
    if (plan && data.moves !== undefined) plan.moves = data.moves
    if (plan && data.appearance !== undefined) plan.appearance = data.appearance
    if (plan && data.orderLife !== undefined) {
      if (!validOrderLife(data.orderLife)) fail('补购成色无效')
      plan.orderLife = data.orderLife
    }
    const offer = plan && kitQuote(profile, plan)
    if (offer?.moves?.some((m) => m.from === 'shop') && data.cost !== offer.cost) fail('请先确认补购金额')
    if (data.cost !== undefined && data.cost !== offer?.cost) fail('配装报价已变化，请重新确认')
    if (!offer || !offer.ready || !applyKit(profile, plan, offer))
      fail(offer?.reason || '该方案无效或与当前装备相同')
    return offer
  }
  if (!Number.isSafeInteger(data.index) || data.index < 0) fail('物资位置无效', 400)
  if (op === 'sell') {
    if (!sell(profile, data.index)) fail('物资不可出售或已锁定')
  } else if (!collectMail(profile, data.index)) fail('仓库空间不足或物资已领取')
}

// The room code only locates a waiting lobby. A user belongs to at most one
// party. Deployment creates a new match ID and privately mapped seats, all
// of which are discarded before the next vote on the same invitation.
export function openLobby({
  world,
  profileFile,
  now = Date.now,
  loadMs = 180000,
  maxPlayers = 48,
  maxMatches = 6,
  queueMs = 4000,
}) {
  const profiles = openProfiles(profileFile, { trading: true, now })
  const rooms = new Map()
  const byUser = new Map()
  const matches = new Set()
  const closing = new Set()
  const queue = createMatchmaker({ now, waitMs: queueMs })
  const online = (m) => now() - m.last <= 20000
  const prepared = (r) => [...r.members.values()].every((m) => online(m) && m.ready)
  const remaining = () => maxPlayers - [...matches].reduce((sum, match) => sum + match.seats.size, 0)

  // A party is retained after the match. Retire only its current binding:
  // the same party may already be in a new game when another team finishes.
  function release(r, match, notice = '') {
    if (r.match !== match) return
    r.match = null
    // A finished solo action has no party to reunite. Keep real parties and
    // preserve the recovery notice if loading timed out.
    if (r.mode === 'squad' && r.capacity === 1 && !notice) {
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
  function add(r, user) {
    r.stamp = randomUUID()
    r.members.set(user.id, { id: user.id, name: user.name, last: now(), ready: false })
    byUser.set(user.id, r)
  }
  function settled(match, id) {
    return !!match && match.room.settled(match.seats.get(id)?.seat)
  }
  let lastExpiryWarning = -Infinity
  function sweep() {
    const time = now()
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
    for (const match of matches) {
      if (match.phase === 'loading' && time >= match.deadline) finish(match, '载入超时，装备已保留')
      else if (match.phase === 'playing' && match.parties.length > 1) {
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
    while (matches.size < maxMatches) {
      const parties = queue.next(remaining())
      if (!parties) break
      try {
        deploy(parties)
      } catch {
        for (const r of parties) cancel(r, '档案或席位暂不可用，请重新匹配')
      }
    }
  }
  function begin(r, id, op) {
    if (r.host !== id) fail('仅房主可以开始行动', 403)
    if (op === 'queue') {
      if (r.mode !== 'squad' || r.members.size !== r.capacity) fail('请组成满员小队后开始匹配')
      if (!prepared(r)) fail('请等待全员准备完成')
      if (maxPlayers < 2 * r.capacity) fail('当前服务器不支持该队伍人数')
      r.stamp = randomUUID()
      r.notice = ''
      queue.enqueue(r)
    } else deploy([r])
  }
  function deploy(parties) {
    const first = parties[0]
    const accounts = parties.flatMap((r) => [...r.members.keys()])
    if (matches.size >= maxMatches || accounts.length > remaining()) fail('当前行动席位已满，请稍后开始', 503)
    if (!parties.every(prepared)) fail('请等待所有在线成员准备完成')
    const squads =
      first.mode === 'squad'
        ? parties.map((r, i) => ({
            id: 's' + (i + 1),
            entry: r.entry,
            members: [...r.members.values()].map(({ name }) => ({ name })),
          }))
        : undefined
    const store = openProfiles(profileFile)
    try {
      const room = provision(world, {
        count: accounts.length,
        accounts,
        store,
        practice: first.mode === 'custom',
        spread: first.spread,
        entry: squads ? null : first.entry,
        patrols: first.patrols,
        graceTicks: 45 * TICK_HZ,
        squads,
      })
      const seats = new Map()
      const tickets = new Map()
      for (const [i, id] of accounts.entries()) {
        const seat = 'player-' + (i + 1)
        const ticket = randomUUID()
        tickets.set(ticket, seat)
        seats.set(id, { seat, ticket })
      }
      const match = {
        room,
        store,
        seats,
        parties,
        phase: 'loading',
        id: room.hello.room,
        deadline: now() + loadMs,
      }
      match.gateway = attachGateway(room, tickets, {
        persistent: first.mode !== 'custom',
        onStarted() {
          match.phase = 'playing'
        },
        onComplete() {
          finish(match)
        },
      })
      for (const r of parties) {
        queue.remove(r)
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
            ? { gear: { ...data.profile.gear }, characterId: data.profile.characterId }
            : profiles.preview(m.id)
      }
      return {
        id: m.id,
        name: m.name,
        ready: m.ready,
        online: online(m) || !!match?.gateway.isConnected(match.seats.get(m.id)?.seat),
        settled: settled(match, m.id),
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
        patrols: r.patrols,
        phase: match?.phase ?? (listing ? 'queued' : 'lobby'),
        queue: listing,
        notice: r.notice,
        matchTeams: match?.parties.length ?? 0,
        matchPlayers: match?.seats.size ?? 0,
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
    const member = r?.members.get(id)
    if (member) member.last = now()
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
      const { r, match, seat, ticket } = assigned(user, data.matchId)
      return { seat, ticket, practice: r.mode === 'custom', matchId: match.id, code: r.code, count: match.seats.size, user }
    }
    if (data.stamp !== undefined && r?.stamp !== data.stamp) fail('房间成员或状态已变化，请重新确认')
    if (op === 'leave') {
      if (!r) fail('你已离开房间')
      if (data.matchId && data.matchId !== r.match?.id) fail('该行动已结束')
      if (r.match?.phase === 'playing' && !settled(r.match, id)) fail('请先完成行动或在局内放弃')
      if (r.match?.phase === 'loading') finish(r.match, '有玩家退出候场，装备已保留')
      remove(r, id)
      return view(user, null)
    }
    // A persisted individual result releases that account's profile lease.
    // Keep the party together, but never grant room controls for a live match.
    const waitingForParty = settled(r?.match, id)
    if (r?.match && !waitingForParty) fail('当前对局尚未结束')
    if (op === 'dequeue') {
      if (!r || !queue.pending(r)) fail('当前未在匹配')
      cancel(r, '已取消匹配')
      return view(user, r)
    }
    if (r && queue.pending(r)) fail('请先取消匹配')
    if (op === 'trade') {
      if (member?.ready && !waitingForParty) fail('取消准备后才可交易')
      const record = profiles.trade(id, data)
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
      if (member?.ready && !waitingForParty) fail('取消准备后才可更改装备或物资')
      const change = (p, revision) => edit(p, revision, op, data)
      const record =
        op === 'kit' || op === 'workshop'
          ? profiles.procure(id, op, data, change)
          : profiles.visit(id, change)
      return view(user, r, record)
    }
    if (r?.match) fail('当前对局尚未结束')
    if (op === 'create' || op === 'join') {
      if (r) fail('请先离开当前房间')
      if (op === 'create') {
        const { capacity, mode = 'custom' } = data
        const spread = mode === 'squad' ? true : data.spread
        const patrols = mode === 'squad' ? true : data.patrols
        const valid =
          mode === 'squad'
            ? capacity >= 1 && capacity <= 3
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
        r = { code, mode, capacity, spread, patrols, entry: entryOf(data.entry ?? null), host: id, members: new Map(), match: null, notice: '' }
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
        if (r.mode !== 'squad' || r.capacity !== 1 || !['queue', 'start'].includes(launch))
          fail('请选择单人行动方式', 400)
        if (data.revision !== record.revision) fail('配装已变化，请重新确认')
      }
      rooms.set(r.code, r)
      add(r, user)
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
    } else if (op === 'ready') {
      if (typeof data.ready !== 'boolean') fail('准备状态无效', 400)
      if (data.ready && profiles.visit(id).revision !== data.revision) fail('配装已变化，请重新确认')
      member.ready = data.ready
      r.notice = ''
    } else if (op === 'start' || op === 'queue') {
      begin(r, id, op)
    } else fail('未知大厅操作', 400)
    return view(user, r)
  }
  return {
    action,
    sweep,
    upgrade(user, matchId, request, socket, head) {
      const { match, seat } = assigned(user, matchId)
      match.gateway.upgrade(request, socket, head, seat)
    },
    active: () => matches.size,
    async close() {
      for (const match of matches) finish(match)
      profiles.close()
      await Promise.allSettled([...closing])
    },
  }
}
