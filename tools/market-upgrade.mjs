// Exercise two trusted, unpacked distributions with isolated profiles.
// Neither release is modified. The previous release never receives an upgraded database.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { makeHost } from './market-fixtures.mjs'
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, isAbsolute, relative } from 'node:path'
import { openProfiles } from '../server/profiles.js'
import { deposit } from '../src/cargo.js'
import { kitSlots } from '../src/kitCatalog.js'
import { validUid } from '../src/equipmentCopies.js'
import { priceRange, selectLots, policy } from '../src/application/tradeRules.js'

const [previousDir, currentDir = 'output/online'] = process.argv.slice(2)
if (!previousDir) throw Error('请指定已解压的可信旧版联机包目录，第二个参数可选，指向待验证的新版目录')
const old = resolve(previousDir),
  current = resolve(currentDir)
const token = () => randomBytes(16).toString('hex')
const base = await mkdtemp(join(tmpdir(), 'spillway-migration-'))
const data = join(base, 'game'),
  legacy = join(base, 'legacy'),
  recovered = join(base, 'restored')
const players = (path) => join(path, 'players.sqlite')
const market = (op, dir) =>
  JSON.parse(
    execFileSync(process.execPath, [join(current, 'market.mjs'), op, players(dir)], {
      encoding: 'utf8',
      timeout: 12000,
    }),
  )
// Pre-DL3 releases used nine slots and had no persistent equipment IDs.
// Account for the mandatory one-time migration, but compare the entire
// existing profile (including all inventory positions and balances).
function verifyUpgrade(from, to) {
  const expected = structuredClone(from.profile)
  const oldSlots = Object.keys(expected.gear).length === 9
  if (oldSlots) for (const slot of kitSlots.slice(9)) expected.gear[slot] = 0
  const oldCopies = expected.copyVersion == null
  if (oldCopies) {
    expected.copyVersion = 1
    expected.gearUids = {}
    for (const slot of kitSlots) {
      if (!expected.gear[slot]) continue
      const uid = to.profile.gearUids[slot]
      assert.ok(validUid(uid))
      expected.gearUids[slot] = uid
    }
    assert.equal(new Set(Object.values(expected.gearUids)).size, Object.keys(expected.gearUids).length)
  }
  assert.deepEqual(to.profile, expected)
  assert.equal(to.revision, from.revision + Number(oldSlots || oldCopies))
}

async function verify(dir) {
  const manifest = (await readFile(join(dir, 'SHA256SUMS'), 'utf8')).trimEnd().split(/\r?\n/)
  let entry = false
  for (const line of manifest) {
    const [expected, file] = line.split('  ')
    assert.match(expected, /^[a-f0-9]{64}$/)
    assert.ok(file && !isAbsolute(file) && !relative(dir, resolve(dir, file)).startsWith('..'))
    const bytes = await readFile(join(dir, file))
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, file)
    if (file === 'app.mjs') entry = true
  }
  assert.ok(entry)
  return manifest.length
}

try {
  const manifests = [await verify(old), await verify(current)]
  const item = 'modvest1',
    band = 'used',
    life = 92,
    uid = token()
  const price = priceRange(item).suggested
  let seller, buyer, before, order, receipt, buyerRevision
  await makeHost(old, data, async (call) => {
    seller = await call(null, 'register', { name: '星河' })
    buyer = await call(null, 'register', { name: '桥北' })
    before = await call(seller, 'sell', { revision: seller.revision, index: 0 })
    assert.equal(before.profile.stash.length, seller.profile.stash.length - 1)
  })
  await cp(data, legacy, { recursive: true })
  await makeHost(current, data, async (call) => {
    const owner = await call(null, 'login', { key: seller.key })
    assert.equal(owner.user.id, seller.user.id)
    verifyUpgrade(before, owner)
    const upgraded = await call(buyer, 'state')
    verifyUpgrade(buyer, upgraded)
    assert.deepEqual((await call(owner, 'state')).profile, owner.profile)
    assert.equal((await call(buyer, 'state')).revision, upgraded.revision)
    buyerRevision = upgraded.revision
    assert.deepEqual((await call(owner, 'market')).market.stock, [])
    assert.equal(market('audit', data).ok, true)
    assert.equal(market('status', data).paused, false)
  })
  // Only seed an unbound copy after comparing the untouched v1 profile.
  const db = openProfiles(players(data))
  try {
    db.visit(seller.user.id, (q) => assert.ok(deposit(q, item, { uid, condition: life, source: 'raid' })))
  } finally {
    db.close()
  }
  await makeHost(current, data, async (call) => {
    const owner = await call(seller, 'state')
    const post = {
      kind: 'list',
      item,
      policy: policy.version,
      price,
      index: owner.profile.stash.length - 1,
      requestId: token(),
      revision: owner.revision,
    }
    assert.ok(market('pause', data).paused)
    await call(seller, 'trade', post, 409)
    assert.equal(market('resume', data).paused, false)
    receipt = (await call(seller, 'trade', post)).receipt
    const { market: quotes } = await call(buyer, 'market', { item, band })
    order = { kind: 'buy', revision: buyerRevision, requestId: token(), ...selectLots(quotes.book, 1) }
    const bought = await call(buyer, 'trade', order)
    assert.equal(bought.profile.credits, buyer.profile.credits - price)
    assert.equal(bought.profile.layout.stash.at(-1).uid, uid)
    assert.equal(bought.profile.layout.stash.at(-1).condition, life)
  })
  const pending = market('audit', data)
  assert.ok(pending.ok)
  assert.equal(pending.pending, receipt.payout)
  await cp(data, recovered, { recursive: true })
  await makeHost(current, recovered, async (call) => {
    const retry = await call(buyer, 'trade', order)
    assert.ok(retry.receipt.replayed)
    assert.equal(retry.profile.layout.stash.filter((row) => row.uid === uid).length, 1)
    assert.equal(retry.profile.credits, buyer.profile.credits - price)
    const paid = await call(seller, 'state')
    assert.equal(paid.profile.credits, before.profile.credits + receipt.net)
    assert.equal((await call(seller, 'state')).revision, paid.revision)
  })
  const report = market('audit', recovered)
  assert.equal(report.ok, true)
  assert.equal(report.pending, 0)
  // Verify an independent rollback from the backup taken before any new trades.
  await makeHost(old, legacy, async (call) => {
    assert.deepEqual((await call(seller, 'state')).profile, before.profile)
    assert.deepEqual((await call(buyer, 'state')).profile, buyer.profile)
  })
  console.log(
    JSON.stringify(
      {
        manifests,
        legacyProfile: 'verified',
        delivery: 'once',
        originalCopy: true,
        pausedWithoutRestart: true,
        priorBackup: 'verified',
        pendingBeforeRestore: pending.pending,
        report,
      },
      null,
      2,
    ),
  )
} finally {
  await rm(base, { recursive: true, force: true })
}
