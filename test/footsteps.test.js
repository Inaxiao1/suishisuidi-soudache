import test from 'node:test'
import assert from 'node:assert/strict'
import { Raid } from '../src/raid.js'
import { createPeerSounds } from '../src/online/peerSounds.js'
import { base, newPlayer } from '../src/rules.js'
import { STEP } from '../src/simulation/timing.js'

function runner(state = {}) {
  const p = Object.assign(newPlayer(base(), { x: 0, z: 0 }), state)
  const contacts = []
  const raid = {
    p,
    world: { solids: [] },
    footstep(person, pan, gain, landing) {
      contacts.push(landing ? 'land' : [Math.floor(person.phase / Math.PI), Math.sign(pan)])
    },
  }
  const tick = (input = { run: true, dz: 1 }) => Raid.prototype.movePlayer.call(raid, STEP, input)
  return { p, tick, contacts }
}

test('持续奔跑时每步只响一次，左右声像交替且节奏不会逐步漂移', () => {
  const { p, contacts, tick } = runner()
  for (let i = 0; i < 423; i++) {
    tick()
    assert.equal(contacts.length, Math.floor(p.phase / Math.PI))
  }
  assert.ok(contacts.length > 20)
  contacts.forEach((contact, i) => assert.deepEqual(contact, [i + 1, i % 2 ? -1 : 1]))
})

test('落地恰好跨步或下一帧跨步时，落地音代替最近一次脚步', () => {
  for (const gap of [0.01, 0.3]) {
    const { p, contacts, tick } = runner({
      y: 0.02, vy: -4, vz: -6, ground: false, sprint: 1, phase: Math.PI - gap,
    })
    tick()
    assert.ok(p.ground)
    assert.equal(p.phase >= Math.PI, gap === 0.01)
    tick()
    assert.ok(p.phase >= Math.PI)
    assert.deepEqual(contacts, ['land'])
    for (let i = 0; i < 20 && p.phase < 2 * Math.PI; i++) tick()
    assert.deepEqual(contacts, ['land', [2, -1]])
  }
})

test('滑铲结束的时步跨过落脚点，恢复奔跑时不补播铲地期间的脚步', () => {
  const { p, contacts, tick } = runner({
    slide: STEP / 2, glide: 1, vz: -6, phase: Math.PI - 0.005,
  })
  tick({ crouch: true, slideDir: { x: 0, z: -1 } })
  assert.equal(p.slide, 0)
  assert.ok(p.phase >= Math.PI)
  tick()
  assert.deepEqual(contacts, [])
  for (let i = 0; i < 40 && p.phase < 2 * Math.PI; i++) tick()
  assert.deepEqual(contacts, [[2, -1]])
})

test('持枪稳定奔跑每轮约 0.6 秒，松开移动后步相停在实际落点', () => {
  const { p, tick } = runner()
  for (let i = 0; i < 60; ++i) tick()
  const start = p.phase
  for (let i = 0; i < 36; ++i) tick()
  assert.ok(Math.abs(p.phase - start - 2 * Math.PI) < 0.05)
  for (let i = 0; i < 60; ++i) tick({})
  const stop = p.phase
  for (let i = 0; i < 30; ++i) tick({})
  assert.ok(Math.abs(p.phase - stop) < 1e-6 && p.bob < 1e-6)
})
test('附近角色滑铲与跨越不重复踩地，动作同步按楼层和遮挡衰减', () => {
  const effects = [], solids = []
  const sounds = createPeerSounds({
    p: { x: 0, y: 0, z: 0, yaw: 0, height: 1.69 }, world: { solids },
    sound: { effect: (name, pan, gain) => effects.push({ name, pan, gain }) },
    footstep: (p, pan, gain, land) => effects.push({ name: land ? 'land' : 'step', pan, gain }),
  })
  const actor = { id: 'visitor', x: 3, y: 0, z: 0, ground: true, crouch: 0, moving: true, sprint: 1 }
  let tick = 0
  const push = (fields = {}) => sounds.sample({ tick: tick += 4, players: [{ ...actor, ...fields }] })
  push()
  for (let i = 0; i < 6; i++) push({ x: 3 + i * 0.4, slide: 0.7 - i * 0.1 })
  push({ climbPhase: 0.3, ground: false })
  push({ climbPhase: 0.7, ground: false })
  push()
  assert.deepEqual(effects.map(v => v.name), ['slide', 'rustle', 'land'])
  push({ action: 'search' })
  push({ action: 'search' })
  const direct = effects.at(-1)
  assert.equal(direct.name, 'open')
  assert.equal(direct.pan, 1)
  solids.push({ left: 1, right: 2, top: -1, bottom: 1, y: 0, h: 4 })
  push({ action: 'heal' })
  assert.ok(effects.at(-1).gain < direct.gain * 0.4)
  solids.length = 0
  push({ y: 4.2, action: 'search' })
  assert.ok(effects.at(-1).gain < direct.gain)
  const count = effects.length
  sounds.clear()
  push({ action: 'heal' })
  push({ action: 'heal' })
  assert.equal(effects.length, count)
  for (let i = 0; i < 9; i++) push({ x: 3 + i * 0.4 })
  assert.deepEqual(effects.slice(count).map(e => e.name), ['step', 'step'])
})
