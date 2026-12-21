import { TICK_HZ } from '../timing.js'

// Persistence hooks must return synchronously. A failed write is never
// acknowledged as a successful transfer or a successful settlement.
function attempt(fn, onError) {
  try {
    const result = fn()
    if (result?.then) {
      result.catch(() => {})
      return false
    }
    return result !== false
  } catch (error) {
    onError?.(error)
    return false
  }
}
function replace(record, next) {
  for (const key of Object.keys(record)) if (!Object.hasOwn(next, key)) delete record[key]
  Object.assign(record, next)
}
function failure(seat) {
  return { runId: seat.p.runId, reason: 'storage', value: 0, found: [], seconds: 0, win: false }
}
export function deployRoster(roster, persist, persistAll) {
  const entries = roster.map((s) => [s.p.id, s.profile])
  const ok = persistAll
    ? attempt(() => persistAll(entries))
    : entries.every((args) => attempt(() => persist(...args)))
  for (const seat of roster) {
    if (!ok) {
      replace(seat.profile, seat.before)
      seat.report = failure(seat)
      seat.queue.length = 0
      seat.received = seat.ack
    }
    seat.before = null
  }
}

// Changes to a carried/secured copy and its source container form one
// operation. Only mutating requests need rollback state or disk I/O.
export function checkpointInteraction(seat, msg, boxes, persist, apply) {
  const shared = msg.type === 'take' || msg.from === 'contents' || msg.src?.key === 'contents' || msg.dst?.key === 'contents'
  const box = shared ? seat.focus : msg.type === 'open' ? boxes.get(msg.box) : null
  if (
    !['take', 'use', 'equip', 'gear', 'swap', 'secure', 'restore', 'repack'].includes(msg.type) &&
    !(box?.name === '机密箱' && !box.opened)
  )
    return apply()
  const { p, focus, inventory, profile } = seat
  const pending = profile.pending
  const oldBox = box && structuredClone(box)
  const keys = [
    'bag',
    'secured',
    'layout',
    'gear',
    'condition',
    'gearUids',
    'gearFound',
    'collection',
    'magSize',
    'moduleOn',
    'ammo',
    'otherAmmo',
    'secondaryAmmo',
    'reserve',
    'rounds',
    'magAmmo',
    'ammoLevel',
    'armor',
    'maxArmor',
    'meds',
    'heal',
    'actionTick',
    'request',
    'searching',
    'fireBuffer',
    'slot',
    'switchTarget',
    'alternateView',
  ]
  const before = structuredClone(Object.fromEntries(keys.map((key) => [key, p[key]])))
  const code = apply()
  if (code !== 'ok' || inventory === seat.inventory || attempt(() => persist(p.id, profile))) return code
  seat.inventory = inventory
  seat.focus = focus
  profile.pending = pending
  Object.assign(p, before)
  if (box) replace(box, oldBox)
  return 'storage'
}

// finishRun stages its changes on a cloned profile. The original nested
// references remain valid when a write is refused. Keep one exact staged
// result across retries, with no second simulation, loot drop or award.
export function publishResult(seat, persist, tick, prior) {
  const { profile, p, saving } = seat
  if (saving) {
    if (tick < saving.retryAt) return
    prior = { ...profile }
    replace(profile, saving.next)
    seat.report = saving.report
  }
  let busy = false
  const ok = attempt(
    () => persist(p.id, profile),
    (error) => {
      busy = error?.retryable === true
    },
  )
  if (ok) {
    seat.saving = null
    return
  }
  // A concurrent room may briefly own the write lock. Retain the staged
  // result until it clears, without blocking the simulation or charging a
  // transient lock against the limit for other storage failures.
  const attempts = (saving?.attempts ?? 0) + Number(!busy)
  if (attempts < 3) {
    const delay = busy ? Math.min(TICK_HZ, (saving?.delay ?? 8) * 2) : 15 * attempts
    seat.saving = { next: { ...profile }, report: seat.report, retryAt: tick + delay, delay, attempts }
    seat.report = null
  } else {
    const seconds = seat.report.seconds
    seat.report = { ...failure(seat), seconds }
    seat.saving = null
  }
  replace(profile, prior)
}
