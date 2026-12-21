import { loadAssets } from '../render.js'
import { createTrialHall } from '../trialHall.js'
import { Raid } from '../raid.js'
import { HUD, el } from '../hud.js'
import { cameraPreferences } from './preferences.js'
import { combatInput } from './combatInput.js'
import { mobile, resolveCode } from './controls.js'
import { editorGear, editorLook } from './editor.js'

// This is a read-only preview in the existing lobby. The world is loaded lazily
// and reused. It never joins a room or receives inventory or settlement handlers.
export function workshopTrial({ model, root, render, canvas, info, sound, syncStatus }) {
  const hud = el('hud')
  let session, raid, ui, pending
  const notify = (type, msg) => {
    if (type === 'info') info(msg)
  }
  const active = () => !!session
  const loading = (message) => {
    if (session) session.bar.firstElementChild.textContent = message
  }
  async function prepare(profile) {
    await loadAssets((f) => loading('载入靶场　' + Math.round(f * 90) + '%'), false, { interiorOnly: true })
    if (!session) return
    loading('准备场景…')
    raid = new Raid(render, createTrialHall(render), profile, sound, notify)
    ui = new HUD(raid)
    await render.warmLandscape()
  }
  function close() {
    if (!session) return
    session.events.abort()
    session.bar.remove()
    session = null
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    if (raid?.range) {
      raid.running = false
      raid.release()
      raid.range.dispose()
      raid.range = null
      sound.reset?.()
    }
    hud.hidden = true
    hud.classList.remove('trial')
    root.hidden = false
  }
  function bindControls(listen) {
    let locked = false,
      fallback = !canvas.requestPointerLock
    const free = () => {
      fallback = true
      loading('拖动视角')
    }
    listen(document, 'pointerlockchange', () => {
      if (document.pointerLockElement === canvas) {
        locked = true
        loading('')
      } else if (locked) close()
    })
    listen(document, 'pointerlockerror', free)
    session.input = combatInput({
      raid,
      canvas,
      active,
      trial: true,
      signal: session.events.signal,
      command: (k) => (k === 'KeyP' ? close() : raid.command(k)),
      canLook: (e) => locked || (fallback && (!e || (e.target === canvas && e.buttons))),
      lock: () => {
        try {
          canvas.requestPointerLock()?.catch(free)
        } catch {
          free()
        }
      },
    })
  }
  async function open() {
    if (session || model.view !== 'workshop') return
    const profile = structuredClone(model.data.profile)
    // The trial runs on a disposable clone. Previewing a locked skin never grants it.
    Object.assign(profile, structuredClone(model.editor.panel === 'paint' ? model.editor.look : editorLook(model)))
    const gear = editorGear(model, model.report)
    profile.settings = cameraPreferences(gear.weapon)
    const bar = document.createElement('div')
    bar.className = 'ws-range loading'
    bar.innerHTML = '<span role="status">正在载入靶场…</span><button type="button">Esc　返回改枪台</button>'
    bar.firstElementChild.insertAdjacentHTML('afterend',
      '<b class="ws-range-queue" hidden>匹配中　<strong data-queue-time></strong></b>')
    syncStatus()
    if (mobile()) bar.lastElementChild.textContent = '返回改枪台'
    document.body.append(bar)
    const current = (session = { bar, events: new AbortController() })
    const listen = (target, type, fn) =>
      target.addEventListener(type, fn, {
        signal: current.events.signal,
        capture: true,
      })
    listen(bar.lastElementChild, 'click', close)
    listen(window, 'keydown', (e) => {
      if (e.metaKey || e.altKey || e.isComposing) return
      e.stopImmediatePropagation()
      if (e.code === 'Escape') return close()
      if (e.code === 'Space' || e.code === 'Tab') e.preventDefault()
      if (!current.ready || e.repeat) return
      const k = resolveCode(e.code)
      if (k) {
        e.preventDefault()
        current.input.down(k, e.code)
      }
    })
    root.hidden = true
    try {
      if (!raid || pending) {
        pending ??= prepare(profile).finally(() => {
          pending = null
        })
        await pending
      }
      if (session !== current) return
      raid.profile = profile
      raid.reset(true, gear)
      raid.running = true
      hud.classList.add('trial')
      hud.hidden = false
      current.ready = true
      bar.classList.remove('loading')
      loading(mobile() ? '' : canvas.requestPointerLock ? '点击场景锁定鼠标' : '拖动视角')
      bindControls(listen)
    } catch (err) {
      if (session === current) fail(err)
    }
  }
  function fail(err) {
    console.error(err)
    close()
    info('靶场载入失败，已保留改装预览')
  }
  function draw(dt) {
    if (!session?.ready) return
    try {
      render.trackFrame(dt)
      raid.frame(dt)
      ui.paint()
      session.input.frame()
      render.draw()
    } catch (err) {
      fail(err)
    }
  }
  return { active, draw, open, close }
}
