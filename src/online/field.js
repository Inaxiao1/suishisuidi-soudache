import { rucksack, textiles } from '../wardrobe.js'
import { Group, MeshBasicMaterial } from 'three'
import { batch, box, damp } from '../render.js'
import { syncRack } from '../kit.js'
import { usingRifle, advanceSwitch, slotKeys } from '../simulation/weaponSlots.js'
import { canRepeat, gameStats } from '../simulation/gameStats.js'
import { sightOrigin, createTrace, advanceTrace } from '../simulation/fieldEffects.js'
import { shotKey } from '../simulation/recoil.js'
import { inspectionSound, mechanismSound } from '../gesture.js'
import { advanceInspection, advanceTrigger, pulse, sample, SWING_SECONDS } from '../action.js'
import { advanceReload } from '../reload.js'
import { relays } from '../basin.js'
import { createPeerSounds } from './peerSounds.js'
import { nearbyRelay } from '../simulation/interaction.js'
import { createPrediction } from './prediction.js'
import { createPeers } from './peers.js'
import { clampArenaPosition } from '../content/arena.js'

// The local actor is a projection used by the view model and HUD. Only the
// room can change inventory, health, loot availability and settlement.
const own = [
  'characterId',
  'hp',
  'maxHp',
  'armor',
  'maxArmor',
  'maxStamina',
  'capacity',
  'meds',
  'reserve',
  'kills',
  'hits',
  'searches',
  'shipments',
  'inspections',
  'gear',
  'relief',
  'condition',
  'bag',
  'secured',
  'layout',
  'dispatch',
  'escape',
  'precise',
  'eliminated',
  'moduleOn',
  'shotsFired',
  'id',
]
const actions = ['ammoLevel', 'slot', 'switchTarget', 'ammo', 'otherAmmo', 'secondaryAmmo', 'magSize', 'reload', 'reloadTime', 'reloadEmpty', 'switching', 'heal']

function publicCrates(raid) {
  const indexed = new Map(raid.crates.map((c) => [c.id, c]))
  const dynamic = new Map()
  let prototype
  const spawn = (row) => {
    if (!prototype) {
      prototype = new Group()
      rucksack(prototype, textiles(), false)
      box(prototype, 0, -0.064, -0.154, 0.119, 0.013, 0.005, new MeshBasicMaterial({ color: 0x79ebc1 }))
      batch(prototype)
      prototype.scale.setScalar(1.34)
      prototype.rotation.order = 'YXZ'
      prototype.rotation.x = Math.PI / 2
    }
    const node = prototype.clone()
    raid.render.scene.add(node)
    node.position.set(row.x, row.base + 0.103, row.z)
    node.rotation.y = 0.7 * row.x
    const obj = { ...row, node, available: true }
    dynamic.set(row.id, obj)
    return obj
  }
  let visible = new Set()
  return (rows) => {
    const current = new Set()
    for (const row of rows) {
      const c = row.dynamic ? (dynamic.get(row.id) ?? spawn(row)) : indexed.get(row.id)
      if (!c) continue
      current.add(row.id)
      c.available = !row.empty
      c.opened = row.opened
      c.revision = row.revision
      c.shipment = row.shipment
      if (c.tag) c.tag.visible = c.shipment && !c.opened
    }
    for (const id of visible)
      if (!current.has(id)) {
        const drop = dynamic.get(id)
        if (drop) {
          drop.node.removeFromParent()
          dynamic.delete(id)
        } else {
          const c = indexed.get(id)
          c.available = false
          c.observed = false
          c.shipment = c.tag.visible = false
        }
      }
    raid.drops = [...dynamic.values()]
    visible = current
  }
}

export function createField(raid, send, info) {
  const { p, render, sound, world } = raid
  // The network projection uses the server's held reserve and grade only.
  // The server resolves instance overrides. Local pre-raid UIDs go stale after loot swaps.
  delete p.copySkins
  delete p.rounds
  delete p.magAmmo
  const peers = createPeers(render.scene, render.cam, world.solids)
  const prediction = createPrediction(p, world.solids, raid.slideDir)
  const publishCrates = publicCrates(raid)
  let last,
    lastInput = '',
    nextMove = 0,
    pendingAction = 0,
    lastEscape = 0,
    lastArenaRound = 0,
    lastArenaPhase = '',
    lastPrepSec = 0
  const sounds = createPeerSounds(raid)
  const visuals = []
  const pendingShots = []
  let visiblePlayers = []
  function accept(snapshot, reset = false) {
    const { self, ack, arena } = snapshot
    const prevArenaPhase = lastArenaPhase
    const prevArenaRound = lastArenaRound
    raid.arena = arena ?? null
    p.arenaBounds = arena?.bounds ?? null
    const roundChanged = !!arena && (reset || arena.round !== prevArenaRound || (arena.phase === 'prep' && prevArenaPhase !== 'prep'))
    if (arena) {
      if (arena.phase === 'prep') {
        const sec = Math.ceil(arena.phaseTimer)
        if (!roundChanged && sec !== lastPrepSec && sec > 0 && sec <= 3) sound.effect('tick')
        lastPrepSec = sec
      } else {
        lastPrepSec = 0
      }
      if (!reset && prevArenaPhase === 'prep' && arena.phase === 'fight') sound.effect('start')
      if (!reset && prevArenaPhase === 'fight' && arena.phase === 'roundEnd') {
        sound.effect(arena.lastWinner === arena.mySquad ? 'win' : 'lose')
      }
      lastArenaRound = arena.round
      lastArenaPhase = arena.phase
    } else {
      lastArenaRound = 0
      lastArenaPhase = ''
    }
    const hardReset = reset || roundChanged
    visiblePlayers = snapshot.players
    if (hardReset) {
      crouchedAtOpen = false
      visuals.length = 0
      peers.reset()
      if (arena) {
        p.hit = p.pain = p.swing = p.inspectWeight = p.inspecting = 0
        p.inspectRelease = p.inspectAge = p.swayX = p.swayY = 0
        raid.queued = false
      }
      sounds.clear()
      pendingAction = lastEscape = nextMove = 0
      lastInput = ''
      last = null
      raid.release()
      raid.simClock.reset()
      raid.eyeHeight = self.y
      p.shots.length = 0
      p.shotKey = shotKey(snapshot.room, snapshot.actor)
      p.lastShot = -10
      p.burst = p.wait = 0
      pendingShots.length = 0
      raid.visualCratesAt = -Infinity
      raid.visualCratesX = NaN
      raid.visualCratesZ = NaN
    }
    while (pendingShots.length && pendingShots[0] <= ack) pendingShots.shift()
    raid.profile.mission = self.mission ?? 0
    if (self.project) {
      raid.profile.goal = self.project.key
      raid.profile.baseLevels[self.project.key] = self.project.level
    } else raid.profile.goal = null
    if (last) {
      if (self.inspections?.length > last.inspections?.length) info(raid.practice ? '训练已登记，本局不签发验收单' : '验收已登记，成功撤离后签发验收单')
      if (self.hurtTick > last.hurtTick) {
        p.pain = 0.45
        if (self.fallLoss) info('坠落受伤　生命 −' + self.fallLoss)
        else raid.flashDir = self.hurtAngle
        sound.effect('hurt')
      }
      if (self.heal && !last.heal && self.inventory !== last.inventory) sound.effect('heal')
      if (self.hitTick > last.hitTick) {
        p.hit = 0.19
        sound.effect(self.eliminated ? 'kill' : 'hit')
        if (self.eliminated && !arena) info('已击败干员，可搜索遗留背包')
      }
      if (self.inventory !== last.inventory && self.bag.length > last.bag.length) sound.effect('pickup')
      if (self.power === 0 && last.power > 0) info('地下升降台已就绪')
      if (Math.floor(self.escape) > lastEscape) sound.effect('tick')
    }
    lastEscape = Math.floor(self.escape)
    for (const k of own) p[k] = self[k]
    if (!last || self.inventory !== last.inventory) {
      if (self.cosmetics) {
        Object.assign(p.collection, self.cosmetics)
        p.finish = self.finish
        p.livery = self.livery
        p.wornSkins = self.wornSkins
        p.slotSkins = self.slotSkins
      }
      syncRack(p)
    }
    if (ack >= pendingAction) {
      for (const k of actions) {
        // Do not back up the presentation clock for a sound cue already played.
        if (k === 'reload' && p.reload && self.reload && Math.abs(p.reload - self.reload) < 0.08) {
          p.reload = Math.min(p.reload, self.reload)
        } else p[k] = self[k]
      }
    }
    p.clock = self.remaining
    raid.power = self.power
    raid.blocked = self.blocked
    raid.manifest = self.dispatch
    prediction.accept(snapshot, hardReset)
    publishCrates(snapshot.containers)
    peers.push(snapshot)
    sounds.sample(snapshot)
    last = self
    raid.updateNearby(true)
    raid.panel = !raid.arena && nearbyRelay(p, relays)
  }
  function transmit(input, force = false) {
    const fields = {
      dx: input.dx,
      dz: input.dz,
      crouch: !!input.crouch,
      run: !!input.run,
      yaw: p.yaw,
      pitch: p.pitch,
      aim: !!input.canAim,
      hold: !!input.hold,
      lean: input.lean || 0,
    }
    // Analogue stick motion changes every display frame. Send direction
    // samples at the usual 20 Hz, still flushing starts, stops and actions.
    const key = [Math.sign(fields.dx), Math.sign(fields.dz), fields.crouch, fields.run, fields.aim, fields.hold, fields.lean].join('|')
    if (!force && lastInput === key && raid.time < nextMove) return
    if (send('move', fields)) {
      lastInput = key
      nextMove = raid.time + 0.05
    }
  }
  let crouchedAtOpen = false
  function stop(looting = false) {
    crouchedAtOpen = looting && !p.slide && (p.crouch > 0.5 || !!raid.movementIntent().crouch)
    raid.release()
    if (last) transmit({ dx: 0, dz: 0, crouch: crouchedAtOpen }, true)
  }
  function command(key) {
    if (p.traversal) return
    if (raid.arena && raid.arena.phase !== 'fight' && !['KeyI', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(key))
      return
    if (key === 'KeyI' || key === 'KeyX') return raid.command(key)
    if (key === 'KeyL') {
      if (!usingRifle(p) || !gameStats(p.gear, false, p.slot).hasModule) return info('当前装备没有可切换的设备')
      return send('module', { active: !p.moduleOn })
    }
    if (key === 'Space') {
      // Flush the facing direction before the edge query, including a stationary turn.
      transmit(raid.movementIntent(), true)
      const seq = send('jump')
      if (seq) {
        raid.command(key)
        prediction.impulse(seq, 'jump')
      }
      return
    }
    if ((key === 'KeyC' || key === 'ControlLeft') && p.sprint > 0.63 && p.ground && !p.slide) {
      const seq = send('slide')
      if (seq) {
        raid.command(key)
        prediction.impulse(seq, 'slide')
      }
      return
    }
    const slot = slotKeys.indexOf(key)
    const type = slot >= 0 ? 'switch' : { KeyH: 'heal', KeyR: 'reload' }[key]
    if (!type) return
    if (type === 'heal' && !p.meds && p.hp < p.maxHp && !p.heal && !p.reload && !p.switching) {
      // Never auto-open a locked supply or spend something in the safe.
      const index = p.bag.findIndex((id, i) => (id === 'aid' || id === 'kit') && !p.layout.bag[i].locked)
      if (index >= 0 && last) return send('use', { key: 'bag', index, inventory: last.inventory })
    }
    const seq = send(type, type === 'switch' ? { slot } : undefined)
    if (seq) {
      pendingAction = seq
      raid.command(key)
    }
  }
  function playAction() {
    if (raid.arena && raid.arena.phase !== 'fight') return
    if (p.slot !== 1 && !p.ammo) {
      if (p.reserve) command('KeyR')
      else {
        info('弹药耗尽')
        p.wait = 0.6
      }
      return
    }
    const seq = send('fire', { yaw: p.yaw, pitch: p.pitch })
    if (!seq) return
    // Count every unacknowledged shot and the one accepted but still cooling
    // down on the server. Never reuse a scatter sample between snapshots.
    pendingShots.push(seq)
    const ordinal = (p.shotsFired ?? 0) + Number(!!last?.queuedFire) + pendingShots.length
    visuals.push(createTrace(p, sightOrigin(p, world.solids), p, world.solids, ordinal))
    if (p.slot === 1) {
      p.swing = 1
      p.wait = 0.55
      sound.effect('slash')
    } else {
      pulse(p, raid.time, ordinal)
      sound.fire(raid.inside, p.burst, p.gear, p.moduleOn, p.slot)
    }
  }
  function updateVisuals(dt) {
    // Only the room owns inventory, player health and hit confirmation.
    for (let i = visuals.length - 1; i >= 0; i--) {
      const result = advanceTrace(visuals[i], visiblePlayers, dt)
      if (!result) continue
      if (result.wall) raid.impact(render.cam.position.clone().copy(result.at), true)
      visuals.splice(i, 1)
    }
  }
  function step(dt) {
    raid.time += dt
    mechanismSound(p,raid.time,dt,raid.contact)
    p.pain = Math.max(0, p.pain - dt)
    p.hit = Math.max(0, p.hit - dt)
    p.swayX = damp(p.swayX, 0, 11, dt)
    p.swayY = damp(p.swayY, 0, 11, dt)
    p.swing = Math.max(0, p.swing - dt / SWING_SECONDS)
    p.heal = Math.max(0, p.heal - dt / 2.25)
    advanceSwitch(p, dt)
    advanceReload(p, dt, raid.contact)
    const rawIntent = raid.movementIntent()
    if (crouchedAtOpen) rawIntent.crouch = true
    const input = raid.arena && raid.arena.phase !== 'fight'
      ? { ...rawIntent, dx: 0, dz: 0, run: false, crouch: false, canAim: false, hold: false, lean: 0 }
      : rawIntent
    transmit(input)
    if (prediction.ahead < 12) {
      const px = p.x, pz = p.z, py = p.y
      raid.movePlayer(dt, input)
      if (p.arenaBounds) clampArenaPosition(p.arenaBounds, p, px, pz, py)
      prediction.record(input)
    } else {
      // Inspection belongs to this screen. A full prediction buffer can
      // pause walking, but should not repeat the same partial wrist frame.
      const before = p.inspecting
      raid.strideRate = 0
      advanceInspection(p, dt, input.busy || input.run || input.canAim || p.slide > 0)
      inspectionSound(before, p, raid.contact)
    }
    sample(p, raid.time)
    const wants = advanceTrigger(p, dt, raid.firing && canRepeat(p), raid.queued)
    raid.queued = false
    if (wants) playAction()
    updateVisuals(dt)
    sample(p, raid.time)
    raid.animateSparks(dt)
  }
  function frame(dt, now, live) {
    if (live) {
      raid.simClock.advance(dt, step)
      raid.updateStops()
      raid.updateNearby()
      raid.panel = !raid.arena && nearbyRelay(p, relays)
      sound.location(p, raid.cover)
    }
    raid.camera(dt, prediction.camera(dt))
    const rows = peers.frame(now)
    // Raid.running stays false so this only animates scenery and containers.
    raid.frame(dt)
    return rows
  }
  return { accept, stop, frame, command, clear: () => peers.clear() }
}
