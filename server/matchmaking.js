import { randomInt } from 'node:crypto'

// A queue entry is an entire premade squad. The oldest squad gets the next
// seat, competitors are drawn without replacement from the same size pool.
export function createMatchmaker({ now, waitMs = 4000, limit = 6, draw = randomInt }) {
  const pools = new Map([1, 2, 3].map((n) => [n, new Map()]))
  const pool = (party) => pools.get(party.capacity)
  function enqueue(party) {
    pool(party).set(party, now())
  }
  function pending(party) {
    return pool(party)?.has(party) === true
  }
  function remove(party) {
    return pool(party)?.delete(party) === true
  }
  function status(party) {
    if (!pending(party)) return null
    const entries = pool(party)
    return {
      teams: entries.size,
      players: party.capacity * entries.size,
      elapsed: Math.max(0, Math.floor((now() - entries.get(party)) / 1000)),
    }
  }
  function next(free) {
    const time = now()
    let oldest = Infinity,
      chosen,
      count = 0
    for (const [n, entries] of pools) {
      const slots = Math.min(limit, entries.size, Math.floor(free / n))
      if (slots < 2) continue
      const [first, second] = entries.values()
      if (first >= oldest || (slots < limit && time - second < waitMs)) continue
      chosen = entries
      count = slots
      oldest = first
    }
    if (!chosen) return null
    const [first, ...rest] = chosen.keys()
    const group = [first]
    while (group.length < count) group.push(rest.splice(draw(rest.length), 1)[0])
    // Rotate the first deployment as well. A team cannot choose its location
    // by being the first or last to join the queue.
    for (let i = group.length - 1; i > 0; i--) {
      const j = draw(i + 1)
      ;[group[i], group[j]] = [group[j], group[i]]
    }
    return group
  }
  return { enqueue, pending, remove, status, next }
}
