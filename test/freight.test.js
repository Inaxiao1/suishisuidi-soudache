import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatch, freight, loadCases, stream, tallyPay, chance } from '../src/dispatch.js'
import { sites } from '../src/valley.js'
import { gateReadout } from '../src/gate.js'
import { berthTime } from '../src/coast.js'
import { outlets, exitStatus } from '../src/basin.js'
import { points } from '../src/world.js'
import { base, newPlayer, settle, deploy, recoverInterrupted } from '../src/rules.js'
import { syncRegister, atRegister, registerStop, register } from '../src/register.js'
import { numberedStops, uncertain, onMap } from '../src/atlas.js'
import { Raid } from '../src/raid.js'

const sockets = points.map(([x, z, name, base = 0, bonus]) => ({ x, z, name, base, bonus }))

test('每区均可产生货运任务，推荐出口可用，所有九个出口都有相应班次', () => {
  assert.equal(new Set(freight.map(([i]) => i)).size, sites.length)
  const rng = stream(82),
    destinations = new Set(),
    plans = new Set()
  for (let i = 0; i < 2400; i++) {
    const seed = Math.floor(rng() * 4294967296)
    const m = dispatch(seed)
    const exit = outlets.find((e) => e.id === m.destination)
    assert.ok(exit && m.premium > 0)
    if (exit.mode === 'shift') assert.equal(exit.id, m.road)
    assert.deepEqual(m, dispatch(m.seed))
    plans.add(m.site)
    destinations.add(m.destination)
  }
  assert.equal(plans.size, sites.length)
  assert.equal(destinations.size, outlets.length)
})

test('查验以首开为准，结算取实际出口，任务奖励不占仓库也不计为搜获', () => {
  for (const kind of ['推荐点', '其他点', '未查齐', '失败', '中断']) {
    const profile = base(),
      initial = profile.credits
    const p = newPlayer(profile)
    p.dispatch = dispatch(0x1234567)
    deploy(profile, p)
    const cases = loadCases(sockets, p.dispatch).filter((box) => box.shipment)
    const mock = { p, sound: { effect() {} }, emit() {}, clearBoxTarget() {} }
    for (const box of cases.slice(0, kind === '未查齐' ? 2 : 3)) {
      Raid.prototype.search.call(mock, box)
      Raid.prototype.search.call(mock, box)
    }
    assert.equal(p.shipments, kind === '未查齐' ? 2 : 3)
    p.departed = kind === '其他点' ? (p.dispatch.destination === 'A' ? 'B' : 'A') : p.dispatch.destination
    const report = kind === '中断' ? recoverInterrupted(profile) : settle(profile, p, kind !== '失败')
    const extra = kind === '推荐点' ? tallyPay + p.dispatch.premium : kind === '其他点' ? tallyPay : 0
    assert.equal(report.freight, extra)
    assert.equal(profile.credits, initial + extra)
    assert.equal(profile.total, 0)
    assert.equal(profile.mission, 0)
    assert.equal(profile.stash.length, 0)
    assert.equal(recoverInterrupted(profile), null)
  }
})

test('地图的显示概率与实际判定一致，货运、任务箱与首批物资必有货', () => {
  const m = dispatch(999)
  const names = new Set()
  let uncertain = 0
  for (const [i, c] of loadCases(sockets, m).entries()) {
    names.add(c.name)
    assert.equal(c.chance, c.shipment ? 1 : chance(c, i))
    assert.ok(c.chance > 0 && c.chance <= 1)
    if (c.shipment || c.bonus || i < 18) assert.equal(c.chance, 1)
    if (c.chance === 1) assert.ok(c.contents.length)
    else uncertain++
  }
  assert.ok(uncertain > 150)
  for (const id of ['机密箱', '医疗箱', '档案匣', '勘测包', '随行包']) assert.ok(names.has(id))
  assert.equal(chance({ name: '档案匣', base: 0 }, 25), 0.68)
  assert.equal(chance({ name: '档案匣', base: -6 }, 25), 0.84)
  assert.equal(chance({ name: '勘测包', base: 0 }, 25), 0.61)
})

test('台账只在沙盘旁同步，空箱跳站但不改实际物资与搜索记录', () => {
  const raid = {
    p: { ...registerStop, sync: 4, searches: 0 },
    crates: loadCases(sockets, dispatch(758)),
    waypoint: null,
    via: null,
    queue: [],
    layer: 4,
    zoom: 3.9,
    selectedExit: outlets[4],
    sound: { effect() {} },
    emit() {},
    clearBoxTarget: Raid.prototype.clearBoxTarget,
  }
  assert(atRegister(raid.p))
  assert(!atRegister({ ...raid.p, y: 0 }))
  assert.equal(onMap(raid, register), 'pin')
  assert.equal(raid.via, registerStop)
  const contents = raid.crates.map((box) => [...box.contents])
  syncRegister(raid, 2)
  assert.equal(raid.p.sync, 2)
  raid.p.z += 6
  syncRegister(raid, 2)
  assert.equal(raid.p.sync, 0)
  assert(!raid.crates.some((c) => c.observed))
  raid.p.z -= 6
  raid.p.sync = 4
  const empty = raid.crates.findIndex((b) => b.z < -73 && b.base >= 0 && !b.contents.length)
  assert.ok(empty >= 0)
  raid.queue.push({ boxId: empty })
  syncRegister(raid, 4)
  assert(raid.p.synced.stocked > 10 && raid.p.synced.empty > 0)
  for (const [i, c] of raid.crates.entries()) {
    assert.deepEqual(c.contents, contents[i])
    if (c.chance < 1) assert.equal(uncertain(c), !(c.z < -73 && c.base >= 0))
  }
  assert.equal(raid.p.searches, 0)
  assert.equal(raid.via, null)
  assert(!raid.queue.length)
  assert.equal(raid.selectedExit.id, 'E')
  const fresh = loadCases(sockets, dispatch(758))
  assert(uncertain(fresh[empty]))
})

test('缩放总览时同一地点多层货运标号适当分开，真实坐标保留', () => {
  const m = dispatch(5781)
  const crates = [0, 4.2, 0].map((base, i) => ({ x: m.x + i, z: m.z + 1, base }))
  const [via, ...queue] = crates.map(({ x, z, base }, i) => ({ x, z, y: base, boxId: i }))
  const pins = numberedStops({ manifest: m, crates, via, queue, p: { x: 0, z: 0 } }, 0, 0.798, 0, 0)
  assert.equal(pins.length, 3)
  for (const [i, pin] of pins.entries()) {
    assert.equal(pin.a, crates[i].x * 0.798)
    for (const other of pins.slice(0, i)) assert(Math.hypot(pin.u - other.u, pin.v - other.v) > 30)
  }
})

test('实景撤离牌优先显示实时限制，按实际进入的出口开始五秒倒数', () => {
  const p = newPlayer(base())
  p.dispatch = { ...dispatch(15), destination: 'J', premium: 7000 }
  const read = (id, power = -1) => {
    const exit = outlets.find((e) => e.id === id)
    return gateReadout(exit, p, exitStatus(exit, p, power))
  }
  assert.equal(read('J'), '靠岸 4:00')
  p.clock = berthTime + 0.04
  p.shipments = 3
  assert.equal(read('J'), '靠岸 0:01')
  p.clock = berthTime
  assert.equal(read('J'), '交接 +7000')
  p.escape = 1.5
  p.atExit = 'J'
  assert.equal(read('J'), '撤离 4 s')
  assert.match(read('A'), /开放/)
  assert.match(read('E'), /供电|接通电源/)
  assert.match(read('E', 5.3), /6 秒后开启/)
  assert.match(read('E', 0), /开放/)
  assert.match(read('C'), /门卡/)
  p.bag = ['pass', 'power', 'power', 'power']
  assert.match(read('C'), /开放/)
  assert.match(read('H'), /超重/)
  assert.match(read(p.dispatch.road === 'F' ? 'G' : 'F'), /停运/)
})
