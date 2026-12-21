import { compactGraphics } from './device.js'
import { ammunition } from './content/ammunition.js'
import { canReload, fillMagazine, openAmmo, refreshAmmo } from './simulation/ammo.js'
import { poseSearchObject, updateSearchObject } from './searchObjects.js'
import { sightFov, switchView, updateZoom } from './opticView.js'
import { ledgeContact, traversalPose } from './simulation/traversal.js'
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
import { createFrameClock, TICK_HZ } from './simulation/timing.js'
import { atRegister, syncDuration, syncRegister } from './register.js'
import { shelter, stepSurface } from './acoustics.js'
import { removeStop } from './paths.js'
import { dispatch, loadCases, escortLoops, chance } from './dispatch.js'
import { entries, relays, exitStatus } from './basin.js'
import { impacts } from './impacts.js'
import { container, personal, remove, arrange, metadata } from './cargo.js'
import * as T from 'three'
import { PI, V, damp, clamp, mesh } from './render.js'
import { advanceTrigger, inspect, pulse, sample, SWING_SECONDS } from './action.js'
import { wearCost, syncRack } from './kit.js'
import { createTrialRange } from './trialRange.js'
import { usingRifle, startSwitch, advanceSwitch, slotKeys } from './simulation/weaponSlots.js'
import { gameStats, canRepeat } from './simulation/gameStats.js'
import { aimOffset, sightOrigin, sightPitch, createTrace, advanceTrace, losses } from './simulation/fieldEffects.js'
import { advanceCarry } from './sprintPose.js'
import { reloadLength, advanceReload } from './reload.js'
import { createGestureSampler, inspectionSound, mechanismSound } from './gesture.js'
import { firstPerson } from './actors.js'
import { buildings, exits } from './world.js'
import { move, navigation, floorAt, clearLine, rayBlock, newPlayer, distance, roll, items } from './rules.js'

import { patrols } from './content/maps/patrols.js'
const up = new V(0, 1, 0)
const invCamQ = new T.Quaternion()
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export class Raid {
  constructor(render, world, profile, sound, emit) {
    Object.assign(this, { render, world, profile, sound, emit, online: true })
    this.sampleGesture = createGestureSampler()
    this.contact = (id, level, pan) => this.sound.contact(id, level, pan, this.inside)
    this.nav = world.preview ? null : navigation(world.solids)
    this.view = firstPerson(render.arms, render.eye)
    this.guards = []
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
      trial && preview ? { ...this.profile, gear: { ...preview } } : this.profile
    this.p = newPlayer(source, trial ? this.world.entrance : entries[this.entry])
    if (trial) {
      this.p.shotKey = Math.floor(Math.random() * 4294967296)
      syncRack(this.p)
      this.p.pitch = this.world.entrance.pitch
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
    this.stick = null
    this.pressed = new Set()
    this.time = 0
    this.strideRate = 0
    this.render.handMotion?.reset()
    this.running = false
    this.firing = false
    this.aiming = false
    this.queued = false
    this.near = null
    this.nearbyAt = -Infinity
    this.nearbyX = this.nearbyY = this.nearbyZ = NaN
    this.nearbyYaw = NaN
    this.visualCrates = []
    this.visualCratesAt = -Infinity
    this.visualCratesX = NaN
    this.visualCratesZ = NaN
    this.visualDropsCount = -1
    this.landingStep = 0
    this.carry = this.carryRate = 0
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
      poseSearchObject(c, c.opened ? 1 : 0)
      if (c.trunk) c.trunk.visible = false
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
    this.stick = null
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
    const opts = person === this.p ? { inside: this.inside } : null
    const g = Math.min(1, gain)
    if (landing) this.sound.effect('land', pan, (surface === 'splash' ? 0.36 : 0.62) * g, opts)
    if (!landing || surface !== 'step') this.sound.effect(surface, pan, landing ? g * 0.44 : gain, opts)
  }
  command(k) {
    const p = this.p
    if (k === 'KeyX') {
      if (switchView(p)) this.sound.effect('menu')
      return
    }
    if (k === 'KeyG' && this.range) {
      this.traces.length = 0
      this.range.reset()
      return
    }
    if (k === 'KeyL' && !this.online) {
      if (!usingRifle(p) || !gameStats(p.gear, false, p.slot).hasModule)
        return this.emit('info', '当前装备没有可切换的设备')
      p.moduleOn = !p.moduleOn
      this.emit('info', p.moduleOn ? '镭射已开启' : '镭射已关闭')
      return
    }
    if (p.traversal) return
    if (k === 'Space' && jump(p, this.world.solids)) {
      if (p.traversal) this.sound.effect('rustle')
      else this.footstep(p, 0, 0.42)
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
      p.slot !== 1 &&
      (p.rounds && !this.trial ? canReload(p) : p.ammo < p.magSize && p.reserve > 0) &&
      !p.reload &&
      !p.heal &&
      !p.switching
    ) {
      p.reloadEmpty = !p.ammo
      p.reloadTime = reloadLength(p.reloadEmpty)
      p.reload = 1
    }
    if (k === 'Digit1' && !p.gear.weapon) return this.emit('info', '主武器栏为空')
    if (k === 'Digit3' && !p.gear.sidearm) return this.emit('info', '手枪栏为空')
    if (k === 'Digit4' && !p.gear.secondary) return this.emit('info', '副武器栏为空')
    if (startSwitch(p, slotKeys.indexOf(k))) this.sound.effect('equip')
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
      // The fixed map container has become a movable drop.
      node.matrixAutoUpdate = true
      node.children[2].visible = false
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
    } else if (ammunition[id]) {
      if (!openAmmo(p, id)) return false
    } else if (id === 'aid' || id === 'kit') p.meds += id === 'kit' ? 3 : 1
    else return false
    remove(personal(p)[key === 'bag' ? 0 : 3], i)
    refreshAmmo(p)
    this.sound.effect('equip')
    return true
  }
  movementIntent() {
    const p = this.p,
      key = (k) => (this.pressed.has(k) ? 1 : 0)
    const dx = this.stick?.dx ?? key('KeyD') - key('KeyA'),
      dz = this.stick?.dz ?? key('KeyW') - key('KeyS')
    const crouch = key('KeyC') || key('ControlLeft') || p.slide > 0
    const canAim = this.aiming && p.slot !== 1 && !p.reload && !p.switching && !p.heal && !p.slide
    const run =
      !this.firing &&
      !this.queued &&
      !p.fireBuffer &&
      (this.stick?.run || key('ShiftLeft') || key('ShiftRight')) &&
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
      lean: key('KeyQ') - key('KeyE'),
      hold: !!(key('ShiftLeft') || key('ShiftRight')),
      busy: this.firing || this.queued,
      firing: this.firing,
      slideDir: this.slideDir,
    }
  }
  movePlayer(dt, intent = this.movementIntent()) {
    const p = this.p,
      phase = p.phase,
      striding = p.ground && !p.slide && !p.traversal,
      inspection = p.inspecting,
      { crouch, run } = intent
    const previous = p.traversal
    const landed = advanceMovement(p, this.world.solids, dt, intent)
    if (previous && p.traversal && previous.step < previous.ticks * 0.22 && p.traversal.step >= previous.ticks * 0.22)
      this.sound.effect('step', 0, 0.3, { inside: this.inside })
    if (landed || (previous && !p.traversal && p.ground)) {
      // The landing already voices the closest footfall, even just before a crossing.
      this.landingStep = Math.round(p.phase / PI)
      this.footstep(p, 0, landed ? 0.72 : 0.42, landed)
    }
    this.strideRate = dt ? (p.phase - phase) / dt : 0
    const carry = this.carry ?? 0
    this.carry = advanceCarry(carry, dt, p, intent)
    this.carryRate = dt ? (this.carry - carry) / dt : 0
    inspectionSound(inspection, p, this.contact)
    // Use absolute half-strides so the fraction past each contact is never lost.
    const step = Math.floor(p.phase / PI)
    if (striding && p.ground && !p.slide && step > Math.floor(phase / PI) && step !== this.landingStep)
      this.footstep(p, step % 2 ? 0.16 : -0.16, crouch ? 0.14 : run ? 0.56 : 0.36)
  }
  camera(dt, correction) {
    const p = this.p,
      { cam, fill, uniforms } = this.render
    const s = this.profile.settings,
      m = s.motion * 0.01
    const pose = this.sampleGesture(p, this.time, this.simClock.remainder, this.strideRate, m)
    const carry = clamp(this.carry + this.carryRate * this.simClock.remainder, 0, 1)
    pose.carry = carry * carry * (3 - 2 * carry)
    const bob = pose.bob * (1 - 0.42 * pose.carry)
    const r = pose.head
    const climb = p.traversal
    if (climb) {
      const t = Math.min(1, (climb.step + this.simClock.remainder * TICK_HZ) / climb.ticks)
      const { press, knee } = traversalPose(t)
      const high = clamp(climb.top - climb.y - 0.88, 0, 0.78)
      const load = Math.sin(PI * clamp((t - 0.12) / 0.24, 0, 1))
      r[0] -= (press * (0.37 - 0.31 * high) + 0.071 * load - 0.098 * knee) * m
      r[2] += (0.066 * knee - 0.029 * press - 0.034 * load) * m
      r[3] += (2.3 * knee - 1.4 * load) * m
      pose.climbTime = t
    }
    this.eyeHeight = damp(this.eyeHeight, p.y, p.ground ? 21 : 36, dt)
    const eye = sightOrigin(p, this.world.solids)
    cam.position.set(
      eye.x + (correction?.x ?? 0),
      p.height + this.eyeHeight + Math.sin(pose.phase * 2) * 0.028 * bob - 0.062 * p.land * m,
      eye.z + (correction?.z ?? 0),
    )
    const aim = aimOffset(pose)
    const clarity = gameStats(p.gear, p.moduleOn, p.slot).shake
    cam.rotation.order = 'YXZ'
    cam.rotation.set(
      sightPitch(p.pitch + aim.y) + r[0] + 0.003 * bob * Math.cos(pose.phase * 2) - p.land * 0.018 * m,
      p.yaw + aim.x + r[1] + Math.sin(pose.phase) * 0.0028 * bob,
      p.roll + r[2] + Math.cos(pose.phase) * bob * 0.008 + pose.shake * m,
    )
    updateZoom(p, dt)
    const widening = p.slot === 1 ? p.sprint * 7 : pose.carry * 5.5
    const f = sightFov(
      s.fov + widening * m + p.glide * 4 * m + pose.kick * (0.79 - 0.56 * p.aim) * m * clarity + r[3],
      p.aim,
      p.zoomRatio,
    )
    if (cam.fov !== f) {
      cam.fov = f
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
    if (climb) {
      // Project the lip into the independently rendered hand camera.
      const grip = new V().copy(ledgeContact(climb))
      cam.worldToLocal(grip)
      const ratio = Math.tan(this.render.eye.fov * PI / 360) / Math.tan(cam.fov * PI / 360)
      pose.contactPoint = grip.set(grip.x * ratio, grip.y * ratio, grip.z)
    }
    this.world.terrain.update(p, this.time)
    const sun = this.render.sun
    const underground = clamp((-p.y - 0.5) / 4.4, 0, 1)
    this.render.ambient.intensity = this.world.preview ? 0.42 : 1.086 - 0.806 * underground
    sun.intensity = this.world.preview ? 0 : 4.36 * (1 - underground)
    if (Math.abs(sun.target.position.x - p.x) > 36 || Math.abs(sun.target.position.z - p.z) > 36) {
      const x = Math.round(p.x / 32) * 32,
        z = Math.round(p.z / 32) * 32
      sun.target.position.set(x, Math.max(0, p.y), z)
      sun.position.set(x - 69, 84 + Math.max(0, p.y), z + 43.5)
      sun.shadow.needsUpdate = true
    }
    const cover = this.world.preview ? 1 : shelter(p, buildings)
    this.cover = cover
    this.inside = cover > 0.48
    fill.intensity = damp(fill.intensity, 3.17 - 2.32 * cover, 5, dt)
    fill.position
      .set(-2.1, 2.9, 0.97)
      .applyQuaternion(invCamQ.copy(cam.quaternion).invert())
      .add(fill.target.position)
    this.render.arms.environmentRotation.set(-cam.rotation.x, 1.82 - p.yaw, 0, 'XYZ')
    uniforms.smear.value.set(
      (pose.twist * (5 - 3.5 * p.aim) * clarity - p.swayX * 141) * m,
      (pose.kick * (7 - 4.5 * p.aim) * clarity - p.swayY * 170) * m,
    )
    uniforms.exposure.value = this.world.preview ? 1.04 : damp(uniforms.exposure.value, 1 + 0.45 * cover, 4, dt)
    uniforms.outdoor.value = this.world.preview ? 0 : damp(uniforms.outdoor.value, 1 - cover, 5, dt)
    this.view.update(pose, pose.viewTime)
    const handling = pose.reload || pose.inspecting || pose.inspectWeight
    const shutter = handling ? pose.reloadBlend : 0.46 * pose.carry
    this.render.handMotion?.track(
      this.view.root,
      this.view.hand,
      pose.viewTime,
      pose.slot === 1 ? 0 : m * (1 - pose.aim) * shutter,
    )
    this.view.effects.update(pose, pose.viewTime, cam)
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
    const p = this.p
    if (p.reload || p.heal || p.switching) return
    if (p.slot !== 1 && !p.ammo) {
      if (p.reserve > 0) this.command('KeyR')
      else {
        this.emit('info', '弹药耗尽 · 按 2 切换短刃')
        p.wait = 0.9
      }
      return
    }
    const event = createTrace(p, sightOrigin(p, this.world.solids), p, this.world.solids, ++this.ordinal)
    this.traces.push(event)
    this.range?.recordShot()
    if (p.slot !== 1)
      for (const g of this.enemies) {
        if (g.health > 0 && distance(p, g) < event.stats.sound && !g.alert) {
          g.alert = 3.3
          g.seen = { x: p.x, y: p.y, z: p.z }
          g.think = 0
        }
      }
    if (p.slot === 1) {
      p.swing = 1
      p.wait = 0.55
      this.sound.effect('slash')
    } else {
      p.ammo--
      pulse(p, this.time, this.ordinal)
      this.sound.fire(this.inside, p.burst, p.gear, p.moduleOn, p.slot)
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
      const { healthLoss, armorLoss } = losses(target.hp, target.armor, points, armorPoints, event.ammoLevel)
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
      this.emit('info', (head ? '精准命中' : '击败巡逻员') + ' · ' + Math.round(nearest) + ' m')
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
        clearLine(origin, cam.position, boxes, true)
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
        this.footstep(g, Math.sin(p.yaw - bearing), 0.56 / (1 + range * 0.16))
      }
      g.actor.animate(g)
    }
  }
  step(dt) {
    const p = this.p
    this.time += dt
    mechanismSound(p,this.time,dt,this.contact)
    if (!this.trial) p.clock = Math.max(0, p.clock - dt)
    for (const name of ['pain', 'hit']) p[name] = Math.max(0, p[name] - dt)
    p.swayX = damp(p.swayX, 0, 11, dt)
    p.swayY = damp(p.swayY, 0, 11, dt)
    sample(p, this.time)
    p.swing = Math.max(0, p.swing - dt / SWING_SECONDS)
    advanceSwitch(p, dt)
    if (advanceReload(p, dt, this.contact)) {
      if (this.trial) p.ammo = p.magSize
      else fillMagazine(p)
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
  updateNearby(force = false) {
    const p = this.p
    if (!force && this.online) {
      const moved = !Number.isFinite(this.nearbyX) ||
        (p.x - this.nearbyX) ** 2 + (p.y - this.nearbyY) ** 2 + (p.z - this.nearbyZ) ** 2 >= 0.0256
      const turned = !Number.isFinite(this.nearbyYaw) || Math.abs(wrap(p.yaw - this.nearbyYaw)) >= 0.12
      if (!moved && !turned && this.time - this.nearbyAt < 0.05) return
    }
    this.nearbyAt = this.time
    this.nearbyX = p.x
    this.nearbyY = p.y
    this.nearbyZ = p.z
    this.nearbyYaw = p.yaw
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
    // Search containers are individual animated objects. Restrict the per-frame
    // pose and material work to the nearby ring instead of scanning the full map.
    // Only refresh the ring on spawn/reset, >=4m displacement, drop changes, or 4 Hz.
    const lowRange = compactGraphics || this.render.lowQuality
    const crateVisible = lowRange ? 36 : 46
    const crateQuery = lowRange ? 44 : 54
    const crateMoved =
      !Number.isFinite(this.visualCratesX) ||
      (this.p.x - this.visualCratesX) ** 2 + (this.p.z - this.visualCratesZ) ** 2 >= 16
    if (
      this.visualCratesAt === -Infinity ||
      crateMoved ||
      this.drops.length !== this.visualDropsCount ||
      this.time - this.visualCratesAt >= 0.25
    ) {
      for (const box of this.visualCrates) if (box.trunk) box.trunk.visible = false
      this.visualCrates = this.caseIndex.around(this.p, crateQuery)
      this.visualCrates.push(...this.drops)
      this.visualCratesAt = this.time
      this.visualCratesX = this.p.x
      this.visualCratesZ = this.p.z
      this.visualDropsCount = this.drops.length
    }
    for (const box of this.visualCrates) {
      if (!box.trunk) continue
      box.trunk.visible =
        distance(box, this.p) < crateVisible &&
        Math.abs(this.p.y - box.base) < 40 &&
        (this.p.y > -4 || box.base < 0)
      if (!box.trunk.visible) continue
      updateSearchObject(box, dt)
      box.frame.visible = box === this.near && hasLoot(box)
      if (box.reader) {
        const signed = this.p.inspections?.includes(box.desk)
        box.reader.emissive.setHex(signed ? 0x29fb9c : 0xffa232)
        box.reader.color.setHex(signed ? 0x2faa88 : 0xff981e)
        box.reader.emissiveIntensity = signed ? 1 : 1.3 + 0.6 * Math.sin(this.time * 3)
      }
      box.led.visible = !this.trial && hasLoot(box)
    }
    this.world.dust.position.x = 1.9 * Math.sin(this.time * 0.37)
    this.world.dust.position.y = 0.34 * Math.cos(this.time * 0.61)
  }
}
