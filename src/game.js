import { bindAttachmentIndex, indexOpen } from './fitting/attachmentIndex.js'
import {bindAttributes,isAttributesOpen} from './fitting/attributes.js'
import { PROFILE_KEY } from './application/profile.js'
import { beginRun, saveRun, finishRun } from './application/expedition.js'
import { localProfile } from './adapters/localProfile.js'
import { createGallery } from './galleryStage.js'
import { galleryKey } from './armoryUI.js'
import { previewFromHash } from './armory.js'
import { withProfileSession } from './profileSession.js'
import { loadoutKeys } from './loadouts.js'
import { visit, desks, stampName } from './outpost.js'
import { createDiorama } from './diorama.js'
import { sites } from './valley.js'
import { accessibleDesk, approachBox, layerOf } from './atlas.js'
import { setVia, removeStop } from './paths.js'
import { bindMap } from './mapControls.js'
import { createStage } from './stage.js'
import { localFitting } from './fitting/local.js'
import { createLocker } from './locker.js'
import { engine, loadAssets } from './render.js'
import { createWorld } from './world.js'
import { base } from './rules.js'
import { Raid } from './raid.js'
import { HUD, el, clock } from './hud.js'
import { Mixer } from './audio.js'
import { icon } from './icons.js'
import { drawMenu } from './menu.js'

const key = PROFILE_KEY,
  store = localProfile(() => localStorage),
  canvas = el('world'),
  sound = new Mixer()
let profile
let toastTimer
function info(message) {
  const toast = el('toast')
  toast.hidden = false
  toast.textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.hidden = true), 2250)
}
function save() {
  const status = store.save(profile)
  if (status === 'conflict') {
    const loading = el('loading')
    loading.querySelector('small').textContent =
      '本地存档已变化。为保护原有进度，已暂停写入，请关闭其他页面后刷新。'
    loading.hidden = false
  } else if (status === 'offline') info('本地存储不可用，本次进度仅在页面内保留')
  return status
}
async function init() {
  let interrupted
  try {
    ;({ profile, interrupted } = store.open())
  } catch {
    el('loading').querySelector('small').textContent =
      '当前存档无法读取或由更新版本写入。原存档已保留，请检查版本或备份。'
    return
  }
  await Promise.all([
    sound.preload(),
    loadAssets((f) => {
      el('loading').querySelector('i').style.width = f * 90 + '%'
      el('loading').querySelector('small').textContent =
        f === 1 ? '正在生成光影' : '正在装载水电站　' + Math.floor(f * 90) + '%'
    }),
  ])
  await new Promise((resolve) => setTimeout(resolve, 25))
  const render = engine(canvas),
    world = createWorld(render.scene)
  render.resize(profile.settings.quality / 100)
  const raid = new Raid(render, world, profile, sound, (type, payload) => {
    if (type === 'info') info(payload)
    else if (type === 'finish') finish(payload)
    else if (type === 'checkpoint' && profile.pending && !raid.trial) {
      if (saveRun(profile, raid.p)) save()
    } else if (type === 'decode') {
      state.opened = payload
      go('decode')
    } else if (type === 'loot') {
      state.opened = payload
      go('bag')
    }
  })
  const hud = new HUD(raid)
  bindAttributes(el('ops'))
  bindAttachmentIndex(el('ops'))
  const state = { page: 'ready', raid, hud, opened: null, result: null, returnTo: 'ready' }
  const mapControls = bindMap(state, act, info)
  const stage = createStage(render, state)
  let diorama, galleryStage
  const locker = createLocker(state, go, info, save, sound)
  state.fitting = localFitting(el('ops'), state, { go, save, info, sound, locker })
  let stamp = performance.now(),
    lastMap = 0,
    needsRender = true,
    fallback = false,
    lastHud = 0
  function lock() {
    if (document.pointerLockElement === canvas) return
    try {
      canvas.requestPointerLock()?.catch(() => {
        if (state.page === 'play') {
          fallback = true
          info('点击场景锁定鼠标，按 Esc 暂停')
        }
      })
    } catch {
      fallback = true
    }
  }
  function restartWithPlan(trial = false,preview = null) {
    const { selectedExit, via, queue, quiet, filter, waypoint } = raid
    const keep = state.page !== 'result'
    raid.reset(trial,preview)
    if (keep) Object.assign(raid, { selectedExit, via, queue, quiet, filter, waypoint })
  }
  function go(page) {
    if (raid.trial && page === 'pause') {
      restartWithPlan()
      if(state.trialReturn){
        const saved=state.trialReturn
        state.trialReturn=null
        state.bench=saved.bench
        state.fittingEdit=saved.fittingEdit
        state.returnTo=saved.returnTo
        page='bench'
      }else page = 'ready'
    }
    raid.planning = page === 'map' && state.returnTo === 'ready'
    if (page === 'map') {
      raid.spot = null
      if (state.returnTo === 'ready') {
        raid.p.bag = [...profile.prepared]
        raid.p.secured = [...profile.secured]
      }
      raid.layer = layerOf(raid.p.y, raid.p.x, raid.p.z)
      raid.zoom = raid.layer === 4 ? 3.9 : 1
      raid.centerX = raid.centerZ = 0
    }
    if (page !== 'stash') {
      state.batchSale = null
      state.grouped = false
      state.showMail = false
      state.filterType = ''
      state.stockQuery = ''
    }
    if (state.page === 'bench' && page === 'loadout' && state.bench.draft)
      state.lo = { draft: state.bench.draft }
    if (state.page === 'operator') state.fromLibrary = false
    if (state.page === 'armory' && page === 'loadout' && state.gallery?.draft)
      state.lo = { draft: state.gallery.draft }
    if (state.fitting.active() && (page !== 'loadout' || state.supplyWorkshop)) state.fitting.hide()
    if (page !== 'bench') state.fittingEdit = null
    if (!['loadout', 'bench', 'armory'].includes(page)) state.supplyWorkshop = false
    state.page = page
    if (['ready', 'result'].includes(page)) sound.location(null, false)
    stage.pageChanged()
    locker.cancel()
    state.pick = state.modal = null
    el('hud').classList.toggle('trial', raid.trial)
    if (!raid.trial) el('hud').classList.remove('clean')
    raid.release()
    if (page !== 'play') {
      el('damage').style.opacity = 0
      el('threat').style.opacity = 0
    }
    raid.running = ['play', 'bag', 'map', 'decode'].includes(page) && state.returnTo !== 'ready'
    if (page === 'play') {
      state.returnTo = 'play'
      raid.running = true
      fallback = false
      lock()
    } else if (document.pointerLockElement) document.exitPointerLock()
    if (page === 'ready' || page === 'result' || page === 'stash') {
      raid.running = false
      state.returnTo = 'ready'
    }
    if (page === 'ready') {
      raid.camera(0.05)
    }
    if (page !== 'bag' && page !== 'decode') state.opened = null
    el('toast').hidden = true
    needsRender = true
    drawMenu(state)
  }
  function back() {
    if (state.page === 'loadout' && state.supplyWorkshop) {
      state.supplyWorkshop = false
      state.lo = null
      return go('loadout')
    }
    if (state.page === 'bench') return locker.action(state.bench.modal ? 'ktClose' : 'ktLeave')
    if (state.page === 'operator' && state.fromLibrary) return go('armory')
    if (state.page === 'armory') return go(state.gallery?.origin || 'ready')
    if (state.page === 'confirm') go('pause')
    else if (state.page === 'result') {
      raid.reset()
      go('ready')
    } else go(state.returnTo)
  }
  function preview() {
    launch(true)
    raid.command('KeyI')
  }
  function launch(trial = false,preview = null) {
    sound.start(profile.settings.volume)
    restartWithPlan(trial,preview)
    if (!trial) {
      beginRun(profile, raid.p)
      save()
    }
    go('play')
    if (trial) {
      hud.paint()
      return
    }
    sound.effect('start')
    info('I 检视　·　F 搜索　·　Tab 背包　·　M 地图　·　Esc 暂停')
  }
  function finish(win) {
    if (state.page === 'result') return
    const report = finishRun(profile, raid.p, win)
    if (!report) return
    state.result = report
    save()
    go('result')
    sound.effect(win ? 'win' : 'lose')
  }
  function act(value) {
    const [action, raw] = value.split('-'),
      i = Number(raw)
    if (state.page === 'result' && ['goGoal', 'base', 'loadout', 'exchange'].includes(action)) raid.reset()
    if (action === 'cert') {
      const box = raid.crates[desks[i]]
      if (!box) return
      if (raid.p.inspections?.includes(i)) return info('本局已登记，成功撤离签发')
      const pin = approachBox(raid, box)
      if (!pin) return info('登记点暂不可达')
      // Inspection is possible even when an empty crate has already been observed.
      delete pin.boxId
      pin.name = sites[i][2] + ' · 验收登记'
      pin.desk = i
      raid.waypoint = null
      setVia(raid, [pin])
      if (state.page !== 'map') go('map')
      else {
        raid.layer = 0
        raid.zoom = 1
        raid.centerX = raid.centerZ = 0
        drawMenu(state)
      }
      info('已标记 ' + sites[i][2] + '　·　到达后按 V 登记，成功撤离签发')
      return
    }
    if(action==='tryDraft'&&state.page==='bench'&&!state.bench.modal){
      const gear=state.bench.original?profile.gear:state.bench.gear
      if(!gear.weapon)return info('请先选择主装备')
      state.trialReturn={bench:state.bench,fittingEdit:state.fittingEdit,returnTo:state.returnTo}
      return launch(true,gear)
    }
    if (stage.action(action, raw) || locker.action(action, raw)) return
    if (action === 'operator' && state.page === 'ready') return go('operator')
    if (action === 'trial' && state.page === 'ready') return launch(true)
    if (action === 'play' || action === 'again') return launch()
    if (action === 'back') return back()
    if (action === 'stash') {
      if (state.page === 'result') raid.reset()
      return go('stash')
    }
    if (action === 'settings' || action === 'map' || action === 'pause') return go(action)
    if (action === 'bag') return go(state.page === 'ready' ? 'stash' : 'bag')
    if (action === 'heal' || action === 'blade') {
      if (state.page === 'ready') launch()
      raid.command(action === 'heal' ? 'KeyH' : 'Digit2')
      return
    }
    if (action === 'abort') return go('confirm')
    if (action === 'abortNow') return finish(false)
    if (action === 'fullscreen') {
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      change.then(() => drawMenu(state)).catch(() => info('当前浏览器无法切换全屏'))
      return
    }
    if (action === 'defaults') {
      profile.settings = base().settings
      applySettings()
    }
    if (state.page === 'map') mapControls.action(action, i)
    drawMenu(state)
  }
  function applySettings() {
    save()
    sound.volume(profile.settings.volume)
    render.resize(profile.settings.quality / 100)
    raid.camera(0.016)
    needsRender = true
  }
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.setting
    if (!k) return
    profile.settings[k] = Number(e.target.value)
    e.target.nextElementSibling.textContent = e.target.value
    sound.volume(profile.settings.volume)
    save()
  })
  document.addEventListener('change', (e) => {
    if (e.target.dataset.setting) applySettings()
  })
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-action]')
    if (button) {
      if (!sound.ctx) sound.start(profile.settings.volume)
      sound.effect('menu')
      act(button.dataset.action)
      return
    }
    if (e.target === canvas && state.page === 'ready') launch()
    if (e.target === canvas && fallback) lock()
  })
  document.addEventListener('keydown', (e) => {
    if (indexOpen() || isAttributesOpen()||state.fitting.active()) return
    if (state.page === 'bench' && state.bench.modal) {
      if (e.code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) back()
      }
      if (e.code === 'Enter' && e.target.id === 'kitInput' && !e.isComposing) act('ktImport')
      return
    }
    if (state.page === 'map' && mapControls.keys(e)) return
    if (state.page === 'armory' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const cmd = galleryKey(state, e.code)
      if (cmd) {
        e.preventDefault()
        if (!e.repeat) act(cmd)
        return
      }
    }
    if (loadoutKeys(state, e)) return
    if (e.target.closest?.('input,textarea,select')) {
      if (e.code === 'Escape' || e.code === 'Enter') e.target.blur()
      return
    }
    if (e.metaKey || e.altKey) return
    const k = e.code,
      q = state.page
    if (k === 'Tab' || k === 'Space' || k === 'ControlLeft') e.preventDefault()
    if (!sound.ctx && ['KeyB', 'KeyM', 'KeyP', 'Tab'].includes(k)) sound.start(profile.settings.volume)
    if (e.repeat || locker.keys(k)) return
    if (k === 'Escape') {
      if (q === 'play') go('pause')
      else if (q !== 'ready') back()
      return
    }
    if (q === 'operator') {
      if (k === 'KeyJ') back()
      if (k === 'KeyR') stage.action('gesture')
      if (k === 'KeyV') stage.action('chrome')
      if (k === 'Space') stage.action('spin')
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(k))
        stage.action('focus', ['body', 'half', 'head', 'hold', 'pack'][+k.slice(5) - 1])
      return
    }
    if (q === 'ready') {
      if (k === 'KeyJ') go('operator')
      if (k === 'Enter' || k === 'Space') launch()
      if (k === 'KeyI') preview()
      if (k === 'KeyT') launch(true)
      if (k === 'KeyB') go('stash')
      if (k === 'KeyP') go('settings')
      if (k === 'KeyM') go('map')
      if (k === 'Tab') go('stash')
      return
    }
    if (q !== 'play') {
      if (
        (q === 'map' && k === 'KeyM') ||
        (q === 'bag' && (k === 'Tab' || k === 'KeyF')) ||
        (q === 'stash' && (k === 'KeyB' || k === 'Tab')) ||
        (q === 'settings' && k === 'KeyP')
      )
        back()
      if (q === 'bag' && k === 'KeyG' && state.opened) act('takeAll')
      if (q === 'pause' && k === 'Enter') go('play')
      return
    }
    if (raid.trial) {
      if (k === 'KeyV') return el('hud').classList.toggle('clean')
      if (k === 'KeyP') return go('settings')
      if (k === 'Tab' || k === 'KeyM' || k === 'KeyH' || k === 'KeyF') return
    }
    if (k === 'Tab' || k === 'KeyM' || k === 'KeyP')
      return go(k === 'Tab' ? 'bag' : k === 'KeyM' ? 'map' : 'pause')
    if (k === 'KeyV' && !raid.trial) {
      const i = accessibleDesk(raid)
      if (i >= 0 && visit(profile, raid.p, i, raid.crates[desks[i]])) {
        if (raid.via?.desk === i) removeStop(raid, raid.via)
        sound.effect('pickup')
        info(stampName(i) + '　·　已登记，成功撤离后签发')
      }
      return
    }
    raid.pressed.add(k)
    raid.command(k)
  })
  document.addEventListener('keyup', (e) => raid.pressed.delete(e.code))
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && state.page === 'play') go('pause')
    else if (document.pointerLockElement && state.page !== 'play') document.exitPointerLock()
    else if (document.pointerLockElement) fallback = false
  })
  document.addEventListener('pointerlockerror', () => {
    fallback = state.page === 'play'
  })
  document.addEventListener('mousemove', (e) => {
    if (state.page === 'play' && (document.pointerLockElement || fallback))
      raid.rotate(e.movementX, e.movementY)
  })
  document.addEventListener('mousedown', (e) => {
    if (state.page !== 'play' || (!document.pointerLockElement && !fallback)) return
    if (e.button === 0) {
      raid.firing = true
      raid.queued = true
    }
    if (e.button === 2) raid.aiming = true
  })
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) raid.firing = false
    if (e.button === 2) raid.aiming = false
  })
  document.addEventListener('wheel', (e) => {
    if (state.page === 'play') raid.command(raid.p.slot ? 'Digit1' : 'Digit2')
  })
  document.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('blur', () => {
    if (raid.running) go('pause')
  })
  window.addEventListener('resize', () => (needsRender = true))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && raid.running) go('pause')
    if (sound.ctx) {
      if (document.hidden) sound.ctx.suspend()
      else sound.ctx.resume()
    }
  })
  function frame(now) {
    const dt = Math.max(0.00001, Math.min(0.12, (now - stamp) * 0.001))
    stamp = now
    if (raid.running) {
      raid.frame(dt)
      locker.tick(dt)
      needsRender = true
      if (state.page === 'play' && now - lastHud > 15) {
        hud.paint()
        lastHud = now
      }
      if (state.page === 'bag' && now - lastMap > 125) {
        el('ops').classList.toggle('under-fire', raid.p.pain > 0)
        el('remaining').textContent = raid.p.hp + ' HP'
        el('remaining').style.color = raid.p.pain ? '#ff805c' : 'white'
        el('protection').innerHTML = icon('shield') + ' ' + raid.p.armor + ' / ' + raid.p.maxArmor
        el('bagClock').textContent = clock(raid.p.clock)
        lastMap = now
      }
      if (state.page === 'map' && now - lastMap > 125) {
        hud.drawMap(true)
        el('mapClock').textContent = clock(raid.p.clock)
        lastMap = now
      }
    }
    if (state.page === 'armory') {
      if (!document.hidden) (galleryStage ??= createGallery(render, state)).draw(dt)
      needsRender = false
    } else if (state.page === 'base') {
      if (!document.hidden) (diorama ??= createDiorama(render, state)).draw(dt)
      needsRender = false
    } else if (stage.displayMode()) {
      if (!document.hidden) stage.draw(dt)
      needsRender = false
    } else if (needsRender) {
      render.draw()
      needsRender = false
    }
    requestAnimationFrame(frame)
  }
  el('loading').querySelector('i').style.width = '96%'
  el('loading').querySelector('small').textContent = '正在准备山谷、水面与植被'
  await render.warmLandscape()
  go('ready')
  save()
  const linkedGallery = !interrupted && !profile.showConversion && previewFromHash(profile, location.hash)
  if (profile.showConversion) {
    info('旧装饰已按库存估值返还 ' + profile.retiredCredit.toLocaleString('en-US') + ' 资金。护具已保留。')
    delete profile.showConversion
    save()
  }
  if (interrupted) {
    info('上次行动中断，保险箱已回收 ' + interrupted.recovered.length + ' 件物资')
  }
  // Warm the playable scene once before showing the lobby so deployment does not stall.
  render.draw()
  stage.draw(0.016)
  if (linkedGallery) {
    state.gallery = linkedGallery
    go('armory')
  }
  el('loading').hidden = true
  window.ready = true
  stamp = performance.now()
  requestAnimationFrame(frame)
}
async function boot() {
  if (typeof __SPILLWAY_OFFLINE__ === 'undefined' && location.protocol === 'http:') {
    const params = new URLSearchParams(location.hash.slice(1))
    if (params.has('room')) {
      const { startOnline } = await import('./online/client.js')
      return startOnline({ params, canvas, sound, info })
    }
  }
  return withProfileSession(key, init, () => {
    el('loading').querySelector('small').textContent = '另一标签页正在使用此存档，关闭该页后将自动继续。'
  })
}
boot().catch((error) => {
  console.error(error)
  el('loading').querySelector('small').textContent =
    '加载失败，请使用支持 WebGL 2 的浏览器并刷新。 ' + error.message
})
