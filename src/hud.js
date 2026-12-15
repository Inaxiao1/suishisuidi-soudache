import { opticalPower, zoomAlpha } from './opticView.js'
import { partName } from './kitCatalog.js'
import { gameStats } from './simulation/gameStats.js'
import { dispersion } from './simulation/fieldEffects.js'
import { hasLoot } from './simulation/interaction.js'
import { personalCapacity } from './cargo.js'
import { selected } from './armory.js'
import { nextProject, goalText, stampName } from './outpost.js'
import { atRegister } from './register.js'
import { exitNote } from './dispatch.js'
import { accessibleDesk, chart, destination, guidance } from './atlas.js'
import { exitStatus } from './basin.js'
import { V, PI } from './render.js'
import { zone, exits } from './world.js'
import { contracts, distance, slots, clearLine } from './rules.js'
import { icon } from './icons.js'
import { renders } from './galleryIcons.js'

// Compose each silhouette only once. Reuse the inventory render and its
// transparent background to keep the HUD in sync with the selected design.
const silhouettes = new Map()
function silhouette(design) {
  if (!renders[design.id]) return icon('rifle')
  if (!silhouettes.has(design.id))
    silhouettes.set(design.id, '<img alt="" data-design="'+design.id+'" src="data:image/webp;base64,'+renders[design.id]+'">')
  return silhouettes.get(design.id)
}

export const el = (id) => document.getElementById(id)
export function set(id, text) {
  const node = el(id)
  if (node._last !== text) {
    node.innerHTML = text
    node._last = text
  }
}
export const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0')
export const cash = (v) => v.toLocaleString('en-US')
const mint = '#65f5c8'
const tau = PI * 2
function rect(c, x, z, w, d, color) {
  c.fillStyle = color
  c.fillRect(x - w / 2, z - d / 2, w, d)
}
function circle(c, x, y, r, fill, stroke, width = 1) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke()
  }
}
function text(c, v, x, y, size, col = 'white') {
  c.fillStyle = col
  c.font = 'bold ' + size + 'px Arial,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(v, x, y)
}
function arrow(c, x, y, r, rot) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.scale(r, r)
  c.beginPath()
  c.moveTo(0, -1)
  c.lineTo(0.77, 0.78)
  c.lineTo(0, 0.45)
  c.lineTo(-0.77, 0.78)
  c.closePath()
  c.fillStyle = mint
  c.fill()
  c.strokeStyle = '#0a382f'
  c.lineWidth = 0.12
  c.stroke()
  c.restore()
}
export class HUD {
  constructor(raid) {
    this.raid = raid
    this.map = []
    this.ammo = document.querySelector('#hud .ammo')
    this.radar = document.querySelector('#hud .radar')
    this.c = el('mini').getContext('2d')
    this.b = el('bearing').getContext('2d')
    for (const span of document.querySelectorAll('[data-icon]')) span.innerHTML = icon(span.dataset.icon)
    this.markers = [...exits, ...raid.crates].map((b, i) => {
      const o = document.createElement('div')
      o.className = 'marker ' + (i >= exits.length ? 'loot' : 'escape')
      o.innerHTML = '<i>' + icon(i >= exits.length ? 'crate' : 'exit') + '</i><span></span>'
      el('markers').append(o)
      return o
    })
  }
  drawMap(big = false) {
    const { p } = this.raid
    const c = big ? el('bigmap').getContext('2d') : this.c
    chart(this.raid, c, big, this.map, arrow)
    if (big) {
      for (const e of exits) {
        const node = el('condition' + e.id)
        if (node) {
          const reason = exitStatus(e, p, this.raid.power)
          node.textContent =
            reason || { shift: '本班通行', light: '限 12 kg', ferry: '渡船靠岸' }[e.mode] || '已开放'
          node.classList.toggle('locked', !!reason)
        }
      }
    }
    if (big) {
      const r = this.raid
      for (const [i, plan] of [r.directPlan, r.quietPlan].entries()) {
        const node = el('trip' + i)
        if (node) node.textContent = plan?.all.length ? plan.metres + ' m' : i ? '查看热区' : '距离优先'
      }
      const to = r.selectedExit || r.waypoint
      const name = [r.via?.name, to?.name].filter(Boolean).join(' → ')
      const note =
        to?.mode === 'power' && r.power < 0
          ? '先接通 B1 供电柜，等候 18 秒。'
          : to
            ? exitNote(to, p)
            : '可继续选择撤离点。'
      set(
        'routeNote',
        name
          ? '<strong>' +
              name +
              '　·　约 ' +
              r.routeLength +
              ' m</strong><br>' +
              '热区内 ' +
              (r.quiet ? r.quietPlan : r.directPlan).exposed +
              ' m　·　' +
              note
          : r.quiet
            ? '红区根据建筑、通路与本班货物估算。<br>路线优先减少在热区内行进的距离。'
            : '点击物资再选出口，或规划本班货运线。<br>绿线为当前路线，蓝线为后续路段。',
      )
    }
    if (!big) {
      c.save()
      c.translate(200, 200)
      circle(c, 0, 0, 187, null, '#142126ad', 7)
      circle(c, 0, 0, 188, null, '#ffffff8e', 2)
      for (let j = 0; j < 72; j++) {
        const a = p.yaw + (j * PI) / 36
        c.save()
        c.rotate(a)
        rect(c, 0, -181, 2, j % 3 ? 5 : 10, '#eee9')
        c.restore()
        if (j === 0) {
          circle(c, Math.sin(a) * 179, -Math.cos(a) * 179, 19, '#182529e0')
          text(c, 'N', Math.sin(a) * 179, -Math.cos(a) * 179, 24, '#faf4e4')
        }
      }
      c.restore()
    }
  }
  compass() {
    const c = this.b,
      deg = (360 - (this.raid.p.yaw * 180) / PI) % 360
    c.clearRect(0, 0, 1450, 140)
    for (let i = Math.floor(deg / 5 - 18) * 5; i < deg + 90; i += 5) {
      const v = (i + 360) % 360,
        x = 725 + (i - deg) * 8.6
      c.globalAlpha = Math.min(1, Math.max(0, 1.48 - Math.abs(x - 725) / 490))
      rect(c, x, 22, 2, i % 15 ? 9 : 21, '#fff')
      if (i % 15 === 0 && Math.abs(x - 725) > 54) {
        const dir = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][v / 45]
        text(c, dir || v, x, 56, dir ? 27 : 22, dir ? '#fff' : '#f6f7f5')
      }
    }
    c.globalAlpha = 1
    text(c, String(Math.round(deg) % 360).padStart(3, '0'), 725, 55, 38)
    c.fillStyle = mint
    c.beginPath()
    c.moveTo(725, 82)
    c.lineTo(715, 99)
    c.lineTo(735, 99)
    c.fill()
    const guide = guidance(this.raid)
    if (guide) {
      const x = 725 + 8.6 * Math.max(-71, Math.min(71, guide.turn))
      const color = guide.loot ? '#ffd36f' : mint
      circle(c, x, 113, 22, '#0c252cdd', color, 2)
      text(c, guide.icon, x, 114, 27, color)
      if (Math.abs(guide.turn) > 71)
        text(c, guide.turn < 0 ? '‹' : '›', x + Math.sign(guide.turn) * 36, 107, 43, color)
    }
  }
  paint() {
    const { p, profile, crates, world, render, near, selectedExit, flashDir, trial } = this.raid
    if (!trial) {
      this.drawMap()
      this.compass()
    }
    if (this.raid.online) {
      set('contract', (this.raid.squad ? '小队行动' : '联机行动') + '　 /　' + this.raid.seatNumber + ' 号位')
      set('objective', '已击败 ' + p.kills + '　·　搜索 ' + p.searches + '　·　M 规划撤离')
    } else {
      const contract = contracts[profile.mission % contracts.length]
      const goal = !trial && nextProject(profile)
      const delivery = !trial && (this.raid.via?.freight || p.shipments === 3)
      set(
        'contract',
        trial
          ? '装备试用　 /　Esc 返回'
          : delivery
            ? '◈ &nbsp; ' + p.dispatch.name + '　' + p.shipments + '/3'
            : '◇ &nbsp; ' + contract[0],
      )
      set(
        'objective',
        trial
          ? 'I 检视　 R 换弹　 V 隐藏界面　 P 设置'
          : delivery
            ? (p.shipments === 3 ? '已查齐，撤离结算' : p.dispatch.site) +
              '　·　' +
              p.dispatch.destination +
              ' 点额外 +' +
              cash(p.dispatch.premium)
            : contract[1] +
              (goal ? '<br><span class="field-goal">◇ ' + goalText(profile, p) + '</span>' : ''),
      )
    }
    set('zone', zone(p.x, p.z, p.y))
    set('timer', clock(Math.ceil(p.clock)))
    set('life', p.hp + '<small> / ' + p.maxHp + '</small>')
    for (const [k, cap] of [
      ['armor', p.maxArmor],
      ['hp', p.maxHp],
      ['stamina', p.maxStamina],
    ])
      el(k).style.width = (100 * p[k]) / Math.max(1, cap) + '%'
    el('hp').style.background = p.hp < 30 ? '#ff785a' : '#fff'
    set(
      'amount',
      p.slot ? '∞' : String(p.ammo).padStart(2, '0') + '<small>/ ' + (trial ? '∞' : p.reserve) + '</small>',
    )
    const design = selected(p, p.slot ? 'melee' : 'primary')
    set('gun',p.slot ? icon('blade') : silhouette(design))
    const stat = gameStats(p.gear, p.moduleOn)
    const smart = stat.hasModule && !p.slot
    set('weapon', design.name + ' &nbsp; / &nbsp; ' + (p.slot ? design.code : stat.mode))
    const power = opticalPower(p)
    const mask = el('opticalMask'),
      opacity = zoomAlpha(p)
    mask.hidden = opacity === 0
    if (!mask.hidden) mask.style.opacity = opacity
    const optic = el('viewMode')
    optic.hidden = !!p.slot || !p.gear.optic
    if (!optic.hidden)
      set(
        'viewMode',
        partName('optic', p.gear.optic) +
          (power > 1 ? '　<b>' + power + '×</b>' : '') +
          (p.gear.optic === 4 ? '　<kbd>X</kbd> 切换' : ''),
      )
    const module = el('kitModule')
    module.hidden = !smart
    if (smart) {
      set('kitModule', 'L　' + partName('device', p.gear.device) + (p.moduleOn ? '　开启' : '　关闭'))
      module.classList.toggle('active', !!p.moduleOn)
    }
    const focus = el('focusMeter')
    focus.hidden = p.slot || p.aim < 0.84
    if (!focus.hidden) {
      const amount = Math.max(0, Math.min(1, p.focusLeft / Math.max(0.001, p.focusMax)))
      focus.style.setProperty('--remaining', Math.round(100 * amount) + '%')
      focus.classList.toggle('steady', p.focus > 0)
      focus.classList.toggle('empty', !!p.focusLocked)
      focus.lastElementChild.textContent = p.focusLocked
        ? '松开 Shift'
        : p.focus > 0
          ? p.focusLeft.toFixed(1) + 's'
          : 'Shift 屏息'
    }
    set('space', slots(p.bag) + '/' + personalCapacity(p))
    set('meds', String(p.meds))
    // Clear the inspection diagonal, keeping navigation and squad data visible.
    this.ammo.style.opacity = 1 - p.inspectWeight
    if (!trial) this.radar.style.setProperty('--inspect', p.inspectWeight)
    const cross = el('cross')
    cross.style.opacity = 1 - Math.max(p.aim, p.sprint, p.inspectWeight, Number(Boolean(p.reload)))
    cross.style.transform = 'scale(' + (p.slot ? 1 : Math.min(2.67, 0.76 + dispersion(p) * 2)) + ')'
    cross.classList.toggle('module-active', smart && !!p.moduleOn)
    if (smart && p.moduleOn)
      cross.style.setProperty('--module-color', ['', '#ff5845', '#73fda0', '#62baff'][p.gear.device])
    const hit = el('hit')
    hit.style.opacity = Math.min(1, p.hit * 12)
    if (p.hit) {
      hit.style.color = p.eliminated ? '#ff534b' : p.precise ? '#ffcb59' : '#fff'
      hit.style.transform = 'rotate(45deg) scale(' + (1 + Math.max(0, p.hit - 0.09) * 4) + ')'
    }
    el('damage').style.opacity = p.pain * 1.7 + Math.max(0, 25 - p.hp) * 0.012
    el('threat').style.opacity = p.pain * 3
    el('threat').style.transform = 'rotate(' + flashDir + 'rad)'
    const stop = destination(this.raid)
    const targets = exits.concat(crates)
    this.markers.forEach((o, i) => {
      const target = targets[i],
        exit = i < exits.length,
        d = distance(p, target)
      o.hidden = true
      if (trial || p.inspectWeight > 0.28 || p.aim > 0.78) return
      if (
        exit
          ? (selectedExit
              ? target !== selectedExit || destination(this.raid) !== target
              : d > 100 || this.raid.waypoint || p.y < -1 !== target.base < 0) || d < 3
          : !hasLoot(target) || d > 12 || target === near || p.aim > 0.72
      )
        return
      const wp = new V(target.x, exit ? (target.base || 0) + 3.96 : target.base + 1.13, target.z)
      if (!exit && !clearLine(render.cam.position, wp, world.solids)) return
      wp.project(render.cam)
      if (wp.z > 1 || wp.z < 0 || Math.abs(wp.x) > 0.95 || wp.y > 0.7 || wp.y < -0.8) return
      o.hidden = false
      o.style.left = 50 + wp.x * 50 + '%'
      o.style.top = 50 - wp.y * 50 + '%'
      const active = !exit && stop?.boxId === i - exits.length
      o.classList.toggle('selected', active)
      const v =
        (exit ? target.id + ' · ' + target.name + '  ' : active ? target.name + '  ' : '') +
        Math.round(d) +
        ' m'
      if (o.lastChild.textContent !== v) o.lastChild.textContent = v
    })
    const inspect = this.raid.online ? -1 : accessibleDesk(this.raid)
    set(
      'hint',
      p.escape
        ? '撤离中　' + (5 - p.escape).toFixed(1) + ' s'
        : p.reload
          ? '更换弹匣　' + (p.reload * p.reloadTime).toFixed(1) + ' s'
          : p.heal
            ? '正在急救　' + (p.heal * 2.25).toFixed(1) + ' s'
            : this.raid.blocked
              ? this.raid.blocked
              : inspect >= 0
                ? '<kbd>V</kbd> 登记 ' + stampName(inspect) + (near ? '　 <kbd>F</kbd> 搜索' : '')
                : !trial && !this.raid.online && atRegister(p) && !p.synced
                  ? p.sync
                    ? '正在同步北岸台账　' + p.sync.toFixed(1) + ' s　·　请留在沙盘旁'
                    : '<kbd>F</kbd> 同步北岸物资点　·　4 秒'
                  : this.raid.panel && this.raid.power < 0
                    ? '<kbd>F</kbd> 接通升降台电源'
                    : near
                      ? '<kbd>F</kbd> ' +
                        (near.shipment ? '◈ 本班货物　' : '') +
                        near.name +
                        '　<kbd>G</kbd> 搜索并收取'
                      : !p.ammo && !p.slot
                        ? '<kbd>R</kbd> 换弹'
                        : this.raid.power > 0
                          ? '地下升降台　' + Math.ceil(this.raid.power) + ' s'
                          : this.raid.via
                            ? '经停　·　' +
                              this.raid.via.name +
                              '　' +
                              Math.round(distance(p, this.raid.via)) +
                              ' m'
                            : selectedExit?.mode === 'power' && this.raid.power < 0
                              ? '跟随地图路线　·　前往 B1 供电柜'
                              : '',
    )
  }
}
