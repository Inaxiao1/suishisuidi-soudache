import { randomInt, randomUUID } from 'node:crypto'
import { createRoom } from './room.js'
import { planSpawns, squadEntrances } from './placements.js'
import { loadProfile } from '../src/application/profile.js'
import { applyKit, decodeKit, kitQuote } from '../src/kit.js'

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

// The host maps private accounts to opaque seats in squad/member order.
export function provision(
  world,
  {
    count,
    squads,
    seed = randomInt(2 ** 32),
    spread = false,
    entry = null,
    patrols = false,
    practice = false,
    store = null,
    accounts = [],
    kits = [],
    graceTicks,
  } = {},
) {
  if (!Number.isSafeInteger(seed)) throw Error('invalid room seed')
  const members = squads === undefined ? null : squadRoster(squads, world.map.entries, seed)
  if (count === undefined) count = members?.length ?? 2
  if (members && members.length !== count) throw Error('小队人数与席位数量不符')
  const placement = planSpawns(world, count, { spread, entry, squadEntries: members?.map((m) => m.entry) })
  if (
    (store || (members && accounts.length)) &&
    (accounts.length !== count ||
      accounts.some((k) => typeof k !== 'string' || !k.trim()) ||
      new Set(accounts).size !== count)
  )
    throw Error('请为每个席位指定一个不同的档案名')
  if (kits.length > count) throw Error('配装方案超过席位数')
  const ids = new Map()
  const records = placement.map(({ entry, spawn }, i) => {
    const actor = 'player-' + (i + 1)
    const profile = !store ? loadProfile().profile
      : practice ? store.practiceCopy(accounts[i]) : store.acquire(accounts[i])
    if (store) ids.set(actor, accounts[i])
    if (kits[i]) {
      const kit = decodeKit(kits[i])
      const offer = kit && kitQuote(profile, kit)
      if (!offer || offer.reason || (offer.changed && !applyKit(profile, kit, offer)))
        throw Error(actor + ' 配装方案不可用，' + (offer?.reason || '请核对分享码和库存'))
    }
    return { actor, profile, entry, spawn, member: members?.[i] }
  })
  const room = createRoom({
    world,
    id: randomUUID(),
    seed,
    patrols,
    graceTicks,
    capacity: count,
    practice,
    ...(store && !practice
      ? {
          persist: (actor, profile) => store.commit(ids.get(actor), profile),
          persistAll: (entries) => store.commitAll(entries.map(([actor, p]) => [ids.get(actor), p])),
        }
      : {}),
  })
  for (const { actor, profile, entry, spawn, member } of records) {
    const peer = room.admit(actor, profile, entry, spawn, member)
    // During loading only real gateway connections should appear online.
    if (member) peer.close()
  }
  return room
}
