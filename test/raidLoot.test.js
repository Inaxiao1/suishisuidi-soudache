import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { dividedCarrier } from '../src/compartments.js'
import { ensureCopies } from '../src/equipmentCopies.js'
import { collected } from '../src/rules.js'
import { gearId } from '../src/kitCatalog.js'
import { command } from '../src/simulation/protocol.js'
import { TICK_HZ } from '../src/simulation/timing.js'

const world = spillwayWorld()
const fresh = () => loadProfile().profile

function searchDrop(victim, first = fresh()) {
  ensureCopies(first)
  ensureCopies(victim)
  const ids = { ...victim.gearUids }
  const room = createRoom({ id: 'loot', world, seed: 12 })
  const a = room.admit('A', first, 0, { x: 0, z: 34.7, yaw: 0 })
  const target = room.admit('B', victim, 0, { x: 0, z: 32.7, yaw: Math.PI })
  const b = room.admit('C', fresh(), 0, { x: 1, z: 34.7, yaw: 0 })
  function queue(peer, type, fields) {
    const seq = peer.read().ack + 1
    assert.equal(peer.send(command('loot', seq, type, fields)), 'queued')
    return seq
  }
  function act(peer, type, fields, code = 'ok') {
    const seq = queue(peer, type, fields)
    room.step()
    assert.deepEqual(peer.read().receipts.at(-1), { seq, code })
  }
  for (let i = 0; i < 3; i++) {
    act(a, 'fire', { yaw: 0, pitch: -0.25 })
    for (let n = 0; n < 4; n++) room.step()
  }
  assert.equal(target.read().result.reason, 'eliminated')
  const box = a.read().containers.find((c) => c.dynamic).id
  for (const peer of [a, b]) queue(peer, 'open', { box })
  room.step()
  function revealed(count) {
    for (let n = 0; n < 2 * TICK_HZ && a.read().search.items.length < count; n++) room.step()
    const { search } = a.read()
    assert.equal(search.items.length, count)
    assert.deepEqual(b.read().search, search)
    return search
  }
  return { a, b, room, box, ids, act, queue, revealed }
}

test('击败掉落逐件公开原槽位和分区，保险格不外泄，取走一件后其余物品仍在原格', () => {
  const victim = fresh()
  victim.carrierLayout = dividedCarrier
  Object.assign(victim.gear, { rig: 1, pack: 1 })
  const places = {
    [gearId('weapon', 1)]: { slot: 'weapon' },
    [gearId('rig', 1)]: { slot: 'rig' },
    [gearId('pack', 1)]: { slot: 'pack' },
    ammo: { zone: 'rig', x: 4, y: 1, rot: false },
    aid: { zone: 'pocket', x: 4, y: 0, rot: false },
    cell: { zone: 'pack', x: 3, y: 2, rot: true },
  }
  victim.prepared = ['ammo', 'aid', 'cell']
  victim.layout.prepared = victim.prepared.map((id) => places[id])
  victim.secured = ['gold']
  const before = [...victim.stash]
  const { a, b, box, act, revealed } = searchDrop(victim)
  assert.deepEqual(victim.stash, [...before, 'gold'])
  const total = Object.keys(places).length
  for (let count = 0; count <= total; count++) {
    const { items, layout, fallen, total: reported } = revealed(count)
    assert.equal(reported, total)
    assert.equal(layout.length, count)
    assert.deepEqual(
      fallen.places,
      items.map((id) => places[id]),
    )
    const zones = ['rig', 'pocket', 'pack'].filter((zone) =>
      fallen.places.some((at) => at.slot === zone || at.zone === zone),
    )
    assert.deepEqual(Object.keys(fallen.zones).sort(), zones.sort())
    assert.ok(!items.includes('gold'))
  }
  const { items, fallen, revision } = a.read().search
  assert.deepEqual([...items].sort(), Object.keys(places).sort())
  assert.ok(fallen.zones.rig.sections.some((r) => r.x === 4 && r.h === 2))
  assert.deepEqual(fallen.zones.pocket, { cols: 5, rows: 1 })
  assert.deepEqual(fallen.zones.pack, { cols: 4, rows: 4 })
  const index = items.indexOf(gearId('weapon', 1))
  act(a, 'take', { box, index, revision })
  const remaining = b.read().search
  assert.deepEqual(
    remaining.items,
    items.filter((_, i) => i !== index),
  )
  assert.deepEqual(
    remaining.fallen.places,
    fallen.places.filter((_, i) => i !== index),
  )
  assert.deepEqual(remaining.fallen.zones, fallen.zones)
  assert.equal(a.read().self.layout.bag[0].lootAt, undefined)
})

test('同型号双枪按索引拆装，两人同帧抢副枪弹匣仅一人成功，装回后逐件核对实物编号', () => {
  const victim = fresh()
  Object.assign(victim.gear, { secondary: 1, mag: 1, optic: 1, 'secondary.mag': 2, 'secondary.optic': 3 })
  const { a, b, room, box, ids, act, queue, revealed } = searchDrop(victim)
  const src = { key: 'contents', index: 1, part: 'mag' }
  const claim = { box, revision: 0, inventory: 0, src, dst: { key: 'collect' } }
  const first = revealed(1)
  assert.deepEqual(first.fallen.places, [{ slot: 'weapon' }])
  assert.equal(first.layout.length, 1)
  act(a, 'swap', claim, 'hidden')
  const original = revealed(2)
  assert.deepEqual(original.items, [gearId('weapon', 1), gearId('weapon', 1)])
  assert.deepEqual(original.fallen.places, [{ slot: 'weapon' }, { slot: 'secondary' }])
  const mods = (mag, optic) => ({ mag: { id: gearId('mag', mag) }, optic: { id: gearId('optic', optic) } })
  assert.deepEqual(
    original.layout.map((at) => at.attached),
    [mods(1, 1), mods(2, 3)],
  )

  const peers = [a, b]
  const seqs = peers.map((peer) => queue(peer, 'swap', claim))
  room.step()
  const codes = peers.map((peer, i) => {
    const { seq, code } = peer.read().receipts.at(-1)
    assert.equal(seq, seqs[i])
    return code
  })
  assert.deepEqual([...codes].sort(), ['ok', 'stale'])
  const winner = peers[codes.indexOf('ok')],
    other = peers[codes.indexOf('stale')]
  assert.deepEqual(winner.read().self.bag, [gearId('mag', 2)])
  assert.equal(winner.read().self.layout.bag[0].uid, ids['secondary.mag'])
  assert.deepEqual(other.read().self.bag, [])
  assert.equal(other.read().self.inventory, 0)
  const stripped = revealed(2)
  assert.equal(stripped.revision, 1)
  assert.deepEqual(stripped.layout[0], original.layout[0])
  assert.deepEqual(stripped.layout[1].attached, { optic: { id: gearId('optic', 3) } })
  act(other, 'swap', { ...claim, revision: 1 }, 'denied')
  act(winner, 'swap', { box, revision: 1, inventory: 1, src: { key: 'bag', index: 0 }, dst: src })
  assert.deepEqual(winner.read().self.bag, [])
  assert.deepEqual(revealed(2), { ...original, revision: 2 })

  act(other, 'take', { box, revision: 2, index: 0 })
  assert.deepEqual(winner.read().search.fallen.places, [{ slot: 'secondary' }])
  act(winner, 'take', { box, revision: 3, index: 0 })
  for (const [peer, slot, prefix] of [
    [other, 'weapon', ''],
    [winner, 'secondary', 'secondary.'],
  ]) {
    const { search, self } = peer.read()
    assert.equal(search, null)
    assert.deepEqual(self.bag, [gearId('weapon', 1)])
    const [gun] = self.layout.bag
    assert.equal(gun.uid, ids[slot])
    assert.equal(gun.attached.mag.uid, ids[prefix + 'mag'])
    assert.equal(gun.attached.optic.uid, ids[prefix + 'optic'])
  }
})

test('换回公共枪的出战配件按拾取者记账，原主拿回不重复计入本局收获', () => {
  const victim = fresh(),
    first = fresh()
  victim.gear.mag = 1
  first.gear.mag = 2
  const { a, b, box, act, revealed } = searchDrop(victim, first)
  const gun = { key: 'contents', index: 0, part: 'mag' }
  const equipped = { key: 'equipped', slot: 'weapon', part: 'mag' }
  const bag = { key: 'bag', index: 0 }
  revealed(1)
  act(a, 'swap', { box, src: gun, dst: equipped, revision: 0, inventory: 0 })
  assert.deepEqual(collected(a.read().self), [gearId('mag', 1)])
  act(b, 'swap', { box, src: gun, dst: { key: 'collect' }, revision: 1, inventory: 0 })
  assert.deepEqual(collected(b.read().self), [gearId('mag', 2)])
  act(b, 'swap', { box, src: bag, dst: gun, revision: 2, inventory: 1 })
  assert.deepEqual(collected(b.read().self), [])
  act(a, 'swap', { box, src: gun, dst: equipped, revision: 3, inventory: 1 })
  assert.equal(a.read().self.gear.mag, 2)
  assert.deepEqual(collected(a.read().self), [])
  assert.equal(b.read().search.layout[0].attached.mag.id, gearId('mag', 1))
})
