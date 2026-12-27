import { combatInput } from './combatInput.js'
import { mobile, resolveCode } from './controls.js'
import { el } from '../hud.js'

export function bindOnlineInput({ canvas, state, controls, play, show, search, mapAction, calibrate, info, dismiss }) {
  const { raid } = state
  let fallback = false
  const active = () => state.page === 'play'
  function unlocked() {
    if (mobile() || !active()) return
    fallback = true
    info('点击场景锁定鼠标　·　Esc 打开行动菜单')
  }
  function lock() {
    if (mobile() || !active() || document.pointerLockElement === canvas) return
    try {
      canvas.requestPointerLock()?.catch(unlocked)
    } catch {
      unlocked()
    }
  }
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      fallback = false
      if (!active()) document.exitPointerLock()
    } else if (active()) show('pause')
  })
  document.addEventListener('pointerlockerror', unlocked)
  function command(k) {
    if (k === 'Tab') return show('bag')
    if (k === 'KeyM') return show('map')
    if (k === 'KeyP') return show('pause')
    if (k === 'KeyF' || k === 'KeyG') return search(k === 'KeyG')
    state.field.command(k)
  }
  const input = combatInput({
    raid,
    canvas,
    active,
    command,
    lock,
    stop: () => state.field.stop(),
    canLook: (e) => document.pointerLockElement === canvas || (fallback && (!e || e.target === canvas)),
  })
  function shortcut(k) {
    const page = state.page
    if (page === 'bag' && k === 'Escape' && dismiss?.()) return
    if (page === 'decode' && k === 'Space') return calibrate()
    if (page === 'settings') {
      if (k === 'Escape') show('pause')
      return
    }
    if (page === 'bag' && (k === 'KeyF' || k === 'KeyG')) return search(k === 'KeyG')
    if (
      (page === 'map' && k === 'KeyM') ||
      (page === 'bag' && k === 'Tab') ||
      (page === 'pause' && (k === 'KeyP' || k === 'Enter')) ||
      (k === 'Escape' && ['map', 'bag', 'pause', 'decode'].includes(page))
    )
      play()
  }
  document.addEventListener('keydown', (event) => {
    if (
      document.querySelector('dialog[open]') ||
      event.defaultPrevented ||
      event.metaKey ||
      event.altKey ||
      event.isComposing
    )
      return
    const raw = event.code
    const k = raw === 'Escape' || (raw === 'Enter' && state.page === 'pause') ? raw : resolveCode(raw)
    if (event.target.closest?.('input,textarea,select')) {
      if (raw === 'Escape') event.target.blur()
      return
    }
    if (state.page === 'map' && k !== 'KeyM' && controls.keys(event)) return
    if (active() || (k && state.page !== 'settings')) event.preventDefault()
    if (!k || event.repeat) return
    if (!active()) return shortcut(k)
    if (k === 'Escape') return show('pause')
    input.down(k, raw)
  })
  document.addEventListener('mousedown', (e) => {
    if (
      active() ||
      mobile() ||
      e.button === 0 ||
      e.target.closest('button,input,select,textarea,[data-index]')
    )
      return
    shortcut(resolveCode('Mouse' + e.button))
  })
  document.addEventListener('contextmenu', (e) => e.preventDefault())
  document.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action
    if (!action) return
    if (state.page === 'decode') {
      if (action === 'back') play()
      if (action === 'stopDial') calibrate()
      return
    }
    if (state.page === 'map' && el('panel').contains(e.target)) return mapAction(action)
    if (!active() || !el('hud').contains(e.target)) return
    if (action === 'bag' || action === 'map') show(action)
    else if (action === 'heal') state.field.command('KeyH')
    else if (action === 'secondary') state.field.command('Digit4')
    else if (action === 'sidearm') state.field.command('Digit3')
    else if (action === 'blade') state.field.command('Digit2')
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) raid.sound.ctx?.suspend()
    else raid.sound.ctx?.resume()
  })
  return { lock, sync: input.sync, frame: input.frame }
}
