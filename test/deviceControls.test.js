import test from 'node:test'
import assert from 'node:assert/strict'
import {
  actions,
  applyDevice,
  assignment,
  codeName,
  detectDevice,
  inputMode,
  keyName,
  mobile,
  resolveCode,
  saveBindings,
  validatedBindings,
  validCode,
} from '../src/online/controls.js'
import { cameraPreferences, preferences, saveCamera, savePreference } from '../src/online/preferences.js'
import { loadLayout, pads, positions, projectPad, saveLayout, stickInput } from '../src/online/touchLayout.js'
import { command, isCommand } from '../src/simulation/protocol.js'

test('手机、iPad、触屏电脑、窄窗口桌面按设备能力识别', () => {
  assert.equal(detectDevice({ userAgentData: { mobile: true } }, false), 'mobile')
  assert.equal(detectDevice({ userAgent: 'Android 15; Pixel' }, false), 'mobile')
  assert.equal(detectDevice({ userAgent: 'Macintosh', maxTouchPoints: 5 }, false), 'mobile')
  assert.equal(detectDevice({ platform: 'MacIntel', maxTouchPoints: 0 }, false), 'desktop')
  assert.equal(detectDevice({ userAgent: 'Windows NT', maxTouchPoints: 10 }, true), 'desktop')
  assert.equal(detectDevice({ maxTouchPoints: 10 }, true), 'mobile')
  assert.equal(detectDevice({ maxTouchPoints: 0 }, false), 'desktop')
})

test('按键冲突交换后同键只有一个动作，旧键释放，保留退出及系统快捷键', () => {
  const base = validatedBindings()
  assert.equal(resolveCode('ControlLeft', base), 'KeyC')
  assert.equal(resolveCode('ShiftRight', base), 'ShiftLeft')
  assert.equal(resolveCode('KeyQ', base), 'KeyQ')
  const opt = assignment(base, 'Fire', 'KeyR')
  assert.equal(opt.other, 'KeyR')
  assert.equal(resolveCode('Mouse0', opt.keys), 'KeyR')
  assert.equal(resolveCode('KeyR', opt.keys), 'Fire')
  const moved = assignment(opt.keys, 'KeyC', 'Mouse3')
  assert.equal(resolveCode('KeyC', moved.keys), undefined)
  assert.equal(resolveCode('ControlLeft', moved.keys), undefined)
  assert.equal(resolveCode('Mouse3', moved.keys), 'KeyC')
  assert.equal(resolveCode('KeyC', base), 'KeyC')
  assert.deepEqual(validatedBindings({ ...base, KeyF: 'KeyR' }), base)
  for (const code of ['Escape', 'MetaLeft', 'AltRight', '<script>', null, 'toString']) {
    assert.equal(validCode(code), false)
    assert.throws(() => assignment(base, 'KeyR', code))
  }
  for (const k of Object.keys(actions)) {
    assert.equal(resolveCode(base[k], base), k)
    assert.ok(codeName(base[k]).length)
  }
})

test('切换设备隔离灵敏度、单枪精校、按键和横竖屏位置，保留电脑端旧配置', (t) => {
  const store = new Map()
  const before = Object.getOwnPropertyDescriptors(globalThis)
  globalThis.document = { documentElement: { dataset: {} } }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  })
  t.after(() => {
    saveBindings()
    for (const key of ['document', 'localStorage']) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key])
      else delete globalThis[key]
    }
  })
  store.set('spillway17.display.v1', JSON.stringify({ sens: 79 }))
  applyDevice('desktop')
  assert.equal(preferences().sens, 79)
  saveCamera(1, 'zoom', 44)
  saveBindings(assignment(validatedBindings(), 'KeyF', 'KeyB').keys)
  applyDevice('mobile')
  assert.ok(mobile())
  assert.equal(cameraPreferences(1).zoom, 65)
  savePreference('sens', 38)
  const data = positions('portrait')
  data.Fire.x = 55
  saveLayout('portrait', data)
  assert.equal(loadLayout('portrait').Fire.x, 55)
  assert.notEqual(loadLayout('landscape').Fire.x, 55)
  applyDevice('desktop')
  assert.equal(cameraPreferences(1).zoom, 44)
  assert.equal(preferences().sens, 79)
  assert.equal(keyName('KeyF'), 'B')
  applyDevice('mobile')
  assert.equal(preferences().sens, 38)
  applyDevice('auto')
  assert.equal(inputMode(), 'auto')
})

test('缩放、边缘拖动、坏存档不会使触控键跑出可用屏幕', () => {
  const values = positions('landscape', { Fire: { size: 999, x: -1, y: Infinity, opacity: -2 } })
  assert.equal(values.Fire.opacity, 35)
  assert.equal(values.Fire.size, 150)
  for (const k of pads) {
    assert.ok(k === 'Stick' || Object.hasOwn(actions, k))
    for (const [w, h] of [
      [320, 540],
      [844, 390],
      [1280, 720],
      [740, 1080],
    ]) {
      const { size, x, y } = projectPad(k, values[k], w, h)
      assert.ok(x >= size / 2 && x <= w - size / 2 && y >= size / 2 && y <= h - size / 2)
    }
  }
})

test('移动摇杆保留死区和半速，冲刺只在前方外圈触发，输入满足联机协议', () => {
  assert.deepEqual(stickInput(2, 1, 50), { dx: 0, dz: 0, run: false })
  assert.equal(stickInput(0, -75, 50).run, true)
  assert.equal(stickInput(0, 75, 50).run, false)
  assert.equal(stickInput(75, 0, 50).run, false)
  const slow = stickInput(0, -25, 50)
  assert.ok(slow.dz > 0 && slow.dz < 0.5)
  for (let i = 0; i < 120; i++) {
    const move = stickInput(i - 60, -i, 35)
    assert.ok(isCommand(command('field', i + 1, 'move', { ...move, crouch: false, yaw: 0 })))
  }
})
