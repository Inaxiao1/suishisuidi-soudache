import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { applyKit, kitQuote } from '../src/kit.js'
import { accessorySlots, gearOf, parts, magSize, levels, compatible } from '../src/kitCatalog.js'
import { gameBalance } from '../src/content/gameBalance.js'
import { contentVersion, validateContent } from '../src/content/manifest.js'
import { damageFactor, gameDamage, gameStats, maxGameRange } from '../src/simulation/gameStats.js'
import { advanceTrace, createTrace, losses, dispersion, aimOffset } from '../src/simulation/fieldEffects.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { kitArt } from '../src/kitArt.js'
import { sources } from '../tools/attachment-sources.mjs'
import { attachmentMatches } from '../src/fitting/attachmentIndex.js'
import { updateZoom, switchView, opticalPower, cameraFov } from '../src/opticView.js'

const addons = Object.values(parts).filter((p) => accessorySlots.includes(p.k))
test('按游戏目录统一核对名称来源、简称和搜索别名，所有卡片有独立图形', () => {
  assert.deepEqual(Object.keys(sources).sort(), addons.map((p) => p.id).sort())
  assert.equal(new Set(addons.map((p) => p.name)).size, addons.length)
  const paths = new Set()
  for (const p of addons) {
    assert.equal(attachmentMatches(p, p.name), true)
    assert.match(sources[p.id].url, /^https:\/\/sjz\.u79\.cn\/items\/accacc[a-z]+\/(page\/\d+\/)?$/)
    assert.doesNotMatch(p.name, / · |星环|极光|蓝焰|暮霭|望潮/)
    paths.add(
      kitArt(p.k, p.t)
        .replace(/<defs>.*?<\/defs>/s, '')
        .replaceAll(/k[a-z0-9]+_/g, 'id_'),
    )
  }
  assert.equal(paths.size, addons.length)
  const search = (q) => addons.filter((p) => attachmentMatches(p, q)).map((p) => p.id)
  for (const word of ['4倍', '四倍', '２／４倍', '４Ｘ', '4×']) assert.deepEqual(search(word), ['modoptic4'])
  assert.deepEqual(search('全息'), ['modoptic2'])
  assert.deepEqual(search('消音'), ['modmuzzle1'])
  assert.equal(search('红点').length, 5)
  assert.equal(search('侧置 红点').length, 3)
})
test('全部长枪的预览、实际容量、加成、属性缓存和不适配项隔离', () => {
  const profiles = new Set(),
    changes = new Set()
  for (let i = 1; i <= levels.weapon; i++) {
    const gear = gearOf({ gear: { weapon: i } })
    const base = gameStats(gear)
    profiles.add(JSON.stringify(base))
    assert.equal(magSize(gear), base.capacity)
    assert.ok(Object.isFrozen(base) && Object.isFrozen(base.falloff[0]) && Object.isFrozen(base.regions))
    assert.equal(base, gameStats({ ...gear }))
    for (const { k, t, id } of addons) {
      gear[k] = t
      const next = gameStats(gear)
      assert.equal(next.capacity, magSize(gear))
      if (compatible(i, k, t)) {
        assert.notDeepEqual(next, base, id)
        changes.add(id)
      } else assert.deepEqual(next, base, id)
      gear[k] = 0
      assert.deepEqual(gameStats(gear), base)
    }
  }
  assert.equal(profiles.size, levels.weapon)
  assert.equal(changes.size, 58)
})
test('平衡表变化会刷新内容版本，缺失对应条目时构建失败', () => {
  const balance = structuredClone(gameBalance)
  balance.itemBonuses.optic[0].handling += 1
  assert.notEqual(validateContent({ balance }).contentVersion, contentVersion)
  balance.itemBonuses.optic.pop()
  assert.throws(() => validateContent({ balance }), /invalid bonus modoptic6/)
})
test('区间端点包含最远一格，越界不计分，虚拟分区按当前档位取值', () => {
  for (let i = 1; i <= levels.weapon; i++) {
    const s = gameStats({ weapon: i })
    for (const [j, row] of s.falloff.entries()) {
      assert.equal(damageFactor(s, row.to), row.factor)
      assert.equal(damageFactor(s, row.to + 0.001), s.falloff[j + 1]?.factor ?? 0)
      for (const region of ['head', 'body', 'limb'])
        assert.equal(gameDamage(s, row.to, region), Math.round(s.regions[region] * row.factor))
    }
    assert.equal(gameDamage(s, maxGameRange + 1), 0)
  }
})
test('命中按到达时的位置判定，墙体先到且不穿透，虚拟行动中途更换组合不回算', () => {
  const p = { gear: { weapon: 1 }, aim: 1, aimClock: 0, slot: 0 }
  const event = (solids = []) => createTrace(p, { x: 0, y: 1, z: 0 }, { yaw: 0, pitch: 0 }, solids, 1)
  const target = { x: 0, y: 0, z: -28, hp: 100, height: 1.68 }
  const shot = event()
  assert.equal(advanceTrace(shot, [target]), null)
  p.gear.weapon = 9
  assert.equal(advanceTrace(shot, [target]), null)
  const hit = advanceTrace(shot, [target])
  assert.equal(hit.to, target)
  assert.equal(hit.zone, 'body')
  assert.equal(hit.points, gameStats({ weapon: 1 }).damage)
  const moving = event()
  assert.equal(advanceTrace(moving, [target]), null)
  const result = advanceTrace(moving, [{ ...target, x: 2 }], 1)
  assert.equal(result.to, undefined)
  assert.equal(result.wall, false)
  const blocked = event([{ left: -2, right: 2, top: -18, bottom: -17, y: 0, h: 3 }])
  const wall = advanceTrace(blocked, [target], 1)
  assert.equal(wall.wall, true)
  assert.equal(wall.distance, 17)
})
test('护甲耐久与生命分项，破损部分按比例结算，均不超过剩余上限', () => {
  assert.deepEqual(losses(100, 0, 36, 26), { healthLoss: 36, armorLoss: 0 })
  assert.deepEqual(losses(100, 40, 36, 26), { healthLoss: 10, armorLoss: 26 })
  assert.deepEqual(losses(100, 13, 36, 26), { healthLoss: 23, armorLoss: 13 })
  assert.deepEqual(losses(6, 13, 36, 52), { healthLoss: 6, armorLoss: 13 })
  for (let i = 1; i < 60; i++)
    assert.ok(losses(100, 12, 36, i).healthLoss <= losses(100, 12, 36, i + 1).healthLoss)
})
test('启用和关闭预览、镜头、超过一百分的腰际属性保留实际差异', () => {
  const gear = { weapon: 5, device: 2, stock: 3, frontGrip: 3, optic: 1 }
  const s = gameStats(gear)
  const active = gameStats(gear, true)
  assert.ok(active.hip > 100)
  assert.ok(active.adsMs < s.adsMs)
  assert.ok(dispersion({ gear, moduleOn: true }) < dispersion({ gear, moduleOn: false }))
  assert.equal(dispersion({ gear, aim: 1 }), 0)
  const p = { gear, aim: 1, aimClock: 9 }
  const offset = aimOffset(p)
  assert.ok(Math.abs(aimOffset({ ...p, focus: 1 }).x) < Math.abs(offset.x))
})
test('镜头倍率只改变客户端的视图，切回普通镜头和副栏不残留', () => {
  const p = { gear: { weapon: 1, optic: 4 }, slot: 0, aim: 1 }
  updateZoom(p, 0.016)
  assert.equal(p.zoomRatio, 2)
  assert.equal(switchView(p), true)
  updateZoom(p, 1)
  assert.equal(p.zoomRatio, 4)
  const angle = cameraFov(60, p.zoomRatio)
  assert.ok(Math.abs(Math.tan(Math.PI / 6) / Math.tan((angle * Math.PI) / 360) - 4) < 1e-10)
  p.slot = 1
  updateZoom(p, 0.016)
  assert.equal(p.zoomRatio, 1)
  assert.equal(switchView(p), false)
  p.slot = 0
  p.gear.optic = 1
  updateZoom(p, 0.016)
  assert.equal(p.zoomRatio, 1)
  assert.equal(p.alternateView, false)
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((optic) => opticalPower({ gear: { weapon: 1, optic } })),
    [1, 1, 3, 2, 1, 8],
  )
})
test('双玩家真实房间校验设备、视图同步与移动输入，拒绝伪造属性', () => {
  const q = loadProfile().profile
  q.credits = 100000
  const plan = { gear: { ...q.gear, device: 2 } }
  assert.equal(applyKit(q, plan, kitQuote(q, plan)), true)
  const room = createRoom({ world: spillwayWorld(), id: 'arena', seed: 12 })
  const a = room.admit('A', q, 0, { x: 0, z: 34.7, yaw: 0 })
  const b = room.admit('B', loadProfile().profile, 0, { x: 0, z: 32.7, yaw: Math.PI })
  const key = (seq, type, fields) => command('arena', seq, type, fields)
  const move = { dx: 0, dz: 0, yaw: 0, crouch: false, run: false, hold: true, aim: true }
  assert.ok(isCommand(key(1, 'move', move)))
  assert.ok(!isCommand(key(1, 'move', { ...move, hold: 1 })))
  assert.ok(!isCommand(key(1, 'move', { ...move, focus: 1 })))
  assert.ok(!isCommand(key(1, 'module', { active: true, device: 2 })))
  assert.equal(a.send(key(1, 'module', { active: true })), 'queued')
  assert.equal(b.send(key(1, 'module', { active: true })), 'queued')
  room.step()
  assert.equal(a.read().self.moduleOn, true)
  assert.equal(b.read().receipts.at(-1).code, 'denied')
  assert.equal(b.read().players[0].moduleTone, 2)
  for (let i = 0; i < 30; i++) {
    if (i % 10 === 0) a.send(key(2 + i / 10, 'move', move))
    room.step()
  }
  assert.ok(a.read().self.focus > 0)
  assert.ok(a.read().self.focusLeft < a.read().self.focusMax)
  a.send(key(5, 'module', { active: false }))
  room.step()
  assert.equal(a.read().self.moduleOn, false)
  assert.equal(b.read().players[0].moduleTone, undefined)
})
