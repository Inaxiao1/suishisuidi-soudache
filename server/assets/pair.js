import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { protect } from './contract.js'

export const files = ['accounts.sqlite', 'players.sqlite']
const binding = (db, schema) =>
  db.prepare('SELECT pair,identity_key FROM ' + schema + '.asset_binding WHERE id=1').get()
export function checkPair(accounts, players) {
  protect(
    !!accounts === !!players &&
      accounts?.pair === players?.pair &&
      accounts?.identity_key === players?.identity_key,
    '账号库与资产库不配套，请从同一备份恢复',
  )
}
// A missing database must not turn a returning operator into a new player.
// Bind both files once, including existing installations on first upgrade.
export function bindDatabases(root, identityKey) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const [a, p] = files.map((name) => join(root, name))
  protect(existsSync(a) === existsSync(p), '账号或资产库文件缺失')
  if (existsSync(a)) protect(statSync(a).size > 0 && statSync(p).size > 0, '数据库文件为空')
  const db = new DatabaseSync(a)
  try {
    db.prepare('ATTACH DATABASE ? AS players').run(p)
    db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE')
    for (const schema of ['main', 'players'])
      db.exec(
        'CREATE TABLE IF NOT EXISTS ' +
          schema +
          '.asset_binding(id INTEGER PRIMARY KEY CHECK(id=1),pair TEXT NOT NULL,identity_key TEXT) STRICT',
      )
    const existing = binding(db, 'main')
    checkPair(existing, binding(db, 'players'))
    if (existing?.identity_key && identityKey)
      protect(existing.identity_key === identityKey, 'Toy 作品或身份密钥不匹配，禁止生成新账号')
    const pair = existing?.pair ?? randomUUID()
    if (!existing || (!existing.identity_key && identityKey)) {
      for (const schema of ['main', 'players']) {
        db.prepare('INSERT OR REPLACE INTO ' + schema + '.asset_binding VALUES(1,?,?)').run(
          pair,
          identityKey ?? null,
        )
      }
    }
    db.exec('COMMIT')
  } finally {
    if (db.isTransaction) db.exec('ROLLBACK')
    db.close()
  }
}
