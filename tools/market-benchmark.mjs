// Read-path benchmark only. No user profiles, saved games or network endpoints.
// Populate a disposable in-memory SQLite database with legitimate price bands.
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { upgradeMarket } from '../server/market/schema.js'
import { openMarket } from '../server/market/service.js'
import { seedMarket } from './market-fixtures.mjs'
import { priceRange, saleTerms, policy } from '../src/application/tradeRules.js'

const count = Number(process.argv[2] ?? 20000)
if (!Number.isInteger(count) || count < 100 || count > 200000) throw Error('挂单数应在 100 至 200000 之间')
const db = new DatabaseSync(':memory:')
const time = Date.now()
db.exec('BEGIN IMMEDIATE; CREATE TABLE room_profiles (account TEXT PRIMARY KEY) STRICT;')
upgradeMarket(db)
const account = db.prepare('INSERT INTO room_profiles VALUES (?)')
const list =
  db.prepare(`INSERT INTO market_orders(seller,item,band,life,payload,price,listing,fee,policy,posted,expires)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
seedMarket(db, count, time, (seller) => account.run(seller))
db.exec('COMMIT')
const engine = openMarket(db, () => time)
let active = count
function measure(label, fn, before) {
  const samples = []
  for (let i = 0; i < 66; i++) {
    before?.(i)
    const start = performance.now()
    const user = i % 3 === 0 ? 'visitor' : 'owner-' + (i % Math.ceil(count / 5))
    db.exec('BEGIN')
    const reply = fn(user)
    db.exec('COMMIT')
    const elapsed = performance.now() - start
    if (i >= 6) samples.push(elapsed)
    assert.ok(reply)
    if (reply.stock) {
      assert.equal(
        reply.stock.reduce((sum, r) => sum + r.quantity, 0),
        active - (user === 'visitor' ? 0 : Math.min(5, count - Number(user.slice(6)) * 5)),
      )
      assert.equal(reply.book.lots.length, policy.maxPurchase)
    } else assert.ok(Object.keys(reply).length)
  }
  samples.sort((x, y) => x - y)
  console.log(label, 'p50', samples[29].toFixed(3), 'ms / p95', samples[56].toFixed(3), 'ms')
}
console.log('SQLite 内存库 · 活跃订单', count, '· 每组 60 次 · 仅计读查询，不含网络和序列化')
measure('配装补购', (user) => engine.supply(user))
measure('交易行首页', (user) => engine.snapshot(user, { item: 'cell' }))
const profile = db.prepare('UPDATE room_profiles SET account=account WHERE account=?')
measure(
  '其他档案写入后',
  (user) => engine.snapshot(user, { item: 'cell' }),
  () => profile.run('owner-0'),
)
const event = db.prepare(
  "INSERT INTO market_events(account,kind,order_id,delta,at,mailed) VALUES(?,'listed',?,?,?,0)",
)
measure(
  '热门物资新增挂单后',
  (user) => engine.snapshot(user, { item: 'cell' }),
  (i) => {
    const name = 'new-' + i,
      item = 'cell'
    const price = priceRange(item).suggested + i
    const { listing, fee } = saleTerms(item, price)
    db.exec('BEGIN IMMEDIATE')
    account.run(name)
    const id = list.run(
      name,
      item,
      'new',
      100,
      JSON.stringify({ id: item }),
      price,
      listing,
      fee,
      policy.version,
      time,
      time + 86400000,
    ).lastInsertRowid
    event.run(name, id, -listing, time)
    db.exec('COMMIT')
    active++
  },
)
db.close()
