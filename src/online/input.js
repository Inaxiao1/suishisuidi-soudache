import { el } from '../hud.js'

export function bindOnlineInput({
  canvas,
  state,
  controls,
  play,
  show,
  search,
  mapAction,
  takeAll,
  calibrate,
  info,
}) {
  const { raid } = state
  let fallback = false
  const active = () => state.page === 'play'
  function unlocked() {
    if (!active()) return
    fallback = true
    info('点击场景锁定鼠标　·　Esc 打开行动菜单')
  }
  function lock() {
    if (!active() || document.pointerLockElement === canvas) return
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
  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.altKey || event.isComposing) return
    const k = event.code
    const page = state.page
    if (page === 'map' && controls.keys(event)) return
    if (event.target.closest?.('input,textarea,select')) {
      if (k === 'Escape') event.target.blur()
      return
    }
    if (['Tab', 'Space', 'ControlLeft'].includes(k)) event.preventDefault()
    if (event.repeat) return
    if (page === 'ready' && k === 'Enter') {
      event.preventDefault()
      return play()
    }
    if (page === 'decode') {
      if (k === 'Space') calibrate()
      if (k === 'Escape') play()
      return
    }
    if (page === 'bag' && k === 'KeyG') return takeAll()
    if (!active()) {
      if (
        (page === 'map' && ['KeyM', 'Escape'].includes(k)) ||
        (page === 'bag' && ['Tab', 'KeyF', 'Escape'].includes(k)) ||
        (page === 'pause' && ['Escape', 'Enter'].includes(k))
      ) {
        event.preventDefault()
        play()
      }
      return
    }
    if (k === 'KeyF' || k === 'KeyG') return search(k === 'KeyG')
    if (k === 'Tab') return show('bag')
    if (k === 'KeyM') return show('map')
    if (k === 'Escape' || k === 'KeyP') return show('pause')
    raid.pressed.add(k)
    state.field.command(k)
  })
  document.addEventListener('keyup', (e) => raid.pressed.delete(e.code))
  document.addEventListener('mousemove', (e) => {
    if (active() && (document.pointerLockElement === canvas || (fallback && e.target === canvas)))
      raid.rotate(e.movementX, e.movementY)
  })
  document.addEventListener('mousedown', (e) => {
    if (!active() || e.target !== canvas) return
    if (document.pointerLockElement !== canvas && !fallback) {
      lock()
      return
    }
    if (e.button === 0) raid.firing = raid.queued = true
    if (e.button === 2) raid.aiming = true
  })
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) raid.firing = false
    if (e.button === 2) raid.aiming = false
  })
  document.addEventListener('wheel', () => {
    if (active()) state.field.command(raid.p.slot ? 'Digit1' : 'Digit2')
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
    else if (action === 'blade') state.field.command('Digit2')
  })
  window.addEventListener('blur', () => {
    if (active()) state.field.stop()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (active()) state.field.stop()
      raid.sound.ctx?.suspend()
    } else raid.sound.ctx?.resume()
  })
  return { lock }
}
