// Installed once by the lobby, in the same SQLite file as room_profiles.
// Opening an unrelated room must never trigger an economy schema upgrade.
const migrations = [
  `CREATE TABLE market_orders (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    seller TEXT NOT NULL REFERENCES room_profiles(account),
    item TEXT NOT NULL,
    band TEXT NOT NULL CHECK (band IN ('new','used','worn')),
    life INTEGER NOT NULL CHECK (life BETWEEN 0 AND 100),
    payload TEXT NOT NULL CHECK (json_valid(payload)),
    price INTEGER NOT NULL CHECK (price > 0),
    listing INTEGER NOT NULL CHECK (listing >= 0),
    fee INTEGER NOT NULL CHECK (fee >= 0 AND fee + listing < price),
    policy INTEGER NOT NULL,
    posted INTEGER NOT NULL,
    expires INTEGER NOT NULL CHECK (expires > posted),
    state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','sold','cancelled','expired')),
    buyer TEXT REFERENCES room_profiles(account),
    closed INTEGER,
    delivered INTEGER,
    CHECK ((state='open') = (closed IS NULL)),
    CHECK ((state='sold') = (buyer IS NOT NULL)),
    CHECK (buyer <> seller),
    CHECK (delivered IS NULL OR closed IS NOT NULL)
  ) STRICT;
  CREATE INDEX market_book ON market_orders(item,band,price,seq,expires,seller,life) WHERE state='open';
  CREATE INDEX market_due ON market_orders(seller,state,expires) WHERE delivered IS NULL;
  CREATE INDEX market_expiry ON market_orders(expires) WHERE state='open';
  CREATE UNIQUE INDEX market_escrow_uid ON market_orders(json_extract(payload,'$.uid'))
    WHERE delivered IS NULL AND state <> 'sold';

  CREATE TABLE market_events (
    seq INTEGER PRIMARY KEY,
    account TEXT NOT NULL REFERENCES room_profiles(account),
    kind TEXT NOT NULL CHECK (kind IN ('listed','bought','sold','cancelled','expired')),
    order_id INTEGER NOT NULL REFERENCES market_orders(seq),
    delta INTEGER NOT NULL,
    at INTEGER NOT NULL,
    mailed INTEGER NOT NULL CHECK (mailed IN (0,1)),
    UNIQUE (order_id,kind)
  ) STRICT;
  CREATE INDEX market_recent ON market_events(account,seq DESC);

  CREATE TABLE market_requests (
    account TEXT NOT NULL REFERENCES room_profiles(account),
    token TEXT NOT NULL,
    command TEXT NOT NULL,
    receipt TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (account,token)
  ) WITHOUT ROWID, STRICT;`,
  // Maintenance is a database state, not an in-process flag. Every writer
  // checks it inside the same transaction that would commit a purchase.
  `CREATE TABLE market_modes (
    seq INTEGER PRIMARY KEY,
    paused INTEGER NOT NULL CHECK(paused IN (0,1)),
    at INTEGER NOT NULL
  ) STRICT;
  INSERT INTO market_modes(paused,at) VALUES(0,0);`,
  `CREATE TABLE market_favorites (
    seq INTEGER PRIMARY KEY,
    account TEXT NOT NULL REFERENCES room_profiles(account),
    item TEXT NOT NULL,
    UNIQUE(account,item)
  ) STRICT;
  CREATE INDEX market_favorites_by_user ON market_favorites(account,seq DESC);
  CREATE INDEX market_bought ON market_events(account,seq DESC,order_id) WHERE kind='bought';`,
]

export const marketSchemaVersion = migrations.length

export function modeReader(db) {
  const latest = db.prepare('SELECT seq,paused,at FROM market_modes ORDER BY seq DESC LIMIT 1')
  return () => {
    const row = latest.get()
    if (!row) throw Error('未找到交易行维护状态')
    return { revision: row.seq, paused: !!row.paused, changed: row.at }
  }
}

// The caller holds BEGIN IMMEDIATE so partial upgrades cannot become visible.
export function upgradeMarket(db) {
  if (!db.isTransaction) throw Error('交易行升级需要写事务')
  db.exec(`CREATE TABLE IF NOT EXISTS market_schema(
    id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL CHECK (version >= 0)
  ) STRICT;
  INSERT OR IGNORE INTO market_schema VALUES(1,0)`)
  const { version } = db.prepare('SELECT version FROM market_schema WHERE id=1').get()
  if (version > migrations.length) throw Error('交易行数据版本过新，已停止启动')
  for (let index = version; index < migrations.length; index++) {
    db.exec(migrations[index])
    db.prepare('UPDATE market_schema SET version=? WHERE id=1').run(index + 1)
  }
}
