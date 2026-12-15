// Private persistence adapter. Mutations share the profile's write transaction.
// seq is assigned on insertion, breaking same-price ties even within a millisecond.
export function orderStore(db) {
  const sql = (text) => db.prepare(text)
  const insert = sql(`INSERT INTO market_orders
    (seller,item,band,life,payload,price,listing,fee,policy,posted,expires)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
  const forSale = sql(`SELECT seq,price,life,payload FROM market_orders
    WHERE state='open' AND item=? AND band=? AND seller<>? AND expires>? AND life>=?
    ORDER BY price,seq LIMIT ?`)
  const forCancel = sql(`SELECT seq,item,price,life,payload FROM market_orders
    WHERE seq=? AND seller=? AND state='open' AND expires>?`)
  const count = sql(`SELECT count(*) AS n FROM market_orders
    WHERE seller=? AND delivered IS NULL AND state='open' AND expires>?`)
  const close = sql(`UPDATE market_orders SET state=?,buyer=?,closed=?
    WHERE seq=? AND state='open' AND expires>?`)
  const done = sql(`UPDATE market_orders SET delivered=?
    WHERE seq=? AND seller=? AND state<>'open' AND delivered IS NULL`)
  const dueTime = sql("SELECT 1 FROM market_orders WHERE state='open' AND expires<=? LIMIT 1")
  const retire = sql(`UPDATE market_orders SET state='expired',closed=expires
    WHERE seq IN (SELECT seq FROM market_orders WHERE state='open' AND expires<=?
      ORDER BY expires LIMIT 128)`)
  const expired = sql(`UPDATE market_orders SET state='expired',closed=expires
    WHERE seller=? AND delivered IS NULL AND state='open' AND expires<=?`)
  const hasDue = sql(`SELECT 1 FROM market_orders WHERE seller=? AND delivered IS NULL
    AND (state <> 'open' OR expires<=?) LIMIT 1`)
  const deliveries = sql(`SELECT seq,item,price,fee,life,payload,state,closed FROM market_orders
    WHERE seller=? AND delivered IS NULL AND state <> 'open' ORDER BY closed,seq`)
  const event = sql(`INSERT INTO market_events(account,kind,order_id,delta,at,mailed)
    VALUES(?,?,?,?,?,?)`)
  const find = sql('SELECT command,receipt FROM market_requests WHERE account=? AND token=?')
  const remember = sql('INSERT INTO market_requests(account,token,command,receipt,at) VALUES(?,?,?,?,?)')
  const save = sql(
    'INSERT INTO market_favorites(account,item) VALUES(?,?) ON CONFLICT(account,item) DO NOTHING',
  )
  const remove = sql('DELETE FROM market_favorites WHERE account=? AND item=?')
  const check = (res) => {
    if (res.changes !== 1) throw Error('交易行订单状态冲突')
  }
  return {
    // Set the intended state so duplicate requests cannot toggle it back.
    favorite: (account, item, enabled) => (enabled ? save : remove).run(account, item),
    list(seller, item, band, life, price, { listing, fee }, version, at, expires) {
      return insert.run(
        seller,
        item.id,
        band,
        life,
        JSON.stringify(item),
        price,
        listing,
        fee,
        version,
        at,
        expires,
      ).lastInsertRowid
    },
    choose: (id, band, user, at, limit, minimum) => forSale.all(id, band, user, at, minimum, limit),
    owned: (order, seller, at) => forCancel.get(order, seller, at),
    count: (seller, at) => count.get(seller, at).n,
    close: (order, state, buyer, at) => check(close.run(state, buyer, at, order, at)),
    done: (order, seller, at) => check(done.run(at, order, seller)),
    due: (seller, at) => !!hasDue.get(seller, at),
    // Expiry is a property of the order, independent of the seller's session.
    // A bounded maintenance pass keeps old rows out of the hot book indexes.
    // Reads, fills and claims also enforce the timestamp without this pass.
    expire: (at) => (dueTime.get(at) ? retire.run(at).changes : 0),
    deliveries(seller, at) {
      expired.run(seller, at)
      return deliveries.all(seller)
    },
    log: (account, kind, seq, delta, at, mailed = false) =>
      check(event.run(account, kind, seq, delta, at, Number(mailed))),
    request: (user, token) => find.get(user, token),
    remember: (user, token, command, result, at) =>
      check(remember.run(user, token, command, JSON.stringify(result), at)),
  }
}
