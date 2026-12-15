// Local operator tools. Open only an explicit, existing players database.
// Report counts and sums, never identities, order payloads or access material.
import { DatabaseSync } from 'node:sqlite'
import { realpathSync } from 'node:fs'
import { marketSchemaVersion, modeReader } from './schema.js'

function withMarket(file, write, run) {
  if (!file || file === ':memory:') throw Error('请显式指定待核对的 players.sqlite 文件')
  const db = new DatabaseSync(realpathSync(file), { readOnly: !write })
  try {
    db.exec(
      write
        ? 'PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL; BEGIN IMMEDIATE'
        : 'PRAGMA query_only=ON; BEGIN',
    )
    if (db.prepare('SELECT version FROM market_schema WHERE id=1').get()?.version !== marketSchemaVersion)
      throw Error('交易行结构版本不兼容')
    const result = run(db)
    db.exec('COMMIT')
    return result
  } finally {
    if (db.isTransaction) db.exec('ROLLBACK')
    db.close()
  }
}

export function controlMarket(file, action = 'status') {
  if (!['status', 'pause', 'resume'].includes(action)) throw Error('未知交易行指令')
  return withMarket(file, action !== 'status', (db) => {
    const read = modeReader(db)
    const current = read()
    if (action === 'status' || current.paused === (action === 'pause')) return current
    db.prepare('INSERT INTO market_modes(paused,at) VALUES(?,?)').run(Number(action === 'pause'), Date.now())
    return read()
  })
}

export function auditMarket(file, now = Date.now()) {
  return withMarket(file, false, (db) => {
    const { orders, open, sold, due, returns, listing, commission, pending } = db
      .prepare(
        `SELECT
      count(*) orders,
      coalesce(sum(state='open' AND expires>?),0) AS open,
      coalesce(sum(state='sold'),0) AS sold,
      coalesce(sum(state='sold' AND delivered IS NULL),0) AS due,
      coalesce(sum(delivered IS NULL AND (state='expired' OR (state='open' AND expires<=?))),0) AS returns,
      coalesce(sum(listing),0) AS listing,
      coalesce(sum(CASE WHEN state='sold' THEN fee ELSE 0 END),0) AS commission,
      coalesce(sum(CASE WHEN state='sold' AND delivered IS NULL THEN price-fee ELSE 0 END),0) AS pending
      FROM market_orders`,
      )
      .get(now, now)
    const { events, delta } = db
      .prepare('SELECT count(*) AS events,coalesce(sum(delta),0) AS delta FROM market_events')
      .get()
    const { invalid } = db
      .prepare(
        `SELECT count(*) AS invalid FROM (
      SELECT o.seq FROM market_orders o LEFT JOIN market_events e ON o.seq=e.order_id
      GROUP BY o.seq
      HAVING
        json_extract(o.payload,'$.id') IS NOT o.item OR
        coalesce(json_extract(o.payload,'$.condition'),100) <> o.life OR
        o.state='cancelled' AND o.delivered IS NULL OR
        count(e.seq) <> 1+(o.state='sold')+(o.delivered IS NOT NULL) OR
        count(CASE WHEN e.kind='listed' AND e.account=o.seller AND e.delta=-o.listing THEN 1 END) <> 1 OR
        count(CASE WHEN e.kind='bought' AND e.account=o.buyer AND e.delta=-o.price THEN 1 END) <> (o.state='sold') OR
        count(CASE WHEN e.kind=o.state AND e.account=o.seller AND
          e.delta=(CASE WHEN o.state='sold' THEN o.price-o.fee ELSE 0 END)
          THEN 1 END) <> (o.delivered IS NOT NULL)
    )`,
      )
      .get()
    const foreignKeys = db.prepare('PRAGMA foreign_key_check').all().length
    // Pending seller claims are liabilities even if the owner has not logged
    // back in. Each upfront fee and commission leaves the wallet pool once.
    const imbalance = delta + listing + commission + pending
    const ok = invalid === 0 && foreignKeys === 0 && imbalance === 0
    return {
      ok,
      orders,
      open,
      sold,
      due,
      returns,
      listing,
      commission,
      pending,
      events,
      delta,
      imbalance,
      invalid,
      foreignKeys,
    }
  })
}
