// Optional product analytics. Never use this data for rewards or player state.
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes } from 'node:crypto'

const anonymous = new Set(['open','resume','moduleError','startupError','graphicsError','loginError'])
const stages = new Set([...anonymous,'login','newProfile','modelReady','lobby','lobbyError','kit','confirmed','stash','market','bench','workshop',
  'queue','cancel','quick','matchError','matched','loading','loaded','loadError','entered','moved','fired','searched',
  'graphicsLost','graphicsRestored','resumeOffered','resumeAccepted','disconnected','reconnected','finished','exit'])
const reasons = new Set(['','sdk','profile','identity','cloud','server','network','denied','expired','busy','other',
  'win','loss','draw','abandoned','disconnected','eliminated','extracted','timeout'])
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const validId = s => typeof s === 'string' && uuid.test(s)
export function openBehavior(file, now = Date.now) {
  let db, cleanup, warned = false
  function warn() {
    if (!warned) console.warn('行为记录暂不可用，游戏继续运行')
    warned = true
  }
  try {
    db = new DatabaseSync(file)
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=0;
      CREATE TABLE IF NOT EXISTS config(salt TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS events(
        page TEXT, seq INTEGER, at INTEGER, player TEXT, game TEXT, mode TEXT,
        device TEXT, stage TEXT, reason TEXT, elapsed INTEGER, PRIMARY KEY(page,seq)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS events_time ON events(at);`)
    let salt = db.prepare('SELECT salt FROM config LIMIT 1').get()?.salt
    if (!salt) {
      salt = randomBytes(32).toString('hex')
      db.prepare('INSERT INTO config VALUES(?)').run(salt)
    }
    const tag = id => createHash('sha256').update(salt).update(id).digest('hex').slice(0,32)
    const put = db.prepare('INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?,?,?,?,?)')
    const prune = () => {
      try { db.prepare('DELETE FROM events WHERE at < ?').run(now() - 30*86400000) } catch { warn() }
    }
    prune()
    cleanup = setInterval(prune, 86400000)
    cleanup.unref()
    return {
      close() { clearInterval(cleanup); db.close() },
      record({page,device,events}, user) {
        if (user && (!user.toy || user.preview)) return
        if (!validId(page) || !['desktop','mobile'].includes(device) || !Array.isArray(events) ||
            !events.length || events.length > 16) return
        const player = user ? tag(user.id) : null
        const at = now()
        try {
          db.exec('BEGIN')
          for (const e of events) {
            if (!e || !stages.has(e.stage) || (!player && !anonymous.has(e.stage)) ||
                !Number.isInteger(e.seq) || e.seq < 1 || e.seq > 512 ||
                !Number.isInteger(e.elapsed) || e.elapsed < 0 || e.elapsed > 86400000 ||
                !['raid','duel',''].includes(e.mode) || !reasons.has(e.reason) ||
                (e.game !== '' && !validId(e.game))) continue
            put.run(page,e.seq,at,player,e.game ? tag(e.game) : null,e.mode,device,e.stage,e.reason,e.elapsed)
          }
          db.exec('COMMIT')
        } catch {
          if (db.isTransaction) db.exec('ROLLBACK')
          warn()
        }
      },
    }
  } catch {
    warn()
    db?.close()
    return null
  }
}
