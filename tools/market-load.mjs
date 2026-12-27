// A real packaged process, disposable profiles and 48 loopback sessions.
// Exercise price reads and one contested purchase while the seller is deployed.
// This is a reproducible contention scenario, not a production capacity claim.
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { openProfiles } from '../server/profiles.js'
import { openIdentity } from '../server/identity.js'
import { bindDatabases } from '../server/assets/pair.js'
import { auditMarket } from '../server/market/admin.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { deposit } from '../src/cargo.js'
import { loadProfile } from '../src/application/profile.js'
import { policy, selectLots } from '../src/application/tradeRules.js'
import { makeHost, seedMarket } from './market-fixtures.mjs'

const count = Number(process.argv[2] ?? 20000)
if (!Number.isInteger(count) || count < 100 || count > 100000)
  throw Error('测试挂单数应在 100 至 100000 之间')
const folder = await mkdtemp(join(tmpdir(), 'spillway-room-and-market-'))
const path = join(folder, 'players.sqlite')
const requestId = () => randomBytes(16).toString('hex')
const actors = [],
  gaps = []
const summary = (values) => {
  const rows = values.slice().sort((a, b) => a - b)
  const at = (p) => Number(rows[Math.ceil(p * rows.length) - 1].toFixed(2))
  return { n: values.length, p50: at(0.5), p95: at(0.95), max: at(1) }
}
async function until(check) {
  const limit = Date.now() + 8000
  while (!check()) {
    if (Date.now() > limit) throw Error('等待对局状态超时')
    await delay(10)
  }
}

async function scenario(call, origin) {
  // Create all sessions through the ordinary registration flow.
  const [seller, partner, ...buyers] = await Promise.all(
    Array.from({ length: 48 }, (_, i) => call(null, 'register', { name: '山谷' + i })),
  )
  const store = openProfiles(path)
  let seeded
  try {
    seeded = store.visit(seller.user.id, (q) => assert.ok(deposit(q, 'cell', { source: 'raid' })))
  } finally {
    store.close()
  }
  const listing = await call(seller, 'trade', {
    kind: 'list',
    item: 'cell',
    price: 1800,
    policy: policy.version,
    index: seeded.profile.stash.length - 1,
    revision: seeded.revision,
    requestId: requestId(),
  })
  const { room } = await call(seller, 'create', { mode: 'squad', capacity: 2 })
  const {
    room: { stamp },
  } = await call(partner, 'join', { code: room.code })
  for (const actor of [seller, partner]) await call(actor, 'ready', { stamp, ready: true, revision: (await call(actor, 'state')).revision })
  const {
    room: { matchId },
  } = await call(seller, 'start', { stamp })
  let lastFrame = 0
  for (const owner of [seller, partner]) {
    const { ticket } = await call(owner, 'seat', { matchId })
    class Socket extends WebSocket {
      constructor(url) {
        super(url, { headers: { Origin: origin, Cookie: owner.cookie }, handshakeTimeout: 3000 })
      }
    }
    const onState = (frame) => {
      if (owner !== seller || !frame.tick || frame.finished) return
      const now = performance.now()
      if (lastFrame) gaps.push(now - lastFrame)
      lastFrame = now
    }
    actors.push(
      await connectRoom(origin.replace(/^http/, 'ws') + '/play/' + matchId, ticket, { Socket, onState }),
    )
  }
  await until(() => actors.every((peer) => peer.read().tick >= 10))
  const start = actors[0].read().tick
  const metrics = { market: [], supply: [], trade: [] }
  const wave = async (action, run) => {
    return Promise.all(
      buyers.map(async (b, i) => {
        const t = performance.now()
        const result = await run(b, i)
        metrics[action].push(performance.now() - t)
        return result
      }),
    )
  }
  const peek = () => wave('market', (user) => call(user, 'market', { item: 'cell', band: 'new' }))
  const first = await peek()
  assert.ok(first.every((state) => state.market.book.lots[0].order === listing.receipt.order))
  await delay(130)
  await wave('supply', (user) => call(user, 'supply'))
  await delay(130)
  const replies = await wave('trade', (user, i) =>
    call(
      user,
      'trade',
      {
        kind: 'buy',
        revision: first[i].revision,
        requestId: requestId(),
        ...selectLots(first[i].market.book, 1),
      },
      [200, 409],
    ),
  )
  const wins = replies.filter((res) => res.receipt?.kind === 'buy')
  assert.equal(wins.length, 1)
  assert.equal(wins[0].profile.credits, 8200)
  assert.equal(replies.filter((res) => res.error).length, 45)
  assert.equal((await call(seller, 'state')).profile, null)
  await delay(130)
  const next = await peek()
  assert.ok(next.every((state) => state.market.book.lots[0].price === 2000))
  assert.equal(next.filter((s) => s.profile.credits === 8200).length, 1)
  assert.equal(next.filter((s) => s.profile.credits === 10000).length, 45)
  await delay(130)
  await wave('supply', (user) => call(user, 'supply'))
  await until(() => actors.every((p) => p.read().tick - start >= 65))
  const elapsed = actors[0].read().tick - start
  for (const actor of actors) assert.ok(actor.send('abandon'))
  await until(() => actors.every((p) => p.read().finished))
  const paid = await call(seller, 'state')
  assert.equal(paid.profile.credits, seeded.profile.credits + listing.receipt.net)
  assert.equal((await call(seller, 'state')).revision, paid.revision)
  const audit = auditMarket(path)
  assert.ok(audit.ok)
  assert.equal(audit.sold, 1)
  assert.equal(audit.open, count)
  assert.equal(audit.pending, 0)
  console.log(
    JSON.stringify(
      {
        sessions: 48,
        field: 2,
        buyers: buyers.length,
        backgroundListings: count,
        sold: wins.length,
        stale: 45,
        ticksAdvanced: elapsed,
        burstLatencyMs: Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, summary(v)])),
        snapshotGapMs: summary(gaps),
        sellerCredits: paid.profile.credits,
        imbalance: audit.imbalance,
      },
      null,
      2,
    ),
  )
}
try {
  bindDatabases(folder)
  openIdentity(join(folder, 'accounts.sqlite')).close()
  openProfiles(path, { trading: true }).close()
  const db = new DatabaseSync(path)
  try {
    db.exec('BEGIN IMMEDIATE')
    const seller = db.prepare('INSERT INTO room_profiles(account,revision,data) VALUES(?,1,?)')
    const base = JSON.stringify(loadProfile().profile)
    seedMarket(db, count, Date.now(), (id) => seller.run(id, base))
    db.exec('COMMIT')
  } finally {
    db.close()
  }
  await makeHost(resolve('output/online'), folder, async (...args) => {
    try {
      await scenario(...args)
    } finally {
      for (const actor of actors) actor.close()
    }
  })
} finally {
  await rm(folder, { recursive: true, force: true })
}
