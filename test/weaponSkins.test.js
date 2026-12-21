import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { deposit } from '../src/cargo.js'
import { copySkin, slotSkin, visibleSkins } from '../src/content/weaponSkins.js'
import { protectRights, validateProfile } from '../server/assets/contract.js'
import { validatePrograms, redeem } from '../server/career.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { workshopTarget, readEditor, editorLook, skinTarget } from '../src/online/editor.js'
import { newPlayer } from '../src/simulation/player.js'

const weapon = 'modweapon1', id = 'm4-tide'
const cfg = validatePrograms({ mail: [{ id: 'opening-skin', title: '首发', rewards: [{kind:'weaponSkin', id}] }] })
const take = (q, data) => redeem(q, {id:'test'}, cfg, data, Date.now())
const grant = q => take(q, {kind:'claim', id:'opening-skin'})
const wear = (q, skin, uid) => take(q, {kind:'wearWeaponSkin', weapon, id:skin, uid})
const fresh = () => loadProfile().profile

test('专属皮肤独立于普通抽奖，活动下线后仍能穿戴，未授权或错型号不可用', () => {
  const q = fresh()
  const saved = structuredClone(q)
  assert.throws(() => wear(q, id), /未解锁/)
  assert.throws(() => validatePrograms({mail:[{id:'bad',title:'bad',rewards:[{kind:'weaponSkin',id:'unknown'}]}]}))
  grant(q)
  assert.throws(() => grant(q))
  assert.deepEqual(q.career.weaponSkins,[id])
  assert.deepEqual(q.career.owned,[])
  assert.deepEqual(q.gear,saved.gear)
  assert.equal(q.credits,saved.credits)
  assert.throws(() => take(q, {kind:'wearWeaponSkin',weapon:'modweapon5',id}),/不匹配/)
  assert.throws(() => wear(q, id, '9'.repeat(32)),/自己的枪械/)
  assert.throws(() => wear(q, id, null))
  const next = loadProfile(JSON.parse(JSON.stringify(q))).profile
  redeem(next,{id:'test'},validatePrograms(),{kind:'wearWeaponSkin',weapon,id},Date.now())
  protectRights(q,next)
  assert.equal(slotSkin(next,weapon,'weapon'),id)
  assert.equal(slotSkin(next,'modweapon5','weapon'),null)
  assert.throws(()=>protectRights(q,{...next,career:{...next.career,weaponSkins:[]}}))
  assert.throws(()=>protectRights(q,{...next,career:{...next.career,copySkins:{bad:id}}}))
})

test('装备栏、仓库和型号预览分别识别，单件覆盖随枪走，基础样式能覆盖默认皮肤', () => {
  const q = fresh()
  grant(q)
  assert(deposit(q,weapon))
  const first = q.gearUids.weapon, second = q.layout.stash.at(-1).uid
  function bench(target) {
    const model = {editor:workshopTarget(q,target), data:{profile:q}}
    model.report = readEditor(model)
    return model
  }
  wear(q,id,second)
  assert.equal(skinTarget(bench(first)),first)
  assert.equal(skinTarget(bench(second)),second)
  assert.equal(skinTarget(bench(weapon)),undefined)
  assert.equal(editorLook(bench(first)).wornSkins[weapon],undefined)
  assert.equal(editorLook(bench(second)).wornSkins[weapon],id)
  assert.equal(editorLook(bench(weapon)).wornSkins[weapon],undefined)
  wear(q,id)
  wear(q,null,first)
  assert.equal(copySkin(q,weapon,first),null)
  assert.equal(copySkin(q,weapon,second),id)
  assert.equal(editorLook(bench(weapon)).wornSkins[weapon],id)
  const p = newPlayer(q)
  p.gear.secondary = 1
  p.gearUids.secondary = second
  for (const owner of [p,visibleSkins(p)]) {
    assert.equal(slotSkin(owner,weapon,'weapon'),null)
    assert.equal(slotSkin(owner,weapon,'secondary'),id)
  }
  assert.equal(JSON.stringify(visibleSkins(p)).includes(second),false)
  wear(q,id,first)
  assert.equal(q.career.copySkins[first],undefined)
  wear(q,null)
  assert.equal(copySkin(q,weapon,first),null)
  assert.equal(copySkin(q,weapon,second),id)
  assert.equal(copySkin(fresh(),weapon,second),null)
})

test('对局本人和附近玩家看到本枪皮肤，公开快照不包含单件编号和皮肤库', () => {
  const room = createRoom({world:spillwayWorld(),id:'tide',seed:40,capacity:2})
  const q = fresh(), uid=q.gearUids.weapon
  grant(q)
  wear(q,id,uid)
  const a = room.admit('A',q), b=room.admit('B',fresh())
  assert.equal(a.read().self.slotSkins.weapon,id)
  assert.equal(a.read().players[0].appearance.skin,undefined)
  const peer = b.read().players[0].appearance
  assert.equal(peer.skin,id)
  assert.ok(!JSON.stringify(peer).includes(uid))
  assert.equal(peer.copySkins,undefined)
  assert.equal(peer.weaponSkins,undefined)
})

test('改枪台按展示枪选择单件外观，库存、副枪和型号预览不复用主枪编号', async () => {
  const { benchSelection } = await import('../src/online/benchCatalog.js')
  const q = fresh()
  grant(q)
  assert(deposit(q, weapon))
  const first = q.gearUids.weapon, second = q.layout.stash.at(-1).uid
  wear(q, id, first)
  const preview = target => benchSelection(q, { target }).profile
  assert.equal(slotSkin(preview(first), weapon, 'weapon'), id)
  assert.equal(slotSkin(preview(second), weapon, 'weapon'), null)
  assert.equal(slotSkin(preview(weapon), weapon, 'weapon'), null)
  q.gear.secondary = 1
  q.gearUids.secondary = q.layout.stash.pop().uid
  q.stash.pop()
  assert.equal(preview(second).gearUids.weapon, second)
  assert.equal(q.gearUids.weapon, first)
  validateProfile(q)
  q.gear.weapon = 5
  assert.throws(() => validateProfile(q), /单件外观与枪型不匹配/)
})
