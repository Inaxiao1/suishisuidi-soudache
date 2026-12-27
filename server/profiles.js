import { visibleSkins } from '../src/content/weaponSkins.js'
// Online accounts and private room hosts use separate databases. The
// temporary local inspector never needs to load node:sqlite.
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { mkdirSync, realpathSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { assetStore, installAssets } from './assets/store.js'
import { assetVersion, migrateProfile } from './assets/contract.js'
import { recoverInterrupted } from '../src/rules.js'
import { wornStamp } from '../src/packingRoom.js'
import { settleExchange } from '../src/exchange.js'
import { loadProfile } from '../src/application/profile.js'
import { upgradeMarket } from './market/schema.js'
import { openSocial } from './social.js'
import { openMarket } from './market/service.js'

function transaction(db, fn, readOnly = false) {
  try {
    db.exec(readOnly ? 'BEGIN' : 'BEGIN IMMEDIATE')
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    // SQLite extended return codes keep the primary code in the low byte.
    // Only lock contention is safe to retry beyond the normal failure limit.
    const code = error.errcode & 255
    if (code === 5 || code === 6)
      throw Object.assign(new Error('多人档案库正忙', { cause: error }), { retryable: true })
    throw error
  }
}

// Each live account holds its own empty SQLite transaction in a sidecar.
// SQLite's OS locks disappear on process exit, including crashes, with no
// timeout or stale PID guessing. Other accounts can play in other processes.
function leaseFile(dir, account) {
  const name = createHash('sha256').update(account).digest('hex')
  const lock = new DatabaseSync(join(dir, name + '.lock'))
  try {
    lock.exec('BEGIN IMMEDIATE')
    return lock
  } catch (error) {
    lock.close()
    if (error.errcode === 5 || error.errcode === 6) throw new Error('账号正在其他房间使用', { cause: error })
    throw error
  }
}

export function openProfiles(path, { trading = false, now = Date.now } = {}) {
  if (typeof path !== 'string' || !path.trim() || path === ':memory:') throw Error('请输入多人档案库文件路径')
  const file = resolve(path)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(file)
  const leases = new Map()
  let dir, market
  try {
    dir = realpathSync(file) + '.leases'
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    db.exec(`
      PRAGMA busy_timeout = 1500;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS room_profiles(
        account TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        data TEXT NOT NULL
      ) STRICT;
    `)
    transaction(db, () => {
      installAssets(db)
      if (trading) {
        upgradeMarket(db)
        db.exec(`
          CREATE TABLE IF NOT EXISTS arena_receipts(
            account TEXT NOT NULL, match TEXT NOT NULL, PRIMARY KEY(account,match)
          ) STRICT;
          CREATE TABLE IF NOT EXISTS cloud_pending(account TEXT PRIMARY KEY) STRICT;
        `)
      }
    })
    if (trading) {
      market = openMarket(db, now)
    }
    db.exec('PRAGMA busy_timeout = 0')
  } catch (error) {
    db.close()
    throw error
  }
  const assets = assetStore(db, now)
  const social = trading ? openSocial(db, now) : null
  // Cloud restore is insert-only. A signed but older file must never
  // reverse a sale, a prize or a deployment on a live account.
  function restore(user, fetchSnapshot) {
    if (assets.read(user.id)) return
    const record = fetchSnapshot()
    if (!record) return
    const profile = migrateProfile(record.profile, record.assetVersion ?? 0)
    transaction(db, () => {
      if (assets.read(user.id)) return
      assets.create(user.id, record.revision, JSON.stringify(profile), 'cloud')
      social.note(user, profile)
      social.restore(user.id, record.contacts)
    })
  }
  // An outage on first contact is not evidence of an empty cloud. Keep
  // the server playable but withhold exports until a successful empty read.
  function cloudPending(id) {
    return !!db.prepare('SELECT 1 FROM cloud_pending WHERE account=?').get(id)
  }
  function restoreToy(user, cloud, unpack) {
    const existing = assets.read(user.id)
    if (cloud === undefined) {
      if (!existing) db.prepare('INSERT OR IGNORE INTO cloud_pending VALUES(?)').run(user.id)
      return { cloudPending: cloudPending(user.id), newProfile: !existing }
    }
    if (cloud === null) {
      if (cloudPending(user.id)) db.prepare('DELETE FROM cloud_pending WHERE account=?').run(user.id)
      return existing ? {} : { newProfile: true }
    }
    // Check the owner even if the authoritative profile already exists.
    const snapshot = unpack(user, cloud)
    if (!existing) {
      restore(user, () => snapshot)
      db.prepare('DELETE FROM cloud_pending WHERE account=?').run(user.id)
    }
    return cloudPending(user.id) ? { cloudConflict: true } : {}
  }
  function arenaReward(account, match, change) {
    return checkout(account, (profile) => {
      // The receipt and the actual credit / RP mutation commit together.
      if (db.prepare('INSERT OR IGNORE INTO arena_receipts VALUES(?,?)').run(account, match).changes)
        change(profile)
    }, { reason: 'arena.reward' })
  }
  let closed = false
  // A short-lived lobby edit and a long-running raid take the same lease.
  // Only a raid may retain it after returning. An edit and its related SQL
  // (order, delivery, events and idempotency receipt) commit together.
  function checkout(account, change, { retain = false, notify = false, reason = 'inventory', preserveLoadout } = {}) {
    if (closed) throw Error('档案库已关闭')
    if (
      typeof account !== 'string' ||
      !account.trim() ||
      account.length > 128 ||
      account.includes(String.fromCharCode(0))
    )
      throw Error('无效账号')
    if (leases.has(account)) throw Error('账号正在本房间使用')
    const lock = leaseFile(dir, account)
    try {
      const record = transaction(db, () => {
        const row = assets.read(account)
        const initial = row ? assets.load(account, row) : { profile: loadProfile().profile, revision: 1 }
        const { profile } = initial
        let { revision } = initial
        const interrupted = !!profile.pending
        // Only a locked checkout can settle an interrupted run. Migration
        // and read-only validation must not produce gameplay effects.
        if (interrupted) recoverInterrupted(profile)
        settleExchange(profile, { strict: true })
        const settlement = market?.deliver(account, profile)
        let raw = JSON.stringify(profile)
        if (!row) assets.create(account, revision, raw, 'create')
        else if (raw !== initial.raw && !isDeepStrictEqual(profile, JSON.parse(initial.raw))) {
          loadProfile(profile)
          assets.save(account, revision, raw, interrupted ? 'interrupted' : 'settlement')
          revision++
        }
        if (change) {
          const runs = profile.runs
          const worn = preserveLoadout && wornStamp(profile)
          const character = profile.characterId
          change(profile, revision)
          // Throw inside the same transaction as the order, debit and ledger writes.
          if (preserveLoadout && (worn !== wornStamp(profile) || character !== profile.characterId))
            throw Object.assign(Error('匹配中无法更改出战配装'), { status: 409 })
          if (profile.pending || profile.runs !== runs) throw Error('档案更新冲突')
          const next = JSON.stringify(profile)
          if (next !== raw) {
            loadProfile(profile)
            assets.save(account, revision, next, reason)
            raw = next
            revision++
          }
        }
        return { profile, raw, revision, runs: profile.runs, runId: null, lock, settlement }
      })
      if (retain) leases.set(account, record)
      const { profile, revision, settlement } = record
      return notify && settlement ? { profile, revision, settlement } : { profile, revision }
    } finally {
      if (!leases.has(account)) lock.close()
    }
  }
  const acquire = (account) => checkout(account, null, { retain: true }).profile
  function release(account) {
    const record = leases.get(account)
    if (!record || record.runId) return false
    leases.delete(account)
    record.lock.close()
    return true
  }

  function commitAll(entries) {
    const seen = new Set(),
      changes = []
    for (const [account, profile] of entries) {
      const record = leases.get(account)
      // Object identity is part of the lease, even if the same process
      // immediately reacquires this account for the following deployment.
      if (!record || record.profile !== profile || seen.has(account)) return false
      seen.add(account)
      const runId = profile.pending?.runId ?? null
      if (profile.pending && (typeof runId !== 'string' || !runId)) return false
      const final = !!record.runId && !runId
      if (profile.runs !== record.runs + Number(final)) return false
      if (record.runId && runId && record.runId !== runId) return false
      const raw = JSON.stringify(profile)
      if (raw === record.raw) continue
      loadProfile(profile)
      changes.push({ account, record, raw, runId, final })
    }
    if (!changes.length) return true
    transaction(db, () => {
      for (const { account, record, raw, final, runId } of changes) {
        assets.save(
          account,
          record.revision,
          raw,
          final ? 'result' : runId ? (record.runId ? 'checkpoint' : 'deploy') : 'inventory',
        )
      }
    })
    for (const { account, record, raw, runId, final } of changes) {
      record.revision++
      record.raw = raw
      record.runId = runId
      if (final) {
        leases.delete(account)
        record.lock.close()
      }
    }
    return true
  }
  const commit = (account, profile) => commitAll([[account, profile]])

  // Read-only lobby polls avoid acquiring a deployment lease. A missing
  // record, an interrupted run or an edit requires the same lock as a raid.
  function visit(account, change, { notify = false, reason, preserveLoadout } = {}) {
    if (closed) throw Error('档案库已关闭')
    if (!change) {
      const row = assets.read(account)
      if (row) {
        const profile = JSON.parse(row.data)
        if (row.format === assetVersion && !profile.pending && !market?.due(account))
          return { profile, revision: row.revision }
      }
    }
    return checkout(account, change, { notify, reason, preserveLoadout })
  }

  // Looking at a squadmate must not claim their income, settle their
  // interrupted run or acquire their lease. The member fills any missing
  // preview on the next heartbeat.
  function preview(account) {
    const row = assets.read(account)
    if (!row) return null
    const q = JSON.parse(row.data)
    return { gear: q.gear, characterId: q.characterId, ...visibleSkins(q) }
  }

  function trade(account, data, { preserveLoadout } = {}) {
    let receipt
    const record = checkout(
      account,
      (profile, revision) => {
        receipt = market.execute(account, profile, revision, data)
      },
      { reason: 'trade', preserveLoadout },
    )
    return { ...record, receipt }
  }
  function quotes(account, query) {
    return transaction(db, () => market.snapshot(account, query), true)
  }
  function favorite(account, data) {
    return transaction(db, () => {
      market.favorite(account, data)
      return market.snapshot(account, data)
    })
  }
  function procure(account, kind, data, apply, { preserveLoadout } = {}) {
    let receipt
    const record = checkout(
      account,
      (profile, revision) => {
        receipt = market.procure(account, profile, kind, data, (staged) => apply(staged, revision))
      },
      { reason: kind, preserveLoadout },
    )
    return receipt ? { ...record, receipt } : record
  }

  function expire() {
    try {
      return market.expire()
    } catch (error) {
      // Another process is committing on the same file. The normal read
      // path already excludes elapsed lots, so retry on the next sweep.
      if ([5, 6].includes(error.errcode & 255)) return 0
      throw error
    }
  }

  function close() {
    if (closed) return
    closed = true
    for (const { lock } of leases.values()) lock.close()
    leases.clear()
    db.close()
  }
  return Object.freeze({
    acquire,
    release,
    // Training uses a detached profile without retaining a write lease.
    practiceCopy: (account) => checkout(account, null).profile,
    commit,
    commitAll,
    visit,
    preview,
    close,
    ...(market && {
      social,
      restore,
      restoreToy,
      cloudPending,
      arenaReward,
      contact: (...args) => transaction(db, () => social.update(...args)),
      trade,
      quotes,
      procure,
      favorite,
      expire,
      supply: (account) => transaction(db, () => market.supply(account), true),
    }),
  })
}
