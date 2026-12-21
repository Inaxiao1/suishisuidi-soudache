import { rollTicket, settleCareer, validatePrograms } from '../application/career.js'
import { localRoll } from './guest.js'
import { provisionRoom } from '../application/provision.js'
import { roomWorld } from '../simulation/room/world.js'
import { command } from '../simulation/protocol.js'
import { createFrameClock, TICK_HZ } from '../simulation/timing.js'
import { currentMap } from '../content/maps/index.js'
import { normalizeArenaStats } from '../content/rank.js'

// Same command and snapshot boundary as a socket, with no remote authority.
export function connectGuest(guest, seat, solids, onState) {
  const { matchId: id, seed, entry, botTeams, arena, arenaZone } = seat
  function commit(owner, profile) {
    if (owner !== seat.user.id) throw Error('游客存档不匹配')
    guest.save(profile)
  }
  const { dropPercent } = validatePrograms()
  const localRp = normalizeArenaStats(seat.profile?.arena).rp
  const room = provisionRoom(roomWorld(currentMap, solids), {
    roomId: id,
    seed,
    patrols: !arena,
    practice: !!arena,
    arena: arena
      ? {
          zoneId: arenaZone || null,
          rewardTier: 'ai',
          ranked: false,
          ratings: { solo: localRp, 'ai-1': localRp },
          botRp: localRp,
          teamSize: 1,
          teamCount: 2,
        }
      : null,
    onArenaReward: arena
      ? (_account, rewardCredits, win) => {
          if (!rewardCredits) return
          const next = structuredClone(seat.profile)
          next.credits = (next.credits || 0) + rewardCredits
          if (next.career) next.career.xp = (next.career.xp || 0) + (win ? 80 : 35)
          guest.save(next)
          seat.profile = next
        }
      : null,
    onResult: !arena && seat.user.campaign ? settleCareer : undefined,
    onSearch: !arena && seat.user.campaign ? (s, box) => rollTicket(s, box, dropPercent, localRoll) : undefined,
    botTeams: arena ? 1 : botTeams,
    squads: [{ id: 'solo', entry: arena ? 0 : entry, members: [{ name: seat.user.name }] }],
    accounts: [seat.user.id],
    store: {
      acquire: () => structuredClone(seat.profile),
      practiceCopy: () => structuredClone(seat.profile),
      commit,
      commitAll: entries => entries.length === 1 && commit(...entries[0]),
    },
  })
  const peer = room.connect(seat.seat)
  let seq = 0
  const read = () => structuredClone(peer.read())
  const clock = createFrameClock()
  room.step()
  let last = performance.now(), sent = room.tick
  const timer = setInterval(() => {
    const now = performance.now()
    clock.advance((now - last) / 1000, () => {
      room.step()
      return !room.settled(seat.seat)
    })
    last = now
    const done = room.settled(seat.seat)
    if (done) clearInterval(timer)
    if (done || room.tick - sent >= 3) {
      sent = room.tick
      onState(read())
    }
  }, 1000 / TICK_HZ)
  return {
    hello: { ...room.hello, count: 1, persistent: true, again: false },
    read,
    send(type, fields) {
      return peer.send(command(id, seq + 1, type, fields)) === 'queued' ? ++seq : false
    },
    latency: () => ({ rtt: 0, jitter: 0, age: 0, local: true }),
    again: () => false,
    close() {
      clearInterval(timer)
      peer.close()
    },
  }
}
