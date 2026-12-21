import { caseTitle, searchPoint } from './content/maps/furnishing.js'
import { hasLoot } from './simulation/interaction.js'
import { desks, nextProject, nearbyDesk } from './outpost.js'
import { register, registerStop } from './register.js'
import { getPressure, measure, trace, continuation, setVia, stops, relayStops } from './paths.js'
import { waterCourt } from './canalDistrict.js'
import { terrainPlan, planTiles, groundPlate } from './cartography.js'
import { texture } from './render.js'
import { category } from './dispatch.js'
import { spring } from './oasis.js'
import { hallVoid } from './blueprints.js'
import { annex, elevation, sites, services, trails, perimeter, channels, channelAt, inside } from './valley.js'
import {
  bridges,
  districts,
  entries,
  outlets,
  shafts,
  relays,
  roadsX,
  roadsZ,
  level,
  exitStatus,
} from './basin.js'
import { distance, clearLine } from './rules.js'
import { buildings, zone } from './world.js'

const whole = 0.798
// The southern lift and the north archive must both fit the initial B1 view.
const belowExtent = Math.max(...outlets.filter((e) => e.base < 0).map((e) => Math.hypot(e.x, e.z)), 145) + 28
export const minMapZoom = (layer) => layer === 4 ? 500 / (whole * belowExtent) : 1
export const mapPanLimit = ({ layer, zoom }) =>
  Math.max(0, (layer === 4 ? belowExtent : 550) * (1 - minMapZoom(layer) / zoom))
const aqua = '#58c5f5',
  amber = '#ffcb69',
  ice = '#8cdcff'
export const floorNames = ['地面', '二层', '三层', '屋顶', '地下']
function roofAt(x, z) {
  return buildings.find(
    ([a, b, w, d, , , , , , open]) => open && Math.abs(a - x) <= w / 2 + 0.5 && Math.abs(b - z) <= d / 2 + 0.5,
  )
}
function layerHeight(k, x, z) {
  if (k === 1 && Math.abs(x) < 40 && Math.abs(z) < 9) return 6.86
  if (k === 3) return (roofAt(x, z)?.[6] || 3) * level
  return [0, level, level * 2, level * 3, -6][k]
}
export function layerOf(y = 0, x, z) {
  if (y < -1) return 4
  if (x !== undefined && elevation(x, z) > 0.001) return 0
  if (Math.abs(y - 6.86) < 0.38) return 1
  if (y > 7.3 && x !== undefined && roofAt(x, z)?.[6] === 2) return 3
  return Math.min(3, Math.max(0, Math.round(y / level)))
}
function ink(c, x, z, w, d, col, outline) {
  c.fillStyle = col
  c.fillRect(x - w / 2, z - d / 2, w, d)
  if (outline) {
    c.strokeStyle = outline
    c.lineWidth = 0.45
    c.strokeRect(x - w / 2, z - d / 2, w, d)
  }
}
function label(c, v, x, z, size = 20, col = 'white', halo = true) {
  c.font = 'bold ' + size + 'px Arial, "PingFang SC", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (halo) {
    c.strokeStyle = '#0c1c22e6'
    c.lineWidth = 5
    c.lineJoin = 'round'
    c.strokeText(v, x, z)
  }
  c.fillStyle = col
  c.fillText(v, x, z)
}
function ring(c, x, y, r, fill, outline, width = 2) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (outline) {
    c.strokeStyle = outline
    c.lineWidth = width
    c.stroke()
  }
}
// Cache the architectural plan. Everything that changes during a raid is drawn separately.
function baseMap(world, k) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1600
  const c = canvas.getContext('2d')
  c.translate(800, 800)
  c.scale(800 / 660, 800 / 660)
  const low = k === 4,
    ground = !k
  ink(c, 0, 0, 1320, 1320, '#0d1a20')
  const tiles = planTiles()
  const outline = new Path2D()
  for (const [x, z] of perimeter) outline.lineTo(x, z)
  outline.closePath()
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const [w, col] of [
    [51, '#15262b'],
    [33, '#1c2e32'],
    [19, '#30423f'],
    [5, '#8a9a88'],
  ]) {
    c.lineWidth = w
    c.strokeStyle = col
    c.stroke(outline)
  }
  c.clip(outline)
  ink(c, 0, 0, 1100, 1100, '#344b42')
  if (!low) {
    terrainPlan(c)
    for (const [x, z] of sites) {
      const g = c.createRadialGradient(x, z, 24, x, z, 82)
      g.addColorStop(0, '#8773599a')
      g.addColorStop(1, '#5f564600')
      c.fillStyle = g
      c.fillRect(x - 84, z - 84, 168, 168)
    }
    for (const [x, z] of services) ink(c, x, z, 23, 18, '#788a84')
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (const path of trails) {
      c.lineWidth = 10.4
      c.strokeStyle = '#213638'
      c.beginPath()
      for (const [x, z] of path) c.lineTo(x, z)
      c.stroke()
      c.lineWidth = 1.6
      c.strokeStyle = '#859387'
      c.stroke()
    }
    for (const { rows, cuts = [], spans = [], piers = [] } of channels) {
      c.beginPath()
      for (const [z, l] of rows) c.lineTo(l, z)
      for (const [z, , r] of rows.slice().reverse()) c.lineTo(r, z)
      c.closePath()
      c.fillStyle = '#0a4258'
      c.fill()
      c.strokeStyle = '#50828a'
      c.lineWidth = 2
      c.stroke()
      for (const [start, end] of cuts) {
        const z = (start + end) * 0.5,
          [l, r] = channelAt(rows, z)
        ink(c, (l + r) / 2, z, r - l + 10, end - start, '#748c90', '#b6cdcc')
      }
      for (const [a, b] of spans) ink(c, (a + b) * 0.5, -253.5, b - a, 142, '#748c90', '#b6cdcc')
      for (const [a, b, l, r] of piers) ink(c, (a + b) * 0.5, (l + r) * 0.5, b - a, r - l, '#baa893', '#efd9b6')
    }
    ink(c, 0, -172, 359, 12, '#a7ada4')
    ink(c, -66, -169, 11, 28, '#466369', '#8fc8ee')
    if (!ground) ink(c, 0, 0, 1100, 1100, '#0612177d')
  }
  // Describe the actual yards, not a grid of equal administrative cells.
  if (!low) {
    for (const b of world.solids)
      if (b.verge) {
        if (ground && b.verge === 'rail') tiles.rect(b.x, b.z, b.w, b.d, 4)
      } else if (b.slope) {
        const r = b.w < 1 ? 3.8 : b.w * 0.72
        ring(c, b.x + 1.4, b.z + 1.7, r, '#11222677')
        ring(c, b.x, b.z, r, b.w < 1 ? '#203d33' : '#746b56')
      }
    if (ground) {
      ink(c, spring.x, spring.z, 45, 48, '#967c62')
      ink(c, spring.x, spring.z - 18, 39, 7, '#684b35')
      for (const s of [-1, 1]) {
        ink(c, spring.x + 18.6 * s, spring.z - 1, 3, 27, '#684b35')
        for (const d of [-1, 1]) ink(c, spring.x + s * 8, spring.z + 1.45 + d * 7.55, 3.18, 8.5, '#43604a')
      }
    }
    for (let i = 0; i < sites.length; i++)
      for (let side = 0; side < 2; side++) {
        const { x, z, angle } = annex(i, side)
        c.save()
        c.translate(x, z)
        c.rotate(-angle)
        ink(c, 0, 0, side ? 30 : 32, side ? 22 : 26, ground ? '#656963' : '#263538', '#8a9994')
        c.restore()
      }
  }
  for (const x of roadsX) ink(c, x, 0, 11, 312, '#263439')
  for (const z of roadsZ) ink(c, 0, z, 360, 8, '#263439')
  for (const z of [143, 150]) for (const s of [-1, 1]) ink(c, -20, z + s * 0.86, 266, 0.48, '#899293')
  ink(c, 0, -63, 360, 20, '#135068', '#468295')
  if (ground) {
    ink(c, -155.5, -82.1, 27, 16.3, '#5a6870', '#899ca3')
    ink(c, 150.61, -83.5, 15.36, 13.35, '#586b76', '#899ca3')
    ink(c, waterCourt.x, waterCourt.z, 21.22, 18.38, '#87745c', '#98826b')
    // Dashed projection of the upper crossing only on the ground plan.
    c.save()
    c.beginPath()
    for (const [x, z] of [
      [-167, -48],
      [-167, -63],
      [-158, -63],
      [-158, -77],
    ])
      c.lineTo(x, z)
    c.lineWidth = 2.1
    c.setLineDash([2.5, 1.67])
    c.strokeStyle = '#a2c1d6'
    c.stroke()
    c.restore()
  }
  for (const [x, w] of bridges) ink(c, x, -63, w, 21, '#647877', '#a4bbbe')
  for (const [x, z, w, d, id, , n = 1, use, tone, roof] of buildings) {
    const active = k < n || (k === 3 && roof)
    const tint = { mint: '#547c75', blue: '#506d7f', gold: '#84714e', rust: '#805c4a' }
    ink(c, x + 1.3, z + 1.3, w, d, '#0e1b20')
    ink(c, x, z, w, d, active ? tint[tone] || '#81765e' : '#384a4f', active ? '#bbc9c2' : '#627578')
  }
  if (low) ink(c, 0, 0, 1320, 1320, '#08161ef2')
  else if (!ground) ink(c, 0, 0, 360, 312, '#06121772')
  for (const b of world.solids) {
    if (b.deck && layerOf(b.y + b.h, b.x, b.z) === k && k !== 0 && Math.abs(b.y + b.h + 3) > 0.02) {
      const roof = buildings.find(
        ([x, z, w, d, , , n = 1, , , access]) =>
          !access && k === n && Math.abs(x - b.x) < w / 2 && Math.abs(z - b.z) < d / 2,
      )
      if (!roof) ink(c, b.x, b.z, b.w, b.d, low ? '#507782' : '#657579', low ? '#7cc2d5' : null)
    }
  }
  if (k === 1 || k === 2)
    for (const [x, z, , , id] of buildings) {
      for (const [l, r, t, b] of hallVoid(id, x, z, k)) {
        ink(c, (l + r) * 0.5, (t + b) * 0.5, r - l, b - t, '#11232bc9', '#6e969d')
      }
    }
  for (const b of world.solids) {
    const y = layerHeight(k, b.x, b.z)
    if (k === 2 && roofAt(b.x, b.z)?.[6] === 2) continue
    if (
      b.boundary ||
      b.slope ||
      b.deck ||
      b.water ||
      b.ground ||
      b.stairs ||
      b.y >= y + 1.78 ||
      b.y + b.h < y + 0.19
    )
      continue
    const wall = b.h > 1.65
    tiles.rect(b.x, b.z, Math.max(b.w, 0.41), Math.max(b.d, 0.41), wall ? 1 : 0)
    ink(c, b.x, b.z, Math.max(b.w, 0.51), Math.max(b.d, 0.51), wall ? '#b2c2bccc' : '#a5b1a98c')
  }
  if (ground) {
    ring(c, waterCourt.x, waterCourt.z, 4.93, '#236277', '#ecd79f', 0.693)
    ring(c, spring.x, spring.z, 3.36, '#298697', '#ecd79f', 0.65)
    ring(c, 56.55, -377.84, 4.22, '#35a0ae', '#c4d7c0', 0.74)
    ink(c, 58.44, -391.69, 21.7, 6.51, '#967c62', '#a19272')
    ink(c, -254.27, -41.15, 1.882, 29.27, '#b79365')
  }
  for (const s of world.terrain.steps) {
    if (layerOf(s.y, s.x, s.z) !== k && layerOf(s.y + s.rise, s.x, s.z) !== k) continue
    const z = s.z + (s.dir * s.length) / 2
    ink(c, s.x, z, s.width, s.length, '#24363a')
    tiles.rect(s.x, z, s.width, s.length, 2)
    for (let j = 0.4; j < s.length; j += 0.85) {
      ink(c, s.x, s.z + s.dir * j, s.width, 0.33, ice)
      tiles.rect(s.x, s.z + s.dir * j, s.width, 0.33, 3)
    }
  }
  c.restore()
  for (let j = -550; j <= 550; j += 110) {
    ink(c, j, 0, 0.72, 1100, '#bbdfde39')
    ink(c, 0, j, 1100, 0.72, '#bbdfde39')
  }
  c.restore()
  return { canvas, tiles, outline }
}
export function projectMap(raid) {
  const s = whole * raid.zoom
  return { s, x: raid.centerX || 0, z: raid.centerZ || 0 }
}
export function mapPoint(raid, e) {
  const rect = e.target.getBoundingClientRect(),
    { s, x, z } = projectMap(raid)
  return {
    x: x + (((e.clientX - rect.left) / rect.width - 0.5) * 1000) / s,
    z: z + (((e.clientY - rect.top) / rect.height - 0.5) * 1000) / s,
  }
}
export function zoomMap(raid, e) {
  const at = mapPoint(raid, e)
  raid.zoom = Math.min(13, Math.max(minMapZoom(raid.layer), raid.zoom * (e.deltaY < 0 ? 1.35 : 1 / 1.35)))
  panMap(raid, at, e)
}
export function panMap(raid, anchor, e) {
  const at = mapPoint(raid, e)
  const max = mapPanLimit(raid)
  if (max <= 0) {
    raid.centerX = raid.centerZ = 0
    return
  }
  for (const [name, axis] of [
    ['centerX', 'x'],
    ['centerZ', 'z'],
  ]) {
    raid[name] = Math.min(max, Math.max(-max, (raid[name] || 0) + anchor[axis] - at[axis]))
  }
}
export function uncertain(t) {
  return t.chance < 1 && !t.observed
}
function visibleCrate(t, k, s, filter) {
  if ((!hasLoot(t) && !uncertain(t)) || layerOf(t.base, t.x, t.z) !== k) return false
  const type = category(t.name)
  if (filter) return filter === type
  return k !== 0 || s >= 1.49 || type === 1 || t.shipment
}
export function crateAt(raid, at) {
  const s = whole * raid.zoom
  let best = 15,
    hit
  if (raid.filter === 5) return
  for (const t of raid.crates ?? []) {
    const d = distance(t, at) * s
    if (d >= best || !visibleCrate(t, raid.layer, s, raid.filter)) continue
    best = d
    hit = t
  }
  return hit
}
// The box itself blocks navigation. Choose a cell on this floor from
// which a standing player is close enough to see and search the container.
export function approachBox(raid, t) {
  const { nav, world, p } = raid
  let score = Infinity,
    point
  const y = t.base ?? 0
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const n = nav.nearest({ x: t.x + i, z: t.z + j, y })
      if (n < 0) continue
      const a = nav.coords(n)
      const d = distance(a, t)
      if (d >= 2.8 || Math.abs(a.y - y) > 0.31) continue
      const cost = Math.abs(d - 1.64) + 0.46 * (distance(p, a) - distance(p, t))
      if (cost >= score || !clearLine({ ...a, y: y + 1.69 }, searchPoint(t), world.solids))
        continue
      point = a
      score = cost
    }
  if (!point) return
  const tier = ['1F', '2F', '3F', '屋顶', 'B1'][layerOf(t.base, t.x, t.z)]
  return { ...point, boxId: raid.crates.indexOf(t), name: tier + ' ' + (t.shipment ? '货运' : '') + caseTitle(t) }
}

export function accessibleDesk(raid){
  const i=nearbyDesk(raid)
  if(i<0)return -1
  const box=raid.crates[desks[i]]
  return clearLine(raid.render.cam.position,searchPoint(box),raid.world.solids)?i:-1
}
function inspectionAt(raid,at){
 if(raid.layer!==0)return -1
 return desks.findIndex((idx,j)=>raid.crates?.[idx]&&distance(raid.crates[idx],at)*whole*raid.zoom<15&&(whole*raid.zoom>=2.15||nextProject(raid.profile)?.site===j))
}
export function hoverNote(raid, at) {
  const s = whole * raid.zoom
  if (!inside(at.x, at.z)) return
  if (!raid.layer && raid.planning) {
    const index = entries.findIndex((e, i) => i !== raid.entry && distance(e, at) * s < 20)
    if (index !== -1) return [index + 1 + '　' + entries[index].name, '点击切换入场点']
  }
  const exit = outlets.find((e) => layerOf(e.base) === raid.layer && distance(e, at) * s < 25)
  if (exit) return [exit.id + '　' + exit.name, exitStatus(exit, raid.p, raid.power) || '可撤离　·　停留 5 秒']
  if (raid.layer === 4 && distance(register, at) * s < 19)
    return ['北岸物资台账', raid.p?.synced ? '本局已同步' : '在 B1 沙盘旁按 F，确认北岸物资点']
  const region=inspectionAt(raid,at)
  if(region>=0)return [sites[region][2]+' · 验收登记',raid.p.inspections?.includes(region)?'本局已登记，成功撤离签发':'点击规划 · 到达现场后按 F 搜索']
  const t = crateAt(raid, at)
  if (!t) return
  const stock = uncertain(t) ? '有货率 ' + Math.round(100 * t.chance) + '%' : t.opened ? '已打开' : '已确认'
  return [
    (t.shipment ? '本班货物　·　' : '') + caseTitle(t) + '　' + stock,
    floorNames[raid.layer] + '　·　' + Math.round(distance(raid.p, t)) + ' m　·　点击规划',
  ]
}
export function onMap(raid, at, via = false) {
  if (!inside(at.x, at.z)) return
  raid.spot = null
  const near = (t) => distance(at, t) * whole * raid.zoom < 25
  const match = outlets.find((e) => near(e) && layerOf(e.base) === raid.layer)
  if (match) return 'route-' + outlets.indexOf(match)
  if (raid.planning && !raid.layer) {
    const entry = entries.findIndex((v, i) => i !== raid.entry && distance(at, v) * whole * raid.zoom < 20)
    if (entry !== -1) return 'entry-' + entry
  }
  if (raid.layer === 4) {
    if (!raid.online && !raid.p?.synced && distance(register, at) * whole * raid.zoom < 19) {
      if (raid.selectedExit || via) setVia(raid, raid.via?.register ? [] : [registerStop])
      else raid.waypoint = registerStop
      return 'pin'
    }
    const panel = relays.find(near)
    if (panel) return 'relay-' + relays.indexOf(panel)
  }
  if(raid.layer===0){
   const i=inspectionAt(raid,at)
   if(i>=0)return 'cert-'+i
  }
  const target = crateAt(raid, at)
  if (target) {
    const pin = approachBox(raid, target)
    if (!pin) return
    if (via || raid.selectedExit) {
      setVia(raid, raid.via?.boxId === pin.boxId ? [] : [pin])
    } else {
      raid.waypoint = pin
    }
    return 'pin'
  }
  const ladder = shafts.find((h) => near({ x: h.x, z: raid.layer ? h.foot : h.top }))
  if (ladder && [0, 4].includes(raid.layer)) return 'hatch-' + shafts.indexOf(ladder)
  const y = layerHeight(raid.layer, at.x, at.z)
  if (raid.layer === 0 && (Math.abs(at.x) > 549 || Math.abs(at.z) > 549)) return
  if (raid.layer === 3 && !roofAt(at.x, at.z)) return
  const i = raid.nav.nearest({ ...at, y })
  if (i < 0) return
  const v = raid.nav.coords(i)
  if (distance(at, v) > 6 || layerOf(v.y, v.x, v.z) !== raid.layer) return
  const pin = { ...v, name: zone(v.x, v.z, v.y) }
  if (via) setVia(raid, [pin])
  else {
    raid.selectedExit = null
    raid.waypoint = pin
  }
  return 'pin'
}
export function destination(raid) {
  if (raid.via) return raid.via
  if (raid.selectedExit?.mode === 'power' && raid.power < 0) return stops(raid, !!raid.quiet)[0]
  return raid.selectedExit || raid.waypoint
}
function route(raid, to, quiet, key) {
  if (!to) {
    raid[key] = null
    return []
  }
  const { p } = raid
  let plan = raid[key]
  if (plan && plan.to === to && plan.quiet === quiet) {
    let index = -1,
      closest = 2.32
    for (let i = 0; i < Math.min(8, plan.path.length); i++) {
      const q = plan.path[i],
        d = Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y)
      if (d < closest) {
        index = i
        closest = d
      }
    }
    if (index > 0 || closest < 0.52) {
      plan.path = plan.path.slice(index + (closest < 0.52 ? 1 : 0))
      Object.assign(plan, { x: p.x, y: p.y, z: p.z })
    }
    if (index < 0 && (distance(p, plan) > 1.86 || Math.abs(plan.y - p.y) > 2.32)) plan = null
  }
  if (!plan || plan.to !== to || plan.quiet !== quiet) {
    const path = trace(raid, p, to, quiet)
    plan = raid[key] = { to, quiet, x: p.x, y: p.y, z: p.z, path }
  }
  return plan.path
}

export function journey(raid, quiet, active = true, stats = true) {
  const key = active ? 'course' : 'alternative'
  const all = stops(raid, quiet)
  const legs = []
  let from = raid.p,
    metres = 0,
    exposed = 0
  if (!all.length) raid[key] = null
  for (const target of all) {
    const first = from === raid.p
    const path = first ? route(raid, target, quiet, key) : continuation(raid, from, target, quiet)
    if (stats) {
      const lengths = measure(from, path, getPressure(raid))
      metres += lengths.metres
      exposed += lengths.exposed
    }
    legs.push([from, path, first ? aqua : ice])
    from = target
  }
  return { legs, metres: Math.round(metres), exposed: Math.round(exposed), all }
}

// Resolve the six possible orders of the three shipping cases. Distances
// are measured on the walk graph, including stairs and the exit leg.
export function shipmentPlan(raid) {
  const pending = raid.via?.freight ? new Set([raid.via, ...raid.queue].map((pin) => pin.boxId)) : null
  const list = raid.crates
    .filter((t, i) => t.shipment && !t.opened && (!pending || pending.has(i)))
    .map((t) => approachBox(raid, t))
    .filter(Boolean)
  const quiet = !!raid.quiet
  const start = { x: raid.p.x, z: raid.p.z, y: raid.p.y }
  let best = [],
    min = Infinity
  const cost = (a, b) => measure(a, continuation(raid, a, b, quiet), quiet ? getPressure(raid) : null).weight
  function tryOrder(prefix, rest, len) {
    const from = prefix.at(-1) || start
    if (len >= min) return
    if (!rest.length) {
      const end = raid.selectedExit || raid.waypoint
      if (end?.mode === 'power' && raid.power < 0)
        len += Math.min(...relayStops(raid).map((panel) => cost(from, panel) + cost(panel, end)))
      else if (end) len += cost(from, end)
      if (len < min) {
        min = len
        best = prefix
      }
      return
    }
    for (const item of rest)
      tryOrder(
        [...prefix, item],
        rest.filter((p) => p !== item),
        len + cost(from, item),
      )
  }
  tryOrder([], list, 0)
  return best.map((p) => Object.assign(p, { freight: true, label: p.name.replace('货运', '') }))
}
function drawHotspots(c, h, k, s, x, z) {
  const list = k === 4 ? h.vaults : h.ground
  for (const [a, b, r, weight] of list) {
    if ((Math.abs(a - x) - r) * s > 548 || (Math.abs(b - z) - r) * s > 548) continue
    const radius = r * s * Math.sqrt(1 - Math.sqrt(18 / weight))
    const g = c.createRadialGradient(a * s, b * s, 0, a * s, b * s, radius)
    g.addColorStop(0, '#fb6b4ca1')
    g.addColorStop(0.61, '#e8493954')
    g.addColorStop(1, '#f96f4324')
    ring(c, a * s, b * s, radius, g, '#f6947884', 1.3)
  }
}

export function guidance(raid) {
  const plan = raid.course
  if (!plan) return
  const { p } = raid,
    { path, to } = plan
  const next = path.find((q, i) => i >= 6 || distance(q, p) > 4.86) ?? path.at(-1) ?? to
  if (distance(p, next) < 0.86) return
  const direction = Math.atan2(next.x - p.x, p.z - next.z) + p.yaw
  const turn = (Math.atan2(Math.sin(direction), Math.cos(direction)) * 180) / Math.PI
  const stair = path.slice(0, 7).find((q) => q.stair && Math.abs(p.y - q.y) > 0.37)
  const icon = stair ? (stair.y > p.y ? '↑' : '↓') : to.boxId != null ? '◆' : (to.id ?? '◇')
  return { turn, icon, loot: to.boxId != null }
}
// Preserve the real location of the case. When two storeys or a yard and
// its entrance project onto each other, separate only the numbered labels.
export function numberedStops(raid, k, s, x, z) {
  const placed = [],
    blocked = []
  const avoid = (a, b, r) => blocked.push([a * s, b * s, r])
  avoid(raid.p.x, raid.p.z, 38)
  if (!k && raid.planning) for (const e of entries) avoid(e.x, e.z, 32)
  if (!k) for (const e of outlets) if (!e.base) avoid(e.x, e.z, 43)
  const pins = [raid.via, ...(raid.queue || [])]
  for (const [i, pin] of pins.entries()) {
    if (layerOf(pin.y, pin.x, pin.z) !== k && !(k === 0 && s < 1.75)) continue
    const goal = raid.crates[pin.boxId] || pin
    const a = goal.x * s,
      b = goal.z * s
    if (Math.abs(a - x * s) > 520 || Math.abs(b - z * s) > 520) continue
    // Anchor a displaced badge with a short line in the closest free slot.
    let u = a,
      v = b
    const clear = (u, v) =>
      Math.abs(u - x * s) < 480 &&
      Math.abs(v - z * s) < 480 &&
      !blocked.some(([h, j, r]) => Math.hypot(h - u, j - v) < r) &&
      !(s < 1.75 && Math.abs(raid.manifest.x * s - u) < 73 && Math.abs((raid.manifest.z + 3) * s - v) < 26)
    if (!clear(a, b)) {
      find: for (const r of [25, 36, 47, 58, 70, 84])
        for (let n = 0; n < 16; n++) {
          const angle = (i % 2 ? 1 : -1) * Math.PI * 0.5 + Math.PI * 0.125 * n
          const h = a + r * Math.cos(angle),
            j = b + r * Math.sin(angle)
          if (clear(h, j)) {
            u = h
            v = j
            break find
          }
        }
    }
    blocked.push([u, v, 34])
    placed.push({ a, b, u, v, i })
  }
  return placed
}

// Squad badges share the map's world transform. Keep the self arrow clear
// when several players spawn together, linking each offset to its location.
function drawSquad(c, { squad, p }, big, k, s, x, z) {
  const used = [[p.x * s, p.z * s]]
  for (const e of outlets) if (layerOf(e.base) === k) used.push([e.x * s, e.z * s])
  for (const m of squad) {
    if (m.status !== 'active') continue
    const dx = (m.x - x) * s,
      dz = (m.z - z) * s
    if (big && Math.max(Math.abs(dx), Math.abs(dz)) > 500) continue
    const angle = Math.atan2(dz, dx)
    const edge = !big && Math.hypot(dx, dz) > 145
    const a = x * s + (edge ? 145 * Math.cos(angle) : dx)
    const b = z * s + (edge ? 145 * Math.sin(angle) : dz)
    let u = a,
      v = b
    const free = (h, j) =>
      (big
        ? Math.max(Math.abs(h - x * s), Math.abs(j - z * s)) < 480
        : Math.hypot(h - x * s, j - z * s) < 150) && used.every(([i, l]) => Math.hypot(h - i, j - l) > 39)
    if (!free(a, b)) {
      const heading = Math.atan2(m.z - p.z, m.x - p.x)
      find: for (const r of [41, 58, 75]) {
        for (let i = 0; i < 12; i++) {
          const t = heading + (i * Math.PI) / 6
          const h = a + r * Math.cos(t),
            j = b + r * Math.sin(t)
          if (free(h, j)) {
            u = h
            v = j
            break find
          }
        }
      }
    }
    used.push([u, v])
    const floor = layerOf(m.y, m.x, m.z)
    const tone = m.connected ? '#86ddff' : amber
    const shadow = '#062232'
    c.save()
    if (u !== a || v !== b || edge) {
      c.beginPath()
      c.moveTo(u, v)
      c.lineTo(a, b)
      if (edge) c.lineTo(a + 16 * Math.cos(angle), b + 16 * Math.sin(angle))
      c.strokeStyle = shadow
      c.lineWidth = 6
      c.stroke()
      c.strokeStyle = tone
      c.lineWidth = 3
      c.stroke()
      if (!edge) ring(c, a, b, 4, tone, shadow, 1.5)
    }
    c.translate(u, v)
    if (!big) c.rotate(-p.yaw)
    ring(c, 0, 0, 17, floor === k ? tone : shadow, floor === k ? shadow : tone, 3)
    label(c, m.number, 0, 1, 18, floor === k ? shadow : tone, false)
    if (floor !== k) {
      const up = floor !== 4 && (k === 4 || floor > k)
      label(c, up ? '↑' : '↓', 0, up ? -28 : 28, 22, tone)
    }
    c.restore()
  }
}

export function chart(raid, c, big, cache, arrow) {
  const { p, layer, world, enemies, crates, selectedExit, power } = raid
  const k = big ? layer : layerOf(p.y, p.x, p.z)
  const { s, x, z } = big ? projectMap(raid) : { s: 5.2, x: p.x, z: p.z }
  const half = big ? 500 : 200
  c.clearRect(0, 0, half * 2, half * 2)
  c.save()
  c.translate(half, half)
  if (!big) {
    ring(c, 0, 0, 184, '#111b21e8', '#c8d5d7a6')
    c.clip()
    c.rotate(p.yaw)
  }
  c.translate(-x * s, -z * s)
  cache[k] ??= baseMap(world, k)
  c.drawImage(cache[k].canvas, -660 * s, -660 * s, 1320 * s, 1320 * s)
  if (big && !k && !raid.schematic)
    groundPlate(c, texture('aerial'), cache[k].outline, buildings, annex, sites.length, s)
  if (s > 2.15) cache[k].tiles.draw(c, s, x, z, (big ? 548 : 233) / s)
  const px = p.x * s,
    pz = p.z * s
  const quiet = !!raid.quiet
  const active = journey(raid, quiet, true, big)
  const to = active.all[0]
  if (big) {
    const alt = to ? journey(raid, !quiet, false) : null
    raid.routeLength = active.metres
    raid.directPlan = quiet ? alt : active
    raid.quietPlan = quiet ? active : alt
    if (quiet) drawHotspots(c, getPressure(raid), k, s, x, z)
  }
  if (big && k === 0 && s < 1.75) {
    for (const h of shafts) {
      ink(c, h.x * s, h.top * s, 9, 9, ice, '#142c38')
    }
  }
  const legs = active.legs
  if (big && k !== 4 && raid.filter !== 5) {
    const { x, z } = raid.manifest
    const g = c.createRadialGradient(x * s, z * s, 0, x * s, z * s, 69 * s)
    g.addColorStop(0, '#ffb54469')
    g.addColorStop(1, '#ef862400')
    ring(c, x * s, z * s, 69 * s, g)
    c.setLineDash([8, 6])
    ring(c, x * s, z * s, 60 * s, null, '#f9bf6ccc', 2.2)
    c.setLineDash([])
  }
  for (const [start, points, color] of legs) {
    c.beginPath()
    c.moveTo(start.x * s, start.z * s)
    let visible = layerOf(start.y, start.x, start.z) === k
    for (const v of points) {
      const here = layerOf(v.y, v.x, v.z) === k || (v.stair && Math.abs(layerHeight(k, v.x, v.z) - v.y) < 2.2)
      if (here && visible) c.lineTo(v.x * s, v.z * s)
      else c.moveTo(v.x * s, v.z * s)
      visible = here
    }
    c.lineJoin = 'round'
    c.strokeStyle = '#102e34'
    c.lineWidth = 7
    c.stroke()
    c.setLineDash(color === aqua ? [10, 6] : [5, 6])
    c.lineWidth = 4
    c.strokeStyle = color
    c.stroke()
    c.setLineDash([])
  }
  const cone = c.createRadialGradient(px, pz, 0, px, pz, 136)
  cone.addColorStop(0, '#58c5f591')
  cone.addColorStop(1, '#58c5f500')
  c.fillStyle = cone
  c.beginPath()
  c.moveTo(px, pz)
  c.arc(px, pz, 136, -2.25 - p.yaw, -0.89 - p.yaw)
  c.fill()
  for (const t of crates) {
    if (!visibleCrate(t, k, s, big ? raid.filter : 0)) continue
    if (big ? Math.abs(t.x - x) * s > 522 || Math.abs(t.z - z) * s > 522 : distance(p, t) > 36) continue
    const special = category(t.name) === 1 || t.shipment
    const size = big && s < 1.49 ? 7 : special ? 12 : big ? 8 : 11
    c.save()
    c.translate(t.x * s, t.z * s)
    c.rotate(Math.PI / 4)
    ink(c, 0, 0, size + 4, size + 4, '#14292c')
    if (t.shipment) ring(c, 0, 0, size * 1.27, '#231d17', amber, 2)
    ink(
      c,
      0,
      0,
      size,
      size,
      !uncertain(t) && t.opened
        ? '#9fadaa'
        : special
          ? amber
          : big && raid.filter === 2
            ? '#ffac99'
            : '#eef5e9',
    )
    if (uncertain(t)) ink(c, 0, 0, size * 0.58, size * 0.58, '#192b2f')
    c.restore()
  }
  if (big) {
    if (k === 4) {
      for (const [x, z, name] of [
        [0, -137, '水文档案库'],
        [0, -97, '北线引水廊'],
        [0, 8, '中央检修廊'],
        [-32, 103, '南线换乘厅'],
        [38, 144, '排洪支线'],
        [-112, 1, '西线'],
        [113, 1, '东线'],
      ])
        label(c, name, x * s, z * s, 22, '#b6e7ef')
    } else if (s < 1.75) {
      for (const [x, z, name] of sites) label(c, name, x * s, (z + 3) * s, 21)
      label(c, '峡谷水电站', 0, -35 * s, 25, '#fff6d4')
      label(c, '叠泉', -281 * s, -38 * s, 18, '#a5dceb')
      label(c, '北部水库', 21 * s, -256 * s, 21, '#bbe4ff')
    } else if (s < 3.75) {
      for (const [x, z, name] of districts) label(c, name, x * s, z * s, 23, '#fefcf1')
    }
    if (k === 0 && s > 1.95) {
      const mark = (a, b, text, col = '#d0e7e0', size = 17) => {
        if (Math.abs(a - x) * s > 556 || Math.abs(b - z) * s > 514) return
        label(c, text, a * s, b * s, size, col)
      }
      for (const [i, [a, b, name]] of services.entries()) {
        if (Math.abs(a - x) * s > 548 || Math.abs(b - z) * s > 556) continue
        mark(
          a,
          b - 9 - 13 / s,
          s > 3.08 ? 'R' + String(i + 1).padStart(2, '0') + '  ' + name : name,
          '#fee4b0',
          s > 3.08 ? 18 : 16,
        )
      }
      for (const [a, b, text] of [
        [288, -164, '望泉庭院'],
        [57, -366, '松林温泉'],
        [368, 470, '候船厅'],
        [-254, -62, '叠泉石廊'],
        [-222, 26, '西溪浅滩'],
        [-66, -288, '北岭引水桥'],
      ])
        mark(a, b, text, '#a3e1e7', 18)
      if (s > 3.13)
        for (const [i, [l, r]] of channels[1].cuts.entries()) {
          const [a, b] = channelAt(channels[1].rows, (l + r) * 0.5)
          mark((a + b) / 2, l - 4, '叠泉' + ['一', '二', '三', '四'][i] + '桥', '#a3e1e7')
        }
    }
    if (k !== 4 && s >= 1.75)
      for (const [a, b, , , id, name, n = 1, , , roof] of buildings) {
        if (k >= n && !(roof && k === 3)) continue
        label(c, s > 3.7 ? name : id, a * s, b * s, s > 3.7 ? 21 : 17, '#eff4ee')
      }
  }
  if (big && !k && raid.planning) {
    for (const [i, entry] of entries.entries()) {
      if (i === raid.entry) continue
      const u = entry.x * s,
        v = entry.z * s
      ring(c, u, v, 15, '#24303e', '#e0e4fa', 2)
      label(c, i + 1, u, v + 1, 20, '#fff', false)
      if (s > 2.3) label(c, entry.name, u, v - 32, 18, '#e0e4fa')
    }
  }
  if ((k === 0 && s > 1.6) || k === 4)
    for (const h of shafts) {
      const a = h.x * s,
        b = (k ? h.foot : h.top) * s
      ink(c, a, b, 28, 25, '#164b63', ice)
      c.save()
      c.translate(a, b)
      if (!big) c.rotate(-p.yaw)
      label(c, k ? '↑' : 'B1', 0, 1, 17, ice, false)
      c.restore()
    }
  if (k === 4) {
    const h = register.z * s,
      color = p.synced ? aqua : amber
    ring(c, 0, h, big ? 16 : 10, '#152636', color, 2)
    if (big) label(c, p.synced ? '✓' : '查', 0, h + 1, 19, color, false)
    if (big && s >= 5.6) label(c, p.synced ? '已同步' : '北岸台账', 0, h + 34, 17, color)
  }
  if (k === 4)
    for (const r of relays) {
      const a = r.x * s,
        b = r.z * s
      ring(c, a, b, 16, '#192d32', power < 0 ? amber : aqua)
      label(c, 'ϟ', a, b, 25, power < 0 ? amber : aqua, false)
      if (big) label(c, '供电', a + (a > 0 ? 45 : -45), b, 18, amber)
    }
  for (const g of enemies)
    if (g.alert && g.health > 0 && layerOf(g.y, g.x, g.z) === k && distance(g, p) < 35)
      ring(c, g.x * s, g.z * s, 7, '#ff7255', '#4c2021')
  if (raid.arena) {
    const { bounds, point, mySquad } = raid.arena
    const bw = (bounds.maxX - bounds.minX) * s
    const bh = (bounds.maxZ - bounds.minZ) * s
    const bx = bounds.minX * s
    const bz = bounds.minZ * s
    c.save()
    c.strokeStyle = '#f49c81cc'
    c.lineWidth = big ? 3.5 : 2.5
    c.setLineDash([8, 6])
    c.strokeRect(bx, bz, bw, bh)
    c.setLineDash([])
    const pColor = point.active
      ? point.contested
        ? amber
        : point.owner
          ? point.owner === mySquad
            ? aqua
            : '#f49c81'
          : amber
      : '#8eaabb'
    ring(c, point.x * s, point.z * s, Math.max(10, point.radius * s), pColor + '33', pColor, 2.5)
    c.save()
    c.translate(point.x * s, point.z * s)
    if (!big) c.rotate(-p.yaw)
    label(c, '点', 0, 1, big ? 20 : 15, pColor, false)
    c.restore()
    c.restore()
  } else for (const e of outlets) {
    if (layerOf(e.base) !== k) continue
    const color =
        e.mode === 'shift' && p.dispatch?.road !== e.id ? '#879394' : exitStatus(e, p, power) ? amber : aqua,
      a = e.x * s,
      b = e.z * s
    if (e === selectedExit) ring(c, a, b, 27, null, color, 3)
    ring(c, a, b, 20, '#10282c', color, 3)
    c.save()
    c.translate(a, b)
    if (!big) c.rotate(-p.yaw)
    label(c, e.id, 0, 1, 24, color, false)
    if (big && e.id === p.dispatch?.destination) {
      ring(c, 17, -17, 10, '#282413', amber, 1.4)
      label(c, '+', 17, -17, 17, amber, false)
    }
    c.restore()
  }
  if(!k){
    const tracked=nextProject(raid.profile)?.site
    desks.forEach((id,i)=>{
      const t=crates[id]
      if(!t||s<2.15&&i!==tracked||(!big&&distance(t,p)>52))return
      const active=i===tracked||raid.via?.desk===i
      const color=p.inspections?.includes(i)?aqua:active?'#ffc363':'#b2d2df'
      ring(c,t.x*s,t.z*s,active?14:10,'#071d27',color,2)
      label(c,p.inspections?.includes(i)?'✓':'F',t.x*s,t.z*s+1,active?17:14,color,false)
      if(big&&s>3.1)label(c,'验收登记',t.x*s,t.z*s+30,15,color)
    })
  }
  if (big && raid.spot?.layer === k) {
    const { x, z, label: name } = raid.spot
    ring(c, x * s, z * s, 28, null, '#fcf1ad', 3)
    label(c, name, x * s, z * s - 43, 20, '#fce089')
  }
  if (big && raid.via?.freight) {
    const markers = numberedStops(raid, k, s, x, z)
    for (const { a, b, u, v, i } of markers)
      if (a !== u || b !== v) {
        c.beginPath()
        c.moveTo(a, b)
        c.lineTo(u, v)
        c.strokeStyle = '#0b141d'
        c.lineWidth = 4
        c.stroke()
        c.strokeStyle = i ? ice : aqua
        c.lineWidth = 2
        c.stroke()
        ring(c, a, b, 4, i ? ice : aqua, '#0b141d', 1)
      }
    for (const { u, v, i } of markers) {
      ring(c, u, v, 14, '#17252d', i ? ice : aqua, 2.5)
      label(c, i + 1, u, v + 1, 17, i ? ice : aqua, false)
    }
  }
  if (to && to !== selectedExit && layerOf(to.y, to.x, to.z) === k) {
    const target = crates[to.boxId] ?? to
    ring(c, target.x * s, target.z * s, 23, null, aqua, 3)
    if (big && s > 1.85 && to.name) label(c, to.name, target.x * s, target.z * s - 38, 18, aqua)
  }
  if (raid.squad?.length) drawSquad(c, raid, big, k, s, x, z)
  c.save()
  if (big && k !== layerOf(p.y, p.x, p.z)) c.globalAlpha = 0.46
  arrow(c, px, pz, 19, -p.yaw)
  c.restore()
  c.restore()
  if (!big) return
  if (raid.zoom === 1) {
    for (let i = 0; i < 10; i++) {
      label(c, 'ABCDEFGHIJ'[i], 500 + (i * 110 - 495) * s, 91, 16, '#b3c6c9', false)
      label(c, i + 1, 34, 500 + (i * 110 - 495) * s, 16, '#b3c6c9', false)
    }
  }
  label(c, 'N  ↑', 500, 23, 21, aqua)
  label(c, floorNames[k], 103, 970, 22, '#e6f2ee')
  if (raid.squad?.length) {
    const active = raid.squad.filter((m) => m.status === 'active')
    active.forEach((m, i) => {
      const chars = Array.from(m.name)
      const name = chars.length > 7 ? chars.slice(0, 7).join('') + '…' : m.name
      const center = 465 + (i - (active.length - 1) / 2) * 245
      label(c, m.number + '  ' + name, center, 970, 21, m.connected ? '#86ddff' : amber)
    })
  }
  const unit = s < 1.55 ? 100 : s < 4 ? 40 : 15
  ink(c, 945 - (unit * s) / 2, 952, unit * s, 4, '#bed5d2')
  for (const x of [945, 945 - unit * s]) ink(c, x, 949, 3, 10, '#bed5d2')
  label(c, unit + ' m', 945 - (unit * s) / 2, 930, 18, '#dce8e5')
}
