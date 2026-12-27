import { randomInt } from 'node:crypto'

// A queue entry is an entire premade squad. The oldest squad gets the next
// seat, competitors are drawn without replacement from the same size pool.
// Solo 1v1 duels live in their own 'duel' pool with expanding Elo-band matching
// and a silent skill-matched fallback when no human opponent is available.
const DUEL_BANDS = [
  [6000, 180],
  [12000, 360],
  [18000, 650],
  [Infinity, Infinity],
]

function duelBandFor(waitedMs) {
  for (const [until, band] of DUEL_BANDS) {
    if (waitedMs < until) return band
  }
  return Infinity
}

export function createMatchmaker({ now, waitMs, botWaitMs, duelBotWaitMs = 16000, limit = 6, draw = randomInt }) {
  const effectiveWait = waitMs ?? botWaitMs ?? 60000
  const effectiveBotWait = botWaitMs ?? waitMs ?? 60000
  const pools = new Map([
    [1, new Map()],
    [2, new Map()],
    [3, new Map()],
    ['duel', new Map()],
  ])
  const opened = new Map()
  const poolKey = (party) => (party.mode === 'duel' ? 'duel' : party.capacity)
  const pool = (party) => pools.get(poolKey(party))
  const poolLimit = (key) => (key === 'duel' ? 2 : limit)
  const poolWait = (key) => (key === 'duel' ? 0 : effectiveWait)
  const poolBotWait = (key) => (key === 'duel' ? duelBotWaitMs : effectiveBotWait)
  const ratingOf = (party) => (Number.isFinite(party?.rating) ? party.rating : 1000)

  function enqueue(party) {
    const key = poolKey(party)
    const entries = pools.get(key)
    const time = now()
    if (!entries.size) opened.set(key, time)
    entries.set(party, time)
  }
  function pending(party) {
    return pool(party)?.has(party) === true
  }
  function remove(party, { launched = false } = {}) {
    const key = poolKey(party)
    const entries = pools.get(key)
    if (!entries?.delete(party)) return false
    if (!entries.size) opened.delete(key)
    else if (launched) opened.set(key, entries.values().next().value)
    return true
  }
  function status(party) {
    if (!pending(party)) return null
    const key = poolKey(party)
    const entries = pools.get(key)
    const time = now()
    const elapsed = Math.max(0, time - entries.get(party))
    const since = opened.get(key) ?? entries.get(party)
    const poolElapsed = Math.max(0, time - since)
    if (key === 'duel') {
      // Never expose bot fallback countdowns on ranked 1v1 queue.
      return {
        mode: 'duel',
        limit: 2,
        teams: 1,
        players: 1,
        elapsed: Math.floor(elapsed / 1000),
        expanding: elapsed >= 8000,
      }
    }
    return {
      mode: party.mode || 'squad',
      limit: poolLimit(key),
      teams: entries.size,
      players: party.capacity * entries.size,
      elapsed: Math.floor(elapsed / 1000),
      fallbackIn: Math.max(0, Math.ceil((poolBotWait(key) - poolElapsed) / 1000)),
    }
  }

  function pickDuelGroup(entries, capacity, time) {
    if (capacity < 2 || !entries.size) return null
    const list = [...entries.entries()] // [party, joinedAt]
    if (list.length >= 2) {
      let bestPair = null
      let bestDiff = Infinity
      let bestJoined = Infinity
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [a, tA] = list[i]
          const [b, tB] = list[j]
          const maxWait = Math.max(time - tA, time - tB)
          const band = duelBandFor(maxWait)
          const diff = Math.abs(ratingOf(a) - ratingOf(b))
          if (diff <= band) {
            const earliest = Math.min(tA, tB)
            if (diff < bestDiff || (diff === bestDiff && earliest < bestJoined)) {
              bestDiff = diff
              bestJoined = earliest
              bestPair = [a, b]
            }
          }
        }
      }
      if (bestPair) {
        if (draw(2) === 1) [bestPair[0], bestPair[1]] = [bestPair[1], bestPair[0]]
        return { group: bestPair, full: true, openedAt: bestJoined }
      }
    }
    // Check if the oldest waiting player reached the silent fallback threshold.
    const [oldestParty, oldestJoined] = list[0]
    if (time - oldestJoined >= duelBotWaitMs) {
      return { group: [oldestParty], full: false, openedAt: oldestJoined }
    }
    return null
  }

  function evaluatePool(key, entries, capacity, time, usePoolOpened) {
    if (capacity < 2 || !entries.size) return null
    if (key === 'duel') return pickDuelGroup(entries, capacity, time)
    const capLimit = poolLimit(key)
    const openedAt = usePoolOpened ? (opened.get(key) ?? entries.values().next().value) : entries.values().next().value
    let full = false,
      slots = 0
    if (entries.size >= capLimit && capacity >= capLimit) {
      full = true
      slots = capLimit
    } else if (entries.size >= 2 && time - openedAt >= poolWait(key)) {
      slots = Math.min(capacity, entries.size)
    } else if (entries.size === 1 && time - openedAt >= poolBotWait(key)) {
      slots = 1
    } else {
      return null
    }
    const [first, ...rest] = entries.keys()
    const group = [first]
    while (group.length < slots) group.push(rest.splice(draw(rest.length), 1)[0])
    // Rotate the first deployment as well. A team cannot choose its location
    // by being the first or last to join the queue.
    for (let i = group.length - 1; i > 0; i--) {
      const j = draw(i + 1)
      ;[group[i], group[j]] = [group[j], group[i]]
    }
    return { group, full, openedAt }
  }

  function next(free) {
    const time = now()
    let oldest = Infinity,
      chosenGroup = null,
      chosenFull = false
    const consider = (picked) => {
      if (!picked) return
      if (!chosenGroup || (picked.full && !chosenFull) || (picked.full === chosenFull && picked.openedAt < oldest)) {
        chosenGroup = picked.group
        chosenFull = picked.full
        oldest = picked.openedAt
      }
    }
    const split = free && typeof free === 'object'
    for (const [key, entries] of pools) {
      if (!entries.size) continue
      const n = key === 'duel' ? 1 : key
      const capLimit = poolLimit(key)
      if (!split) {
        const upper = typeof free === 'function' ? free([...entries.keys()]) : free
        const capacity = Math.min(capLimit, Math.floor(upper / n))
        consider(evaluatePool(key, entries, capacity, time, true))
        continue
      }
      const localCap = Math.min(capLimit, Math.floor((free.local ?? 0) / n))
      const remoteCap = Math.min(capLimit, Math.floor((free.remote ?? 0) / n))
      const canRemote = free.canRemote ?? (() => true)
      const allRemote = [...entries.keys()].every(canRemote)
      const fullPoolCap = Math.max(localCap, allRemote ? remoteCap : 0)
      consider(evaluatePool(key, entries, fullPoolCap, time, true))
      if (!allRemote && remoteCap > localCap && remoteCap >= 2) {
        const remoteEntries = new Map()
        for (const [party, joinedAt] of entries) {
          if (canRemote(party)) remoteEntries.set(party, joinedAt)
        }
        if (remoteEntries.size) consider(evaluatePool(key, remoteEntries, remoteCap, time, false))
      }
    }
    return chosenGroup
  }
  return { enqueue, pending, remove, status, next }
}
