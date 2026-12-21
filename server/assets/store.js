import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { items } from '../../src/cargo.js'
import { parts } from '../../src/kitCatalog.js'
import { assetVersion, protect, protectChange, migrateProfile, validateProfile } from './contract.js'

export const digest = (raw) => createHash('sha256').update(raw).digest('hex')
export const catalogBindings = () =>
  Object.keys(items)
    .sort()
    .map((id) => {
      const part = parts[id]
      return [id, part ? JSON.stringify([part.k, part.t, part.designId ?? null]) : 'loot']
    })

export function checkCatalog(stored, current = catalogBindings()) {
  const map = new Map(current)
  for (const [id, binding] of stored) protect(map.get(id) === binding, '历史物资编号被删除或重新分配 ' + id)
}

// No changes to the client profile shape. Every writer (lobby, room, market,
// cloud import) must share the account's transaction with this journal.
export function installAssets(db) {
  protect(db.isTransaction, '升级必须持有数据库事务')
  db.exec(`
    CREATE TABLE IF NOT EXISTS asset_format(
      id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL
    ) STRICT;
    INSERT OR IGNORE INTO asset_format VALUES(1,0);
  `)
  const version = db.prepare('SELECT version FROM asset_format WHERE id=1').get().version
  protect(version >= 0 && version <= assetVersion, '资产库版本过新')
  if (!version)
    db.exec(`
    CREATE TABLE asset_journal(
      account TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),
      format INTEGER NOT NULL, reason TEXT NOT NULL, digest TEXT NOT NULL,
      credits INTEGER NOT NULL,tickets INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY(account,revision)
    ) WITHOUT ROWID, STRICT;
    CREATE TABLE asset_snapshots(
      account TEXT NOT NULL, slot TEXT NOT NULL, revision INTEGER NOT NULL, format INTEGER NOT NULL,
      digest TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY(account,slot)
    ) WITHOUT ROWID, STRICT;
    CREATE TABLE asset_catalog(id TEXT PRIMARY KEY,binding TEXT NOT NULL) STRICT;
  `)
  const bindings = db
    .prepare('SELECT id,binding FROM asset_catalog')
    .all()
    .map(({ id, binding }) => [id, binding])
  checkCatalog(bindings)
  const current = catalogBindings()
  if (bindings.length !== current.length) {
    const put = db.prepare('INSERT OR IGNORE INTO asset_catalog VALUES(?,?)')
    for (const pair of current) put.run(...pair)
  }
  if (version !== assetVersion) db.prepare('UPDATE asset_format SET version=? WHERE id=1').run(assetVersion)
}

export function assetReader(db) {
  // One SQLite statement sees the same generation of the profile and the
  // journal, including the case where a current profile has disappeared.
  const read = db.prepare(`SELECT p.data,p.revision,j.revision AS head,j.format,j.digest
    FROM (SELECT ? AS account) a
    LEFT JOIN room_profiles p ON p.account=a.account
    LEFT JOIN asset_journal j ON j.account=a.account AND j.revision=(
      SELECT max(revision) FROM asset_journal WHERE account=a.account)`)
  return (account) => {
    const row = read.get(account)
    if (row.head !== null) {
      protect(row.head === row.revision && row.digest === digest(row.data), '档案版本或内容发生变化')
      protect(row.format > 0 && row.format <= assetVersion, '资产格式不兼容')
    }
    if (row.revision === null) return null
    protect(Number.isSafeInteger(row.revision) && row.revision >= 1, '档案版本无效')
    return { revision: row.revision, data: row.data, format: row.format ?? 0 }
  }
}
export function assetStore(db, now) {
  const read = assetReader(db)
  const insert = db.prepare('INSERT INTO room_profiles(account,revision,data) VALUES(?,?,?)')
  const write = db.prepare(
    'UPDATE room_profiles SET data=?,revision=revision+1 WHERE account=? AND revision=?',
  )
  const append = db.prepare('INSERT INTO asset_journal VALUES(?,?,?,?,?,?,?,?)')
  const snapshot = db.prepare('INSERT OR REPLACE INTO asset_snapshots VALUES(?,?,?,?,?,?,?)')
  const requireTransaction = () => protect(db.isTransaction, '禁止脱离事务写入资产')
  function remember(account, slot, row) {
    snapshot.run(account, slot, row.revision, row.format, digest(row.data), row.data, now())
  }
  function record(account, revision, raw, reason) {
    const q = JSON.parse(raw)
    validateProfile(q)
    append.run(account, revision, assetVersion, reason, digest(raw), q.credits, q.career?.tickets ?? 0, now())
  }
  function create(account, revision, raw, reason) {
    requireTransaction()
    protect(!read(account), '已存在玩家资产')
    insert.run(account, revision, raw)
    record(account, revision, raw, reason)
  }
  function save(account, revision, raw, reason) {
    requireTransaction()
    const row = read(account)
    protect(row?.revision === revision && row.format === assetVersion, '档案版本已变化')
    const before = JSON.parse(row.data),
      next = JSON.parse(raw)
    protectChange(before, next, reason)
    // Never overwrite the pre-raid checkpoint with an in-raid state. It
    // serves operator reconciliation only, never automatic replay of loot.
    if (!before.pending) remember(account, next.pending ? 'deployment' : 'previous', row)
    if (write.run(raw, account, revision).changes !== 1) throw Error('账号档案已变化')
    record(account, revision + 1, raw, reason)
  }
  function load(account, row) {
    requireTransaction()
    const data = JSON.parse(row.data)
    const q = migrateProfile(data, row.format)
    if (row.format === assetVersion) return { profile: q, revision: row.revision, raw: row.data }
    remember(account, 'migration-' + row.format, row)
    const changed = !isDeepStrictEqual(q, data)
    const raw = changed ? JSON.stringify(q) : row.data
    const revision = row.revision + Number(changed)
    if (changed) protect(write.run(raw, account, row.revision).changes === 1, '升级时版本已变化')
    record(account, revision, raw, 'migration')
    return { profile: q, revision, raw }
  }
  return { read, create, load, save }
}
