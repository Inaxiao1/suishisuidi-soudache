import { connectRoom } from '../adapters/roomClient.js'
import { loadProfile } from '../application/profile.js'
import { loadAssets, engine } from '../render.js'
import { createWorld } from '../world.js'
import { Raid } from '../raid.js'
import { HUD, el, clock } from '../hud.js'
import { bindMap } from '../mapControls.js'
import { drawMenu } from '../menu.js'
import { layerOf } from '../atlas.js'
import { createPanels } from './panels.js'
import { createField } from './field.js'
import { createSquadHUD } from './squad.js'
import { bindOnlineInput } from './input.js'
import { paintDial } from '../tumbler.js'
import { dialPhase } from '../simulation/calibration.js'
import { TICK_HZ } from '../simulation/timing.js'

// Network sessions deliberately bypass withProfileSession and all storage APIs.
// A seat is selected only by the host. URL labels are presentation hints.
export async function startOnline({ params, canvas, sound, info, seat }) {
  const port = Number(params.get('port')),
    ticket = seat?.ticket ?? params.get('ticket')
  if (!seat && (!Number.isInteger(port) || port < 1 || port > 65535 || !ticket))
    throw Error('房间链接不完整，请重新打开本机席位链接')
  const url = seat
    ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play/' + seat.matchId
    : 'ws://127.0.0.1:' + port
  const context = {
    seat: seat?.seat ?? params.get('seat')?.slice(0, 32),
    count: seat?.count ?? (Number(params.get('count')) || 0),
    persistent: !!seat || params.get('saved') === '1',
    code: seat?.code,
  }
  const loading = el('loading')
  el('hud').hidden = true
  const { profile } = loadProfile()
  await Promise.all([
    sound.preload(),
    loadAssets((f) => {
      loading.querySelector('i').style.width = f * 92 + '%'
      loading.querySelector('small').textContent = '联机行动　 /　正在装载水电站　' + Math.floor(f * 92) + '%'
    }),
  ])
  await new Promise((resolve) => setTimeout(resolve, 20))
  const render = engine(canvas)
  const world = createWorld(render.scene)
  const raid = new Raid(
    render,
    world,
    profile,
    sound,
    (type, msg) => {
      if (type === 'info') info(msg)
    },
    { online: true },
  )
  const hud = new HUD(raid)
  const squad = createSquadHUD(raid, el('hud'))
  const state = { raid, hud, page: '', returnTo: 'play' }
  const controls = bindMap(state, mapAction, info)
  const panels = createPanels(el('online-panel'), {
    send,
    play,
    reconnect: () => join(true),
    abandon: () => send('abandon'),
    again: () => {
      if (!client?.again()) location.reload()
    },
    lobby: async () => {
      if (seat && state.page === 'waiting' && !snapshot?.tick) {
        const { request } = await import('./api.js')
        try {
          await request('leave', { matchId: seat.matchId })
        } catch (error) {
          if (snapshot?.tick || !error.status) return info(error.message)
        }
      }
      leave()
      location.replace(seat ? '/?lobby' : location.pathname + '?lobby')
    },
  })
  let field = (state.field = createField(raid, send, info))
  const input = bindOnlineInput({
    canvas,
    state,
    controls,
    play,
    show,
    search,
    mapAction,
    calibrate,
    takeAll: () => panels.takeAll(),
    info,
  })
  let client = null,
    snapshot = null,
    generation = 0,
    requested = null,
    latest = 0,
    opened = false,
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
    if (name === 'cert' || name === 'register') return info('联机房间暂未开放基地登记')
    controls.action(name, Number(key))
    drawMenu(state)
  }
  function show(page, message = '') {
    const previous = state.page
    if (previous === 'play' && page !== 'play') field.stop()
    if (previous === 'bag' && page !== 'bag' && snapshot?.search && !snapshot.finished) send('close')
    if (previous === 'decode' && page !== 'decode') {
      if (snapshot?.self?.calibration) send('close')
      el('ops').hidden = true
      dial = null
      press = 0
    }
    if (requested && page !== 'bag') {
      if (page !== 'play') send('close')
      requested = null
    }
    state.page = page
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
        raid.zoom = raid.layer === 4 ? 3.9 : 1
        raid.centerX = raid.centerZ = 0
        drawMenu(state)
      } else hud.paint()
    } else panels.show(page, snapshot, { ...context, message })
    redraw = true
  }
  function play() {
    if (state.page === 'ready') return join(false)
    if (!snapshot?.tick || snapshot.finished || !client) return
    sound.start(profile.settings.volume)
    show('play')
    input.lock()
  }
  function search(auto) {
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
        if (code === 'ok') sound.play(690, 1000, 0.12, 0.08)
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
    snapshot = s
    context.seat = s.actor
    if (s.finished) {
      ready = false
      if (state.page !== 'result') {
        field.clear()
        show('result')
        sound.location(null, false)
        sound.effect(s.result.win ? 'win' : 'lose')
      }
      return
    }
    if (s.self.saving) {
      ready = false
      show('waiting', '正在写入多人档案，请稍候…')
      return
    }
    raid.seatNumber = String(s.actor.split('-').at(-1)).padStart(2, '0').replace(/\D/g, '') || '01'
    if (reset) document.querySelector('.callsign b').textContent = raid.seatNumber
    field.accept(s, reset)
    squad.accept(s, reset)
    if (!s.tick) {
      show('waiting')
      return
    }
    if (!ready) {
      ready = true
      stamp = performance.now()
      show(document.hidden ? 'pause' : 'play')
      sound.effect('start')
      info(
        s.squad
          ? '小队行动　·　蓝色编号为队友　 F 搜索　 Tab 背包　 M 地图'
          : '联机行动　·　点击画面控制视角　 F 搜索　 Tab 背包　 M 地图',
      )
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
    ready = false
    if (seat && code === 1001 && snapshot && !snapshot.tick) {
      location.replace('/?cancelled')
      return
    }
    const replaced = code === 4001
    const forbidden = code === 1008 || code === 4002
    const resume = opened && !replaced && !forbidden && retry < 4
    show(
      'disconnected',
      replaced
        ? '此席位已在其他页面接入。'
        : forbidden
          ? seat
            ? '席位已失效，请返回大厅。'
            : '房间已更新或票据失效，请打开本次启动生成的链接。'
          : resume
            ? '连接中断，正在重新接入房间…'
            : seat
              ? '未接入行动，请返回大厅确认房间状态。'
              : '未接入房间，请确认本机房间仍在运行。',
    )
    if (resume) timeout = setTimeout(() => join(true), [300, 650, 1100, 1800][retry++])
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
      const next = await connectRoom(url, ticket, {
        onState,
        onVotes: ({ ready, count }) => {
          if (generation !== seq) return
          const b = el('online-panel').querySelector('[data-room-action=again]')
          if (b) {
            b.textContent = '等待其他干员　' + ready + ' / ' + count
            b.disabled = true
          }
        },
        onClose: (code) => {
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
      opened = true
      retry = 0
      context.count = next.hello.count
      context.persistent = next.hello.persistent
      context.again = next.hello.again
      onState(next.read())
    } catch (e) {
      if (!closed && seq === generation) disconnected(1006, seq)
    }
  }
  function leave() {
    generation++
    clearTimeout(timeout)
    client?.close()
    client = null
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
  function frame(now) {
    if (ready && client && !snapshot.finished && now - latest > 4800) {
      join(true)
    }
    const live = ready && snapshot && !snapshot.finished
    const interactive = state.page === 'play'
    if (state.page === 'decode' && snapshot?.self?.calibration) {
      const d = snapshot.self.calibration
      const tick = snapshot.tick + Math.min(8, (Math.max(0, now - latest) * TICK_HZ) / 1000)
      paintDial(el('ops'), d, (j) => dialPhase(d, j, tick))
    }
    if (!document.hidden && (redraw || (live && (interactive || now - lastDraw > 83)))) {
      const dt = Math.max(0.00001, Math.min(0.12, (now - stamp) * 0.001))
      stamp = now
      const peers = field.frame(dt, now, live)
      if (interactive) {
        hud.paint()
        squad.frame(now, peers, client)
      }
      if (state.page === 'map' && now - lastMap > 130) {
        hud.drawMap(true)
        el('mapClock').textContent = clock(raid.p.clock)
        lastMap = now
      }
      render.draw()
      lastDraw = now
      redraw = false
    }
    requestAnimationFrame(frame)
  }
  loading.querySelector('small').textContent = '正在准备联机场景'
  await render.warmLandscape()
  raid.camera(0.05)
  render.draw()
  if (seat) join(false)
  else show('ready')
  loading.hidden = true
  window.ready = true
  stamp = performance.now()
  requestAnimationFrame(frame)
}
