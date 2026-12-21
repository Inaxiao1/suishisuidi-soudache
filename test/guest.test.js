import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guestKey, openGuest, pendingGuestMatch } from '../src/adapters/guest.js'
import { connectGuest } from '../src/adapters/guestRoom.js'
import { spillwayWorld } from '../server/map.js'
import { gearOffer } from '../src/application/procurement.js'

function memory() {
  const items = new Map()
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
  }
}

function deploy(guest) {
  const { revision } = guest.request('state')
  return guest.request('create', { revision, capacity: 1, entry: 0, launch: 'start' }).room.matchId
}

test('游客单独购买配件，刷新保留原编号和余额，旧请求不能再扣钱', () => {
  const disk = memory()
  const guest = openGuest(disk, memory())
  const { profile, revision } = guest.request('state')
  const loose = 'modoptic1'
  const { cost } = gearOffer(profile, loose)
  const command = { revision, loose, cost, orders: [] }
  const paid = guest.request('workshop', command)
  assert.equal(paid.profile.credits, profile.credits - cost)
  assert.deepEqual(paid.profile.stash, [...profile.stash, loose])
  assert.deepEqual(paid.profile.gearUids, profile.gearUids)
  assert.ok(paid.profile.layout.stash.at(-1).uid)
  const refreshed = openGuest(disk, memory())
  assert.throws(() => refreshed.request('workshop', command), /仓库已更新/)
  assert.deepEqual(refreshed.request('state').profile, paid.profile)
})

test('游客刷新复用本机仓库，页面副本、不同浏览器和正式经济相互隔离', () => {
  const disk = memory()
  const guest = openGuest(disk, memory())
  const { user, profile, revision } = guest.request('state')
  assert.ok(user.guest)
  assert.notEqual(openGuest(memory(), memory()).request('state').user.id, user.id)
  const balance = profile.credits
  profile.credits = 9999999
  const bought = guest.request('inventory', { revision, kind: 'supply', key: 'aid' })
  assert.ok(bought.profile.credits < balance)
  assert.equal(bought.profile.stash.length, profile.stash.length + 1)
  const next = openGuest(disk, memory()).request('state')
  assert.equal(next.user.id, user.id)
  assert.equal(next.profile.credits, bought.profile.credits)
  assert.deepEqual(next.profile.stash, bought.profile.stash)
  assert.throws(() => guest.request('inventory', { revision, kind: 'supply', key: 'aid' }), /刷新/)
  for (const op of ['cloud', 'toy', 'trade', 'queue', 'join', 'register', 'login', 'create', 'reward'])
    assert.throws(() => guest.request(op), /登录 Toy/)
})

test('无效、升级版本或冲突的游客存档不得被新档覆盖，写入失败不得扣款', () => {
  const disk = memory()
  for (const raw of ['{', '{"version":2}', '{"version":1,"profile":null}']) {
    disk.setItem(guestKey, raw)
    assert.throws(() => openGuest(disk, memory()), /保留原始数据/)
    assert.equal(disk.getItem(guestKey), raw)
  }
  disk.removeItem(guestKey)
  const a = openGuest(disk, memory())
  const b = openGuest(disk, memory())
  const buy = { revision: 1, kind: 'supply', key: 'aid' }
  a.request('inventory', buy)
  const actual = disk.getItem(guestKey)
  assert.throws(() => b.request('inventory', buy), /其他页面/)
  assert.equal(disk.getItem(guestKey), actual)
  const before = a.request('state')
  disk.setItem = () => { throw Error('quota') }
  assert.throws(() => a.request('inventory', { ...buy, revision: 2 }), /无法保存/)
  assert.deepEqual(a.request('state'), before)
})

test('出战凭据限本标签页一次使用，真实房间指令结算后刷新不重复结算', { timeout: 10000 }, async t => {
  const disk = memory(), session = memory()
  const matchId = deploy(openGuest(disk, session))
  const owner = openGuest(disk, session)
  assert.ok(pendingGuestMatch(matchId, session))
  assert.equal(pendingGuestMatch(matchId, memory()), false)
  const seat = owner.request('seat', { matchId })
  assert.equal(seat.entry, 0)
  assert.equal(pendingGuestMatch(matchId, session), false)
  assert.throws(() => owner.request('seat', { matchId }))
  const { promise, resolve } = Promise.withResolvers()
  const peer = connectGuest(owner, seat, spillwayWorld().solids, state => {
    if (state.finished) resolve(state.result)
  })
  t.after(() => peer.close())
  assert.ok(owner.request('state').profile.pending)
  assert.equal(peer.send('abandon'), 1)
  assert.equal((await promise).reason, 'abandoned')
  const { profile } = openGuest(disk, session).request('state')
  assert.equal(profile.runs, 1)
  assert.ok(!profile.pending)
})

test('未完成的行动刷新后只结算一次，过期的出战链接不能再次部署', () => {
  const disk = memory(), session = memory()
  const owner = openGuest(disk, session)
  const matchId = deploy(owner)
  const peer = connectGuest(owner, owner.request('seat', { matchId }), spillwayWorld().solids, () => {})
  peer.close()
  for (let i = 0; i < 2; i++) {
    const guest = openGuest(disk, session)
    assert.equal(guest.request('state').profile.runs, 1)
    assert.throws(() => guest.request('seat', { matchId }))
  }
})

test('Toy 空凭证、未知异常和超时拒绝登录；无令牌权限时回退资料联机并保持同号持久化', async t => {
  globalThis.spillwayServer = 'https://example.invalid'
  const oldLocal = globalThis.localStorage
  globalThis.localStorage = memory()
  t.after(() => {
    delete globalThis.spillwayServer
    delete globalThis.toy
    globalThis.localStorage = oldLocal
  })
  let api = await import('../src/online/toy.js?guest-test')
  const requests = []
  async function login(op, body) {
    requests.push({ op, body })
    assert.equal(op, 'toy')
    return { user: { id: 'account-1' }, bearer: 'checked-session' }
  }
  await assert.rejects(api.loginToy(login))
  globalThis.toy = { getUserProfile: async () => ({ nickname: 'fixture' }), getIdentityToken: () => ({ token: '' }) }
  await assert.rejects(api.loginToy(login), /凭证为空/)
  globalThis.toy.getIdentityToken = () => { throw Error('unsupported') }
  await assert.rejects(api.loginToy(login))
  assert.doesNotMatch(api.loginIssue, /private/)
  globalThis.toy.getIdentityToken = () => { throw { type: 'user_denied', message: 'private' } }
  await assert.rejects(api.loginToy(login), /user_denied/)
  assert.doesNotMatch(api.loginIssue, /private/)
  globalThis.toy.getIdentityToken = () => { throw { type: 'not_logged_in', message: 'private' } }
  await assert.rejects(api.loginToy(login), /not_logged_in/)
  assert.doesNotMatch(api.loginIssue, /private/)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const late = Promise.withResolvers()
  globalThis.toy.getIdentityToken = () => late.promise
  const timeout = assert.rejects(api.loginToy(login), /超时/)
  await new Promise(resolve => setImmediate(resolve))
  t.mock.timers.tick(6100)
  await timeout
  late.resolve({ token: 'late' })
  assert.deepEqual(api.authHeaders(), {})
  assert.equal(requests.length, 0)
  t.mock.timers.reset()

  // Unsupported / no_permission fall back to profile-only login with persisted ssdc_pid when toyOpenId is absent
  const cloud = {}
  globalThis.toy.getCloudStorage = async () => ({ ...cloud })
  globalThis.toy.setCloudStorage = async (items) => { Object.assign(cloud, items) }
  globalThis.toy.getIdentityToken = () => { throw { type: 'unsupported', message: 'private' } }
  await api.loginToy(login)
  assert.equal(api.loginIssue, '')
  assert.equal(requests.at(-1).body.token, undefined)
  assert.match(requests.at(-1).body.profileId, /^pid-[a-f0-9-]{16,64}$/)
  const firstPid = requests.at(-1).body.profileId
  assert.equal(cloud.ssdc_pid, firstPid)
  assert.equal(globalThis.localStorage.getItem('ssdc_pid'), null)
  globalThis.localStorage.setItem('ssdc_pid', 'pid-' + crypto.randomUUID())

  // Subsequent no_permission reuses the persisted ssdc_pid
  globalThis.toy.getIdentityToken = () => { throw { type: 'no_permission', code: 307059 } }
  await api.loginToy(login)
  assert.equal(requests.at(-1).body.profileId, firstPid)

  // toyOpenId takes precedence when supplied by getUserProfile
  globalThis.toy.getUserProfile = async () => ({ nickname: 'fixture', toyOpenId: 'toy-open-123' })
  await assert.rejects(api.loginToy(login), /账号已变化/)
  api = await import('../src/online/toy.js?fresh-platform-login')
  await api.loginToy(login)
  assert.equal(requests.at(-1).body.profileId, 'toy-open-123')

  // Server errors and missing bearer are rejected cleanly without leaking private messages
  globalThis.toy.getIdentityToken = async () => ({ token: 'ready' })
  await assert.rejects(api.loginToy(async () => { throw Error('private') }), /已取得 B站凭证/)
  await assert.rejects(api.loginToy(async () => { throw { status: 401, message: 'private' } }), /HTTP 401/)
  assert.doesNotMatch(api.loginIssue, /private/)
  await assert.rejects(api.loginToy(async () => ({ user: { id: 'missing-bearer' } })))
  await api.loginToy(login)
  assert.equal(api.loginIssue, '')
  assert.equal(requests.at(-1).body.token, 'ready')
  assert.equal(requests.at(-1).body.profileId, undefined)
  assert.deepEqual(api.authHeaders(), { Authorization: 'Bearer checked-session' })
})

test('tryCloud 无需 getIdentityToken 即可建立 B站云档，且相同经验不重复上报排行榜', async t => {
  const { openBrowserGuest } = await import('../src/adapters/guest.js')
  const { openArchive } = await import('../src/adapters/toyArchive.js')
  const oldToy = globalThis.toy
  const oldLocal = globalThis.localStorage
  const oldSession = globalThis.sessionStorage
  const oldDoc = globalThis.document
  const oldWindow = globalThis.window
  const cloud = {}
  const submitted = []
  const listeners = []
  let identityCalls = 0
  globalThis.localStorage = memory()
  globalThis.sessionStorage = memory()
  globalThis.document = { addEventListener() {} }
  globalThis.window = { addEventListener: (type, fn) => { if (type === 'pagehide') listeners.push(fn) } }
  globalThis.toy = {
    getUserProfile: async () => ({ nickname: '云端干员' }),
    getIdentityToken: async () => { identityCalls++; throw { type: 'unsupported' } },
    getCloudStorage: async (keys) => keys ? Object.fromEntries(keys.filter(k => k in cloud).map(k => [k, cloud[k]])) : { ...cloud },
    setCloudStorage: async (items) => Object.assign(cloud, items),
    submitScore: async ({ score }) => { submitted.push(score) },
  }
  t.after(() => {
    for (const fn of listeners) fn()
    globalThis.toy = oldToy
    globalThis.localStorage = oldLocal
    globalThis.sessionStorage = oldSession
    globalThis.document = oldDoc
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  })
  const guest = await openBrowserGuest(() => {}, { tryCloud: true })
  const state = guest.request('state')
  assert.equal(identityCalls, 0)
  assert.equal(state.user.campaign, true)
  assert.equal(state.user.guest, true)
  assert.ok(cloud.zhou_campaign_v1)

  const disk = memory()
  const archive = await openArchive(globalThis.toy, disk, () => {})
  const row = {
    version: 1,
    id: archive.id,
    revision: 2,
    profile: { ...state.profile, career: { ...state.profile.career, xp: 320 } },
  }
  disk.setItem(archive.key, JSON.stringify(row))
  await archive.flush()
  row.revision = 3
  disk.setItem(archive.key, JSON.stringify(row))
  await archive.flush()
  assert.deepEqual(submitted, [320])
})
