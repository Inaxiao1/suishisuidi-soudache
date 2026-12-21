// Offline operator surface only. No endpoint accepts a profile or a file path.
import { DatabaseSync, backup } from 'node:sqlite'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  createReadStream,
} from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { auditMarket } from '../market/admin.js'
import { assetReader, checkCatalog, digest } from './store.js'
import { checkPair, files } from './pair.js'
import { assetVersion, protect, migrateProfile, holdings } from './contract.js'
import { settleExchange } from '../../src/exchange.js'

const manifest = 'snapshot.json'
const exists = (db, table) =>
  !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table)
function connection(root, file, readOnly = true) {
  const path = join(root, file)
  protect(statSync(path).isFile() && statSync(path).size > 0, '备份文件不完整')
  return new DatabaseSync(path, { readOnly })
}
function check(db) {
  protect(db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok', 'SQLite 完整性错误')
  protect(!db.prepare('PRAGMA foreign_key_check').get(), '缺失关联记录')
  return exists(db, 'asset_binding')
    ? db.prepare('SELECT pair,identity_key FROM asset_binding WHERE id=1').get()
    : null
}
async function checksum(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
function totals(db, accountDb) {
  const stats = {
    profiles: 0,
    credits: 0,
    tickets: 0,
    skins: 0,
    claims: 0,
    items: 0,
    uniqueEquipment: 0,
    escrow: 0,
    pending: 0,
    legacy: 0,
  }
  const registered = accountDb.prepare('SELECT 1 FROM online_users WHERE id=?')
  const seen = new Set()
  const onUid = (uid) => {
    protect(!seen.has(uid), '跨档案或寄售装备重复')
    seen.add(uid)
  }
  const assets = exists(db, 'asset_format')
  if (assets) {
    const format = db.prepare('SELECT version FROM asset_format WHERE id=1').get()
    protect(format?.version > 0 && format.version <= assetVersion, '无法读取资产库版本')
    checkCatalog(
      db
        .prepare('SELECT id,binding FROM asset_catalog')
        .all()
        .map((r) => [r.id, r.binding]),
    )
    protect(
      !db
        .prepare(
          'SELECT 1 FROM asset_journal j WHERE NOT EXISTS (SELECT 1 FROM room_profiles p WHERE p.account=j.account) LIMIT 1',
        )
        .get(),
      '档案主体缺失',
    )
    for (const s of db.prepare('SELECT digest,data FROM asset_snapshots').iterate())
      protect(digest(s.data) === s.digest, '历史快照受损')
  }
  const read = assets ? assetReader(db) : null
  for (const row of db.prepare('SELECT account,revision,data FROM room_profiles').iterate()) {
    // Temporary sessions have no online_users row. Keep their entire
    // ledger, item, escrow and uniqueness checks in the same audit.
    if (/^preview-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(row.account))
      stats.previewProfiles = (stats.previewProfiles ?? 0) + 1
    else protect(registered.get(row.account), '资产缺少账号')
    const version = read?.(row.account).format ?? 0
    if (version < assetVersion) stats.legacy++
    const profile = migrateProfile(JSON.parse(row.data), version)
    stats.profiles++
    stats.credits += profile.credits
    stats.tickets += profile.career?.tickets ?? 0
    stats.skins += profile.career?.owned?.length ?? 0
    stats.claims += profile.career?.claims?.length ?? 0
    stats.items += holdings(profile, { onUid }).length
    if (profile.pending) stats.pending++
    // Detect invalid legacy escrow before any upgrade touches the source.
    settleExchange(profile, { strict: true })
  }
  if (exists(db, 'market_orders')) {
    for (const row of db
      .prepare("SELECT payload FROM market_orders WHERE state<>'sold' AND delivered IS NULL")
      .iterate()) {
      const item = JSON.parse(row.payload)
      holdings({ inbox: [item] }, { onUid })
      stats.escrow++
    }
  }
  stats.uniqueEquipment = seen.size
  return stats
}
export function auditAssets(root) {
  const handles = []
  try {
    for (const file of files) {
      const db = connection(root, file)
      handles.push(db)
      db.exec('PRAGMA query_only=ON; BEGIN')
    }
    const [a, p] = handles
    checkPair(check(a), check(p))
    const result = totals(p, a)
    const market = exists(p, 'market_schema') ? auditMarket(join(root, files[1])) : null
    if (market) protect(market.ok, '交易行账目不平')
    return { ...result, marketPending: market?.pending ?? 0, orders: market?.orders ?? 0, ok: true }
  } finally {
    for (const db of handles) db.close()
  }
}
async function fileHashes(root) {
  const result = {}
  for (const file of files) {
    const path = join(root, file)
    for (const suffix of ['-wal', '-journal'])
      protect(!existsSync(path + suffix) || statSync(path + suffix).size === 0, '备份存在未合并的写入')
    result[file] = await checksum(path)
  }
  return result
}
export async function verifyBackup(root) {
  const data = JSON.parse(readFileSync(join(root, manifest), 'utf8'))
  protect(data.version === 1 && isDeepStrictEqual(data.hashes, await fileHashes(root)), '备份文件校验不通过')
  const audit = auditAssets(root)
  protect(isDeepStrictEqual(data.audit, audit) && !audit.pending, '备份资产核对不通过')
  return data
}
export async function backupAssets(root, target) {
  // BEGIN IMMEDIATE prevents writes to either SQLite file while the native
  // online backup captures their committed WAL pages via read-only handles.
  // Prevent overwrites even on concurrent invocations; incomplete output
  // lacks a manifest and is deliberately ineligible for restore.
  const locks = []
  try {
    for (const file of files) {
      const db = connection(root, file, false)
      locks.push(db)
      db.exec('PRAGMA busy_timeout=2000; BEGIN IMMEDIATE')
    }
    protect(
      !locks[1]
        .prepare("SELECT 1 FROM room_profiles WHERE json_type(data,'$.pending')='object' LIMIT 1")
        .get(),
      '仍有行动未结算，请先排空对局',
    )
    mkdirSync(target, { mode: 0o700 })
    for (const file of files) {
      const source = connection(root, file)
      try {
        await backup(source, join(target, file))
      } finally {
        source.close()
      }
    }
  } finally {
    for (const db of locks.reverse()) {
      if (db.isTransaction) db.exec('ROLLBACK')
      db.close()
    }
  }
  for (const file of files) {
    chmodSync(join(target, file), 0o600)
    const db = connection(target, file, false)
    try {
      db.exec('PRAGMA journal_mode=DELETE')
    } finally {
      db.close()
    }
  }
  const audit = auditAssets(target)
  const data = { version: 1, created: new Date().toISOString(), hashes: await fileHashes(target), audit }
  writeFileSync(join(target, manifest), JSON.stringify(data, null, 2) + '\n', {
    mode: 0o600,
    flag: 'wx',
    flush: true,
  })
  return data
}
export async function restoreAssets(source, target) {
  const snapshot = await verifyBackup(source)
  mkdirSync(target, { mode: 0o700 })
  for (const file of files) {
    copyFileSync(join(source, file), join(target, file), constants.COPYFILE_EXCL)
    chmodSync(join(target, file), 0o600)
  }
  protect(isDeepStrictEqual(snapshot.hashes, await fileHashes(target)), '恢复后的文件不一致')
  const audit = auditAssets(target)
  protect(isDeepStrictEqual(audit, snapshot.audit), '恢复后的资产不一致')
  return audit
}
