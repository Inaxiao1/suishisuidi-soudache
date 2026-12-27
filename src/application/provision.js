import { needsRelief } from '../simulation/room/relief.js'
import { createRoom } from '../simulation/room/room.js'
import { raiderProfile } from '../simulation/room/raiderProfile.js'
import { landmarks } from '../simulation/room/raiderPlan.js'
import { planSpawns, squadEntrances } from '../simulation/room/placements.js'
import { pickArenaZone, pickStealthCallsigns } from '../content/arena.js'
import { TICK_HZ } from '../simulation/timing.js'
import { loadProfile } from './profile.js'
import { applyKit, decodeKit, kitQuote } from '../kit.js'
import { distance } from '../simulation/geometry.js'

// Copy only the display name and the room-local assignment. A lobby member
// may also carry a persistent account ID or private connection details.
function squadRoster(squads, entries, seed) {
  if (!Array.isArray(squads) || squads.length < 1 || squads.length > 6)
    throw RangeError('行动需有 1 至 6 支小队')
  const entrances = squadEntrances(entries, squads.length, seed, squads.map(s => s?.entry))
  const ids = new Set()
  const seats = []
  for (const [i, squad] of squads.entries()) {
    const { id, members } = squad ?? {}
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw Error('小队编号无效或重复')
    ids.add(id)
    if (!Array.isArray(members) || members.length < 1 || members.length > 3)
      throw RangeError('每支小队需有 1 至 3 人')
    for (const member of members) {
      const name = member?.name
      if (typeof name !== 'string' || !/^[\p{Unified_Ideograph}a-zA-Z0-9_-]{1,16}$/u.test(name))
        throw Error('小队成员昵称无效')
      seats.push({ squadId: id, name, entry: entrances[i] })
    }
  }
  return seats
}

// Give one rival squad a reason to cross the same loot district. This is
// decided once, before anybody moves. The AI only learns the public landmark,
// never the other team's entry or coordinates.
function sharedDistrict(map, members, count, teamSize) {
  const origin = map.entries[members[0].entry]
  let best = Infinity, squad, objective
  for (const point of landmarks(map)) {
    const local = distance(origin, point)
    if (local < 35 || local > 130) continue
    for (let i = count; i < members.length; i += teamSize) {
      const d = distance(map.entries[members[i].entry], point)
      const cost = local + d * 0.24
      if (cost >= best) continue
      best = cost
      squad = members[i].squadId
      objective = point
    }
  }
  if (objective) for (const m of members) if (m.squadId === squad) m.objective = objective
}

// The host maps private accounts to opaque seats in squad/member order.
export function provisionRoom(
  world,
  {
    count,
    squads,
    botTeams = 0,
    roomId,
    seed,
    spread = false,
    entry = null,
    patrols = false,
    practice = false,
    arena = null,
    onArenaReward = null,
    onResult,
    onSearch,
    store = null,
    accounts = [],
    kits = [],
    graceTicks,
  } = {},
) {
  if (!Number.isSafeInteger(seed)) throw Error('invalid room seed')
  const isArena = !!arena
  const effectivePractice = practice || isArena
  const teamSize = Array.isArray(squads) ? squads[0]?.members?.length : 0
  if (
    !Number.isInteger(botTeams) ||
    botTeams < 0 ||
    botTeams > 5 ||
    (botTeams &&
      ((practice && !isArena) ||
        !Array.isArray(squads) ||
        squads.length < 1 ||
        squads.length + botTeams > 6 ||
        !squads.every(
          (s) =>
            Array.isArray(s?.members) &&
            s.members.length >= 1 &&
            s.members.length <= 3 &&
            s.members.length === teamSize,
        )))
  )
    throw RangeError('无效的补位队伍')
  // Reserve the real squads' chosen entries before drawing other entrances.
  // Only human seats have accounts, tickets, readiness and profile leases.
  const humanNames = Array.isArray(squads)
    ? squads.flatMap((s) => (Array.isArray(s?.members) ? s.members.map((m) => m?.name) : []))
    : []
  const botCallsigns = botTeams
    ? pickStealthCallsigns(seed, botTeams * teamSize, [
        ...humanNames,
        ...(isArena && arena.stealthName ? [arena.stealthName] : []),
      ])
    : []
  const teams = botTeams
    ? squads.concat(
        Array.from({ length: botTeams }, (_, i) => ({
          id: 'ai-' + (i + 1),
          members: squads[0].members.map((_, j) => ({
            name:
              isArena && i === 0 && j === 0 && arena.stealthName
                ? arena.stealthName
                : botCallsigns[i * teamSize + j],
          })),
        })),
      )
    : squads
  const members = teams === undefined ? null : squadRoster(teams, world.map.entries, seed)
  const opponents = botTeams ? botTeams * teamSize : 0
  if (count === undefined) count = members ? members.length - opponents : 2
  if (members && members.length !== count + opponents) throw Error('小队人数与席位数量不符')
  const arenaZone = isArena ? pickArenaZone(seed, arena.zoneId) : null
  const placement = isArena
    ? Array.from({ length: count + opponents }, (_, i) => ({
        entry: 0,
        spawn: { ...arenaZone.spawns[i % arenaZone.spawns.length] },
      }))
    : planSpawns(world, count + opponents, { spread, entry, squadEntries: members?.map((m) => m.entry) })
  if (
    (store || (members && accounts.length)) &&
    (accounts.length !== count ||
      accounts.some((k) => typeof k !== 'string' || !k.trim()) ||
      new Set(accounts).size !== count)
  )
    throw Error('请为每个席位指定一个不同的档案名')
  if (kits.length > count) throw Error('配装方案超过席位数')
  const ids = new Map()
  const stealthFinishes = ['graphite', 'cobalt', 'sand', 'prism', 'olive', 'slate']
  const records = placement.map(({ entry, spawn }, i) => {
    if (i >= count) {
      const number = i - count + 1
      const botProfile = raiderProfile(seed, number)
      if (isArena) {
        botProfile.finish = stealthFinishes[Math.abs(seed + number) % stealthFinishes.length]
      }
      return {
        actor: 'raider-' + number, profile: botProfile, entry, spawn,
        member: { ...members[i], raider: true },
      }
    }
    const actor = 'player-' + (i + 1)
    const profile = !store ? loadProfile().profile
      : effectivePractice ? store.practiceCopy(accounts[i]) : store.acquire(accounts[i])
    if (store) ids.set(actor, accounts[i])
    if (!isArena && kits[i]) {
      const kit = decodeKit(kits[i])
      const offer = kit && kitQuote(profile, kit)
      if (!offer || offer.reason || (offer.changed && !applyKit(profile, kit, offer)))
        throw Error(actor + ' 配装方案不可用，' + (offer?.reason || '请核对分享码和库存'))
    }
    return { actor, profile, entry, spawn, member: members?.[i] }
  })
  // Do not deliberately route rivals to a broke solo player's first stop.
  // Natural encounters and the normal loot table still apply.
  if (botTeams && !isArena) {
    const q = records[0].profile
    if (count !== 1 || !needsRelief(q, q.gear, q.prepared, q.secured))
      sharedDistrict(world.map, records.map(r => r.member), count, teamSize)
  }
  const room = createRoom({
    world,
    id: roomId,
    seed,
    patrols: isArena ? false : patrols,
    graceTicks,
    capacity: placement.length,
    practice: effectivePractice,
    arena: isArena ? { ...arena, zoneId: arenaZone.id } : null,
    onArenaReward: isArena && onArenaReward
      ? (seat, rewardCredits, win, summary) => onArenaReward(ids.get(seat.p.id) ?? seat.p.id, rewardCredits, win, summary)
      : null,
    ...(isArena ? { durationTicks: 15 * 60 * TICK_HZ, radius: 200 } : {}),
    onResult,
    onSearch,
    ...(store && !effectivePractice
      ? {
          persist: (actor, profile) => store.commit(ids.get(actor), profile),
          persistAll: (entries) => store.commitAll(entries.map(([actor, p]) => [ids.get(actor), p])),
        }
      : {}),
  })
  for (const { actor, profile, entry, spawn, member } of records) {
    const peer = room.admit(actor, profile, entry, spawn, member)
    // During loading only real gateway connections should appear online.
    if (member) peer?.close()
  }
  return room
}
