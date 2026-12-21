import { Vector3 } from 'three'
import { clearLine } from '../simulation/geometry.js'
import { EXIT_SECONDS } from '../simulation/timing.js'

const outcomes = {
  saving: '结算中',
  extracted: '已撤离',
  eliminated: '已淘汰',
  timeout: '已超时',
  abandoned: '已放弃',
  disconnected: '已掉线',
  storage: '存档异常',
}
export function squadStatus(mate) {
  if (mate.status !== 'active') return outcomes[mate.status] || '已离场'
  if (!mate.connected) return '连接中断'
  return mate.extract > 0 ? '撤离中' : '行动中'
}

function node(parent, className, markup = '') {
  const el = document.createElement('div')
  el.className = className
  el.innerHTML = markup
  parent.append(el)
  return el
}
function text(el, value) {
  if (el.textContent !== value) el.textContent = value
}

function updateSignal(signal, { rtt, jitter, age, local }) {
  if (local) {
    if (signal.dataset.level !== 'ok') signal.dataset.level = 'ok'
    text(signal.lastChild, '本地 0 ms')
    return
  }
  const stale = age > 650
  const waiting = !Number.isFinite(rtt)
  const label = stale
    ? '同步延迟'
    : waiting
      ? '测量中'
      : rtt >= 180
        ? '高延迟'
        : jitter >= 45
          ? '网络波动'
          : ''
  const level = stale || rtt >= 280 ? 'bad' : label && !waiting ? 'warn' : waiting ? 'wait' : 'ok'
  if (signal.dataset.level !== level) signal.dataset.level = level
  text(signal.lastChild, [label, waiting || stale ? '' : Math.round(rtt) + ' ms'].filter(Boolean).join('　'))
}

function updateRow(view, mate, self) {
  const { row, tag } = view
  const live = mate.status === 'active'
  const leaving = live && mate.connected && mate.extract > 0
  const fraction = mate.hp / Math.max(1, mate.maxHp)
  const metres = Math.round(Math.hypot(mate.x - self.x, mate.y - self.y, mate.z - self.z)) + ' m'
  const status =
    !live || !mate.connected
      ? squadStatus(mate)
      : leaving
        ? '撤离 ' + Math.max(0, EXIT_SECONDS - mate.extract).toFixed(1) + ' s'
        : metres
  const tone = !live
    ? mate.status
    : !mate.connected
      ? 'offline'
      : leaving
        ? 'leaving'
        : fraction < 0.3
          ? 'low'
          : 'active'
  if (row.dataset.status !== tone) row.dataset.status = tone
  text(row.querySelector('small'), status)
  text(row.querySelector('strong'), live ? String(Math.ceil(mate.hp)) : '')
  text(tag.lastChild, mate.connected ? metres : '掉线')
  row.lastChild.style.width = 100 * Math.max(0, Math.min(1, fraction)) + '%'
  if (!live) tag.hidden = true
}

export function createSquadHUD(raid, root) {
  const signal = node(root, 'room-signal', '<b data-fps-level="ok">-- FPS</b><em></em><i></i><span></span>')
  signal.hidden = true
  const roster = node(root.querySelector('.radar'), 'squad-roster')
  const markers = root.querySelector('#markers')
  const point = new Vector3()
  const views = new Map()
  const frameRing = new Float32Array(16)
  let ringIndex = 0,
    ringCount = 0,
    ringSum = 0,
    prevFrame = 0
  let nextSample = 0
  function accept(snapshot, reset) {
    if (reset) {
      signal.hidden = true
      nextSample = 0
      ringIndex = ringCount = ringSum = prevFrame = 0
      frameRing.fill(0)
      for (const { tag } of views.values()) tag.remove()
      roster.replaceChildren()
      views.clear()
    }
    // The server sends only this observer's team. Do not infer teams from
    // proximity, similar names or the set of rendered actors.
    raid.squad = snapshot.squad
      ?.filter((m) => m.id !== snapshot.actor)
      .map((m) => ({ ...m, number: m.id.split('-').at(-1).padStart(2, '0') }))
    const active = new Set(raid.squad?.map((m) => m.id))
    for (const [id, { row, tag }] of views) {
      if (active.has(id)) continue
      row.remove()
      tag.remove()
      views.delete(id)
    }
    if (!raid.squad) return
    for (const mate of raid.squad) {
      if (!views.has(mate.id)) {
        const row = node(
          roster,
          'squad-member',
          '<b></b><span></span><small></small><strong></strong><i></i>',
        )
        const tag = node(markers, 'squad-tag', '<b></b><span></span><small></small>')
        tag.hidden = true
        for (const el of [row, tag]) {
          text(el.firstChild, mate.number)
          text(el.querySelector('span'), mate.name)
        }
        views.set(mate.id, { row, tag })
      }
      updateRow(views.get(mate.id), mate, snapshot.self)
    }
  }
  function frame(now, peers, client) {
    if (prevFrame) {
      const dt = now - prevFrame
      if (dt > 0 && dt < 500) {
        ringSum += dt - frameRing[ringIndex]
        frameRing[ringIndex] = dt
        ringIndex = (ringIndex + 1) % frameRing.length
        if (ringCount < frameRing.length) ringCount++
      }
    }
    prevFrame = now
    if (now >= nextSample) {
      nextSample = now + 250
      const fps = ringCount >= 2 && ringSum > 0 ? Math.round((ringCount * 1000) / ringSum) : null
      if (fps !== null || client?.latency) {
        signal.hidden = false
        const fpsNode = signal.firstChild
        text(fpsNode, (fps ?? '--') + ' FPS')
        const fpsLevel = fps == null ? 'ok' : fps < 20 ? 'bad' : fps < 30 ? 'warn' : 'ok'
        if (fpsNode.dataset.fpsLevel !== fpsLevel) fpsNode.dataset.fpsLevel = fpsLevel
        updateSignal(signal, client?.latency?.() ?? { rtt: NaN, jitter: 0, age: 0 })
      }
    }
    if (!raid.squad?.length) return
    const { cam } = raid.render
    let previous
    for (const mate of raid.squad) {
      const { tag } = views.get(mate.id)
      // Anchor to the interpolated pose, not the newer server position used
      // by the map. A remote roster entry alone never produces a world tag.
      const p = peers?.find((row) => row.id === mate.id)
      if (!p?.visible || mate.status !== 'active' || raid.p.inspectWeight > 0.28) {
        tag.hidden = true
        continue
      }
      point.set(p.x, p.y + 1.69 - 0.54 * p.crouch, p.z)
      if (!clearLine(cam.position, point, raid.world.solids)) {
        tag.hidden = true
        continue
      }
      point.y += 0.39
      point.project(cam)
      const x = ((1 + point.x) * innerWidth) / 2
      let y = ((1 - point.y) * innerHeight) / 2
      if (previous && Math.abs(x - previous.x) < 190 && Math.abs(y - previous.y) < 32) y = previous.y - 32
      const corner = x < innerWidth * 0.2 + 80 ? 0.52 : x > innerWidth * 0.8 - 80 ? 0.27 : 0.17
      tag.hidden =
        point.z < 0 ||
        point.z > 1 ||
        x < 92 ||
        x > innerWidth - 92 ||
        y < innerHeight * corner ||
        y > innerHeight * 0.85
      if (tag.hidden) continue
      tag.style.left = x + 'px'
      tag.style.top = y + 'px'
      tag.classList.toggle('compact', p.distance > 42 || raid.p.aim > 0.7)
      previous = { x, y }
    }
  }
  return { accept, frame }
}
