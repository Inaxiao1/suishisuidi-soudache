import { reject, summary } from './career.js'
import { ARENA_START_RP, normalizeArenaStats } from '../src/content/rank.js'

// Friendships share one undirected edge. "sender" records which side can
// cancel a request. Only the other participant can accept it.
export function openSocial(db, now) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS operators(
  id TEXT PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE,xp INTEGER NOT NULL,rev INTEGER NOT NULL DEFAULT 0
 ) STRICT;
 CREATE INDEX IF NOT EXISTS operators_score ON operators(xp DESC,id);
 CREATE INDEX IF NOT EXISTS operators_name ON operators(name);
 CREATE TABLE IF NOT EXISTS contacts(
  a TEXT NOT NULL,b TEXT NOT NULL,sender TEXT NOT NULL,accepted INTEGER NOT NULL,
  PRIMARY KEY(a,b),CHECK(a<b)
 ) STRICT;
 CREATE INDEX IF NOT EXISTS contacts_other ON contacts(b);
 CREATE TABLE IF NOT EXISTS pending_restore(
   owner TEXT NOT NULL, peer TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY(owner,peer)
 ) STRICT;
 CREATE INDEX IF NOT EXISTS pending_peer ON pending_restore(peer);
 `)
  // Safe online column migration for 1v1 ranked leaderboard fields.
  const cols = new Set(db.prepare('PRAGMA table_info(operators)').all().map((c) => c.name))
  if (!cols.has('arena_rp')) db.exec(`ALTER TABLE operators ADD COLUMN arena_rp INTEGER NOT NULL DEFAULT ${ARENA_START_RP}`)
  if (!cols.has('arena_games')) db.exec('ALTER TABLE operators ADD COLUMN arena_games INTEGER NOT NULL DEFAULT 0')
  if (!cols.has('arena_wins')) db.exec('ALTER TABLE operators ADD COLUMN arena_wins INTEGER NOT NULL DEFAULT 0')
  if (!cols.has('arena_peak')) db.exec(`ALTER TABLE operators ADD COLUMN arena_peak INTEGER NOT NULL DEFAULT ${ARENA_START_RP}`)
  db.exec('CREATE INDEX IF NOT EXISTS operators_arena ON operators(arena_rp DESC,arena_wins DESC,id)')

  const upsert = db.prepare(
    `INSERT INTO operators(id,name,xp,arena_rp,arena_games,arena_wins,arena_peak) VALUES(?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET
       name=excluded.name,xp=excluded.xp,
       arena_rp=excluded.arena_rp,arena_games=excluded.arena_games,
       arena_wins=excluded.arena_wins,arena_peak=excluded.arena_peak
     WHERE name<>excluded.name OR xp<>excluded.xp OR arena_rp<>excluded.arena_rp
        OR arena_games<>excluded.arena_games OR arena_wins<>excluded.arena_wins OR arena_peak<>excluded.arena_peak`,
  )
  const person = db.prepare('SELECT * FROM operators WHERE id=?')
  const edge = db.prepare('SELECT * FROM contacts WHERE a=? AND b=?')
  const list = db.prepare('SELECT * FROM contacts WHERE a=? OR b=?')
  const bump = db.prepare('UPDATE operators SET rev=rev+1 WHERE id=? OR id=?')
  const remove = db.prepare('DELETE FROM contacts WHERE a=? AND b=?')
  const add = db.prepare('INSERT INTO contacts VALUES(?,?,?,0)')
  const confirm = db.prepare('UPDATE contacts SET accepted=1 WHERE a=? AND b=?')
  const count = db.prepare('SELECT COUNT(*) AS n FROM contacts WHERE a=? OR b=?')
  const search = db.prepare(
    'SELECT id,name,xp FROM operators WHERE id<>? AND instr(lower(name),lower(?))>0 ORDER BY (name=?) DESC,name LIMIT 12',
  )
  const top = db.prepare('SELECT name,xp AS score FROM operators ORDER BY xp DESC,id LIMIT 50')
  const standing = db.prepare('SELECT COUNT(*)+1 AS rank FROM operators WHERE xp>? OR (xp=? AND id<?)')
  const topArena = db.prepare(
    'SELECT name,arena_rp AS rp,arena_wins AS wins,arena_games AS games,arena_peak AS peakRp FROM operators WHERE arena_games>0 ORDER BY arena_rp DESC,arena_wins DESC,id LIMIT 50',
  )
  const arenaStanding = db.prepare(
    'SELECT COUNT(*)+1 AS rank FROM operators WHERE arena_games>0 AND (arena_rp>? OR (arena_rp=? AND arena_wins>?) OR (arena_rp=? AND arena_wins=? AND id<?))',
  )
  const online = new Map(),
    delays = new Map()
  const expose = ({ id, name, xp }) => ({ id, name, xp, online: (online.get(id) ?? 0) > now() })
  const get = (id, other) => edge.get(...[id, other].sort())
  function note(user, q) {
    const score = summary(q).xp
    const a = normalizeArenaStats(q?.arena)
    const row = person.get(user.id)
    if (
      !row ||
      row.name !== user.name ||
      row.xp !== score ||
      row.arena_rp !== a.rp ||
      row.arena_games !== a.games ||
      row.arena_wins !== a.wins ||
      row.arena_peak !== a.peakRp
    ) {
      upsert.run(user.id, user.name, score, a.rp, a.games, a.wins, a.peakRp)
    }
    online.set(user.id, now() + 16000)
    return row?.rev ?? 0
  }
  function find(id, input) {
    if (typeof input !== 'string' || !input.trim() || input.length > 48) reject('请输入干员名称', 400)
    return search.all(id, input.trim(), input.trim()).map(expose)
  }
  function contacts(id) {
    return list.all(id, id).flatMap((e) => {
      const other = person.get(e.a === id ? e.b : e.a)
      return other
        ? [{ ...expose(other), state: e.accepted ? 'friend' : e.sender === id ? 'out' : 'in' }]
        : []
    })
  }
  function update(id, other, kind) {
    if (typeof other !== 'string' || other === id || !person.get(other)) reject('请选择其他干员')
    const pair = [id, other].sort()
    const current = get(id, other)
    if (kind === 'add' && !current) {
      if (count.get(id, id).n >= 100 || count.get(other, other).n >= 100) reject('好友列表已满')
      add.run(...pair, id)
    } else if (kind === 'accept' && current && !current.accepted && current.sender !== id)
      confirm.run(...pair)
    else if (kind === 'remove' && current) remove.run(...pair)
    else reject('好友状态已变化')
    bump.run(id, other)
  }
  function allowInvite(id, other) {
    if (id === other || typeof other !== 'string' || !person.get(other)) reject('请选择其他干员')
    if (!(online.get(other) > now())) reject('对方不在大厅')
    if (delays.get(id) > now()) reject('邀请已发出，请稍候')
    delays.set(id, now() + 3000)
  }
  function arenaRanking(id) {
    const row = person.get(id)
    const rp = row?.arena_rp ?? ARENA_START_RP
    const games = row?.arena_games ?? 0
    const wins = row?.arena_wins ?? 0
    const peakRp = row?.arena_peak ?? rp
    const ranked = games > 0
    const rank = ranked ? arenaStanding.get(rp, rp, wins, rp, wins, id).rank : 0
    return {
      list: topArena.all().map((item, i) => ({ ...item, rank: i + 1 })),
      mine: { rank, rp, wins, games, peakRp, ranked },
    }
  }
  function ranking(id) {
    const score = person.get(id)?.xp ?? 0
    return {
      list: top.all().map((row, i) => ({ ...row, rank: i + 1 })),
      mine: { ...standing.get(score, score, id), score, ranked: true },
      arena: arenaRanking(id),
    }
  }
  function sweep() {
    for (const m of [online, delays]) for (const [key, until] of m) if (until <= now()) m.delete(key)
  }
  // Keep signed outgoing choices for missing accounts. A confirmed edge
  // can be restored automatically only if BOTH owners signed it as a friend.
  const keep = db.prepare('INSERT OR IGNORE INTO pending_restore VALUES(?,?,?)')
  const waiting = db.prepare('SELECT * FROM pending_restore WHERE owner=? OR peer=?')
  const forget = db.prepare('DELETE FROM pending_restore WHERE owner=? AND peer=?')
  function backup(id) {
    const visible = contacts(id).map(({ id, state }) => ({ id, state }))
    const pending = waiting
      .all(id, id)
      .filter((row) => row.owner === id)
      .map((row) => ({ id: row.peer, state: row.state }))
    return visible.concat(pending)
  }
  function restore(id, rows = []) {
    for (const row of rows) {
      if (row.state === 'friend' || row.state === 'out') keep.run(id, row.id, row.state)
    }
    const records = waiting.all(id, id)
    for (const { owner, peer, state } of records) {
      if (!person.get(peer)) continue
      forget.run(owner, peer)
      if (get(owner, peer) || count.get(owner, owner).n >= 100 || count.get(peer, peer).n >= 100) continue
      update(owner, peer, 'add')
      if (
        state === 'friend' &&
        records.some((r) => r.owner === peer && r.peer === owner && r.state === 'friend')
      )
        update(peer, owner, 'accept')
    }
  }
  return { note, find, update, contacts, ranking, arenaRanking, allowInvite, sweep, restore, backup }
}
