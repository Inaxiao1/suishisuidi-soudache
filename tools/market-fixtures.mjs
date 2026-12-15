// Test helpers only. Always run a loopback host with a dedicated scratch directory.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import {
  tradeItems,
  priceRange,
  saleTerms,
  bandOf,
  hasConditions,
  policy,
} from '../src/application/tradeRules.js'
import { orderStore } from '../server/market/orders.js'

export const makeHost = async (dir, store, run) => {
  const child = spawn(process.execPath, [join(dir, 'app.mjs')], {
    cwd: dir,
    env: { PORT: '0', SPILLWAY_HOST: '127.0.0.1', SPILLWAY_DATA: store, HOME: store, PATH: process.env.PATH },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const stopped = once(child, 'exit')
  const logs = createInterface({ input: child.stdout })
  const startup = setTimeout(() => child.kill(), 15000)
  try {
    let origin
    for await (const line of logs) {
      origin = line.match(/http:\/\/127\.0\.0\.1:\d+\b/)?.[0]
      if (origin) break
    }
    clearTimeout(startup)
    assert.ok(origin, '未能启动隔离的联机包')
    const health = await fetch(origin + '/health', { signal: AbortSignal.timeout(5000) })
    assert.equal((await health.json()).ok, true)
    async function call(session, action, payload = {}, status = 200) {
      const res = await fetch(origin + '/api/' + action, {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          ...(session ? { Cookie: session.cookie, 'X-Player': session.user.id } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      })
      if (Array.isArray(status)) assert.ok(status.includes(res.status), action + ' ' + res.status)
      else assert.equal(res.status, status, action)
      const result = await res.json()
      if (['login', 'register'].includes(action)) result.cookie = res.headers.get('set-cookie').split(';')[0]
      return result
    }
    await run(call, origin)
  } finally {
    clearTimeout(startup)
    logs.close()
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
    const timeout = setTimeout(() => child.kill('SIGKILL'), 10000)
    try {
      const [code] = await stopped
      assert.equal(code, 0)
    } finally {
      clearTimeout(timeout)
    }
  }
}

// One quarter of the book uses the same popular material. Seed at most five
// orders per synthetic seller. Never add offers to an existing order book.
export function seedMarket(db, count, time, createSeller) {
  assert.ok(db.isTransaction)
  assert.equal(db.prepare('SELECT count(*) AS n FROM market_orders').get().n, 0)
  const book = orderStore(db)
  const ids = tradeItems.filter((id) => id !== 'cell')
  for (let i = 0; i < count; i++) {
    const seller = 'owner-' + Math.floor(i / 5)
    if (i % 5 === 0) createSeller(seller)
    const item = i % 4 === 0 ? 'cell' : ids[(i - Math.floor(i / 4)) % ids.length]
    const life = hasConditions(item) ? [100, 85, 55][Math.floor(i / ids.length) % 3] : 100
    const price = priceRange(item).suggested + (i % 37)
    const terms = saleTerms(item, price)

    const copy = { id: item, condition: life, uid: i.toString(16).padStart(32, '0') }
    const id = book.list(
      seller,
      copy,
      bandOf(item, life),
      life,
      price,
      terms,
      policy.version,
      time,
      time + policy.durationHours * 3600000,
    )
    book.log(seller, 'listed', id, -terms.listing, time)
  }
}
