// Run competing writers against an isolated WAL file on the local machine.
// No server, player databases or external endpoints are used.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { openProfiles } from '../server/profiles.js'
import { auditMarket } from '../server/market/admin.js'
import { deposit } from '../src/cargo.js'
import { policy, priceRange, selectLots } from '../src/application/tradeRules.js'

const token = () => randomBytes(16).toString('hex')
const buyCount = 8
const seller = 'owner',
  item = 'modvest1',
  band = 'new'
const price = priceRange(item).suggested

// Retry only transient write contention, always with exactly the same command.
// A changed price or consumed listing is final for that confirmation.
async function worker(path) {
  const db = openProfiles(path, { trading: true })
  process.on('message', async (job) => {
    if (job === null) {
      db.close()
      process.disconnect()
      return
    }
    const { user, ticket } = job
    let waits = 0
    async function submit() {
      for (;;) {
        try {
          return db.trade(user, ticket)
        } catch (error) {
          if (!error.retryable || waits >= 200) throw error
          await delay(1 + (waits++ % 6))
        }
      }
    }
    try {
      const result = await submit()
      const again = await submit()
      assert.equal(again.receipt.replayed, true)
      assert.equal(again.revision, result.revision)
      process.send({ kind: result.receipt.kind, waits })
    } catch (error) {
      if (error.status === 409) process.send({ kind: 'stale', waits })
      else process.send({ error: error.message })
    }
  })
  process.send({ ready: true })
}

function reply(child) {
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer)
      child.off('message', onMessage)
      child.off('exit', onExit)
      child.off('error', onError)
    }
    function onError(error) {
      finish()
      reject(error)
    }
    function onExit(code) {
      onError(Error('竞争进程提前退出 ' + code))
    }
    function onMessage(message) {
      finish()
      message.error ? reject(Error(message.error)) : resolve(message)
    }
    const timer = setTimeout(() => onError(Error('等待竞争进程超时')), 15000)
    child.once('message', onMessage)
    child.once('error', onError)
    child.once('exit', onExit)
  })
}

async function run(rounds) {
  if (!Number.isSafeInteger(rounds) || rounds < 2 || rounds > 200) throw Error('轮数范围 2 至 200')
  const dir = await mkdtemp(join(tmpdir(), 'spillway-market-race-'))
  const path = join(dir, 'players.sqlite')
  const db = openProfiles(path, { trading: true })
  const children = []
  let waits = 0,
    stale = 0,
    cancelled = 0,
    sold = 0
  try {
    await Promise.all(
      Array.from({ length: buyCount + 1 }, async () => {
        const child = fork(fileURLToPath(import.meta.url), ['--worker', path], { execArgv: [] })
        children.push(child)
        assert.ok((await reply(child)).ready)
      }),
    )
    const sellerBudget = db.visit(seller).profile.credits
    let net = 0
    for (let round = 0; round < rounds; round++) {
      const uid = token()
      const source = db.visit(seller, (q) => assert.ok(deposit(q, item, { source: 'raid', uid })))
      const index = source.profile.stash.length - 1
      const listed = db.trade(seller, {
        kind: 'list',
        requestId: token(),
        revision: source.revision,
        policy: policy.version,
        item,
        index,
        price,
      })
      const { receipt } = listed
      const jobs = Array.from({ length: buyCount }, (_, i) => {
        const user = 'buyer-' + round + '-' + i
        const { revision } = db.visit(user)
        const quote = selectLots(db.quotes(user, { item, band }).book, 1)
        assert.deepEqual(quote.orders, [receipt.order])
        return { user, ticket: { kind: 'buy', requestId: token(), revision, ...quote } }
      })
      if (round % 2)
        jobs.push({
          user: seller,
          ticket: { kind: 'cancel', requestId: token(), revision: listed.revision, order: receipt.order },
        })
      // Rotate who receives the first IPC message to vary the order of arrival.
      if (round % 4 === 1) jobs.unshift(jobs.pop())
      const results = await Promise.all(
        jobs.map((job, i) => {
          const response = reply(children[i])
          children[i].send(job)
          return response
        }),
      )
      for (const row of results) waits += row.waits
      const successes = results.filter((r) => r.kind !== 'stale')
      assert.equal(successes.length, 1)
      stale += results.length - 1
      const purchased = successes[0].kind === 'buy'
      if (purchased) sold++
      else cancelled++
      assert.ok(purchased || round % 2 === 1)
      net += purchased ? receipt.net : -receipt.listing
      const owner = db.visit(seller).profile
      assert.equal(owner.credits, sellerBudget + net)
      const owners = [owner]
      for (const [i, { user }] of jobs.entries()) {
        if (user === seller) continue
        const buyer = db.visit(user).profile
        assert.equal(buyer.credits, 10000 - (results[i].kind === 'buy' ? price : 0))
        owners.push(buyer)
      }
      const copies = owners.flatMap((q) => q.layout.stash).filter((at) => at.uid === uid)
      assert.equal(copies.length, 1)
      assert.equal(copies[0].bound, purchased)
      assert.equal(db.quotes('visitor', { item, band }).book.lots.length, 0)
    }
    const report = auditMarket(path)
    assert.equal(report.ok, true)
    assert.equal(report.orders, rounds)
    assert.equal(report.pending, 0)
    assert.equal(report.sold, sold)
    console.log(
      JSON.stringify(
        { workers: children.length, rounds, sold, cancelled, stale, lockRetries: waits, report },
        null,
        2,
      ),
    )
  } finally {
    const exited = children
      .filter((c) => c.exitCode === null && c.signalCode === null)
      .map(async (child) => {
        const done = once(child, 'exit')
        if (child.connected) child.send(null)
        const limit = setTimeout(() => child.kill(), 2500)
        try {
          await done
        } finally {
          clearTimeout(limit)
        }
      })
    await Promise.allSettled(exited)
    db.close()
    await rm(dir, { recursive: true, force: true })
  }
}
if (process.argv[2] === '--worker' && process.send) await worker(process.argv[3])
else await run(Number(process.argv[2] ?? 24))
