import { keyHint, keyName, mobile } from './online/controls.js'
import { activeGear, usingRifle } from './simulation/weaponSlots.js'
import { findTraversal } from './simulation/traversal.js'
import { caseTitle, searchPoint } from './content/maps/furnishing.js'
import { opticalPower, zoomAlpha } from './opticView.js'
import { partName, designOf } from './kitCatalog.js'
import { gameStats } from './simulation/gameStats.js'
import { dispersion } from './simulation/fieldEffects.js'
import { hasLoot } from './simulation/interaction.js'
import { personalCapacity } from './cargo.js'
import { selected } from './armory.js'
import { nextProject, desks, stampName } from './outpost.js'
import { exitNote } from './dispatch.js'
import { chart, destination, guidance } from './atlas.js'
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
  if (!renders[design.id]) return icon(design.slot === 'melee' ? 'blade' : 'rifle')
  if (!silhouettes.has(design.id))
    silhouettes.set(
      design.id,
      '<img alt="" data-design="' + design.id + '" src="data:image/webp;base64,' + renders[design.id] + '">',
    )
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
const tacticalBlue = '#58c5f5'
const tau = PI * 2
const markerPos = new V()
function setNode(node, text) {
  if (node._last !== text) {
    node.innerHTML = text
    node._last = text
  }
}
function setStyle(node, prop, val) {
  const s = (node._s ??= {})
  if (s[prop] !== val) {
    node.style[prop] = val
    s[prop] = val
  }
}
function setVar(node, prop, val) {
  const s = (node._s ??= {})
  if (s[prop] !== val) {
    node.style.setProperty(prop, val)
    s[prop] = val
  }
}
function setHidden(node, hidden) {
  if (node.hidden !== hidden) node.hidden = hidden
}
function setClass(node, cls, on) {
  const c = (node._c ??= {})
  if (c[cls] !== on) {
    node.classList.toggle(cls, on)
    c[cls] = on
  }
}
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
  c.fillStyle = tacticalBlue
  c.fill()
  c.strokeStyle = '#062337'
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
    this.nodes = {}
    for (const id of [
      'contract',
      'objective',
      'zone',
      'timer',
      'life',
      'armor',
      'hp',
      'stamina',
      'amount',
      'sidearmKey',
      'secondaryKey',
      'gun',
      'weapon',
      'opticalMask',
      'viewMode',
      'kitModule',
      'focusMeter',
      'space',
      'meds',
      'cross',
      'hit',
      'damage',
      'threat',
      'hint',
      'markers',
    ])
      this.nodes[id] = el(id)
    for (const span of document.querySelectorAll('[data-icon]')) span.innerHTML = icon(span.dataset.icon)
    // Pre-bake the static minimap bezel and 72 compass ticks once.
    this.dial = document.createElement('canvas')
    this.dial.width = this.dial.height = 400
    const d = this.dial.getContext('2d')
    d.translate(200, 200)
    circle(d, 0, 0, 187, null, '#0b1d33ad', 7)
    circle(d, 0, 0, 188, null, '#ffffff8e', 2)
    for (let j = 0; j < 72; j++) {
      d.save()
      d.rotate((j * PI) / 36)
      rect(d, 0, -181, 2, j % 3 ? 5 : 10, '#eee9')
      d.restore()
    }
    this.exitIconHtml = '<i>' + icon('exit') + '</i><span></span>'
    this.crateIconHtml = '<i>' + icon('crate') + '</i><span></span>'
    this.exitMarkers = exits.map(() => {
      const o = document.createElement('div')
      o.className = 'marker escape'
      o.innerHTML = this.exitIconHtml
      o.style.left = '0'
      o.style.top = '0'
      o.hidden = true
      this.nodes.markers.append(o)
      return { el: o, span: o.lastChild, t: '', label: '', hidden: true }
    })
    const hudRoot = el('hud')
    this.radarTimer = hudRoot?.querySelector('.radar .timer') ?? null
    this.bagQuick = hudRoot?.querySelector('.quick [data-action="bag"]') ?? null
    if (hudRoot && !el('arena-hud')) {
      const box = document.createElement('div')
      box.id = 'arena-hud'
      box.hidden = true
      box.innerHTML = `
        <div class="arena-strip">
          <span class="arena-side arena-me">
            <span class="arena-who">我方</span>
            <span class="arena-pips" data-a="myPips"><i></i><i></i><i></i></span>
            <b data-a="me">0</b>
          </span>
          <span class="arena-mid">
            <small data-a="round">R1</small>
            <strong data-a="clock">01:30</strong>
          </span>
          <span class="arena-side arena-enemy">
            <b data-a="enemy">0</b>
            <span class="arena-pips" data-a="enemyPips"><i></i><i></i><i></i></span>
            <span class="arena-who" data-a="enemyName">对手</span>
          </span>
        </div>
        <div class="arena-capture" data-a="point" hidden>
          <div class="arena-capture-head"><span data-a="pointLabel"></span><b data-a="pointPct"></b></div>
          <div class="arena-capture-rail"><i data-a="pointFill"></i></div>
        </div>
        <div class="arena-notice" data-a="banner" hidden></div>`
      hudRoot.append(box)
    }
    this.arenaHud = el('arena-hud')
    this.arenaNodes = this.arenaHud
      ? Object.fromEntries([...this.arenaHud.querySelectorAll('[data-a]')].map((node) => [node.dataset.a, node]))
      : null
    this.lootMarkers = []
    this.usedLoot = 0
    this.lastMap = null
    this.lastMapAt = -Infinity
    this.lastCompass = null
    this.lastCompassAt = -Infinity
    this.lastTrav = { x: NaN, y: NaN, z: NaN, yaw: NaN, flags: -1, result: null }
  }
  createLootMarker() {
    const o = document.createElement('div')
    o.className = 'marker loot'
    o.innerHTML = this.crateIconHtml
    o.style.left = '0'
    o.style.top = '0'
    o.hidden = true
    this.nodes.markers.append(o)
    const entry = { el: o, span: o.lastChild, t: '', label: '', sel: false, hidden: true }
    this.lootMarkers.push(entry)
    return entry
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
      c.save()
      c.rotate(p.yaw)
      c.drawImage(this.dial, -200, -200)
      c.restore()
      const nx = Math.sin(p.yaw) * 179
      const ny = -Math.cos(p.yaw) * 179
      circle(c, nx, ny, 19, '#0b2139e0')
      text(c, 'N', nx, ny, 24, '#faf4e4')
      c.restore()
    }
  }
  compass(guide = guidance(this.raid)) {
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
    c.fillStyle = tacticalBlue
    c.beginPath()
    c.moveTo(725, 82)
    c.lineTo(715, 99)
    c.lineTo(735, 99)
    c.fill()
    if (guide) {
      const x = 725 + 8.6 * Math.max(-71, Math.min(71, guide.turn))
      const color = guide.loot ? '#ffd36f' : tacticalBlue
      circle(c, x, 113, 22, '#082640e6', color, 2)
      text(c, guide.icon, x, 114, 27, color)
      if (Math.abs(guide.turn) > 71)
        text(c, guide.turn < 0 ? '‹' : '›', x + Math.sign(guide.turn) * 36, 107, 43, color)
    }
  }
  paint() {
    const { p, profile, crates, world, render, near, selectedExit, flashDir, trial } = this.raid
    const n = this.nodes
    if (!trial) {
      const now = performance.now()
      const mapKey = [
        this.raid.power > 0 ? Math.ceil(this.raid.power) : this.raid.power,
        selectedExit?.id,
        this.raid.via?.name,
        this.raid.waypoint?.name,
        this.raid.squad?.length,
        p.inspections?.length,
        this.raid.quiet,
        this.raid.arena?.zoneId,
        this.raid.arena?.point?.active,
        this.raid.arena?.point?.owner,
        this.raid.arena?.point?.contested,
      ].join('|')
      const lm = this.lastMap
      const mapDue =
        !lm ||
        mapKey !== lm.key ||
        (this.raid.squad?.length && now - this.lastMapAt >= 120) ||
        (now - this.lastMapAt >= 50 &&
          (Math.abs(p.x - lm.x) >= 0.08 ||
            Math.abs(p.z - lm.z) >= 0.08 ||
            Math.abs(p.y - lm.y) >= 0.08 ||
            Math.abs(p.yaw - lm.yaw) >= 0.015))
      if (mapDue) {
        this.drawMap()
        this.lastMap = { x: p.x, z: p.z, y: p.y, yaw: p.yaw, key: mapKey }
        this.lastMapAt = now
      }
      const guide = guidance(this.raid)
      const guideKey = guide ? guide.icon + '|' + (guide.loot ? 1 : 0) + '|' + Math.round(guide.turn) : ''
      const lc = this.lastCompass
      const compassDue =
        !lc ||
        guideKey !== lc.key ||
        (now - this.lastCompassAt >= 33 && Math.abs(p.yaw - lc.yaw) >= 0.003)
      if (compassDue) {
        this.compass(guide)
        this.lastCompass = { yaw: p.yaw, key: guideKey }
        this.lastCompassAt = now
      }
    }
    const arena = this.raid.arena
    const contract = contracts[profile.mission % contracts.length]
    const goal = nextProject(profile)
    const delivery = p.dispatch && (this.raid.via?.freight || p.shipments === 3)
    const task = delivery ? p.dispatch.name + '　' + p.shipments + ' 件，共 3 件' : contract[0]
    if (this.radarTimer) setHidden(this.radarTimer, !!arena)
    if (this.bagQuick) setHidden(this.bagQuick, !!arena)
    if (arena) {
      const pt = arena.point
      const ptStatus =
        arena.phase === 'prep'
          ? '准备阶段　·　双方随机公平发枪'
          : pt.active
            ? pt.name + '已激活　·　前往争夺'
            : pt.activateIn + ' 秒后开放' + pt.name
      const rNum = Math.max(1, arena.round || 1)
      setNode(n.contract, `${arena.ranked ? '1v1 排位赛' : '1v1 竞技场'}　·　第 ${rNum} 回合`)
      setNode(n.objective, `${arena.loadoutName}<br><span class="field-goal">${ptStatus}</span>`)
    } else {
      setNode(n.contract, this.raid.practice ? '自定义训练' : (this.raid.squad ? '小队行动' : '撤离行动') + ' · ' + task)
      const goalNote = goal
        ? stampName(goal.site) + (p.inspections?.includes(goal.site) ? ' · 已登记' : ' · '+keyName('KeyM')+' 规划路线')
        : '已击败 ' + p.kills + '　·　搜索 ' + p.searches + '　·　'+keyName('KeyM')+' 规划撤离'
      setNode(
        n.objective,
        this.raid.practice ? '装备不消耗，物资不带出<br>已击败 ' + p.kills + '　·　搜索 ' + p.searches :
        (delivery
          ? p.dispatch.site + '　·　' + p.dispatch.destination + ' 点额外 +' + cash(p.dispatch.premium)
          : contract[1]) +
          '<br><span class="field-goal">' +
          goalNote +
          '</span>',
      )
    }
    if (this.arenaHud) {
      setHidden(this.arenaHud, !arena)
      if (arena && this.arenaNodes) {
        const an = this.arenaNodes
        setNode(an.me, String(arena.myScore))
        setNode(an.enemy, String(arena.enemyScore))
        setNode(
          an.enemyName,
          arena.ranked && arena.enemyRankLabel
            ? `${arena.enemyName}<em class="arena-rank-tag">${arena.enemyRankLabel}</em>`
            : arena.enemyName,
        )
        const waiting = !arena.round || arena.round <= 0
        const rNum = Math.max(1, arena.round || 1)
        setNode(an.round, `R${rNum} / ${arena.roundsToWin}胜`)
        setNode(an.clock, waiting ? '候场' : clock(Math.ceil(arena.phaseTimer)))
        const pipsHtml = (score, total) =>
          Array.from({ length: total }, (_, i) => (i < score ? '<i class="on"></i>' : '<i></i>')).join('')
        setNode(an.myPips, pipsHtml(arena.myScore, arena.roundsToWin))
        setNode(an.enemyPips, pipsHtml(arena.enemyScore, arena.roundsToWin))
        const pt = arena.point
        const showPoint = arena.phase === 'fight' && pt.active
        setHidden(an.point, !showPoint)
        if (showPoint) {
          const pct = Math.round(pt.progress * 100)
          const mine = pt.owner === arena.mySquad
          const label = pt.contested
            ? `${pt.name}　·　争夺中`
            : pt.owner
              ? `${pt.name}　·　${mine ? '我方占领' : '敌方占领'}`
              : `${pt.name}　·　前往占领`
          setNode(an.pointLabel, label)
          setNode(an.pointPct, pct > 0 ? pct + '%' : '')
          setStyle(an.pointFill, 'transform', 'scaleX(' + Math.max(0, Math.min(1, pt.progress)) + ')')
          setClass(an.point, 'contested', !!pt.contested)
          setClass(an.point, 'enemy', !!pt.owner && !mine)
        }
        const showBanner = arena.phase === 'prep' || arena.phase === 'roundEnd'
        setHidden(an.banner, !showBanner)
        if (showBanner) {
          const rTag = waiting ? 'READY' : 'ROUND ' + String(rNum).padStart(2, '0')
          if (arena.phase === 'prep') {
            setNode(
              an.banner,
              waiting
                ? `<em>${rTag}</em><b>等待对手就位</b><small>随机公平装备　${arena.loadoutName}</small>`
                : `<em>${rTag}</em><b>第 ${rNum} 回合　·　${Math.ceil(arena.phaseTimer)}</b><small>随机公平装备　${arena.loadoutName}</small>`,
            )
            setClass(an.banner, 'win', false)
            setClass(an.banner, 'loss', false)
          } else {
            const won = arena.lastWinner === arena.mySquad
            const draw = !arena.lastWinner
            const why =
              { eliminated: '击败对手', captured: '占领中心信标', timeout: '时间耗尽判定', draw: '双方同时倒下' }[
                arena.lastReason
              ] || ''
            setNode(
              an.banner,
              `<em>${rTag}</em><b>${draw ? '本回合平局' : won ? '回合胜利' : '回合失利'}</b><small>${why}　·　${arena.myScore} : ${arena.enemyScore}</small>`,
            )
            setClass(an.banner, 'win', won)
            setClass(an.banner, 'loss', !won && !draw)
          }
        }
      }
    }
    setNode(n.zone, arena ? arena.zoneName : zone(p.x, p.z, p.y))
    setNode(n.timer, clock(Math.ceil(p.clock)))
    setNode(n.life, p.hp + '<small>　上限 ' + p.maxHp + '</small>')
    for (const [k, cap] of [
      ['armor', p.maxArmor],
      ['hp', p.maxHp],
      ['stamina', p.maxStamina],
    ]) {
      const ratio = Math.round(Math.max(0, Math.min(1, p[k] / Math.max(1, cap))) * 500) / 500
      setStyle(n[k], 'transform', 'scaleX(' + ratio + ')')
    }
    setStyle(n.hp, 'background', p.hp < 30 ? '#ff785a' : '#fff')
    setNode(
      n.amount,
      p.slot === 1 ? '∞' : String(p.ammo).padStart(2, '0') + '<small>' + (trial ? '备 ∞' : (p.ammoLevel ?? 1) + '级 · 备 ' + p.reserve) + '</small>',
    )
    setHidden(n.sidearmKey, !p.gear.sidearm)
    setHidden(n.secondaryKey, !p.gear.secondary)
    const held = activeGear(p)
    const design = p.slot === 3 ? designOf('weapon', held.weapon) : selected(p, p.slot === 1 ? 'melee' : p.slot === 2 ? 'sidearm' : 'primary')
    setNode(n.gun, silhouette(design))
    const stat = gameStats(p.gear, p.moduleOn, p.slot)
    const smart = stat.hasModule && usingRifle(p)
    setNode(n.weapon, design.name + ' · ' + (p.slot === 1 ? design.code : stat.mode))
    const power = opticalPower(p)
    const mask = n.opticalMask,
      opacity = zoomAlpha(p)
    setHidden(mask, opacity === 0)
    if (opacity !== 0) setStyle(mask, 'opacity', String(Math.round(opacity * 100) / 100))
    const optic = n.viewMode
    const opticHidden = !usingRifle(p) || !held.optic
    setHidden(optic, opticHidden)
    if (!opticHidden)
      setNode(
        optic,
        partName('optic', held.optic) +
          (power > 1 ? '　<b>' + power + '×</b>' : '') +
          (held.optic === 4 ? '　'+keyHint('KeyX')+'切换' : ''),
      )
    const module = n.kitModule
    setHidden(module, !smart)
    if (smart) {
      setNode(module, keyHint('KeyL') + partName('device', held.device) + (p.moduleOn ? '　开启' : '　关闭'))
      setClass(module, 'active', !!p.moduleOn)
    }
    const focus = n.focusMeter
    const focusHidden = p.slot === 1 || p.aim < 0.84
    setHidden(focus, focusHidden)
    if (!focusHidden) {
      const amount = Math.max(0, Math.min(1, p.focusLeft / Math.max(0.001, p.focusMax)))
      setVar(focus, '--remaining', Math.round(100 * amount) + '%')
      setClass(focus, 'steady', p.focus > 0)
      setClass(focus, 'empty', !!p.focusLocked)
      const label = p.focusLocked
        ? mobile()?'松开屏息':'松开 '+keyName('ShiftLeft')
        : p.focus > 0
          ? p.focusLeft.toFixed(1) + 's'
          : mobile()?'长按屏息':keyName('ShiftLeft')+' 屏息'
      if (focus._label !== label) {
        focus.lastElementChild.textContent = label
        focus._label = label
      }
    }
    setNode(n.space, '余' + (personalCapacity(p) - slots(p.bag)))
    setNode(n.meds, String(p.meds))
    // Clear the inspection diagonal, keeping navigation and squad data visible.
    setStyle(this.ammo, 'opacity', String(Math.round((1 - p.inspectWeight) * 100) / 100))
    if (!trial) setVar(this.radar, '--inspect', String(Math.round(p.inspectWeight * 100) / 100))
    const cross = n.cross
    setStyle(cross, 'opacity', String(Math.round((1 - Math.max(p.aim, p.sprint, p.inspectWeight, Number(Boolean(p.reload)))) * 100) / 100))
    const focal = innerHeight / (2 * Math.tan((render.cam.fov * PI) / 360))
    const gap = p.slot === 1 ? 7.5 : Math.max(4, focal * Math.tan((dispersion(p) * PI) / 180))
    setVar(cross, '--cross-arm', (Math.round((gap + 3.5) * 10) / 10).toFixed(1) + 'px')
    setClass(cross, 'module-active', smart && !!p.moduleOn)
    if (smart && p.moduleOn)
      setVar(cross, '--module-color', ['', '#ff5845', '#73fda0', '#62baff'][held.device])
    const hit = n.hit
    const hitOpacity = Math.round(Math.min(1, p.hit * 12) * 100) / 100
    setStyle(hit, 'opacity', String(hitOpacity))
    if (p.hit) {
      setStyle(hit, 'color', p.eliminated ? '#ff534b' : p.precise ? '#ffcb59' : '#fff')
      setStyle(hit, 'transform', 'rotate(45deg) scale(' + (Math.round((1 + Math.max(0, p.hit - 0.09) * 4) * 100) / 100) + ')')
    }
    const dmgOp = Math.round(Math.max(0, Math.min(1, p.pain * 1.7 + Math.max(0, 25 - p.hp) * 0.012)) * 100) / 100
    setStyle(n.damage, 'opacity', String(dmgOp))
    const threatOp = Math.round(Math.max(0, Math.min(1, p.pain * 3)) * 100) / 100
    setStyle(n.threat, 'opacity', String(threatOp))
    if (threatOp > 0) setStyle(n.threat, 'transform', 'rotate(' + (Math.round(flashDir * 100) / 100) + 'rad)')
    const stop = destination(this.raid)
    const hideMarkers = !!arena || trial || p.inspectWeight > 0.28 || p.aim > 0.78
    for (let i = 0; i < exits.length; i++) {
      const m = this.exitMarkers[i]
      const target = exits[i]
      const d = distance(p, target)
      let show = false
      if (
        !hideMarkers &&
        d >= 3 &&
        (selectedExit
          ? target === selectedExit && stop === target
          : d <= 100 && !this.raid.waypoint && p.y < -1 === target.base < 0)
      ) {
        markerPos.set(target.x, (target.base || 0) + 3.96, target.z)
        markerPos.project(render.cam)
        if (markerPos.z <= 1 && markerPos.z >= 0 && Math.abs(markerPos.x) <= 0.95 && markerPos.y <= 0.7 && markerPos.y >= -0.8) {
          show = true
          const px = Math.round((0.5 + markerPos.x * 0.5) * innerWidth)
          const py = Math.round((0.5 - markerPos.y * 0.5) * innerHeight)
          const tr = 'translate3d(' + px + 'px,' + py + 'px,0) translate(-50%,-100%)'
          if (m.t !== tr) { m.el.style.transform = tr; m.t = tr }
          const v = target.id + ' · ' + target.name + '  ' + Math.round(d) + ' m'
          if (m.label !== v) { m.span.textContent = v; m.label = v }
        }
      }
      if (m.hidden === show) { m.el.hidden = !show; m.hidden = !show }
    }
    let usedLoot = 0
    if (!hideMarkers && p.aim <= 0.72 && this.raid.caseIndex) {
      const nearby = this.raid.caseIndex.around(p, 12)
      for (let i = 0; i < nearby.length; i++) {
        const target = nearby[i]
        if (!hasLoot(target) || target === near) continue
        const d = distance(p, target)
        if (d > 12) continue
        markerPos.set(target.x, searchPoint(target).y + 0.66, target.z)
        if (!clearLine(render.cam.position, markerPos, world.solids)) continue
        markerPos.project(render.cam)
        if (markerPos.z > 1 || markerPos.z < 0 || Math.abs(markerPos.x) > 0.95 || markerPos.y > 0.7 || markerPos.y < -0.8) continue
        const m = this.lootMarkers[usedLoot++] ?? this.createLootMarker()
        if (m.hidden) { m.el.hidden = false; m.hidden = false }
        const px = Math.round((0.5 + markerPos.x * 0.5) * innerWidth)
        const py = Math.round((0.5 - markerPos.y * 0.5) * innerHeight)
        const tr = 'translate3d(' + px + 'px,' + py + 'px,0) translate(-50%,-100%)'
        if (m.t !== tr) { m.el.style.transform = tr; m.t = tr }
        const active = stop?.boxId !== undefined && crates[stop.boxId] === target
        if (m.sel !== active) { m.el.classList.toggle('selected', active); m.sel = active }
        const v = (active ? caseTitle(target) + '  ' : '') + Math.round(d) + ' m'
        if (m.label !== v) { m.span.textContent = v; m.label = v }
      }
    }
    for (let i = usedLoot; i < this.usedLoot; i++) {
      const m = this.lootMarkers[i]
      if (!m.hidden) { m.el.hidden = true; m.hidden = true }
    }
    this.usedLoot = usedLoot
    if (p.traversal) return setNode(n.hint, '')
    const flags =
      (p.ground ? 1 : 0) |
      (p.slide ? 2 : 0) |
      (p.heal ? 4 : 0) |
      (p.reload ? 8 : 0) |
      (p.switching ? 16 : 0) |
      (p.aim ? 32 : 0) |
      (p.stamina >= 10 ? 64 : 0)
    let ledge = null
    if (!p.aim) {
      const lt = this.lastTrav
      if (
        flags === lt.flags &&
        Math.abs(p.x - lt.x) < 0.05 &&
        Math.abs(p.y - lt.y) < 0.05 &&
        Math.abs(p.z - lt.z) < 0.05 &&
        Math.abs(p.yaw - lt.yaw) < 0.04
      ) {
        ledge = lt.result
      } else {
        ledge = findTraversal(p, world.solids)
        lt.x = p.x; lt.y = p.y; lt.z = p.z; lt.yaw = p.yaw; lt.flags = flags; lt.result = ledge
      }
    }
    const jumpHint = ledge ? keyHint('Space') + (ledge.vault ? '翻越' : '攀爬') : ''
    const inspect = near ? desks.findIndex((i) => crates[i] === near) : -1
    let hint = ''
    if (p.escape) hint = '撤离中　' + (5 - p.escape).toFixed(1) + ' s'
    else if (p.reload) hint = '更换弹匣　' + (p.reload * p.reloadTime).toFixed(1) + ' s'
    else if (p.heal) hint = '正在急救　' + (p.heal * 2.25).toFixed(1) + ' s'
    else if (this.raid.blocked) hint = this.raid.blocked
    else {
      if (inspect >= 0 && !p.inspections?.includes(inspect))
        hint = keyHint('KeyF')+'搜索并登记 ' + stampName(inspect)
      else if (this.raid.panel && this.raid.power < 0) hint = keyHint('KeyF')+'接通升降台电源'
      else if (near)
        hint =
          keyHint('KeyF') +
          (near.shipment ? '◈ 本班货物　' : '') +
          (!near.opened && near.name === '保险箱' ? '解锁 ' : '搜索 ') +
          caseTitle(near) +
          '　'+keyHint('KeyG')+'搜索并收取'
      if (jumpHint) hint += (hint ? '　' : '') + jumpHint
      if (!hint) {
        if (!p.ammo && p.slot !== 1) hint = keyHint('KeyR')+'换弹'
        else if (this.raid.power > 0) hint = '地下升降台　' + Math.ceil(this.raid.power) + ' s'
        else if (this.raid.via)
          hint = '经停　·　' + this.raid.via.name + '　' + Math.round(distance(p, this.raid.via)) + ' m'
        else if (selectedExit?.mode === 'power' && this.raid.power < 0) hint = '跟随地图路线　·　前往 B1 供电柜'
      }
    }
    setNode(n.hint, hint)
  }
}
