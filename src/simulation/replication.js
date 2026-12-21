// The baseline is exactly one peer.read() snapshot, never a room or actor.
// Deltas replace named fields. Entity lists use per-ID edits, including
// teammates who have moved outside the local visibility radius.
const lists = ['players', 'containers', 'squad']
const sameSeat = (a, b) => a && b && a.version === b.version && a.room === b.room && a.actor === b.actor
const sequence = (tick) => Number.isSafeInteger(tick) && tick >= 0
function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
}

// Negotiated on join. Bit positions are part of actorMask v1. Use the
// named patch for new fields until both sides support another version.
export const ACTOR_MASK = 1
const fields = [
  'x',
  'y',
  'z',
  'yaw',
  'pitch',
  'moving',
  'sprint',
  'crouch',
  'ground',
  'action',
  'actionTick',
  'slot',
  'attentive',
  'slide',
  'hurtTick',
  'climbPhase',
  'grip',
  'audible',
  'moduleOn',
  'moduleTone',
  'appearance',
]
const bits = new Map(fields.map((key, i) => [key, 1 << i]))

// An optional removal mask follows the changed-field mask only when
// a transient property expires (for instance the end of a fire sound).
const hasRemovals = 1 << fields.length

function pack({ diff, removed }, row) {
  let mask = 0
  for (const key of Object.keys(diff)) {
    if (key === 'id') continue
    const bit = bits.get(key)
    if (!bit) return removed ? row : diff
    mask |= bit
  }
  const values = removed ? [row.id, mask | hasRemovals, removed] : [row.id, mask]
  for (let i = 0; mask; i++, mask >>>= 1) if (mask & 1) values.push(diff[fields[i]])
  return values
}

function unpack(prev, values) {
  const flags = values[1]
  if (!Number.isInteger(flags) || flags <= 0 || flags >= 2 * hasRemovals) throw Error('Invalid actor mask')
  const mask = flags & (hasRemovals - 1)
  let next = 2,
    removed = 0
  if (flags & hasRemovals) {
    removed = values[next++]
    if (!Number.isInteger(removed) || removed <= 0 || removed >= hasRemovals || removed & mask)
      throw Error('Invalid actor removal mask')
  }
  const row = { ...prev }
  for (let i = 0, bits = mask; bits; i++, bits >>>= 1) if (bits & 1) row[fields[i]] = values[next++]
  for (let i = 0; removed; i++, removed >>>= 1) if (removed & 1) delete row[fields[i]]
  if (next !== values.length) throw Error('Invalid actor patch length')
  return row
}

function difference(prev, row) {
  let diff,
    removed = 0
  for (const key of Object.keys(prev)) {
    if (Object.hasOwn(row, key)) continue
    const bit = bits.get(key)
    if (!bit) return { prev, diff: row }
    removed |= bit
  }
  if (removed) diff = { id: row.id }
  for (const key of Object.keys(row))
    if (!same(prev[key], row[key])) (diff ??= { id: row.id })[key] = row[key]
  return { prev, diff, removed }
}

function changes(before, after, cache, compact) {
  const set = [],
    patch = []
  const edit = {}
  function compare(prev, row) {
    if (!prev) {
      set.push(row)
      return
    }
    // A join, resync or skipped send can leave a peer on a different
    // baseline. Only identical pairs of public objects can reuse an edit.
    let hit = cache?.get(row)
    if (hit?.prev !== prev) {
      hit = difference(prev, row)
      cache?.set(row, hit)
    }
    if (!hit.diff) return
    if (hit.diff === row || (hit.removed && !compact)) return set.push(row)
    const edit = compact ? (hit.packed ??= pack(hit, row)) : hit.diff
    if (edit === row) set.push(row)
    else patch.push(edit)
  }
  function result() {
    if (set.length) edit.set = set
    if (patch.length) edit.patch = patch
    return Object.keys(edit).length ? edit : null
  }
  // Stationary lists are common. Avoid allocating a lookup table per seat.
  if (before.length === after.length && before.every((row, i) => row.id === after[i].id)) {
    for (let i = 0; i < after.length; i++) compare(before[i], after[i])
    return result()
  }
  const byId = new Map(before.map((row) => [row.id, row]))
  const visible = new Set()
  for (const row of after) {
    visible.add(row.id)
    compare(byId.get(row.id), row)
  }
  const remove = []
  for (const id of byId.keys())
    if (!visible.has(id)) {
      remove.push(id)
      byId.delete(id)
    }
  for (const row of set) byId.set(row.id, row)
  if (remove.length) edit.remove = remove
  const ids = byId.keys()
  if (after.some((row) => row.id !== ids.next().value)) edit.order = after.map((row) => row.id)
  return result()
}

function update(rows, edit) {
  if (!edit) return rows
  const byId = new Map(rows.map((row) => [row.id, row]))
  for (const id of edit.remove ?? []) byId.delete(id)
  for (const row of edit.set ?? []) byId.set(row.id, row)
  for (const item of edit.patch ?? []) {
    const packed = Array.isArray(item)
    const id = packed ? item[0] : item.id
    const prev = byId.get(id)
    if (!prev) throw new Error('Invalid row baseline')
    byId.set(id, packed ? unpack(prev, item) : { ...prev, ...item })
  }
  return edit.order ? edit.order.map((id) => byId.get(id)) : [...byId.values()]
}

function frame(previous, current, edits, compact) {
  if (!sequence(current?.tick)) throw new Error('Invalid snapshot tick')
  const { version, room, actor, tick } = current
  if (
    !sameSeat(previous, current) ||
    previous.finished ||
    current.finished ||
    tick <= previous.tick ||
    !!previous.arena !== !!current.arena ||
    !!previous.squad !== !!current.squad
  )
    return { type: 'full', tick, state: current }
  const packet = { type: 'delta', version, room, actor, tick, base: previous.tick }
  for (const key of ['ack', 'received', 'search'])
    if (!same(previous[key], current[key])) packet[key] = current[key]
  for (const key of lists) {
    if (!current[key]) continue
    const edit = changes(
      previous[key],
      current[key],
      key === 'squad' ? null : edits,
      key === 'players' && compact,
    )
    if (edit) packet[key] = edit
  }
  // The client gates movement and fire on the authoritative arena phase.
  // Send only changed fields so the clock does not resend the zone and roster.
  if (current.arena) {
    for (const key of Object.keys(current.arena))
      if (!same(previous.arena[key], current.arena[key])) (packet.arena ??= {})[key] = current.arena[key]
  }
  for (const key of Object.keys(current.self)) {
    if (!same(previous.self[key], current.self[key])) (packet.self ??= {})[key] = current.self[key]
  }
  // Receipts form a bounded, append-only queue. Retain the shared prefix of
  // the current queue even when the oldest acknowledgments have expired.
  const old = previous.receipts,
    next = current.receipts
  if (!same(old, next)) {
    const offset = old.findIndex((row) => row.seq === next[0]?.seq)
    const keep = offset < 0 ? 0 : old.length - offset
    const retained =
      keep <= next.length && old.slice(old.length - keep).every((row, i) => same(row, next[i])) ? keep : 0
    packet.receipts = { keep: retained, add: next.slice(retained) }
  }
  return packet
}

// Wire boundaries own the parsed JSON and serialize synchronously. The
// object API below still returns detached copies for arbitrary callers.
export function serializeFrame(previous, current, edits, compact = false) {
  const packet = frame(previous, current, edits, compact)
  return { full: packet.type === 'full', data: JSON.stringify(packet) }
}

export function encodeFrame(previous, current) {
  return structuredClone(frame(previous, current))
}

export function decodeFrame(previous, packet) {
  return structuredClone(applyWireFrame(previous, packet))
}

export function applyWireFrame(previous, packet) {
  if (!sequence(packet?.tick)) throw new Error('Invalid frame tick')
  if (packet.type === 'full') {
    if (packet.state?.tick !== packet.tick) throw new Error('Invalid full frame')
    if (sameSeat(previous, packet.state) && packet.tick < previous.tick)
      throw new Error('Received out-of-order full frame')
    return packet.state
  }
  if (
    packet.type !== 'delta' ||
    !sameSeat(previous, packet) ||
    previous.finished ||
    previous.tick !== packet.base ||
    !sequence(packet.base) ||
    packet.tick <= packet.base
  )
    throw new Error('Frame baseline mismatch or out-of-order tick')
  const state = { ...previous, tick: packet.tick, self: { ...previous.self, ...packet.self } }
  if (packet.arena) state.arena = { ...previous.arena, ...packet.arena }
  for (const key of ['ack', 'received', 'search']) if (Object.hasOwn(packet, key)) state[key] = packet[key]
  for (const key of lists) if (packet[key]) state[key] = update(previous[key], packet[key])
  if (packet.receipts) {
    const { keep, add } = packet.receipts
    if (!sequence(keep) || keep > previous.receipts.length) throw new Error('Invalid receipt baseline')
    state.receipts = previous.receipts.slice(previous.receipts.length - keep).concat(add)
  }
  return state
}
