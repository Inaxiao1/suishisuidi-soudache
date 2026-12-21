import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, renameSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openProfiles } from '../server/profiles.js'
import { openIdentity } from '../server/identity.js'
import { openWeb } from '../server/web.js'
import { assetVersion, assertPreserved, migrateProfile } from '../server/assets/contract.js'
import { bindDatabases } from '../server/assets/pair.js'
import { checkCatalog, catalogBindings } from '../server/assets/store.js'
import { auditAssets, backupAssets, verifyBackup, restoreAssets } from '../server/assets/admin.js'
import { redeem, validatePrograms, offerings } from '../server/career.js'
import { deposit } from '../src/cargo.js'
import { loadProfile } from '../src/application/profile.js'
import { policy, selectLots, priceRange } from '../src/application/tradeRules.js'
const uid = () => randomBytes(16).toString('hex')
function directory(t) {
  const root = mkdtempSync(join(tmpdir(), 'ssdc-assets-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  return root
}
function setup(t) {
  const root = directory(t)
  const data = join(root, 'data'),
    file = join(data, 'players.sqlite')
  bindDatabases(data)
  const identities = openIdentity(join(data, 'accounts.sqlite'))
  const user = identities.register('北辰', '', 'localhost'),
    buyer = identities.register('新月', '', 'localhost')
  const store = openProfiles(file, { trading: true })
  const sql = new DatabaseSync(file)
  t.after(() => {
    sql.close()
    store.close()
    identities.close()
  })
  return { root, data, file, store, sql, user, buyer, id: user.user.id }
}
function legacy(file, q) {
  const sql = new DatabaseSync(file)
  sql.exec(
    'CREATE TABLE room_profiles(account TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL) STRICT',
  )
  sql.prepare('INSERT INTO room_profiles VALUES(?,?,?)').run('old', 27, JSON.stringify(q))
  sql.close()
}
test('旧档升级只执行一次，保留原文、实例、附件、耐久和扩展字段，已有资产不加领初始物资', (t) => {
  const file = join(directory(t), 'players.sqlite')
  const q = loadProfile().profile
  q.credits = 0
  q.extra = { season: 9 }
  deposit(q, 'modweapon1', { source: 'raid', attached: { mag: { id: 'modmag1', uid: uid(), bound: true } } })
  deposit(q, 'modvest1', { source: 'raid', condition: 43 })
  legacy(file, q)
  const store = openProfiles(file)
  t.after(() => store.close())
  const before = store.visit('old')
  assert.deepEqual(before, { revision: 27, profile: q })
  assert.deepEqual(store.visit('old'), before)
  const sql = new DatabaseSync(file)
  try {
    assert.equal(sql.prepare('SELECT data FROM asset_snapshots').get().data, JSON.stringify(q))
    assert.equal(sql.prepare('SELECT count(*) n FROM asset_journal').get().n, 1)
  } finally {
    sql.close()
  }
  const stripped = structuredClone(q)
  delete stripped.layout.stash.at(-2).attached
  assert.throws(() => assertPreserved(q, stripped), /物资/)
  assert.throws(() => migrateProfile(q, assetVersion + 1), /版本/)
  assert.throws(() => migrateProfile({ ...q, gearUids: {} }), /编号/)
})
test('迁移和快速读取都禁止用默认值替换缺失或损坏的资产', (t) => {
  const file = join(directory(t), 'players.sqlite')
  const q = loadProfile().profile
  q.baseLevels.store = 8
  legacy(file, q)
  const store = openProfiles(file)
  t.after(() => store.close())
  assert.throws(() => store.visit('old'), /设施/)
  const sql = new DatabaseSync(file)
  try {
    assert.equal(sql.prepare('SELECT data FROM room_profiles').get().data, JSON.stringify(q))
    assert.equal(sql.prepare('SELECT count(*) n FROM asset_journal').get().n, 0)
  } finally {
    sql.close()
  }
  const broken = loadProfile().profile
  broken.exchange.orders = [{ id: 'cell', item: { id: 'cell' }, price: 2000, term: 1 }]
  legacy(file + '-broken', broken)
  const corrupt = openProfiles(file + '-broken')
  try {
    assert.throws(() => corrupt.visit('old'), /寄售/)
  } finally {
    corrupt.close()
  }
})
test('资产日志和版本同一事务写入，故障不扣费，删除主档后拒绝静默重建及回放云档', (t) => {
  const { store, id, sql, user } = setup(t)
  const before = store.visit(id)
  sql.exec("CREATE TRIGGER deny BEFORE INSERT ON asset_journal BEGIN SELECT RAISE(ABORT,'injected'); END")
  assert.throws(() => store.visit(id, (q) => q.credits--), /injected/)
  assert.deepEqual(store.visit(id), before)
  assert.equal(sql.prepare('SELECT count(*) n FROM asset_snapshots').get().n, 0)
  sql.exec('DROP TRIGGER deny')
  store.visit(id, (q) => q.credits--)
  const row = sql.prepare("SELECT * FROM asset_snapshots WHERE slot='previous'").get()
  assert.deepEqual(JSON.parse(row.data), before.profile)
  sql.exec("UPDATE room_profiles SET data=json_set(data,'$.credits',0)")
  assert.throws(() => store.visit(id), /变化/)
  sql.exec('DELETE FROM room_profiles')
  assert.throws(() => store.visit(id), /变化/)
  assert.throws(() => store.restore(user.user, () => before), /变化/)
})
test('轮换奖池后仍能使用原皮肤，禁止清空永久权益和无对应抽奖的扣券', (t) => {
  const { store, id, user } = setup(t)
  const cfg = validatePrograms({ pool: [{ id: 'old', name: '旧赛季', pattern: 1, accent: 2, weight: 1 }] })
  const claim = (q, kind) => redeem(q, user.user, cfg, { kind, id: 'opening', draws: 0 }, Date.now())
  store.visit(id, (q) => claim(q, 'claim'))
  assert.throws(() => store.visit(id, (q) => q.career.tickets--), /扣券/)
  const draw = store.visit(id, (q) => claim(q, 'draw'))
  for (const mutate of [
    (q) => delete q.career,
    (q) => (q.career.owned = []),
    (q) => (q.career.claims = []),
    (q) => (q.career.skins[0].pattern = 2),
  ]) {
    assert.throws(() => store.visit(id, mutate), /资产/)
    assert.deepEqual(store.visit(id), draw)
  }
  const next = validatePrograms()
  const row = offerings(draw.profile, user.user, next, Date.now()).pool.find((s) => s.id === 'old')
  assert.equal(row.owned, true)
  assert.equal(row.weight, 0)
  const worn = store.visit(id, (q) => redeem(q, user.user, next, { kind: 'equip', id: 'old' }, Date.now()))
  assert.deepEqual(worn.profile.livery, { pattern: 1, accent: 2 })
})
test('账号、资产和 Toy 身份密钥绑定，错库和误改密钥均不能覆盖已有数据', async (t) => {
  const root = directory(t)
  const a = join(root, 'a'),
    b = join(root, 'b')
  const toy = { id: '123456', origins: ['https://example.org'], secret: uid() }
  const start = (dataDir, options = toy) => openWeb({ dataDir, toy: options })
  await (await start(a)).close()
  await assert.rejects(start(a, { ...toy, secret: uid() }), /身份密钥/)
  await assert.rejects(start(a, { ...toy, id: '123457' }), /身份密钥/)
  await (await start(a)).close()
  await (await start(b)).close()
  renameSync(join(a, 'players.sqlite'), join(root, 'saved'))
  await assert.rejects(start(a), /缺失/)
  copyFileSync(join(b, 'players.sqlite'), join(a, 'players.sqlite'))
  await assert.rejects(start(a), /不配套/)
})
test('整库备份含 WAL、待收款、挂单和权益，恢复只能写新目录，损坏备份不能通过校验', async (t) => {
  const { root, data, store, user, buyer, id } = setup(t)
  function list(item, price) {
    const { revision, profile } = store.visit(id, (q) => {
      assert.ok(deposit(q, item, { source: 'raid' }))
    })
    store.trade(id, {
      kind: 'list',
      revision,
      policy: policy.version,
      item,
      price,
      index: profile.stash.length - 1,
      requestId: uid(),
    })
  }
  store.visit(id, (q) =>
    redeem(q, user.user, validatePrograms(), { kind: 'claim', id: 'opening' }, Date.now()),
  )
  list('cell', 2000)
  list('modvest1', priceRange('modvest1').suggested)
  const other = buyer.user.id
  const revision = store.visit(other).revision
  const lots = selectLots(store.quotes(other, { item: 'cell', band: 'new' }).book, 1)
  store.trade(other, { kind: 'buy', revision, requestId: uid(), ...lots })
  const before = auditAssets(data)
  assert.equal(before.profiles, 2)
  assert.equal(before.escrow, 1)
  assert.equal(before.tickets, 1)
  assert.ok(before.marketPending > 0)
  const copy = join(root, 'copy'),
    next = join(root, 'next')
  await backupAssets(data, copy)
  assert.deepEqual((await verifyBackup(copy)).audit, before)
  await assert.rejects(restoreAssets(copy, data), /EEXIST/)
  assert.deepEqual(await restoreAssets(copy, next), before)
  const identities = openIdentity(join(next, 'accounts.sqlite'))
  const recovered = openProfiles(join(next, 'players.sqlite'), { trading: true })
  try {
    const account = identities.login(user.key, 'localhost').user
    assert.equal(account.id, id)
    const result = recovered.visit(id)
    assert.deepEqual(result, store.visit(id))
    assert.deepEqual(recovered.visit(id), result)
    assert.equal(auditAssets(next).marketPending, 0)
  } finally {
    identities.close()
    recovered.close()
  }
  const path = join(copy, 'players.sqlite')
  const damaged = readFileSync(path)
  damaged[damaged.length - 1] ^= 1
  writeFileSync(path, damaged)
  await assert.rejects(restoreAssets(copy, join(root, 'invalid')), /备份文件校验/)
})
test('装备编号不随目录顺序变化，删除或重新分配旧编号必须显式迁移', () => {
  const baseline = JSON.parse(readFileSync(new URL('./fixtures/assets-v1.json', import.meta.url)))
  const current = catalogBindings()
  checkCatalog(baseline, [...current].reverse())
  assert.throws(() => checkCatalog(baseline, current.slice(1)), /重新分配/)
  assert.throws(() => checkCatalog(baseline, [[baseline[0][0], 'changed'], ...current.slice(1)]), /重新分配/)
})

test('发奖代码误删同类物资的一份或清空余额时，整笔写入回滚', (t) => {
  const { store, id } = setup(t)
  const before = store.visit(id)
  const grant = (fn) => store.visit(id, fn, { reason: 'reward.claim' })
  assert.throws(
    () =>
      grant((q) => {
        q.stash.shift()
        q.layout.stash.shift()
        q.credits += 500
      }),
    /已有物资/,
  )
  assert.throws(
    () =>
      grant((q) => {
        q.credits = 0
      }),
    /扣除余额/,
  )
  assert.deepEqual(store.visit(id), before)
})

test('备份不将进行中的行动当作可离线结算的存档', async (t) => {
  const { store, data, root, id } = setup(t)
  const q = store.acquire(id)
  const before = structuredClone(q)
  q.pending = { runId: 'mission1', kills: 0, secured: [], layout: { secured: [] } }
  assert.equal(store.commit(id, q), true)
  await assert.rejects(backupAssets(data, join(root, 'busy')), /未结算/)
  assert.equal(q.pending.runId, 'mission1')
  assert.deepEqual(q.stash, before.stash)
})

test('备份包含临时联机档案，普通孤档及不完整的预览编号仍须拒绝', async t => {
  const { data, store, root } = setup(t)
  store.visit('preview-' + crypto.randomUUID())
  const copy = join(root, 'preview-backup')
  await backupAssets(data, copy)
  const { audit } = await verifyBackup(copy)
  assert.equal(audit.profiles, 1)
  assert.equal(audit.previewProfiles, 1)
  store.visit('preview-fake')
  assert.throws(() => auditAssets(data), /缺少账号/)
})

test('1v1 结算回执与积分同一事务，重复投递只生效一次，失败可重试', t => {
  const { store, id } = setup(t)
  const before = store.visit(id)
  const add = q => { q.credits += 8000 }
  assert.throws(() => store.arenaReward(id, 'match1', q => { add(q); throw Error('取消事务') }))
  assert.equal(store.visit(id).revision, before.revision)
  store.arenaReward(id, 'match1', add)
  store.arenaReward(id, 'match1', add)
  const after = store.visit(id)
  assert.equal(after.profile.credits, before.profile.credits + 8000)
  assert.equal(after.revision, before.revision + 1)
})
