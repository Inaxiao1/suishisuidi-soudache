import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const lifetime = 7 * 24 * 60 * 60
const digest = (kind, value) =>
  createHash('sha256')
    .update(kind + '\0')
    .update(value)
    .digest()
const failure = (status, message) => Object.assign(new Error(message), { status })

// A random account key can be carried between devices. Only its digest is
// durable. Browser sessions use independent, revocable, shorter-lived tokens.
function accountKey(input) {
  if (typeof input !== 'string' || input.length > 80) return null
  const match = /^sw17-?([a-f0-9]{8})-?([a-f0-9]{8})-?([a-f0-9]{8})-?([a-f0-9]{8})$/i.exec(input.trim())
  return match ? digest('account', match.slice(1).join('').toUpperCase()) : null
}

function sessionToken(req, name) {
  const header = req?.headers?.cookie
  if (typeof header !== 'string') return null
  let found
  for (const field of header.split(';')) {
    const part = field.trim()
    if (!part.startsWith(name + '=')) continue
    const token = part.slice(name.length + 1)
    if (found || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
    found = token
  }
  return found ? digest('session', found) : null
}

// Limit authentication, not the frequent in-game session checks. Fixed
// windows keep memory bounded even when a service sees many source addresses.
function limiter() {
  const windows = new Map()
  return (ip, time) => {
    const key = typeof ip === 'string' && ip.length <= 96 ? ip : ''
    let slot = windows.get(key)
    if (!slot || time >= slot.expires) {
      windows.delete(key)
      if (windows.size >= 4096) windows.delete(windows.keys().next().value)
      slot = { expires: time + 60000, requests: 0, failures: 0 }
      windows.set(key, slot)
    }
    if (slot.failures >= 12 || ++slot.requests > 96) throw failure(429, '尝试过于频繁，请稍后再试')
    return slot
  }
}

function prepare(db) {
  const insert = db.prepare(
    'INSERT INTO online_users(id,name,key_hash) VALUES (?,?,?) ON CONFLICT(name) DO NOTHING',
  )
  const find = db.prepare('SELECT id,name FROM online_users WHERE key_hash=?')
  const save = db.prepare('INSERT INTO online_sessions(token_hash,user_id,expires) VALUES (?,?,?)')
  const session = db.prepare(`SELECT u.id,u.name FROM online_users u JOIN online_sessions s ON u.id=s.user_id
                              WHERE s.token_hash=? AND s.expires>?`)
  const remove = db.prepare('DELETE FROM online_sessions WHERE token_hash=?')
  const expire = db.prepare('DELETE FROM online_sessions WHERE expires<=?')
  const prune = db.prepare(`DELETE FROM online_sessions WHERE rowid IN (
    SELECT rowid FROM online_sessions WHERE user_id=? ORDER BY expires DESC, rowid DESC LIMIT -1 OFFSET 8
  )`)
  return { insert, find, save, session, remove, expire, prune }
}

export function openIdentity(path, { secure = false, registrationKey = '', now = Date.now } = {}) {
  if (typeof registrationKey !== 'string' || registrationKey.length > 256) throw failure(500, '注册设置无效')
  const gate = registrationKey ? digest('gate', registrationKey) : null
  const name = secure ? '__Host-spillway17' : 'spillway17_dev'
  function cookie(token, seconds) {
    return (
      name +
      '=' +
      token +
      '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      seconds +
      (secure ? '; Secure' : '')
    )
  }
  let db,
    queries,
    closed = false
  try {
    if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 })
    db = new DatabaseSync(path)
    db.exec(`
      PRAGMA busy_timeout = 1500;
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS online_users (
        id TEXT PRIMARY KEY,
        name TEXT COLLATE NOCASE NOT NULL UNIQUE,
        key_hash BLOB NOT NULL UNIQUE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS online_sessions (
        token_hash BLOB PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES online_users(id) ON DELETE CASCADE,
        expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS toy_accounts(
        id TEXT PRIMARY KEY REFERENCES online_users(id) ON DELETE CASCADE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS toy_nonces(nonce BLOB PRIMARY KEY, expires INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS toy_expiry ON toy_nonces(expires);
      CREATE INDEX IF NOT EXISTS online_sessions_expiry ON online_sessions(expires);
      CREATE INDEX IF NOT EXISTS online_sessions_account ON online_sessions(user_id, expires);
      PRAGMA busy_timeout = 0;
    `)
    queries = prepare(db)
  } catch {
    db?.close()
    throw failure(503, '无法打开账号库')
  }
  const { insert, find, save, session, remove, expire, prune } = queries
  const throttle = limiter()

  function access(fn) {
    if (closed) throw failure(503, '账号服务已关闭')
    try {
      return fn()
    } catch (err) {
      if (db.isTransaction) db.exec('ROLLBACK')
      if (err.status) throw err
      throw failure(503, '账号服务暂时不可用，请稍后重试')
    }
  }

  function issue(ip, identify) {
    const time = now()
    const slot = throttle(ip, time)
    try {
      return access(() => {
        db.exec('BEGIN IMMEDIATE')
        const result = identify()
        const token = randomBytes(32).toString('base64url')
        expire.run(time)
        save.run(
          digest(result.user.toy ? 'toy-session' : 'session', token),
          result.user.id,
          time + (result.user.toy ? 6 * 3600 : lifetime) * 1000,
        )
        prune.run(result.user.id)
        db.exec('COMMIT')
        return result.user.toy ? { ...result, bearer: token } : { ...result, cookie: cookie(token, lifetime) }
      })
    } catch (err) {
      if (err.status < 500) slot.failures++
      throw err
    }
  }

  function register(nickname, invitation, ip) {
    return issue(ip, () => {
      if (
        gate &&
        (typeof invitation !== 'string' ||
          invitation.length > 256 ||
          !timingSafeEqual(digest('gate', invitation), gate))
      )
        throw failure(403, '注册邀请码无效')
      const alias = typeof nickname === 'string' && nickname.length <= 64 ? nickname.trim() : ''
      if (!/^[\p{Unified_Ideograph}a-zA-Z0-9_-]{2,16}$/u.test(alias))
        throw failure(400, '昵称为 2 至 16 个汉字、英文字母、数字、下划线或短横线')
      const user = { id: randomUUID(), name: alias }
      const key = 'SW17-' + randomBytes(16).toString('hex').toUpperCase().match(/.{8}/g).join('-')
      if (!insert.run(user.id, alias, accountKey(key)).changes) throw failure(409, '该昵称已被使用')
      return { user, key }
    })
  }

  function login(key, ip) {
    return issue(ip, () => {
      const hash = accountKey(key)
      const user = hash && find.get(hash)
      if (!user) throw failure(401, '个人通行码无效')
      return { user: { ...user } }
    })
  }

  function enterToy(verified, nickname, ip) {
    return issue(ip, () => {
      const { id, replay, expires } = verified
      if (replay) {
        db.prepare('DELETE FROM toy_nonces WHERE expires<=?').run(now())
        if (!db.prepare('INSERT OR IGNORE INTO toy_nonces VALUES(?,?)').run(replay, expires).changes)
          throw failure(401, '登录凭证已使用，请重新获取')
      }
      const existing = db
        .prepare('SELECT name FROM online_users JOIN toy_accounts USING(id) WHERE id=?')
        .get(id)
      if (existing) return { user: { id, name: existing.name, toy: true } }
      const safe =
        typeof nickname === 'string'
          ? Array.from(nickname.trim().replace(/[^\p{L}\p{N}_-]/gu, ''))
              .slice(0, 16)
              .join('')
          : ''
      const alias = safe || '干员' + id.slice(0, 6)
      for (const name of [
        alias,
        alias.slice(0, 9) + '_' + id.slice(0, 6),
        '干员' + id.replaceAll('-', '').slice(0, 14),
      ]) {
        if (insert.run(id, name, randomBytes(32)).changes) {
          db.prepare('INSERT INTO toy_accounts VALUES(?)').run(id)
          return { user: { id, name, toy: true } }
        }
      }
      throw failure(409, '无法分配干员名')
    })
  }
  function readToy(auth) {
    return access(() => {
      const raw = auth?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
      const user = raw && session.get(digest('toy-session', raw), now())
      return user ? { ...user, toy: true } : null
    })
  }
  function logoutToy(auth) {
    const raw = auth?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
    if (raw) access(() => remove.run(digest('toy-session', raw)))
  }
  function read(req) {
    return access(() => {
      const token = sessionToken(req, name)
      const user = token && session.get(token, now())
      return user ? { ...user } : null
    })
  }

  function logout(req) {
    return access(() => {
      const token = sessionToken(req, name)
      if (token) remove.run(token)
      return cookie('', 0)
    })
  }

  function close() {
    if (!closed) db.close()
    closed = true
  }

  return Object.freeze({ register, login, read, logout, enterToy, readToy, logoutToy, close })
}
