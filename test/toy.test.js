import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { openWeb } from '../server/web.js'
import { validatePrograms, redeem, settleCareer, rollTicket, offerings } from '../server/career.js'
import { loadProfile } from '../src/application/profile.js'
import { readCloud, encodeCloud } from '../src/online/toy.js'
import { connectRoom } from '../src/adapters/roomClient.js'

const origin = 'https://toy.example.org'
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const toy = {
  id: '12345678',
  origins: [origin],
  secret: randomUUID(),
  fetchKeys: async () => [{ kid: 'fixture', ...publicKey.export({ format: 'jwk' }) }],
}
function token(sub, changes = {}) {
  const encode = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  const head = encode({ alg: 'ES256', kid: 'fixture' })
  const body = encode({
    iss: 'https://api.bilibili.com/x/toy',
    aud: 'toy:' + toy.id,
    exp: Math.floor(Date.now() / 1000) + 300,
    sub,
    jti: randomUUID(),
    ...changes,
  })
  const input = head + '.' + body
  return (
    input +
    '.' +
    sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')
  )
}
async function service(t, config = {}, options = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'extraction-toy-'))
  const programFile = join(dataDir, 'events.json')
  writeFileSync(programFile, JSON.stringify(config))
  const web = await openWeb({ toy, dataDir, programFile, ...options })
  t.after(async () => {
    await web.close()
    rmSync(dataDir, { recursive: true, force: true })
  })
  const url = web.origin
  async function call(actor, op, body = {}, status = 200, extra = {}) {
    const headers = {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(actor ? { Authorization: 'Bearer ' + actor.bearer, 'X-Player': actor.user.id } : {}),
      ...extra,
    }
    const res = await fetch(url + '/api/' + op, { method: 'POST', headers, body: JSON.stringify(body) })
    const value = await res.json()
    if (status === null) return res.status
    assert.equal(res.status, status, op + ' ' + (value.error ?? ''))
    assert.equal(res.headers.get('set-cookie'), null)
    return value
  }
  return {
    url,
    call,
    login: (sub, cloud = null, status) =>
      call(null, 'toy', { nickname: sub, token: token(sub), cloud }, status),
  }
}

test('Toy 验签绑定作品和账号，拒绝重放、跨域登录和过期凭证', async (t) => {
  const { call, url } = await service(t)
  const pre = await fetch(url + '/api/toy', { method: 'OPTIONS', headers: { Origin: origin } })
  assert.equal(pre.status, 204)
  assert.equal(pre.headers.get('access-control-allow-origin'), origin)
  const body = { token: token('A'), nickname: '蓝鲸', cloud: null }
  await call(null, 'toy', body, 403, { Origin: 'https://evil.example.org' })
  await call(null, 'toy', { ...body, token: body.token.slice(0, -10) + 'malformed' }, 401)
  for (const invalid of [{ aud: 'toy:11111111' }, { exp: 1 }, { iss: origin }, { jti: '' }])
    await call(null, 'toy', { ...body, token: token('A', invalid) }, 401)
  const account = await call(null, 'toy', body)
  assert.equal(account.user.name, '蓝鲸')
  assert.ok(account.user.toy)
  await call(null, 'toy', body, 401)
  await call(account, 'register', { name: 'test' }, 403)
  await call(null, 'state', {}, 401, { Cookie: 'spillway17_dev=' + account.bearer })
  await call(account, 'cloud', {}, 409, { 'X-Player': randomUUID() })
  await call(account, 'logout')
  await call(account, 'state', {}, 401)
})
test('邮件发券、并发抽奖、皮肤装备、签名恢复与旧档保护', async (t) => {
  const { call, login } = await service(t)
  const a = await login('云档')
  const credit = await call(a, 'reward', { kind: 'claim', id: 'opening', revision: a.revision })
  assert.equal(credit.hub.tickets, 1)
  await call(a, 'reward', { kind: 'claim', id: 'opening', revision: credit.revision }, 409)
  const old = await call(a, 'cloud')
  const draw = (status) => call(a, 'reward', { kind: 'draw', draws: 0, revision: credit.revision }, status)
  assert.deepEqual((await Promise.all([draw(null), draw(null)])).sort(), [200, 409])
  const b = await call(a, 'state')
  assert.equal(b.hub.draws, 1)
  assert.equal(b.hub.tickets, 0)
  const id = b.hub.pool.find((s) => s.owned).id
  const equipped = await call(a, 'reward', { kind: 'equip', id, revision: b.revision })
  assert.equal(equipped.hub.pool.find((s) => s.id === id).equipped, true)
  const { blob, stamp } = await call(a, 'cloud')
  assert.deepEqual(readCloud(encodeCloud(stamp, blob)), { stamp, cloud: blob })
  assert.throws(() => readCloud({ ssdc_head: JSON.stringify({ stamp, count: 1 }) }))
  const current = await login('云档', old.blob)
  assert.equal(current.hub.draws, 1)
  assert.equal(current.user.id, a.user.id)
  const remote = await service(t)
  await remote.login('陌生人', blob, 403)
  await remote.login('云档', blob + '1', 403)
  const restored = await remote.login('云档', blob)
  assert.deepEqual(restored.profile.career, equipped.profile.career)
  assert.deepEqual(restored.profile.livery, equipped.profile.livery)
  assert.equal(restored.revision, equipped.revision)
})
test('按名查找、好友申请和直接邀请共用真实小队及跨域实时连接', async (t) => {
  const { call, login, url } = await service(t)
  const a = await login('深海'),
    b = await login('浪花')
  const results = await call(a, 'social', { query: '浪' })
  assert.equal(results.results[0].id, b.user.id)
  assert.equal(results.results[0].online, true)
  await call(a, 'social', { kind: 'add', target: b.user.id })
  await call(a, 'social', { kind: 'accept', target: b.user.id }, 409)
  const linked = await call(b, 'social', { kind: 'accept', target: a.user.id })
  assert.equal(linked.hub.contacts[0].state, 'friend')
  const remote = await service(t)
  const restoredA = await remote.login('深海', (await call(a, 'cloud')).blob)
  assert.equal(restoredA.hub.contacts.length, 0)
  const restoredB = await remote.login('浪花', (await call(b, 'cloud')).blob)
  assert.equal(restoredB.hub.contacts[0].state, 'friend')
  await call(b, 'social', { kind: 'remove', target: a.user.id })
  const issued = await call(a, 'invite', { target: b.user.id })
  const invite = (await call(b, 'state')).hub.invitation
  await call(a, 'respond', { accept: true, id: invite.id }, 409)
  const joined = await call(b, 'respond', { accept: true, id: invite.id })
  assert.equal(joined.room.code, issued.room.code)
  assert.equal(joined.room.members.length, 2)
  assert.equal(
    joined.room.members.some((m) => m.ready),
    false,
  )
  await call(b, 'respond', { accept: true, id: invite.id }, 409)
  let { room } = joined
  for (const who of [a, b])
    ({ room } = await call(who, 'ready', { ready: true, stamp: room.stamp, revision: who.revision }))
  const started = await call(a, 'start', { stamp: room.stamp })
  const matchId = started.room.matchId
  const { ticket } = await call(a, 'seat', { matchId })
  class Socket extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols, { headers: { Origin: origin }, handshakeTimeout: 3000 })
    }
  }
  const path = url.replace(/^http/, 'ws') + '/play/' + matchId
  await assert.rejects(connectRoom(path, ticket, { Socket }))
  const client = await connectRoom(path, ticket, { Socket, protocols: ['spillway', 'toy.' + a.bearer] })
  assert.ok(client.hello)
  client.close()
})
test('活动绑定配置、时间、三连目标和关注状态，通过后只发一次奖励', async (t) => {
  const bvid = 'BV1234567890'
  const event = {
    id: 'first',
    title: '关注与三连',
    conditions: [{ type: 'follow' }, { type: 'triple', bvid }],
    rewards: [
      { kind: 'xp', count: 400 },
      { kind: 'item', id: 'aid', count: 2 },
      { kind: 'credits', count: 500 },
      { kind: 'skin', id: 'gilt' },
    ],
  }
  const { call, login } = await service(t, { events: [event] })
  const a = await login('先行者')
  const request = { kind: 'claim', id: event.id, revision: a.revision, passed: true }
  await call(a, 'reward', request, 409)
  const proof = {
    follow: { status: 'ok', data: { isFollowing: true } },
    video: {
      status: 'ok',
      items: [{ status: 'ok', bvid: 'BV0000000000', liked: true, coinCount: 1, favorited: true }],
    },
  }
  await call(a, 'reward', { ...request, proof }, 409)
  proof.video.items[0].bvid = bvid
  const paid = await call(a, 'reward', { ...request, proof })
  assert.equal(paid.hub.level, 2)
  assert.equal(paid.profile.credits, a.profile.credits + 500)
  assert.equal(paid.profile.stash.length + paid.profile.inbox.length, a.profile.stash.length + 2)
  assert.ok(paid.hub.pool.find((s) => s.id === 'gilt').owned)
  await call(a, 'reward', { ...request, proof, revision: paid.revision }, 409)
  assert.equal((await call(a, 'rank')).ranking.mine.score, 400)
  const cfg = validatePrograms({ events: [{ ...event, end: '2024-01-01T00:00:00Z' }] })
  assert.deepEqual(offerings(a.profile, a.user, cfg, Date.now()).events, [])
  assert.throws(() => redeem(a.profile, a.user, cfg, { ...request, proof }, Date.now()))
  assert.throws(() => validatePrograms({ events: [{ ...event, rewards: [{ kind: 'unknown', count: 1 }] }] }))
})
test('固定箱首次揭示才判定，不能刷同一箱，成功带出才有券，训练和放弃不结算经验', () => {
  const p = { kills: 2 },
    seat = { p }
  let count = 0
  const roll = () => (++count === 1 ? 90 : 0)
  for (const box of [
    { id: 0, revealed: 0 },
    { id: 1, revealed: 1, dynamic: true },
    { id: 2, revealed: 1 },
    { id: 2, revealed: 2 },
  ])
    rollTicket(seat, box, 8, roll)
  assert.equal(count, 1)
  rollTicket(seat, { id: 3, revealed: 1 }, 8, roll)
  rollTicket(seat, { id: 4, revealed: 1 }, 8, roll)
  assert.equal(count, 2)
  const { profile: q } = loadProfile()
  Object.assign(q, { runs: 1, wins: 1, kills: 2 })
  const report = { win: true, value: 2000 }
  settleCareer(q, p, report)
  assert.deepEqual(report.earned, { level: 1, xp: 162, ticket: 1 })
  settleCareer(q, p, { reason: 'abandoned' })
  settleCareer(q, p, { practice: true })
  assert.equal(q.career.xp, 162)
  settleCareer(q, p, { win: false, reason: 'eliminated' })
  assert.equal(q.career.tickets, 1)
  assert.equal(q.career.xp, 222)
})

test('SDK 调用按版本合批，限流后等待手动重试，跳转和校验按平台字段传参', async (t) => {
  const actions = []
  let calls = 0,
    limited = false,
    stored
  globalThis.spillwayServer = 'https://api.example.org'
  globalThis.toy = {
    getIdentityToken: async () => ({ token: 'fixture' }),
    getUserProfile: async () => ({ nickname: '北辰' }),
    getCloudStorage: async () => stored ?? {},
    setCloudStorage: async (items) => {
      calls++
      if (limited) throw { code: 307044 }
      stored = items
    },
    navigate: async (opt) => actions.push(opt),
    submitScore: async (opt) => actions.push(opt),
    getVideoUserActions: async (opt) => opt,
    getAuthorRelation: async () => ({ status: 'ok', data: { isFollowing: true } }),
  }
  t.after(() => {
    delete globalThis.spillwayServer
    delete globalThis.toy
  })
  const sdk = await import('../src/online/toy.js?test')
  const data = { user: { id: 'fixture' }, revision: 1, hub: { rev: 0, xp: 400 } }
  await sdk.loginToy(async (op, params) => {
    if (op === 'toy') {
      assert.equal(params.token, 'fixture')
      assert.equal(params.cloud, null)
      return { ...data, bearer: 'test-session' }
    }
    assert.equal(op, 'cloud')
    return { stamp: data.revision + ':0', blob: 'x'.repeat(5300) }
  })
  sdk.checkpoint(data)
  await sdk.syncToy()
  for (let i = 0; i < 10; i++) sdk.checkpoint(data)
  await sdk.syncToy()
  assert.equal(calls, 1)
  assert.equal(readCloud(stored).cloud.length, 5300)
  assert.equal(actions.length, 1)
  assert.deepEqual(actions[0], { board: 1, score: 400 })
  data.revision++
  limited = true
  sdk.checkpoint(data)
  await sdk.syncToy()
  await sdk.syncToy()
  assert.equal(calls, 2)
  limited = false
  await sdk.syncToy(true)
  assert.equal(calls, 3)
  const bvid = 'BV1234567890'
  const proof = await sdk.evidence([{ type: 'follow' }, { type: 'triple', bvid }])
  assert.equal(proof.follow.data.isFollowing, true)
  assert.deepEqual(proof.video.videos, [{ bvid }])
  await sdk.visitToy('12345')
  await sdk.visitToy(bvid)
  assert.deepEqual(actions.slice(1), [
    { type: 'space', id: '12345' },
    { type: 'video', id: bvid },
  ])
})

test('雷渊仅在作者关注和指定投稿三连全部满足后解锁一次，可与潮生切换', async t => {
  const cfg = validatePrograms()
  const event = cfg.events.find(e => e.id === 'launch-m4-storm')
  const bvid = 'BV1m2UezUE3G'
  assert.deepEqual(event.conditions, [{type:'follow',mid:'49800433'},{type:'triple',bvid}])
  assert.ok(cfg.events.some(e => e.id === 'first-return'))
  assert.ok(!offerings(loadProfile().profile, {}, cfg, Date.now()).events.some(e => e.id === event.id))
  const { call, login } = await service(t, {
    mail: [{id:'old', title:'原有外观', rewards:[{kind:'weaponSkin',id:'m4-tide'}]}] })
  const a = await login('雷渊测试')
  assert.ok(a.hub.events.some(e => e.id === event.id))
  const claim = { kind:'claim', id:event.id, revision:a.revision }
  const proof = {follow:{status:'ok',data:{isFollowing:true}},
    video:{status:'ok',items:[{status:'ok',bvid,liked:true,favorited:true,coinCount:1}]}}
  await call(a,'reward',{...claim,proof:{video:proof.video}},409)
  for (const patch of [{liked:false},{favorited:false},{coinCount:0},{bvid:'BV0000000000'}]) {
    const partial = structuredClone(proof)
    Object.assign(partial.video.items[0],patch)
    await call(a,'reward',{...claim,proof:partial},409)
  }
  let result = await call(a,'reward',{...claim,proof})
  assert.deepEqual(result.profile.career.weaponSkins,['m4-storm'])
  await call(a,'reward',{...claim,proof,revision:result.revision},409)
  result = await call(a,'reward',{kind:'claim',id:'old',revision:result.revision})
  for (const id of ['m4-storm','m4-tide','m4-storm']) {
    result = await call(a,'reward',{kind:'wearWeaponSkin',weapon:'modweapon1',id,revision:result.revision})
    assert.equal(result.profile.career.wornSkins.modweapon1,id)
    assert.deepEqual(result.profile.gear,a.profile.gear)
  }
})

test('profileAuth 关闭时拒绝无令牌登录，开启后支持持久联机账号并与同 sub JWT 同号', async (t) => {
  const closed = await service(t)
  await closed.call(null, 'toy', { profileId: 'toy-open-1', nickname: '风筝', cloud: null }, 401)

  const open = await service(t, {}, { profileAuth: true })
  const first = await open.call(null, 'toy', { profileId: 'toy-open-1', nickname: '风筝', cloud: null })
  assert.ok(first.user.id)
  assert.ok(first.user.toy)
  assert.ok(first.bearer)
  assert.ok(first.profile)
  assert.ok(first.hub)
  const claimed = await open.call(first, 'reward', { kind: 'claim', id: 'opening', revision: first.revision })
  assert.equal(claimed.hub.tickets, 1)
  const backup = await open.call(first, 'cloud')
  assert.ok(backup.blob)

  // Re-login with same profileId maps to the exact same persistent account
  const again = await open.call(null, 'toy', { profileId: 'toy-open-1', nickname: '风筝', cloud: null })
  assert.equal(again.user.id, first.user.id)
  assert.equal(again.hub.tickets, 1)

  // Signed JWT with the same sub maps to the exact same user.id
  const signed = await open.login('toy-open-1')
  assert.equal(signed.user.id, first.user.id)
  assert.equal(signed.hub.tickets, 1)

  // Fresh server restores cloud backup saved by the profile-auth account
  const restored = await service(t, {}, { profileAuth: true })
  const recovered = await restored.call(null, 'toy', { profileId: 'toy-open-1', nickname: '风筝', cloud: backup.blob })
  assert.equal(recovered.user.id, first.user.id)
  assert.equal(recovered.hub.tickets, 1)
})

test('云读取中断仍能进服，恢复后不覆盖已存在的老云档或新服务器档案', async t => {
  const live = await service(t, {}, { profileAuth: true })
  const newUser = { profileId: 'fresh-user-1', nickname: '未读云' }
  const fresh = await live.call(null, 'toy', newUser)
  assert.ok(fresh.profile && fresh.cloudPending)
  await live.call(fresh, 'cloud', {}, 409)
  const claim = await live.call(fresh, 'reward', { kind: 'claim', id: 'opening', revision: fresh.revision })
  const recovered = await live.call(null, 'toy', { ...newUser, cloud: null })
  assert.equal(recovered.user.id, fresh.user.id)
  assert.equal(recovered.hub.tickets, claim.hub.tickets)
  const old = await live.call(recovered, 'cloud')
  const retry = await live.call(null, 'toy', newUser)
  assert.equal(retry.revision, claim.revision)
  assert.equal(retry.hub.tickets, 1)
  const clean = await service(t, {}, { profileAuth: true })
  const offline = await clean.call(null, 'toy', newUser)
  assert.equal(offline.hub.tickets, 0)
  const conflict = await clean.call(null, 'toy', { ...newUser, cloud: old.blob })
  assert.ok(conflict.cloudConflict)
  await clean.call(conflict, 'cloud', {}, 409)
  assert.equal((await clean.call(conflict, 'state')).revision, offline.revision)
  await live.call(null, 'toy', { ...newUser, cloud: 'broken' }, 400)
  assert.equal((await live.call(retry, 'state')).hub.tickets, 1)
})

test('切换 B站账号、清空本机、跨设备及切号时后台写入均以当前平台账号隔离', async t => {
  const web = await service(t, {}, { profileAuth: true })
  const cloud = { A: {}, B: {} }
  let active = 'A', openId = '', failed = false
  const oldLocal = globalThis.localStorage
  globalThis.spillwayServer = web.url
  globalThis.localStorage = { getItem: () => 'pid-00000000-0000-0000-0000-000000000000' }
  globalThis.toy = {
    getUserProfile: async () => ({ nickname: '同名玩家', toyOpenId: openId }),
    getIdentityToken() { throw { type: 'no_permission' } },
    getCloudStorage() {
      if (failed) throw { code: 307044 }
      return { ...cloud[active] }
    },
    setCloudStorage(items) { Object.assign(cloud[active], items) },
  }
  t.after(() => {
    delete globalThis.toy
    delete globalThis.spillwayServer
    globalThis.localStorage = oldLocal
  })
  async function device() {
    const sdk = await import('../src/online/toy.js?device=' + randomUUID())
    let actor
    const send = async (op, body) => {
      const r = await web.call(op === 'toy' ? null : actor, op, body)
      if (op === 'toy') actor = r
      return r
    }
    const initial = await sdk.loginToy(send)
    return { sdk, send, initial }
  }
  const a = await device()
  const won = await a.send('reward', { kind: 'claim', id: 'opening', revision: a.initial.revision })
  a.sdk.checkpoint(won)
  await a.sdk.syncToy()
  const aCopy = structuredClone(cloud.A)
  assert.equal(aCopy.ssdc_owner, won.user.id)
  active = 'B'
  const b = await device()
  assert.notEqual(a.initial.user.id, b.initial.user.id)
  assert.equal(b.initial.hub.tickets, 0)
  const bCopy = structuredClone(cloud.B)
  a.sdk.checkpoint({ ...won, revision: won.revision + 1 })
  await a.sdk.syncToy()
  assert.deepEqual(cloud.B, bCopy)
  assert.match(a.sdk.cloudStatus(), /变化/)
  active = 'A'
  delete globalThis.localStorage
  const another = await device()
  assert.equal(another.initial.user.id, won.user.id)
  assert.equal(another.initial.hub.tickets, 1)
  assert.deepEqual(cloud.A, aCopy)
  failed = true
  await assert.rejects(device(), /标识/)
  openId = 'stable-account'
  const newcomer = await device()
  assert.ok(newcomer.initial.cloudPending)
  newcomer.sdk.checkpoint(newcomer.initial)
  await newcomer.sdk.syncToy()
  assert.deepEqual(cloud.A, aCopy)
  failed = false
  active = 'C'
  cloud.C = {}
  await newcomer.sdk.syncToy(true)
  assert.equal(cloud.C.ssdc_owner, newcomer.initial.user.id)
})
