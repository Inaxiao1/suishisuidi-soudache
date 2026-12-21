import test from 'node:test'
import assert from 'node:assert/strict'
import { authorizeCampaign, campaignEnabled, enableCampaign, openArchive } from '../src/adapters/toyArchive.js'
import { openGuest, guestKey } from '../src/adapters/guest.js'

function memory() {
  const map = new Map()
  return { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) }
}
function fixture() {
  const cloud = { ssdc_head: 'signed', ssdc_0: 'original' }
  const sdk = {
    getUserProfile: async () => ({ nickname: 'tester' }),
    getCloudStorage: async () => ({ ...cloud }),
    setCloudStorage: async record => Object.assign(cloud, record),
  }
  async function enter(storage = memory()) {
    const archive = await openArchive(sdk, storage, () => {})
    const player = openGuest(storage, memory(), archive.key, archive)
    await archive.initialize()
    return player
  }
  return { sdk, cloud, enter }
}
test('Toy cloud restores rewards on another device while preserving both other archives', async () => {
  const {enter,cloud} = fixture()
  const local = memory()
  const browser = openGuest(local, memory())
  const prior = local.getItem(guestKey)
  assert.ok(browser.request('state').hub.events.some(e => e.id === 'launch-m4-storm'))
  assert.throws(() => browser.request('reward', {kind:'claim',id:'opening',revision:1}))
  const player = await enter(local)
  const first = player.request('reward',{kind:'claim',id:'opening',revision:1})
  const second = player.request('reward',{kind:'draw',draws:0,revision:first.revision})
  await player.flush()
  const replay = (await enter()).request('state')
  assert.equal(replay.hub.draws,1)
  assert.equal(replay.user.id,second.user.id)
  assert.equal(local.getItem(guestKey),prior)
  assert.equal(cloud.ssdc_head,'signed')
  assert.equal(cloud.ssdc_0,'original')
})
test('Toy cloud refuses missing chunks, failed initialization and stale overwrites', async () => {
  const {enter,cloud,sdk} = fixture()
  const a = await enter()
  const b = await enter()
  a.request('reward',{kind:'claim',id:'opening',revision:1})
  await a.flush()
  const head = cloud.zhou_campaign_v1
  b.request('reward',{kind:'read',id:'opening',revision:1})
  await b.flush()
  assert.equal(cloud.zhou_campaign_v1,head)
  delete cloud.zhou_save_0
  await assert.rejects(enter(),/分片/)
  sdk.getCloudStorage = async () => ({})
  sdk.setCloudStorage = async () => {throw Error('offline')}
  await assert.rejects(enter(),/无法建立云档/)
})

test('B站登录按钮 requests profile, identity and cloud consent in one user gesture', async t => {
  const oldToy = globalThis.toy
  const oldSession = globalThis.sessionStorage
  const oldLocal = globalThis.localStorage
  const session = memory()
  const local = memory()
  const calls = []
  globalThis.sessionStorage = session
  globalThis.localStorage = local
  globalThis.toy = {
    getUserProfile: async () => { calls.push('profile'); return { nickname: 'tester' } },
    getIdentityToken: async () => { calls.push('identity'); return { token: 'signed' } },
    getCloudStorage: async keys => { calls.push(keys ? 'cloud:head' : 'cloud'); return {} },
  }
  t.after(() => {
    enableCampaign(false)
    globalThis.toy = oldToy
    globalThis.sessionStorage = oldSession
    globalThis.localStorage = oldLocal
  })
  await authorizeCampaign()
  assert.deepEqual(calls, ['profile', 'identity', 'cloud:head'])
  assert.equal(campaignEnabled(), true)
  assert.equal(session.getItem('zhou.retry'), '1')
})
