import { interruptLoot, watchGraphics } from './raidRecovery.js'
import { graphicsRetry } from '../device.js'
import { MINIMAL_QUALITY, recoveryQuality } from '../graphics.js'
import { record, observeMatch } from './behavior.js'
import { changeScreen } from './navigation.js'
import { server, toyProtocols, syncResult } from './toy.js'
import { connectGuest } from '../adapters/guestRoom.js'
import { connectRoom } from '../adapters/roomClient.js'
import { loadProfile } from '../application/profile.js'
import { loadAssets, engine } from '../render.js'
import { createWorld } from '../world.js'
import { Raid } from '../raid.js'
import { HUD, el, clock } from '../hud.js'
import { bindMap } from '../mapControls.js'
import { drawMenu } from '../menu.js'
import { layerOf, minMapZoom } from '../atlas.js'
import { createPanels } from './panels.js'
import { createStage } from '../stage.js'
import { createField } from './field.js'
import { createSquadHUD } from './squad.js'
import { createArenaVisuals } from './arenaVisuals.js'
import { bindOnlineInput } from './input.js'
import { paintDial } from '../tumbler.js'
import { dialPhase } from '../simulation/calibration.js'
import { TICK_HZ } from '../simulation/timing.js'

import { request } from './api.js'
import { bindSettings } from './controlSettings.js'
import { mobile, playHints } from './controls.js'
import { preferences, cameraPreferences } from './preferences.js'

// A seat belongs to the server account selected during boot.
export async function startOnline({ canvas, sound, info, seat, guest = null }) {
  const { matchId } = seat
  const observe = observeMatch()
  record('loading', '', {mode:seat.arena ? 'duel' : 'raid', game:matchId})
  let currentTicket = seat.ticket,
    currentToken = seat.wsToken,
    currentUrl = seat.wsUrl || (server || location.origin).replace(/^http/, 'ws') + '/play/' + matchId
  const context = {
    seat: seat.seat,
    practice: seat.practice,
    arena: !!seat.arena,
    count: seat.count,
    persistent: true,
    code: seat.code,
    playerName: seat.user?.name,
  }
  const loading = el('loading')
  el('hud').hidden = true
  const { profile } = loadProfile()
  profile.settings = preferences()
  await Promise.all([
    sound.preload(),
    loadAssets((f) => {
      loading.querySelector('i').style.width = f * 92 + '%'
      loading.querySelector('small').textContent =
        (seat.arena ? '正在装载竞技场　' : '正在装载水电站　') + Math.floor(f * 92) + '%'
    }),
  ])
  await new Promise((resolve) => setTimeout(resolve, 20))
  const render = engine(canvas, graphicsRetry ? recoveryQuality(profile.settings.quality) : profile.settings.quality)
  async function step(label) {
    if (!mobile()) return
    loading.querySelector('small').textContent = label
    await new Promise(resolve => setTimeout(resolve, 40))
  }
  await step('正在构建地形与建筑')
  const world = createWorld(render.scene)
  await step('正在准备装备与角色')
  const raid = new Raid(render, world, profile, sound, (type, msg) => {
    if (type === 'info') info(msg)
  })
  raid.practice = !!seat.practice
  const hud = new HUD(raid)
  const squad = createSquadHUD(raid, el('hud'))
  const arenaVisuals = createArenaVisuals(render.scene)
  const state = { raid, hud, page: '', returnTo: 'play' }
  const controls = bindMap(state, mapAction, info)
  let inventoryStage
  const dismissSettings=bindSettings(el('online-panel'),{info,sound,changed(prefs){
    render.setQuality(prefs.quality)
    const p=raid.p
    profile.settings=cameraPreferences(p.slot===3?p.gear.secondary:p.gear.weapon)
  }})
  const panels = createPanels(el('online-panel'), {
    show,
    send,
    play,
    reconnect: () => join(true),
    abandon: () => send('abandon'),
    again: () => {
      if (!client?.again()) location.reload()
    },
    lobby: async (destination) => {
      if (guest) {
        await guest.flush?.().catch(() => {})
      } else if (state.page === 'waiting' && !snapshot?.tick) {
        try {
          await request('leave', { matchId: seat.matchId })
        } catch (error) {
          if (snapshot?.tick || !error.status) return info(error.message)
        }
      }
      leave()
      changeScreen('lobby', destination === 'stash' || destination === 'kit' ? '#' + destination : seat.arena ? '#duel' : '')
    },
  })
  let field = (state.field = createField(raid, send, info))
  const input = bindOnlineInput({
    dismiss: panels.dismiss,
    canvas,
    state,
    controls,
    play,
    show,
    search,
    mapAction,
    calibrate,
    info,
  })
  let client = null,
    snapshot = null,
    generation = 0,
    requested = null,
    latest = 0,
    redraw = true
  let retry = 0,
    timeout,
    ready = false,
    stamp = 0,
    lastMap = 0,
    lastDraw = 0
  let dial = null,
    press = 0
  function send(type, fields) {
    return client?.send(type, fields) ?? false
  }
  function mapAction(value) {
    const [name, key] = value.split('-')
    if (name === 'back') return play()
    controls.action(name, Number(key))
    drawMenu(state)
  }
  function show(page, message = '') {
    if (seat.arena && page === 'bag') return
    const previous = state.page
    const looting = page === 'bag' || page === 'decode'
    if (previous === 'play' && page !== 'play') field.stop(looting)
    if ((previous === 'bag' || previous === 'decode') && !looting) field.stop()
    if (previous === 'bag' && page !== 'bag' && !snapshot?.finished && (snapshot?.search || panels.opening())) send('close')
    if (previous === 'decode' && page !== 'decode') {
      if (snapshot?.self?.calibration) send('close')
      el('ops').hidden = true
      dial = null
      press = 0
    }
    if (requested && page !== 'bag') {
      send('close')
      requested = null
    }
    if (previous === 'settings' && page !== previous) dismissSettings()
    state.page = page
    if(previous !== page) input.sync()
    if (page === 'bag') {
      inventoryStage ??= createStage(render, state, { root: el('online-panel') })
      inventoryStage.pageChanged()
    }
    el('panel').hidden = true
    el('hud').hidden = page !== 'play'
    if (page !== 'play') {
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      el('damage').style.opacity = el('threat').style.opacity = 0
    }
    if (page === 'map' || page === 'play' || page === 'decode') {
      panels.hide()
      if (page === 'decode') drawMenu(state)
      else if (page === 'map') {
        raid.spot = null
        raid.layer = layerOf(raid.p.y, raid.p.x, raid.p.z)
        raid.zoom = minMapZoom(raid.layer)
        raid.centerX = raid.centerZ = 0
        drawMenu(state)
      } else hud.paint()
    } else panels.show(page, snapshot, { ...context, message })
    redraw = true
  }
  function play() {
    if (!snapshot?.tick || snapshot.finished || !client || graphicsLost()) return
    sound.start(profile.settings.volume)
    show('play')
    input.lock()
  }
  function search(auto) {
    if (seat.arena) return
    if (state.page === 'bag' && snapshot?.search) return auto ? panels.takeAll() : play()
    if (raid.panel && raid.power < 0) {
      if (send('relay')) info('正在接通升降台电源')
      return
    }
    if (requested || raid.p.heal) return
    const box = raid.near
    if (!box) return info('靠近容器后搜索')
    const seq = send('open', { box: box.id })
    if (seq) requested = { seq, auto, box }
  }
  function calibrate() {
    const d = snapshot?.self?.calibration
    if (!d || press) return
    press = send('calibrate', { box: d.id, index: d.locks })
  }
  function resolveSearch(s) {
    if (dial) {
      if (press && s.ack >= press) {
        const code = s.receipts.find((r) => r.seq === press)?.code
        if (code === 'ok') sound.effect('calibrate')
        if (code === 'miss') info('错过中线　·　等待下一轮')
        press = 0
      }
      if (s.self.calibration) return
      const { auto, box } = dial
      if (s.search?.id === box.id) {
        sound.effect('open')
        raid.clearBoxTarget(box)
        show('bag')
        if (auto) panels.takeAll()
      } else show('pause')
      return
    }
    if (!requested || s.ack < requested.seq) return
    const { seq, auto, box } = requested
    requested = null
    if (s.self.calibration?.id === box.id) {
      dial = { box, auto }
      show('decode')
    } else if (s.search?.id === box.id) {
      sound.effect('open')
      raid.clearBoxTarget(box)
      show('bag')
      if (auto) panels.takeAll()
    } else {
      const failure = s.receipts.find((r) => r.seq === seq)?.code
      const locked = box.name === '机密箱' ? '需要机房门卡' : '容器未解锁'
      info(
        failure === 'locked'
          ? locked
          : failure === 'out-of-range'
            ? '距离过远或已被遮挡'
            : '暂时无法搜索该容器',
      )
    }
  }
  function receive(s, reset) {
    if (snapshot && snapshot.room !== s.room) {
      requested = null
      ready = false
      field.clear()
      raid.reset()
      field = state.field = createField(raid, send, info)
    }
    if (s.self?.foundTicket && !snapshot?.self?.foundTicket) info('发现抽奖券　·　成功撤离后入账')
    if (s.arena) context.ranked = s.arena.ranked
    const interrupted = !reset && interruptLoot(snapshot?.self, s.self, state.page, requested)
    snapshot = s
    observe(s)
    context.seat = s.actor
    if (s.finished) {
      ready = false
      if (state.page !== 'result') {
        field.clear()
        show('result')
        if (guest) void guest.flush?.()
        else if (!s.result.practice || s.result.arena) void syncResult(!!s.result.arena)
        sound.location(null, false)
        sound.effect(s.result.win ? 'win' : 'lose')
      }
      return
    }
    if (s.self.saving) {
      ready = false
      show('waiting', '正在写入行动档案，请稍候…')
      return
    }
    raid.seatNumber = String(s.actor.split('-').at(-1)).padStart(2, '0').replace(/\D/g, '') || '01'
    if (reset) document.querySelector('.callsign b').textContent = raid.seatNumber
    const focus = (p) => p.slot === 3 ? p.gear.secondary : p.gear.weapon
    if (reset || focus(raid.p) !== focus(s.self))
      profile.settings = cameraPreferences(focus(s.self))
    field.accept(s, reset)
    squad.accept(s, reset)
    if (!s.tick) {
      show('waiting')
      return
    }
    if (!ready) {
      ready = true
      stamp = performance.now()
      show(document.hidden || graphicsLost() ? 'pause' : 'play')
      sound.effect('start')
      if (s.arena) {
        info(`1v1 竞技场　·　${s.arena.zoneName}　·　抢 ${s.arena.roundsToWin} 胜`)
      } else {
        const grouped = s.squad?.length > 1
        const label = raid.practice ? '自定义训练　·　物资不带出' : grouped ? '小队行动　·　蓝色编号为队友' : '撤离行动'
        const prompt = mobile() || raid.practice || grouped ? '' : '点击画面控制视角　'
        info(s.self.relief ? '已借用 Glock 17 和两匣备弹，本局结束自动归还，副武器栏暂时锁定' : label + '　' + prompt + playHints())
      }
    }
    if (interrupted && !graphicsLost() && !document.hidden) {
      // show() clears the pending take-all queue and closes the server search.
      show('play')
      info(mobile() ? '受到攻击，已退出搜刮' : '受到攻击，已退出搜刮　点击画面锁定鼠标')
      return
    }
    resolveSearch(s)
    panels.update(s, context)
  }
  function disconnected(code, seq) {
    if (seq !== generation) return
    client = null
    if (state.page === 'result') {
      const button = el('online-panel').querySelector('[data-room-action=again]')
      if (button) {
        button.textContent = '连接已断开　重新接入'
        button.disabled = false
      }
      return
    }
    record('disconnected', code === 1008 ? 'denied' : 'network')
    ready = false
    if (code === 1001 && snapshot && !snapshot.tick) {
      changeScreen('cancelled')
      return
    }
    const replaced = code === 4001
    const forbidden = code === 1008 || code === 4002
    const resume = !guest && !replaced && !forbidden && retry < 10
    context.canReconnect = !replaced && !forbidden && !resume
    show(
      'disconnected',
      replaced
        ? '此席位已在其他页面接入。'
        : forbidden
          ? '席位已失效，请返回大厅。'
          : resume
            ? '连接中断，正在重新接入房间…'
            : '未接入行动，请返回大厅确认房间状态。',
    )
    if (resume) timeout = setTimeout(() => join(true), [300, 650, 1100, 1800][retry++] ?? 4000)
  }
  async function join(reconnecting) {
    if (state.page === 'result') return
    const seq = ++generation
    clearTimeout(timeout)
    client?.close()
    client = null
    ready = false
    requested = null
    if (!sound.ctx || navigator.userActivation?.isActive) sound.start(profile.settings.volume)
    show('waiting', reconnecting ? '重新接入中，正在恢复服务器状态…' : '正在接入行动房间…')
    if (reconnecting && !guest && retry >= 2) {
      try {
        const refreshed = await request('seat', { matchId })
        if (generation !== seq) return
        currentTicket = refreshed.ticket
        currentToken = refreshed.wsToken
        currentUrl = refreshed.wsUrl || (server || location.origin).replace(/^http/, 'ws') + '/play/' + matchId
      } catch (error) {
        if (generation !== seq) return
        if ([403, 404, 409].includes(error.status)) {
          if (!snapshot?.tick) {
            changeScreen('cancelled')
            return
          }
          disconnected(4002, seq)
          return
        }
      }
    }
    let closed = false,
      first = true
    function onState(s) {
      if (generation !== seq || !client) return
      latest = performance.now()
      // A baseline repair on the same connection must not clear held keys.
      receive(s, first || (snapshot && snapshot.room !== s.room))
      first = false
    }
    try {
      const next = guest
        ? connectGuest(guest, seat, world.solids, onState)
        : await connectRoom(currentUrl, currentTicket, {
            protocols: currentToken ? ['spillway', 'seat.' + currentToken] : toyProtocols(),
            onState,
            onVotes: ({ ready, count }) => {
              if (generation !== seq) return
              const b = el('online-panel').querySelector('[data-room-action=again]')
              if (b) {
                b.textContent = '等候 ' + (count - ready) + ' 名干员'
                b.disabled = true
              }
            },
            onClose: (code) => {
              if (closed) return
              closed = true
              disconnected(code, seq)
            },
            onReject: () => {
              if (seq === generation) info('正在重新同步房间状态')
            },
          })
      if (generation !== seq || closed) {
        next.close()
        return
      }
      client = next
      if (reconnecting || seat.resuming) record('reconnected')
      retry = 0
      context.count = next.hello.count
      context.persistent = next.hello.persistent
      context.again = next.hello.again
      onState(next.read())
    } catch (e) {
      if (!closed && seq === generation) {
        closed = true
        disconnected(1006, seq)
      }
    }
  }
  function leave() {
    generation++
    clearTimeout(timeout)
    client?.close()
    client = null
    arenaVisuals.dispose()
    field.clear()
  }
  window.addEventListener('pagehide', leave)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  window.addEventListener('resize', () => {
    redraw = true
  })
  document.addEventListener('visibilitychange', () => {
    stamp = performance.now()
  })
  const graphicsLost = watchGraphics(canvas, {
    suspend() {
      if (['play', 'bag', 'decode'].includes(state.page)) show('pause')
      else field.stop()
      record('graphicsLost')
    },
    restore() {
      const quality = recoveryQuality(preferences().quality)
      render.setQuality(quality)
      redraw = true
      stamp = performance.now()
      record('graphicsRestored')
      info(quality === MINIMAL_QUALITY ? '画面已恢复，继续使用极简画质' : '画面已恢复，本局暂用低画质')
    },
  })
  function frame(now) {
    if (!guest && ready && client && !snapshot.finished && now - latest > 4800) {
      join(true)
    }
    const live = ready && snapshot && !snapshot.finished
    const interactive = state.page === 'play'
    const inspecting = state.page === 'bag'
    if (state.page === 'decode' && snapshot?.self?.calibration) {
      const d = snapshot.self.calibration
      const tick = snapshot.tick + Math.min(8, (Math.max(0, now - latest) * TICK_HZ) / 1000)
      paintDial(el('ops'), d, (j) => dialPhase(d, j, tick))
    }
    if (!graphicsLost() && !document.hidden && (redraw || (live && (interactive || now - lastDraw > (inspecting ? 30 : 83))))) {
      const dt = Math.max(0.00001, Math.min(0.12, (now - stamp) * 0.001))
      stamp = now
      if (live && interactive) render.trackFrame((now - lastDraw) / 1000)
      const peers = field.frame(dt, now, live)
      arenaVisuals.update(raid.arena, raid.p, raid.time)
      if (interactive) {
        hud.paint()
        input.frame()
        squad.frame(now, peers, client)
      }
      if (state.page === 'map' && now - lastMap > 130) {
        hud.drawMap(true)
        el('mapClock').textContent = clock(Math.ceil(raid.p.clock))
        lastMap = now
      }
      // Continue to process the live room, but only render one scene per frame.
      if (inspecting) inventoryStage.draw(dt)
      else render.draw()
      lastDraw = now
      redraw = false
    }
    requestAnimationFrame(frame)
  }
  loading.querySelector('small').textContent = seat.arena ? '正在准备竞技场' : '正在准备行动场景'
  await render.warmLandscape()
  await step('正在绘制战场')
  raid.camera(0.05)
  render.draw()
  await step('正在进入行动')
  record('loaded')
  await join(false)
  loading.hidden = true
  window.ready = true
  stamp = performance.now()
  requestAnimationFrame(frame)
}
