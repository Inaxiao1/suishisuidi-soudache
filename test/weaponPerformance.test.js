import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { inspect, advanceInspection, pulse, sample } from '../src/action.js'
import { inspectionSound, mechanismSound } from '../src/gesture.js'
import {
  heldDesign,
  performanceFor,
  shotIds,
  shotSource,
  inspectionEvents,
  clipLength,
} from '../src/weaponPerformance.js'
import { newPlayer, base } from '../src/rules.js'

const ids = [...Array.from({ length: 24 }, (_, i) => i), 28, 29, 30, 31]
const make = (id, slot = id >= 28 ? 2 : 0) => {
  const p = newPlayer(base())
  p.slot = slot
  Object.assign(
    p.gear,
    slot === 2 ? { sidearm: id - 27 } : slot === 3 ? { secondary: id + 1 } : { weapon: id + 1 },
  )
  return p
}
test('28 把枪都从当前装备取动作和单发音色，主副武器一致，音频切片非空且无削波', async () => {
  const bytes = await readFile(new URL('../assets/handling.bin', import.meta.url))
  const data = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2)
  const samples = (data.length - shotIds.length * 9600) / 5760
  assert.equal(samples, 46)
  let i = 0
  for (const id of ids) {
    const p = make(id)
    assert.equal(heldDesign(p.gear, p.slot), id)
    if (id < 24) assert.equal(heldDesign(make(id, 3).gear, 3), id)
    assert.ok(shotIds.includes(shotSource(id)))
    const kind = performanceFor(id),
      events = inspectionEvents[kind]
    assert.ok(events?.length >= 3)
    for (const [time, index] of events) {
      assert.ok(time > 0 && time + 0.18 < clipLength(kind))
      assert.ok(index >= 0 && index < samples)
    }
  }
  for (let j = 0; j < shotIds.length + samples; j++) {
    const n = j < shotIds.length ? 9600 : 5760
    const peak = Math.max(...data.slice(i, i + n).map(Math.abs))
    assert.ok(peak > 16000 && peak < 30000, String(j))
    assert.equal(data[i], 0)
    assert.equal(data[i + n - 1], 0)
    i += n
  }
})
test('检视按实际时长回位，所有帧率触发相同声音，中断后不继续、不扣弹', () => {
  for (const id of ids)
    for (const fps of [24, 60, 144]) {
      const p = make(id)
      const ammo = p.ammo
      assert.ok(inspect(p))
      const events = inspectionEvents[p.inspectKind]
      const played = []
      for (let i = 0; i < Math.ceil(clipLength(p.inspectKind) * fps) + 2; i++) {
        const before = p.inspecting
        advanceInspection(p, 1 / fps)
        inspectionSound(before, p, (cue) => played.push(cue))
      }
      assert.deepEqual(
        played,
        events.map(([, index]) => 14 + index),
      )
      assert.equal(p.inspectWeight, 0)
      assert.equal(p.ammo, ammo)
      assert.ok(inspect(p))
      advanceInspection(p, events[0][0] - 0.001)
      const before = p.inspecting
      advanceInspection(p, 0.12, true)
      inspectionSound(before, p, () => assert.fail('打断后触发了音效'))
      assert.equal(p.inspectWeight, 0)
    }
})
test('换枪不会改变上一发后坐的余量，长短枪的回落不同', () => {
  const motion = (id) => {
    const p = make(id)
    pulse(p, 1)
    const samples = []
    p.gear.weapon = 1
    for (const t of [0.02, 0.06, 0.1, 0.2]) {
      sample(p, 1 + t)
      samples.push(p.travel / p.shots[0].vertical)
    }
    sample(p, 2)
    assert.equal(p.travel, 0)
    assert.equal(p.settle, 0)
    return samples
  }
  const light = motion(4),
    heavy = motion(16)
  assert.ok(heavy[1] > light[1])
  assert.notDeepEqual(motion(0), motion(1))
})

test('手动循环的声音只在对应枪型的动作拍点触发，切枪或换弹后停止', () => {
  for (const [id, expected] of [
    [0, 0],
    [1, 0],
    [9, 2],
    [16, 2],
    [17, 0],
    [19, 2],
  ]) {
    for (const cancel of [false, true]) {
      const p = make(id),
        events = []
      pulse(p, 1)
      for (let i = 1; i <= 90; i++) {
        if (cancel && i === 16) p.reload = 1
        mechanismSound(p, 1 + i / 60, 1 / 60, (n) => events.push(n))
      }
      assert.equal(events.length, cancel ? 0 : expected)
    }
  }
})
