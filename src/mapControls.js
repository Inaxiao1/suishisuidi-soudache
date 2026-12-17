import { mapPoint, zoomMap, minMapZoom, panMap, onMap, hoverNote, shipmentPlan } from './atlas.js'
import { drawMenu } from './menu.js'
import { el } from './hud.js'
import { mountDirectory } from './directory.js'
import { entries, relays, shafts } from './basin.js'
import { exits } from './content/maps/index.js'
import { removeStop, setVia } from './paths.js'

import { desks, stampName } from './outpost.js'
export function bindMap(state, act, info) {
  const { raid, hud } = state
  const keys = mountDirectory(raid, () => drawMenu(state))
  let drag,
    ignoreClick = false
  document.addEventListener('pointerdown', (e) => {
    ignoreClick = false
    if (e.target !== el('bigmap') || e.button !== 0 || raid.zoom <= minMapZoom(raid.layer)) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, anchor: mapPoint(raid, e) }
    e.target.setPointerCapture(e.pointerId)
  })
  document.addEventListener('pointermove', (e) => {
    if (state.page !== 'map') return
    const paper = el('bigmap'),
      tip = el('atlasTip')
    if (e.target !== paper || drag) tip.hidden = true
    else {
      const note = hoverNote(raid, mapPoint(raid, e))
      tip.hidden = !note
      if (note) {
        const box = paper.getBoundingClientRect()
        tip.firstElementChild.textContent = note[0]
        tip.lastElementChild.textContent = note[1]
        tip.style.left =
          Math.min(box.width - tip.offsetWidth - 6, Math.max(6, e.clientX - box.left + 15)) + 'px'
        tip.style.top =
          (e.clientY - box.top > tip.offsetHeight + 21
            ? e.clientY - box.top - tip.offsetHeight - 15
            : e.clientY - box.top + 17) + 'px'
      }
    }
    if (drag?.id !== e.pointerId || e.target !== paper) return
    if (!ignoreClick && Math.hypot(drag.x - e.clientX, drag.y - e.clientY) < 4) return
    ignoreClick = true
    e.target.classList.add('panning')
    panMap(raid, drag.anchor, e)
    hud.drawMap(true)
  })
  document.addEventListener('pointerout', (e) => {
    if (e.target === el('bigmap') && el('atlasTip')) el('atlasTip').hidden = true
  })
  document.addEventListener('lostpointercapture', (e) => {
    if (drag?.id !== e.pointerId) return
    el('bigmap')?.classList.remove('panning')
    drag = null
  })
  document.addEventListener('click', (e) => {
    if (e.target === el('bigmap')) {
      if (ignoreClick) return
      const command = onMap(raid, mapPoint(raid, e), e.shiftKey)
      if (command) act(command)
    }
  })
  document.addEventListener(
    'wheel',
    (e) => {
      if (state.page !== 'map' || e.target !== el('bigmap')) return
      e.preventDefault()
      el('atlasTip').hidden = true
      zoomMap(raid, e)
      hud.drawMap(true)
    },
    { passive: false },
  )
  function action(action, i) {
    if (action === 'entry' && state.returnTo === 'ready') {
      raid.entry = i
      Object.assign(raid.p, { pitch: 0.062 }, entries[i])
      if (raid.via?.freight) setVia(raid, shipmentPlan(raid))
      raid.layer = 0
      raid.zoom = 1
      raid.centerX = raid.centerZ = 0
    }
    if (action === 'layer') {
      if (i === 4 || raid.layer === 4) {
        raid.zoom = minMapZoom(i)
        raid.centerX = raid.centerZ = 0
      }
      raid.layer = i
    }
    if (action === 'cert') {
      const box = raid.crates[desks[i]]
      if (!box) return
      const stop = { x: box.x, z: box.z, y: box.base || 0, desk: i, name: stampName(i) }
      if (raid.selectedExit) setVia(raid, raid.via?.desk === i ? [] : [stop])
      else {
        setVia(raid, [])
        raid.waypoint = raid.waypoint?.desk === i ? null : stop
      }
      raid.layer = 0
      info('到达验收点后按 F 搜索，成功撤离后签发验收单')
    }
    if (action === 'filter') raid.filter = i
    if (action === 'survey') raid.schematic = !raid.schematic
    if (action === 'travel') {
      raid.quiet = i === 1
      if (raid.via?.freight) setVia(raid, shipmentPlan(raid))
    }
    if (action === 'freight') {
      if (raid.via?.freight) setVia(raid, [])
      else {
        if (raid.online && raid.shipments < 3 && !raid.crates.some((c) => c.shipment && !c.opened)) {
          const { x, z, site } = raid.manifest
          raid.waypoint = { x, z, y: 0, name: site }
          raid.selectedExit = null
          setVia(raid, [])
          drawMenu(state)
          return info('已标记货运区，靠近后可查看周边货物')
        }
        if (raid.shipments === 3) {
          raid.selectedExit = exits.find((e) => e.id === raid.manifest.destination)
          raid.waypoint = null
          setVia(raid, [])
          drawMenu(state)
          return
        }
        if (raid.crates[raid.waypoint?.boxId]?.shipment) raid.waypoint = null
        if (!raid.selectedExit && !raid.waypoint)
          raid.selectedExit = exits.find((e) => e.id === raid.manifest.destination)
        const order = shipmentPlan(raid)
        if (!order.length) return info('本班货物已全部搜索')
        setVia(raid, order)
        raid.layer = 0
        raid.zoom = 1
        raid.centerX = raid.centerZ = 0
      }
    }
    if (action === 'skip') removeStop(raid, raid.via)
    if (action === 'unpin') setVia(raid, [])
    if (action === 'route') {
      if (exits[i].mode === 'shift' && exits[i].id !== raid.manifest.road) return info('该山口本局停运')
      if (!raid.via && (raid.waypoint?.boxId != null || raid.waypoint?.register))
        setVia(raid, [raid.waypoint])
      raid.selectedExit = exits[i]
      raid.waypoint = null
      if (raid.via?.freight) setVia(raid, shipmentPlan(raid))
    }
    if (['relay', 'hatch', 'unpin'].includes(action)) {
      raid.selectedExit = null
      const h = shafts[i]
      raid.waypoint =
        action === 'relay'
          ? { ...relays[i], name: 'B1 供电柜' }
          : action === 'hatch'
            ? {
                x: h.x,
                z: raid.layer ? h.foot - h.dir : h.top + h.dir,
                y: raid.layer ? -6 : 0,
                name: '检修隧道入口',
              }
            : null
    }
  }
  return { keys, action }
}
