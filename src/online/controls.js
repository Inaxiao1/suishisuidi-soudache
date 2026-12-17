// Input mode is a local preference. No hardware identifier or input layout
// is sent to the account service, the matchmaking queue or other players.
const modeKey = 'spillway17.input.mode.v1'
const keysKey = 'spillway17.input.keys.v1'
export function detectDevice(
  nav = globalThis.navigator,
  coarse = globalThis.matchMedia?.('(pointer: coarse)').matches,
) {
  const ua = nav?.userAgent ?? ''
  const touch = nav?.maxTouchPoints > 0
  const tablet = touch && /Macintosh|MacIntel/.test(ua + ' ' + nav?.platform)
  if (nav?.userAgentData?.mobile || tablet || /Android|iPhone|iPod|iPad|Mobile/i.test(ua)) return 'mobile'
  return touch && coarse && !/Windows/i.test(ua) ? 'mobile' : 'desktop'
}
export function inputMode() {
  try {
    const mode = localStorage.getItem(modeKey)
    if (mode === 'mobile' || mode === 'desktop') return mode
  } catch {}
  return 'auto'
}
export const modes = { desktop: '电脑', mobile: '手机' }
export const device = () => globalThis.document?.documentElement?.dataset?.device
export const mobile = () => globalThis.document?.documentElement?.dataset?.device === 'mobile'
export function applyDevice(mode) {
  if (mode === 'auto') localStorage.removeItem(modeKey)
  else if (Object.hasOwn(modes, mode)) localStorage.setItem(modeKey, mode)
  const choice = inputMode()
  document.documentElement.dataset.device = choice === 'auto' ? detectDevice() : choice
}

// Logical actions reuse the command names already used by Raid and Field.
// Only the adapter translates physical keys, including mouse buttons.
export const groups = {
  移动与姿态: {
    KeyW: '前进',
    KeyS: '后退',
    KeyA: '左移',
    KeyD: '右移',
    ShiftLeft: '冲刺与屏息',
    KeyC: '蹲下与滑铲',
    Space: '跳跃与攀爬',
    KeyQ: '左探身',
    KeyE: '右探身',
  },
  射击与操作: {
    Fire: '开火与近战',
    Aim: '瞄准',
    KeyR: '换弹',
    KeyX: '切换瞄具',
    KeyL: '战术设备',
    KeyI: '检视武器',
    KeyH: '急救',
  },
  武器切换: { Digit1: '主武器', Digit4: '副武器', Digit3: '手枪', Digit2: '近战武器' },
  行动与物资: { KeyF: '交互与搜索', KeyG: '全部收取', Tab: '背包', KeyM: '地图', KeyP: '行动菜单' },
}
export const actions = Object.assign({}, ...Object.values(groups))
const defaults = Object.fromEntries(
  Object.keys(actions).map((k) => [k, { Fire: 'Mouse0', Aim: 'Mouse2' }[k] ?? k]),
)
const named = {
  Mouse0: '鼠标左键',
  Mouse1: '鼠标中键',
  Mouse2: '鼠标右键',
  Mouse3: '侧键 1',
  Mouse4: '侧键 2',
  Space: '空格',
  ShiftLeft: 'Shift',
  ShiftRight: '右 Shift',
  ControlLeft: 'Ctrl',
  ControlRight: '右 Ctrl',
  Tab: 'Tab',
  ArrowUp: '↑',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowDown: '↓',
  CapsLock: 'Caps',
  Backquote: '`',
  Minus: '−',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: '分号',
  Quote: '引号',
  Comma: '逗号',
  Period: '句点',
  Slash: '斜杠',
  Backslash: '反斜杠',
  Enter: 'Enter',
  Backspace: '退格',
}
export function validCode(code) {
  return (
    typeof code === 'string' &&
    (Object.hasOwn(named, code) || /^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(code))
  )
}
export function codeName(code) {
  return named[code] ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', '小键盘 ')
}
export function validatedBindings(values) {
  const keys = { ...defaults }
  for (const k of Object.keys(keys)) {
    if (validCode(values?.[k])) keys[k] = values[k]
  }
  return new Set(Object.values(keys)).size === Object.keys(keys).length ? keys : { ...defaults }
}
function readKeys() {
  try {
    return validatedBindings(JSON.parse(localStorage.getItem(keysKey)))
  } catch {
    return { ...defaults }
  }
}
export let bindings = readKeys()
export function assignment(current, action, code) {
  if (!Object.hasOwn(actions, action) || !validCode(code))
    throw Error('请使用字母、数字、常用功能键或鼠标按键')
  const other = Object.keys(current).find((k) => k !== action && current[k] === code)
  const keys = { ...current, [action]: code }
  if (other) keys[other] = current[action]
  return { other, keys }
}
export function saveBindings(keys) {
  if (!keys) localStorage.removeItem(keysKey)
  else localStorage.setItem(keysKey, JSON.stringify(validatedBindings(keys)))
  bindings = readKeys()
}
export function resolveCode(code, keys = bindings) {
  for (const k in keys) if (keys[k] === code) return k
  if (code === 'ShiftRight' && keys.ShiftLeft === 'ShiftLeft') return 'ShiftLeft'
  if (code === 'ControlLeft' && keys.KeyC === 'KeyC') return 'KeyC'
}
export function keyName(k) {
  return codeName(bindings[k])
}
export function keyHint(k) {
  return mobile() ? '' : '<kbd>' + keyName(k) + '</kbd> '
}
export function playHints() {
  return mobile()
    ? '左侧摇杆移动　·　右侧滑动转向　·　按住开火可跟枪'
    : ['KeyF', 'Tab', 'KeyM'].map((k, i) => keyName(k) + ' ' + ['搜索', '背包', '地图'][i]).join('　')
}
export function refreshHints() {
  for (const [k, selector] of Object.entries({
    Tab: 'bag',
    KeyH: 'heal',
    Digit4: 'secondary',
    Digit3: 'sidearm',
    Digit2: 'blade',
  })) {
    const node = document.querySelector('#hud [data-action="' + selector + '"] kbd')
    if (node) node.textContent = keyName(k)
  }
  const map = document.querySelector('#hud .mapKey')
  if (map) map.textContent = keyName('KeyM')
}
