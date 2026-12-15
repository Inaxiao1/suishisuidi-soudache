import { cameraFov, switchView, updateZoom } from './opticView.js'
import { advanceMovement, jump } from './simulation/locomotion.js'
import {
  LOOT_RADIUS,
  OBSERVATION_RADIUS,
  RELAY_SECONDS,
  inReach,
  nearbyRelay,
  hasLoot,
  interactionPriority,
} from './simulation/interaction.js'
import { advanceExtraction } from './simulation/extraction.js'
import { openContainer, takeLoot, useEntryPass } from './simulation/loot.js'
import { SpatialGrid } from './simulation/spatial.js'
import { createFrameClock } from './simulation/timing.js'
import { atRegister, syncDuration, syncRegister } from './register.js'
import { shelter, stepSurface } from './acoustics.js'
import { removeStop } from './paths.js'
import { dispatch, loadCases, escortLoops, chance } from './dispatch.js'
import { entries, relays, exitStatus } from './basin.js'
import { impacts } from './impacts.js'
import { container, personal, remove, arrange, metadata } from './cargo.js'
import * as T from 'three'
import { PI, V, damp, clamp, mesh } from './render.js'
import { advanceTrigger, inspect, pulse, sample } from './action.js'
import { wearCost, syncRack } from './kit.js'
import { createTrialRange } from './trialRange.js'
import { gameStats, canRepeat } from './simulation/gameStats.js'
import { aimOffset, createTrace, advanceTrace, losses } from './simulation/fieldEffects.js'
import { reloadLength, advanceReload } from './reload.js'
import { createGestureSampler, inspectionSound } from './gesture.js'
import { firstPerson, newGuard } from './actors.js'
import { buildings, exits } from './world.js'
import { move, navigation, floorAt, clearLine, rayBlock, newPlayer, distance, roll, items } from './rules.js'

import { patrols } from './content/maps/patrols.js'
const up = new V(0, 1, 0)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export class Raid {
  constructor(render, world, profile, sound, emit, { online = false } = {}) {
    Object.assign(this, { render, world, profile, sound, emit, online })
    this.sampleGesture = createGestureSampler()
    this.contact = (id, level, pan) => this.sound.contact(id, level, pan, this.inside)
    this.nav = navigation(world.solids)
    this.view = firstPerson(render.arms, render.eye)
    this.guards = Array.from(
      { length: online ? 0 : patrols.length + escortLoops({ x: 0, z: 0 }).length },
      () => newGuard(render.scene),
    )
    this.sparks = Array.from({ length: 40 }, () => {
      const node = mesh(
        render.scene,
        new T.SphereGeometry(1, 5, 4),
        new T.MeshBasicMaterial({ color: 0xffc076 }),
      )
      node.visible = false
      node.castShadow = false
      return { node, vel: new V(), time: 0 }
    })
    this.decals = impacts(render.scene, world.solids)
    this.pool = 0
    this.reset()
  }
  get shipments() {
    return this.p.shipments
  }
  reset(trial = false, preview = null) {
    this.range?.dispose()
    this.range = null
    this.traces = []
    this.ordinal = 0
    this.simClock = createFrameClock()
    this.trial = trial
    this.entry ??= 0
    const source =
      trial && preview ? { ...this.profile, gear: { ...preview }, finish: 'graphite' } : this.profile
    this.p = newPlayer(source, trial ? undefined : entries[this.entry])
    if (trial) {
      syncRack(this.p)
      this.p.pitch = -0.063
    }
    if (!trial) this.p.name = entries[this.entry].name
    this.power = -1
    this.panel = null
    this.blocked = ''
    this.layer = 0
    this.zoom = 1
    this.waypoint = null
    this.course = null
    this.spot = null
    this.alternative = null
    this.continuations = this.bypass = null
    this.fastRelay = this.detourRelay = null
    this.queue = []
    this.quiet = false
    this.decals.reset()
    this.cover = 0
    this.inside = false
    this.world.terrain.clearSplashes?.()
    this.view.effects.reset()
    this.sound.reset?.()
    this.pressed = new Set()
    this.time = 0
    this.strideRate = 0
    this.render.handMotion?.reset()
    this.running = false
    this.firing = false
    this.aiming = false
    this.queued = false
    this.near = null
    this.lastStep = 0
    this.eyeHeight = 0
    this.flashDir = 0
    this.slideDir = new V()
    this.selectedExit = null
    for (const drop of this.drops ?? []) if (drop.node) this.render.scene.remove(drop.node)
    this.drops = []
    this.routeTo = null
    if (!this.online && (this.runNumber !== this.profile.runs || !this.manifest)) {
      this.runNumber = this.profile.runs
      this.manifest = dispatch(Math.floor(Math.random() * 4294967296))
    }
    this.p.dispatch = this.manifest
    this.via = null
    this.filter = 0
    // A network scene starts with only static sockets. No local loot rolls.
    this.crates = this.online
      ? this.world.cases.map((c) => ({
          ...c,
          contents: [],
          chance: chance(c),
          opened: false,
          shipment: false,
        }))
      : loadCases(this.world.cases, this.manifest)
    this.caseIndex = new SpatialGrid(24)
    for (const c of this.crates) {
      this.caseIndex.update(c)
      c.lid.rotation.x = c.opened ? -1.724 : 0
      c.led.visible = !!c.contents.length
      c.frame.visible = false
      c.tag.visible = c.shipment
    }
    for (const s of this.sparks) {
      s.time = 0
      s.node.visible = false
    }
    for (const { rig, shadow, pack } of this.guards) {
      rig.visible = shadow.visible = !trial
      pack.visible = false
    }
    this.enemies =
      trial || this.online
        ? []
        : [...patrols, ...escortLoops(this.manifest)].map((path, i) => {
            const way = path.map(([x, z, y = 0]) => this.nav.coords(this.nav.nearest({ x, z, y })))
            const g = {
              ...way[0],
              ground: true,
              way,
              index: 1,
              phase: 0,
              facing: Math.random() * 6.28,
              health: 100,
              down: 0,
              hit: 0,
              speed: 0,
              alert: 0,
              flash: 0,
              wait: 1,
              route: [],
              think: 0,
              actor: this.guards[i],
              seen: null,
              step: 0,
            }
            g.actor.animate(g)
            return g
          })
    this.camera(0.05)
    if (trial) this.range = createTrialRange(this)
  }
  release() {
    this.pressed.clear()
    this.firing = false
    this.aiming = false
    this.queued = false
    this.p.fireBuffer = 0
  }
  rotate(dx, dy) {
    const p = this.p,
      s = this.profile.settings
    const scale = (((0.0021 * s.sens) / 50) * (1 - p.aim * (1 - s.zoom / 100))) / (p.zoomRatio || 1)
    p.yaw = wrap(p.yaw - dx * scale)
    p.pitch = clamp(p.pitch - dy * scale, -1.49, 1.49)
    p.swayX = clamp(p.swayX - dx * 0.00018, -0.019, 0.019)
    p.swayY = clamp(p.swayY + dy * 0.00013, -0.016, 0.016)
  }
  unlock(box) {
    if (box.name !== '机密箱' || box.opened) return true
    const paid = useEntryPass(this.p)
    if (paid) {
      if (paid === 'secured') this.emit('checkpoint')
      return true
    }
    this.emit('info', '需要机房门卡 · 搜索 17 号厂房配电柜')
    return false
  }
  footstep(person, pan = 0, gain = 1, landing = false) {
    const surface = stepSurface(person, this.world.solids)
    if (surface === 'splash') this.world.terrain.splash?.(person, this.time, landing ? 1.34 : gain)
    if (landing) this.sound.effect('land', pan, surface === 'splash' ? 0.48 : 0.81)
    if (!landing || surface !== 'step') this.sound.effect(surface, pan, gain)
  }
  command(k) {
    const p = this.p
    if (k === 'KeyX') {
      if (switchView(p)) this.sound.effect('menu')
      return
    }
    if (k === 'KeyG' && this.range) {
      this.traces.length = 0
      this.ordinal = 0
      this.range.reset()
      return
    }
    if (k === 'KeyL' && !this.online) {
      if (p.slot || !p.gear.weapon || !gameStats(p.gear).hasModule)
        return this.emit('info', '当前装备没有可切换的设备')
      p.moduleOn = !p.moduleOn
      this.emit('info', p.moduleOn ? '镭射已开启' : '镭射已关闭')
      return
    }
    if (k === 'Space' && jump(p)) {
      this.footstep(p, 0, 0.76)
    }
    if ((k === 'KeyC' || k === 'ControlLeft') && p.sprint > 0.63 && p.ground && p.stamina > 17) {
      p.slide = 0.71
      p.stamina -= 17
      this.slideDir.set(p.vx, 0, p.vz).normalize()
      this.sound.effect('slide')
    }
    if (k === 'KeyI' && inspect(p)) this.sound.effect('rustle')
    if (
      k === 'KeyR' &&
      !p.slot &&
      p.ammo < p.magSize &&
      p.reserve > 0 &&
      !p.reload &&
      !p.heal &&
      !p.switching
    ) {
      p.reloadEmpty = !p.ammo
      p.reloadTime = reloadLength(p.reloadEmpty)
      p.reload = 1
    }
    if (k === 'Digit1' && !p.gear.weapon) return this.emit('info', '主武器栏为空')
    if ((k === 'Digit1' || k === 'Digit2') && !p.switching && !p.heal && p.slot !== Number(k === 'Digit2')) {
      p.switching = 1
      p.reload = 0
      p.swing = 0
      p.wait = 0.26
      this.sound.effect('equip')
    }
    if (k === 'KeyH' && !p.heal && !p.reload) {
      if (p.hp >= p.maxHp || p.meds <= 0) return this.emit('info', p.meds ? '生命值已满' : '没有急救包')
      p.heal = 1
      this.sound.effect('heal')
    }
    if (k === 'KeyF' && !this.trial && atRegister(p) && !p.synced) {
      if (!p.sync) {
        p.sync = syncDuration
        this.sound.effect('tick')
      }
      return
    }
    if (k === 'KeyF' && this.panel && this.power < 0) {
      this.power = RELAY_SECONDS
      this.sound.effect('tick')
      this.emit('info', '升降台供电已接通　·　' + RELAY_SECONDS + ' 秒后可撤离')
      return
    }
    if ((k === 'KeyF' || k === 'KeyG') && this.near && !p.heal) {
      const box = this.near
      if (!this.unlock(box)) return
      if (box.name === '保险箱' && !box.unlocked) {
        box.auto = k === 'KeyG'
        return this.emit('decode', box)
      }
      this.search(box, k === 'KeyG')
    }
  }
  dropItem(id, meta) {
    const p = this.p
    let box = this.drops.find((b) => b.node && distance(b, p) < 1.25 && Math.abs(b.base - p.y) < 0.3)
    if (!box) {
      const node = this.crates[0].lid.parent.clone()
      node.traverse((o) => {
        if (o.isLineSegments) o.visible = false
      })
      node.scale.setScalar(0.47)
      node.position.set(p.x, p.y + 0.02, p.z)
      this.render.scene.add(node)
      box = { x: p.x, z: p.z, base: p.y, node, name: '地面物资', contents: [], revealed: 0, opened: true }
      this.drops.push(box)
    }
    box.contents.push(id)
    box.revealed++
    arrange([container(box)])
    Object.assign(box.layout.contents.at(-1), metadata(meta, 'raid'))
    box.node.visible = true
  }
  clearBoxTarget(box, empty = false) {
    for (const point of [this.via, ...this.queue, this.waypoint]) {
      if (point && this.crates[point.boxId] === box) {
        const current = point === this.via
        removeStop(this, point)
        const next = current && (this.via || this.selectedExit || this.waypoint)
        if (empty || next)
          this.emit('info', (empty ? '此处已空' : '已搜索经停物资') + (next ? '　·　继续下一段路线' : ''))
      }
    }
  }
  search(box, auto = false) {
    box.observed = true
    this.clearBoxTarget(box)
    if (openContainer(box)) {
      this.p.searches++
      if (box.shipment) this.p.shipments++
      this.sound.effect('open')
    }
    box.auto = auto
    if (auto && box.revealed === box.contents.length) return this.takeAll(box)
    this.emit('loot', box)
  }
  takeAll(box) {
    if (!box?.opened) return
    let count = 0
    for (let i = 0; i < box.revealed; ) {
      if (takeLoot(this.p, box, i, box.revision) === 'ok') count++
      else i++
    }
    if (count) this.sound.effect('pickup')
    this.emit(
      'info',
      count
        ? '已收取 ' + count + ' 件物资' + (box.revealed ? ' · 空间不足' : '')
        : box.revealed
          ? '没有足够的连续空格'
          : box.contents.length
            ? '仍在搜索'
            : '容器已空',
    )
  }
  use(i, key = 'bag') {
    const p = this.p,
      id = p[key][i]
    if (p.layout[key]?.[i]?.locked) return false
    if (id === 'plate') {
      if (p.armor >= p.maxArmor) return false
      p.armor = Math.min(p.maxArmor, p.armor + 35)
    } else if (id === 'ammo') p.reserve += 30
    else if (id === 'aid' || id === 'kit') p.meds += id === 'kit' ? 3 : 1
    else return false
    remove(personal(p)[key === 'bag' ? 0 : 3], i)
    this.sound.effect('equip')
    return true
  }
  movementIntent() {
    const p = this.p,
      key = (k) => (this.pressed.has(k) ? 1 : 0)
    const dx = key('KeyD') - key('KeyA'),
      dz = key('KeyW') - key('KeyS')
    const crouch = key('KeyC') || key('ControlLeft') || p.slide > 0
    const canAim = this.aiming && !p.slot && !p.reload && !p.switching && !p.heal && !p.slide
    const run =
      !this.firing &&
      !this.queued &&
      !p.fireBuffer &&
      (key('ShiftLeft') || key('ShiftRight')) &&
      dz > 0 &&
      !canAim &&
      !crouch &&
      !p.heal &&
      !p.reload &&
      p.stamina > (p.sprint > 0.75 ? 0 : 12)
    return {
      dx,
      dz,
      crouch,
      canAim,
      run,
      hold: !!(key('ShiftLeft') || key('ShiftRight')),
      busy: this.firing || this.queued,
      firing: this.firing,
      slideDir: this.slideDir,
    }
  }
  movePlayer(dt, intent = this.movementIntent()) {
    const p = this.p,
      phase = p.phase,
      inspection = p.inspecting,
      { crouch, run } = intent
    if (advanceMovement(p, this.world.solids, dt, intent)) {
      this.footstep(p, 0, 1.07, true)
      this.lastStep = phase
    }
    this.strideRate = dt ? (p.phase - phase) / dt : 0
    inspectionSound(inspection, p, this.contact)
    if (p.phase - this.lastStep > PI && p.ground && !p.slide) {
      this.lastStep = p.phase
      this.footstep(p, 0.16 * Math.sin(p.phase * 0.5), crouch ? 0.26 : run ? 1.06 : 0.68)
    }
    p.roll = damp(
      p.roll,
      (Number(this.pressed.has('KeyQ')) - Number(this.pressed.has('KeyE'))) * 0.114 -
        p.strafe * 0.019 * (1 - 0.6 * p.aim) -
        p.glide * 0.09,
      11,
      dt,
    )
  }
  camera(dt, correction) {
    const p = this.p,
      { cam, fill, uniforms } = this.render
    const s = this.profile.settings,
      m = s.motion * 0.01
    const pose = this.sampleGesture(p, this.time, this.simClock.remainder, this.strideRate, m)
    const bob = pose.bob
    const r = pose.head
    this.eyeHeight = damp(this.eyeHeight, p.y, p.ground ? 21 : 36, dt)
    cam.position.set(
      p.x + (correction?.x ?? 0),
      p.height + this.eyeHeight + Math.sin(p.phase * 2) * 0.028 * bob - 0.062 * p.land * m,
      p.z + (correction?.z ?? 0),
    )
    const lean = p.roll * 2.15
    const off = new V(-lean, 0, 0).applyAxisAngle(up, p.yaw)
    if (clearLine(cam.position, cam.position.clone().addScaledVector(off, 1.5), this.world.solids))
      cam.position.add(off)
    const aim = aimOffset(p)
    const clarity = gameStats(p.gear, p.moduleOn).shake
    cam.rotation.order = 'YXZ'
    cam.rotation.set(
      p.pitch + aim.y + r[0] + 0.003 * bob * Math.cos(pose.phase * 2) - p.land * 0.018 * m,
      p.yaw + aim.x + r[1] + Math.sin(pose.phase) * 0.0028 * bob,
      p.roll + r[2] + Math.cos(pose.phase) * bob * 0.008 + p.shake * m,
    )
    updateZoom(p, dt)
    const f = cameraFov(
      s.fov + p.sprint * 7 * m - p.aim * 21 + p.glide * 4 * m + p.kick * 0.79 * m * clarity + r[3],
      p.zoomRatio,
    )
    if (cam.fov !== f) {
      cam.fov = f
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
    this.world.terrain.update(p, this.time)
    const sun = this.render.sun
    const underground = clamp((-p.y - 0.5) / 4.4, 0, 1)
    this.render.ambient.intensity = 1.086 - 0.806 * underground
    sun.intensity = 4.36 * (1 - underground)
    if (Math.abs(sun.target.position.x - p.x) > 30 || Math.abs(sun.target.position.z - p.z) > 30) {
      const x = Math.round(p.x / 32) * 32,
        z = Math.round(p.z / 32) * 32
      sun.target.position.set(x, Math.max(0, p.y), z)
      sun.position.set(x - 69, 84 + Math.max(0, p.y), z + 43.5)
      sun.shadow.needsUpdate = true
    }
    const cover = shelter(p, buildings)
    this.cover = cover
    this.inside = cover > 0.48
    fill.intensity = damp(fill.intensity, 3.17 - 2.32 * cover, 5, dt)
    fill.position
      .set(-2.1, 2.9, 0.97)
      .applyQuaternion(cam.quaternion.clone().invert())
      .add(fill.target.position)
    this.render.arms.environmentRotation.set(-cam.rotation.x, 1.82 - p.yaw, 0, 'XYZ')
    uniforms.smear.value.set(
      (p.twist * 5 * clarity - p.swayX * 141) * m,
      (p.kick * 7 * clarity - p.swayY * 170) * m,
    )
    uniforms.exposure.value = damp(uniforms.exposure.value, 1 + 0.45 * cover, 4, dt)
    uniforms.outdoor.value = damp(uniforms.outdoor.value, 1 - cover, 5, dt)
    this.view.update(pose, pose.viewTime)
    const active = !pose.slot && (pose.reload || pose.inspecting || pose.inspectWeight)
    this.render.handMotion?.track(
      this.view.root,
      this.view.hand,
      pose.viewTime,
      active ? m * (1 - pose.aim) * pose.reloadBlend : 0,
    )
    this.view.effects.update(p, this.time, cam)
  }
  impact(pos, normal = false) {
    if (normal) this.decals.place(pos)
    for (let i = 0; i < 7; i++) {
      const o = this.sparks[this.pool++ % this.sparks.length]
      o.node.position.copy(pos)
      o.node.scale.setScalar(0.016 + Math.random() * 0.021)
      o.vel.set(Math.random() * 3 - 1.5, Math.random() * 2, Math.random() * 3 - 1.5)
      o.node.material.color.setHex(normal ? 0xffdf92 : 0xd8b69d)
      o.time = 0.08 + Math.random() * 0.18
      o.node.visible = true
    }
  }
  attack() {
    const p = this.p,
      cam = this.render.cam
    if (p.reload || p.heal || p.switching) return
    if (!p.slot && !p.ammo) {
      if (p.reserve > 0) this.command('KeyR')
      else {
        this.emit('info', '弹药耗尽 · 按 2 切换短刃')
        p.wait = 0.9
      }
      return
    }
    const event = createTrace(p, cam.position, p, this.world.solids, ++this.ordinal)
    this.traces.push(event)
    this.range?.recordShot()
    if (!p.slot)
      for (const g of this.enemies) {
        if (g.health > 0 && distance(p, g) < event.stats.sound && !g.alert) {
          g.alert = 3.3
          g.seen = { x: p.x, y: p.y, z: p.z }
          g.think = 0
        }
      }
    if (p.slot) {
      p.swing = 1
      p.wait = 0.55
      this.sound.effect('slash')
    } else {
      p.ammo--
      pulse(p, this.time)
      this.sound.fire(this.inside, p.burst, p.gear, p.moduleOn)
    }
  }
  updateTraces(dt) {
    if (!this.traces.length) return
    const pending = []
    for (const trace of this.traces) {
      const event = advanceTrace(trace, this.range?.targets ?? this.enemies, dt)
      if (!event) pending.push(trace)
      else if (event.to || event.wall) this.resolveTrace(event, trace)
    }
    this.traces = pending
  }
  resolveTrace(event, trace) {
    const { to: target, precise: head, at, distance: nearest, zone, points, armorPoints } = event
    const { dir } = trace
    const p = this.p
    this.impact(new V(at.x, at.y, at.z), !target)
    if (!target) return
    p.hit = 0.19
    p.precise = head
    if (target.trial) {
      const { healthLoss, armorLoss } = losses(target.hp, target.armor, points, armorPoints)
      target.hp -= healthLoss
      target.armor -= armorLoss
      p.eliminated = target.hp === 0
      this.range.recordHit({ target, zone, healthLoss, armorLoss, distance: nearest })
      this.sound.effect(p.eliminated ? 'kill' : 'hit')
      return
    }
    target.health -= points
    target.hit = 0.18
    target.reaction = head ? 1.38 : 0.85
    target.side = dir.x * Math.cos(target.facing) - dir.z * Math.sin(target.facing) > 0 ? 1 : -1
    target.alert = 6
    target.seen = { x: p.x, y: p.y, z: p.z }
    p.eliminated = target.health <= 0
    if (target.health <= 0) {
      this.sound.effect('kill')
      p.kills++
      this.emit('checkpoint')
      target.flash = 0
      this.emit('info', (head ? '精准命中' : '击败巡逻员') + '   /   ' + Math.round(nearest) + ' m')
      const drop = {
        x: target.x,
        z: target.z,
        base: target.y,
        opened: false,
        name: '巡逻背包',
        contents: roll('巡逻背包'),
      }
      target.drop = drop
      this.drops.push(drop)
    } else this.sound.effect('hit')
  }
  updateGuards(dt) {
    const p = this.p,
      boxes = this.world.solids,
      cam = this.render.cam
    for (const g of this.enemies) {
      if (distance(g, p) > 125 || (p.y < -4.8 && g.y >= 0 && distance(g, p) > 25)) {
        g.actor.rig.visible = g.actor.shadow.visible = g.actor.pack.visible = false
        g.alert = 0
        continue
      }
      g.actor.shadow.visible = true
      if (g.health <= 0) {
        g.down = Math.min(1, g.down + dt * 2.5)
        g.actor.animate(g)
        continue
      }
      const range = distance(g, p),
        bearing = Math.atan2(p.x - g.x, p.z - g.z)
      const origin = { x: g.x, y: g.y + 1.46, z: g.z }
      const seeing =
        range < (g.alert ? 36 : 23 - p.crouch * 5) &&
        (Math.abs(wrap(bearing - g.facing)) < 1.17 || range < (p.sprint > 0.5 ? 15 : 7) || g.alert > 0) &&
        clearLine(origin, cam.position, boxes)
      g.hit = Math.max(0, g.hit - dt)
      g.flash = Math.max(0, g.flash - dt)
      g.think -= dt
      if (seeing) {
        g.alert = 5.5
        g.seen = { x: p.x, y: p.y, z: p.z }
        g.facing += wrap(bearing - g.facing) * Math.min(1, dt * 9)
        g.wait -= dt
        if (g.wait <= 0 && Math.abs(wrap(bearing - g.facing)) < 0.16 && g.hit < 0.11) {
          g.flash = 0.087
          g.wait = 0.71 + Math.random() * 0.65
          const local = new V(g.x - p.x, 0, g.z - p.z).normalize().applyAxisAngle(up, -p.yaw)
          this.sound.effect('incoming', local.x, Math.min(0.83, 12 / range))
          if (Math.random() < 0.86 - range * 0.015 - 0.17 * p.sprint) {
            const damage = 11 + Math.round(Math.random() * 7),
              block = Math.min(p.armor, Math.ceil(damage * 0.71))
            p.armor -= block
            wearCost(p, block)
            p.hp = Math.max(0, p.hp - damage + block)
            p.pain = 0.45
            this.flashDir = Math.atan2(local.x, -local.z)
            this.sound.effect('hurt')
          } else this.impact(new V(p.x + Math.random(), p.y + 0.25, p.z - 0.65))
        }
      } else {
        g.alert = Math.max(0, g.alert - dt)
        g.wait = Math.max(g.wait, 0.58)
      }
      let moved = 0
      if (!seeing || range > 15) {
        const goal = g.alert && g.seen ? g.seen : g.way[g.index]
        if (distance(g, goal) < 0.67 && Math.abs(g.y - goal.y) < 1) {
          if (!g.alert) g.index = (g.index + 1) % g.way.length
          else if (!seeing) g.alert = 0
          g.think = 0
        }
        if (g.think <= 0 && !g.route[0]?.stair) {
          g.route = this.nav.route(g, goal)
          g.think = g.alert ? 0.6 : 2.65
        }
        while (g.route.length && distance(g, g.route[0]) < 0.16) g.route.shift()
        if (g.route.length) {
          const step = g.route[0],
            a = Math.atan2(step.x - g.x, step.z - g.z)
          if (!seeing) g.facing += wrap(a - g.facing) * Math.min(1, dt * 6)
          const speed = g.alert ? 2.59 : 1.38
          moved = move(g, Math.sin(a) * dt * speed, Math.cos(a) * dt * speed, boxes, 0.32)
          g.y = floorAt(g, boxes)
        }
      }
      g.speed = damp(g.speed, Math.min(1, moved / (dt * 2)), 12, dt)
      g.phase += moved * 3.65
      if (g.phase - g.step > PI && range < 13) {
        g.step = g.phase
        this.footstep(g, Math.sin(p.yaw - bearing), 0.44 / (1 + range * 0.17))
      }
      g.actor.animate(g)
    }
  }
  step(dt) {
    const p = this.p
    this.time += dt
    if (!this.trial) p.clock = Math.max(0, p.clock - dt)
    for (const name of ['pain', 'hit']) p[name] = Math.max(0, p[name] - dt)
    p.swayX = damp(p.swayX, 0, 11, dt)
    p.swayY = damp(p.swayY, 0, 11, dt)
    sample(p, this.time)
    p.swing = Math.max(0, p.swing - dt / 0.42)
    if (p.switching) {
      const prev = p.switching
      p.switching = Math.max(0, prev - dt / 0.34)
      if (prev > 0.5 && p.switching <= 0.5) p.slot = 1 - p.slot
    }
    if (advanceReload(p, dt, this.contact)) {
      const count = Math.min(p.magSize - p.ammo, p.reserve)
      p.ammo += count
      if (!this.trial) p.reserve -= count
    }
    if (p.heal) {
      p.heal = Math.max(0, p.heal - dt / 2.25)
      if (!p.heal) {
        p.meds--
        p.hp = Math.min(p.maxHp, p.hp + 55)
        this.emit('info', '急救完成')
      }
    }
    this.movePlayer(dt)
    this.camera(dt)
    const wants = advanceTrigger(p, dt, this.firing && canRepeat(p), this.queued)
    this.queued = false
    if (wants) {
      this.attack()
      // Resolve the hit against the displayed sight before applying the new impulse.
      sample(p, this.time)
      this.camera(0)
    }
    this.range?.step(dt)
    this.updateTraces(dt)
    this.updateGuards(dt)
    this.animateSparks(dt)
    if (this.trial) return
    syncRegister(this, dt)
    this.updateStops()
    this.updateNearby()
    if (this.power > 0) {
      this.power = Math.max(0, this.power - dt)
      if (this.power === 0) {
        this.emit('info', 'E　地下升降台已就绪')
        this.sound.effect('tick')
      }
    }
    this.panel = nearbyRelay(p, relays)
    const result = advanceExtraction(p, exits, this.power, dt)
    this.blocked = result.blocked
    if (result.tone) this.sound.effect('tick')
    if (result.finished) {
      this.running = false
      this.emit('finish', result.win)
    }
  }
  animateSparks(dt) {
    for (const spark of this.sparks) {
      if (!spark.node.visible) continue
      spark.time -= dt
      spark.node.visible = spark.time > 0
      spark.node.position.addScaledVector(spark.vel, dt)
      spark.vel.y -= dt * 8
    }
  }
  updateStops() {
    const p = this.p
    const via = this.via
    if (
      via &&
      !via.register &&
      via.desk == null &&
      via.boxId == null &&
      distance(via, p) < 3.2 &&
      Math.abs(p.y - via.y) < 1.3
    ) {
      removeStop(this, via)
      this.emit(
        'info',
        '已到经停点' + (this.via || this.selectedExit || this.waypoint ? '　·　继续下一段路线' : ''),
      )
    }
  }
  updateNearby() {
    const p = this.p
    this.near = null
    let best = Infinity
    for (const box of this.caseIndex.around(p, OBSERVATION_RADIUS).concat(this.drops)) {
      if (box.node) box.node.visible = hasLoot(box) && (!this.online || distance(p, box) < 32)
      if (!hasLoot(box) && (!box.trunk || box.observed)) continue
      const d = distance(p, box)
      const observe = box.trunk && !box.observed
      if (!inReach(p, box, this.world.solids, observe ? OBSERVATION_RADIUS : LOOT_RADIUS, d)) continue
      if (observe) {
        box.observed = true
        if (!hasLoot(box)) this.clearBoxTarget(box, true)
      }
      if (!hasLoot(box) || d >= LOOT_RADIUS) continue
      const priority = this.online ? interactionPriority(p, box, d) : d
      if (priority < best) {
        this.near = box
        best = priority
      }
    }
  }
  frame(dt) {
    if (this.running) {
      this.sound.location?.(this.p, this.cover)
      const steps = this.simClock.advance(dt, (delta) => {
        this.step(delta)
        return this.running
      })
      // Keep looking around responsive on displays faster than the room clock.
      if (!steps) this.camera(0)
    }
    for (const { exit, lamp, update } of this.world.signals) {
      const locked = exitStatus(exit, this.p, this.power)
      update(this.p, locked)
      lamp.color.setHex(locked ? 0xffa43d : 0x83ffb8)
      lamp.emissive.setHex(locked ? 0xff9124 : 0x41ffaf)
      lamp.emissiveIntensity = locked ? 1 + 0.47 * Math.sin(this.time * 4) : 2.1
    }
    for (const box of this.crates) {
      box.trunk.visible =
        distance(box, this.p) < 78 && Math.abs(this.p.y - box.base) < 40 && (this.p.y > -4 || box.base < 0)
      if (!box.trunk.visible) continue
      box.lid.rotation.x = damp(box.lid.rotation.x, box.opened ? -1.724 : 0, 10, dt)
      box.frame.visible = box === this.near && hasLoot(box)
      if (box.frame.visible) box.frame.material.opacity = 0.63 + 0.27 * Math.sin(4 * this.time)
      if (box.reader) {
        const signed = this.p.inspections?.includes(box.desk)
        box.reader.emissive.setHex(signed ? 0x29fb9c : 0xffa232)
        box.reader.color.setHex(signed ? 0x2faa88 : 0xff981a)
        box.reader.emissiveIntensity = signed ? 1 : 1.3 + 0.6 * Math.sin(this.time * 3)
      }
      box.led.visible = !this.trial && hasLoot(box)
    }
    this.world.dust.position.x = 1.9 * Math.sin(this.time * 0.37)
    this.world.dust.position.y = 0.34 * Math.cos(this.time * 0.61)
  }
}
