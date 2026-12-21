import { mobile, refreshHints, resolveCode } from './controls.js'
import { loadLayout, orientation, renderPads, stickInput } from './touchLayout.js'
import { cycleKey } from '../simulation/weaponSlots.js'

// Both real seats and the workshop range use this path. Physical keys own
// their held actions until release, even if focus or the layout changes.
export function combatInput({ raid, canvas, active, command, lock, canLook, stop, trial = false, signal }) {
  const held = new Map()
  const surface = document.createElement('div')
  surface.className = 'tc-surface'
  surface.hidden = true
  const pad = document.createElement('div')
  pad.className = 'tc-pad'
  surface.append(pad)
  document.body.append(surface)
  const pointers = new Map()
  let buttons = {}
  function frame() {
    if (surface.hidden) return
    const p = raid.p
    const show = (k, visible) => {
      const b = buttons[k]
      if (b && b.hidden === !!visible) b.hidden = !visible
    }
    const scoped = p.aim > 0.1 || raid.aiming
    show('Digit1', p.gear.weapon)
    show('Digit3', p.gear.sidearm)
    show('Digit4', p.gear.secondary)
    show('KeyQ', scoped)
    show('KeyE', scoped)
    show('ShiftLeft', scoped)
    show('KeyL', !document.getElementById('kitModule').hidden)
    show('KeyX', (p.slot === 0 && p.gear.optic === 4) || (p.slot === 3 && p.gear['secondary.optic'] === 4))
    show('Tab', !trial && !raid.arena)
    show('KeyF', !raid.arena && (raid.near || (raid.panel && raid.power < 0)))
    show('KeyG', !raid.arena && (trial || raid.near))
    show('Aim', p.slot !== 1)
    show('KeyR', p.slot !== 1)
    for (let i = 0; i < 4; i++) {
      const b = buttons['Digit' + (i + 1)]
      b.classList.toggle('tc-equipped', p.slot === i)
    }
  }
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal })
  function down(k, source) {
    if (!k || held.has(source)) return
    const duplicate = [...held.values()].includes(k)
    held.set(source, k)
    if (duplicate) return
    if (k === 'Fire') raid.firing = raid.queued = true
    else if (k === 'Aim') raid.aiming = true
    else {
      raid.pressed.add(k)
      command(k)
    }
  }
  function up(source) {
    const k = held.get(source)
    if (!k) return
    held.delete(source)
    if ([...held.values()].includes(k)) return
    if (k === 'Fire') raid.firing = false
    else if (k === 'Aim') raid.aiming = false
    else raid.pressed.delete(k)
  }
  function clear() {
    held.clear()
    pointers.clear()
    raid.release()
    for (const b of pad.querySelectorAll('.tc-on')) b.classList.remove('tc-on')
    pad.querySelector('.tc-run')?.classList.remove('tc-run')
    pad.querySelector('i')?.style.removeProperty('transform')
  }
  function sync() {
    clear()
    refreshHints()
    surface.hidden = !active() || !mobile()
    if (!surface.hidden) {
      renderPads(pad, loadLayout(orientation()), trial)
      buttons = Object.fromEntries([...pad.children].map((b) => [b.dataset.pad, b]))
      frame()
    }
  }
  function cancel() {
    clear()
    if (active()) stop?.()
  }
  signal?.addEventListener(
    'abort',
    () => {
      clear()
      surface.remove()
    },
    { once: true },
  )
  listen(window, 'blur', cancel)
  listen(document, 'visibilitychange', () => {
    if (document.hidden) cancel()
  })
  listen(window, 'resize', () => {
    if (!surface.hidden) {
      cancel()
      sync()
    }
  })
  listen(window, 'keyup', (e) => up(e.code))
  listen(window, 'mouseup', (e) => up('Mouse' + e.button))
  listen(canvas, 'mousedown', (e) => {
    if (!active() || mobile()) return
    e.preventDefault()
    if (!canLook()) return lock()
    const code = 'Mouse' + e.button
    down(resolveCode(code), code)
  })
  listen(window, 'mousemove', (e) => {
    if (active() && !mobile() && canLook(e)) raid.rotate(e.movementX, e.movementY)
  })
  listen(canvas, 'contextmenu', (e) => e.preventDefault())
  listen(canvas, 'wheel', (e) => {
    const k = active() && !mobile() && cycleKey(raid.p, e.deltaY)
    if (k) command(k)
  })
  function stick(rec, e) {
    const dx = e.clientX - rec.cx,
      dy = e.clientY - rec.cy
    const r = rec.r
    const factor = Math.min(1, r / Math.max(1, Math.hypot(dx, dy)))
    rec.button.firstElementChild.style.transform = 'translate(' + dx * factor + 'px,' + dy * factor + 'px)'
    raid.stick = stickInput(dx, dy, r)
    rec.button.classList.toggle('tc-run', raid.stick.run)
  }
  listen(surface, 'contextmenu', (e) => e.preventDefault())
  listen(surface, 'pointerdown', (e) => {
    if (!active() || e.button !== 0) return
    e.preventDefault()
    const button = e.target.closest('[data-pad]')
    const key = button?.dataset.pad
    if (key && [...pointers.values()].some((rec) => rec.key === key)) return
    surface.setPointerCapture(e.pointerId)
    const rec = { key, button, x: e.clientX, y: e.clientY }
    pointers.set(e.pointerId, rec)
    if (!key) return
    if (key === 'Stick') {
      const rect = button.getBoundingClientRect()
      Object.assign(rec, {
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
        r: rect.width * 0.39,
      })
      stick(rec, e)
    } else if (key === 'Aim' || key === 'KeyC') {
      if (key === 'Aim' && raid.p.slot === 1) return
      if (held.has(key)) up(key)
      else down(key, key)
      button.classList.toggle('tc-on', held.has(key))
    } else {
      button.classList.add('tc-on')
      if (key.startsWith('Digit') && held.has('Aim')) {
        up('Aim')
        pad.querySelector('[data-pad="Aim"]').classList.remove('tc-on')
      }
      down(key, e.pointerId)
    }
  })
  listen(surface, 'pointermove', (e) => {
    const rec = pointers.get(e.pointerId)
    if (!rec || !active()) return
    if (rec.key === 'Stick') return stick(rec, e)
    if (!rec.key || rec.key === 'Fire' || rec.key === 'Aim') {
      // The same fraction of the screen produces the same angle on a phone or tablet.
      const gain = 1800 / Math.max(innerWidth, innerHeight)
      raid.rotate((e.clientX - rec.x) * gain, (e.clientY - rec.y) * gain)
      rec.x = e.clientX
      rec.y = e.clientY
    }
  })
  function end(e) {
    const rec = pointers.get(e.pointerId)
    if (!rec) return
    pointers.delete(e.pointerId)
    up(e.pointerId)
    if (rec.key === 'Stick') {
      raid.stick = null
      rec.button.firstElementChild.style.transform = ''
      rec.button.classList.remove('tc-run')
    } else if (rec.button && !held.has(rec.key)) rec.button.classList.remove('tc-on')
  }
  listen(surface, 'pointerup', end)
  listen(surface, 'pointercancel', cancel)
  listen(surface, 'lostpointercapture', end)
  sync()
  return { down, sync, frame }
}
