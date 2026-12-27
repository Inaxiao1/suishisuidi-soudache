import { issueRelief, reclaimRelief } from './relief.js'
import { usingRifle } from '../weaponSlots.js'
import { gameStats } from '../gameStats.js'
import { contentVersion } from '../../content/manifest.js'
import { beginRun, finishRun } from '../../application/expedition.js'
import { newPlayer } from '../player.js'
import { shotKey } from '../recoil.js'
import { advanceExtraction } from '../extraction.js'
import { advanceMovement, jump } from '../locomotion.js'
import { advanceSearch } from '../loot.js'
import { SpatialGrid } from '../spatial.js'
import { INPUT_TTL, MAX_QUEUE, PROTOCOL_VERSION, isCommand, idle } from '../protocol.js'
import { RAID_SECONDS, STEP, TICK_HZ } from '../timing.js'
import { stageGround } from './ground.js'
import { deployedCopies, fallenPack, interact, registerSearch } from './inventory.js'
import {
  initActions,
  resolveLanding,
  cancelInput,
  requestAction,
  advanceActions,
  advanceContact,
  sweepContacts,
  resolveContact,
} from './contest.js'
import { inReach, nearbyRelay, RELAY_SECONDS } from '../interaction.js'
import { snapshot } from './view.js'
import { makePatrols } from './patrols.js'
import { createRaiders } from './raiders.js'
import { clampArenaPosition } from '../../content/arena.js'
import { createArenaController } from './arena.js'
import { createArenaBot } from './arenaBot.js'
import { checkpointInteraction, deployRoster, publishResult } from './checkpoints.js'

export function createRoom({
  id,
  world,
  seed,
  capacity = 48,
  radius = 120,
  patrols = false,
  practice = false,
  arena = null,
  onArenaReward = null,
  onResult,
  onSearch,
  persist,
  persistAll,
  graceTicks = TICK_HZ * 10,
  durationTicks = RAID_SECONDS * TICK_HZ,
}) {
  if (typeof id !== 'string' || !id || id.length > 128 || !Number.isSafeInteger(seed))
    throw Error('invalid room identity')
  if (
    !arena &&
    ((practice && (persist || persistAll)) ||
      (persist != null && typeof persist !== 'function') ||
      (persistAll != null && (!persist || typeof persistAll !== 'function')))
  )
    throw Error('invalid storage hooks')
  if (
    ![capacity, graceTicks, durationTicks].every((n) => Number.isSafeInteger(n) && n > 0) ||
    !Number.isFinite(radius) ||
    radius <= 0
  )
    throw Error('invalid room limits')
  const { map, solids } = world
  const { manifest, boxes } = arena ? { manifest: null, boxes: [] } : world.populate(seed)
  const seats = new Map(),
    squads = new Map(),
    roster = [],
    users = new WeakSet(),
    byId = new Map()
  const state = {
    id,
    radius,
    traces: [],
    tick: 0,
    power: -1,
    actors: new SpatialGrid(),
    crates: new SpatialGrid(48),
  }
  for (const box of boxes) {
    if (!box.id || byId.has(box.id)) throw Error('duplicate room container')
    byId.set(box.id, box)
    state.crates.update(box)
  }
  let raiders
  let arenaBots
  let readyAt = -1
  let drops = 0
  const patrol = !arena && patrols ? makePatrols(state, solids, manifest) : null
  const arenaCtrl = arena
    ? createArenaController({
        config: arena,
        seed,
        roster,
        squads,
        state,
        onRoundReset: () => arenaBots?.resetAll(),
      })
    : null
  if (arenaCtrl) state.arena = arenaCtrl
  function addDrop(box) {
    if (!box) return
    do box.id = 'drop.' + ++drops
    while (byId.has(box.id))
    byId.set(box.id, box)
    state.crates.update(box)
  }
  const hello = Object.freeze({
    version: PROTOCOL_VERSION,
    contentVersion,
    room: id,
    hz: TICK_HZ,
    mapId: map.id,
    mapVersion: map.version,
    radius,
    ...(arenaCtrl ? { arena: true } : {}),
  })
  // Only trusted host code can admit a specific account and choose a spawn.
  // The profile is leased until the run ends. It never comes from a command.
  function admit(actor, profile, entry = 0, spawn, member) {
    if (state.tick !== 0 || roster.length >= capacity) throw Error('roster closed')
    if (persist && !persistAll && seats.size && !member?.raider) throw Error('multiplayer storage requires persistAll')
    if (
      typeof actor !== 'string' ||
      !actor ||
      actor.length > 80 ||
      (patrol && actor.startsWith('npc:')) ||
      roster.some((s) => s.p.id === actor) ||
      users.has(profile) ||
      profile.pending
    )
      throw Error('member already deployed or invalid')
    if (!Number.isInteger(entry) || !map.entries[entry]) throw Error('invalid spawn')
    const base = map.entries[entry]
    if (
      spawn &&
      (![spawn.x, spawn.z, spawn.y ?? 0, spawn.yaw ?? 0, spawn.pitch ?? 0].every(Number.isFinite) ||
        Math.abs(spawn.pitch ?? 0) > Math.PI / 2 ||
        !world.inside(spawn.x, spawn.z))
    )
      throw Error('invalid spawn')
    const p = newPlayer(profile, spawn ? { ...base, ...spawn } : base)
    if (spawn?.pitch != null) p.pitch = spawn.pitch
    initActions(p)
    p.id = actor
    p.shotKey = shotKey(id, actor)
    p.clock = durationTicks / TICK_HZ
    p.dispatch = manifest
    const before = !arenaCtrl && !member?.raider ? structuredClone(profile) : null
    if (arenaCtrl) p.runId = JSON.stringify([id, actor]) + '/arena'
    else beginRun(profile, p, JSON.stringify([id, actor]), map)
    if (!practice && !arenaCtrl && !member?.raider) issueRelief(profile, p)
    const seat = {
      before,
      deployed: deployedCopies(p),
      saving: null,
      profile,
      p,
      inventory: 0,
      blocked: '',
      nextCalibration: 0,
      searched: new Set(),
      focus: null,
      report: null,
      connected: false,
      expires: graceTicks,
      generation: 0,
      input: idle,
      inputUntil: 0,
      received: 0,
      ack: 0,
      receipts: [],
      queue: [],
    }
    if (member) {
      p.squadId = member.squadId
      seat.name = member.name
      if (!squads.has(p.squadId)) squads.set(p.squadId, [])
      seat.squad = squads.get(p.squadId)
      seat.squad.push(seat)
    }
    users.add(profile)
    roster.push(seat)
    state.actors.update(p)
    if (member?.raider) {
      // Simulated operators are real participants, never account or socket owners.
      p.raider = true
      if (arenaCtrl) {
        arenaBots ??= createArenaBot(world, seed, arenaCtrl.zone, arena.botRp)
        seat.driver = arenaBots.assign(seat)
      } else {
        raiders ??= createRaiders(world, seed, boxes)
        seat.driver = raiders(seat, member.objective)
      }
      seat.connected = true
      return
    }
    seats.set(actor, seat)
    return connect(actor)
  }
  function restoreProfile(profile, before) {
    for (const key of Object.keys(profile)) if (!Object.hasOwn(before, key)) delete profile[key]
    Object.assign(profile, before)
  }
  function withdraw(actor) {
    if (state.tick !== 0) throw Error('roster closed')
    const seat = seats.get(actor)
    if (!seat) return false
    stop(seat)
    seat.generation++
    seats.delete(actor)
    const index = roster.indexOf(seat)
    if (index >= 0) roster.splice(index, 1)
    if (seat.squad) {
      const i = seat.squad.indexOf(seat)
      if (i >= 0) seat.squad.splice(i, 1)
      if (!seat.squad.length) squads.delete(seat.p.squadId)
      seat.squad = null
    }
    state.actors.remove(seat.p)
    users.delete(seat.profile)
    if (seat.before) {
      restoreProfile(seat.profile, seat.before)
      seat.before = null
    }
    return true
  }
  function stop(seat) {
    seat.connected = false
    seat.expires = state.tick + graceTicks
    seat.focus = null
    seat.queue.length = 0
    seat.received = seat.ack
    seat.input = idle
    cancelInput(seat.p)
  }
  function connect(actor) {
    const seat = seats.get(actor)
    if (!seat) throw Error('unknown member')
    stop(seat)
    const generation = ++seat.generation
    seat.connected = true
    const live = () => seat.connected && generation === seat.generation
    return Object.freeze({
      hello,
      send(msg) {
        if (!live()) return 'disconnected'
        if (seat.report) return 'finished'
        if (seat.saving) return 'saving'
        if (!isCommand(msg) || msg.room !== id) return 'invalid'
        if (msg.seq <= seat.received) return 'duplicate'
        if (msg.seq !== seat.received + 1) return 'gap'
        if (seat.queue.length >= MAX_QUEUE) return 'busy'
        seat.received = msg.seq
        seat.queue.push({ ...msg })
        return 'queued'
      },
      read: (batch) => (live() ? snapshot(seat, state, batch) : null),
      close() {
        if (live()) stop(seat)
      },
    })
  }
  function endArena(seat, win, reason) {
    if (seat.report) return
    const summary = arenaCtrl.summaryFor(seat, win, reason)
    seat.report = {
      practice: true,
      arena: summary,
      runId: seat.p.runId,
      win,
      found: [],
      value: 0,
      reason: reason === 'forfeit' && win ? 'victory' : reason,
      seconds: Math.floor(state.tick / TICK_HZ),
    }
    state.actors.remove(seat.p)
    seat.focus = null
    seat.queue.length = 0
    seat.received = seat.ack
    if (!seat.driver && (summary.rewardCredits > 0 || summary.rank)) {
      onArenaReward?.(seat, summary.rewardCredits, win, summary)
    }
  }
  function end(seat, reason) {
    if (arenaCtrl) {
      if (reason === 'abandoned' || reason === 'disconnected') seat.forfeited = true
      endArena(seat, false, reason)
      return
    }
    if (seat.report) return
    const prior = persist && !seat.driver ? { ...seat.profile } : null
    reclaimRelief(seat.p)
    seat.report = practice
      ? { practice: true, runId: seat.p.runId, win: reason === 'extracted', found: [], value: 0 }
      : finishRun(seat.profile, seat.p, reason === 'extracted')
    if (!seat.report) throw Error('lost ownership of active run')
    seat.report.reason = reason
    seat.report.seconds = Math.floor(state.tick / TICK_HZ)
    if (!practice && !seat.driver) onResult?.(seat.profile, seat.p, seat.report)
    if (reason === 'extracted') seat.extractedAt = state.tick
    if (reason === 'eliminated' || reason === 'disconnected' || reason === 'abandoned') {
      addDrop(fallenPack(seat.p, solids))
    }
    state.actors.remove(seat.p)
    seat.focus = null
    seat.queue.length = 0
    seat.received = seat.ack
    if (persist && !seat.driver) publishResult(seat, persist, state.tick, prior)
  }
  function apply(seat, msg) {
    const { p } = seat
    if (arenaCtrl && !arenaCtrl.canAct(msg.type)) return 'denied'
    if (p.traversal && !['move', 'abandon', 'close'].includes(msg.type)) return 'denied'
    switch (msg.type) {
      case 'abandon':
        return 'ok'
      case 'move':
        seat.input = msg
        seat.inputUntil = state.tick + INPUT_TTL
        p.yaw = msg.yaw
        if (msg.pitch !== undefined) p.pitch = msg.pitch
        return 'ok'
      case 'module':
        if (!usingRifle(p) || !gameStats(p.gear, false, p.slot).hasModule) return 'denied'
        p.moduleOn = msg.active
        return 'ok'
      case 'jump':
        if (!jump(p, solids)) return 'denied'
        if (p.traversal) {
          cancelInput(p)
          seat.focus = null
          p.actionTick = state.tick
        }
        return 'ok'
      case 'slide':
      case 'switch':
      case 'fire':
      case 'heal':
      case 'reload': {
        const result = requestAction(p, msg, state.tick)
        if (result === 'ok') seat.focus = null
        return result
      }
      case 'relay':
        if (readyAt !== -1 || !nearbyRelay(p, map.relays)) return 'denied'
        readyAt = state.tick + RELAY_SECONDS * TICK_HZ
        return 'ok'
      default: {
        const focus = seat.focus
        let publish
        const prepare = item => {
          publish = stageGround(p, item, state.crates, solids, world.inside)
          return !!publish
        }
        const applyInteraction = () => interact(seat, msg, byId, solids, state.tick, prepare)
        const status = persist && !seat.driver
          ? checkpointInteraction(seat, msg, byId, persist, applyInteraction)
          : applyInteraction()
        // Ground loot becomes visible only once the inventory write succeeds.
        if (publish && status === 'ok') {
          const pile = publish(addDrop)
          if (!focus || focus.loose) seat.focus = pile
        }
        if (msg.type === 'open' && status === 'ok') {
          cancelInput(p)
          p.actionTick = state.tick
        }
        if (status === 'ok' && focus?.dynamic && !focus.contents.length) {
          byId.delete(focus.id)
          state.crates.remove(focus)
        }
        return status
      }
    }
  }
  function update(seat) {
    const { p } = seat
    if (arenaCtrl?.decided) return
    if (!seat.connected && state.tick >= seat.expires) {
      end(seat, 'disconnected')
      return
    }
    if (seat.driver) {
      const input = seat.driver(state)
      if (input) seat.outcome = apply(seat, input)
    }
    const msg = seat.queue.shift()
    if (msg) {
      const code = apply(seat, msg)
      seat.ack = msg.seq
      seat.receipts.push(Object.freeze({ seq: msg.seq, code }))
      if (seat.receipts.length > MAX_QUEUE) seat.receipts.shift()
      if (msg.type === 'abandon' && code === 'ok') end(seat, 'abandoned')
    }
    if (seat.report || seat.saving) return
    if (arenaCtrl?.phase === 'roundEnd') return
    if (advanceActions(p)) seat.inventory++
    const input = state.tick < seat.inputUntil ? seat.input : idle
    const frozen = !!arenaCtrl?.isFrozen()
    const crouch = !frozen && (input.crouch || p.slide > 0)
    const canAim = !frozen && !!input.aim && p.slot !== 1 && !p.reload && !p.switching && !p.heal && !p.slide
    const run =
      !frozen &&
      input.run &&
      input.dz > 0 &&
      !crouch &&
      !canAim &&
      !p.request &&
      !p.heal &&
      !p.reload &&
      p.stamina > (p.sprint > 0.75 ? 0 : 12)
    const x = p.x,
      z = p.z
    const previousY = p.y
    const landed = advanceMovement(p, solids, STEP, {
      dx: frozen ? 0 : input.dx,
      dz: frozen ? 0 : input.dz,
      run,
      crouch,
      canAim,
      hold: !frozen && !!input.hold,
      lean: frozen ? 0 : (input.lean ?? 0),
      slideDir: p.slideDir,
      firing: !frozen && !!p.request,
    })
    if (landed) p.landedAt = state.tick
    resolveLanding(p, state.tick, previousY)
    if (arenaCtrl) {
      clampArenaPosition(arenaCtrl.zone.bounds, p, x, z, previousY)
    } else if (!world.inside(p.x, p.z)) {
      p.x = x
      p.z = z
      p.vx = 0
      p.vz = 0
    }
    state.actors.update(p)
    if (!arenaCtrl) p.clock = (durationTicks - state.tick) / TICK_HZ
  }
  function finalize(seat, searching) {
    const { p } = seat
    const result = advanceExtraction(p, map.exits, state.power, STEP)
    seat.blocked = result.blocked
    if (result.finished) {
      end(seat, result.win ? 'extracted' : p.hp <= 0 ? 'eliminated' : 'timeout')
      return
    }
    if (seat.focus && (!byId.has(seat.focus.id) || !inReach(p, seat.focus, solids))) seat.focus = null
    p.searching = !!seat.focus
    registerSearch(seat, searching)
    if (!practice && !seat.driver && seat.focus) onSearch?.(seat, seat.focus)
  }
  function finalizeArenaMatch(winnerSquad, reason) {
    for (const seat of roster) {
      if (seat.report) continue
      const win = !!winnerSquad && arenaCtrl.squadOf(seat) === winnerSquad
      endArena(seat, win, win || !winnerSquad ? reason : 'eliminated')
    }
  }
  function step() {
    if (arenaCtrl?.finished) return
    if (!arenaCtrl && state.tick >= durationTicks && !roster.some((s) => s.saving)) return
    if (!state.tick) {
      if (arenaCtrl) {
        arenaCtrl.startRound(1)
        for (const seat of seats.values()) seat.before = null
      } else if (persist) deployRoster([...seats.values()], persist, persistAll)
      else for (const seat of seats.values()) seat.before = null
    }
    state.tick++
    const searching = new Set()
    const active = []
    // Stable, rotating arbitration. Two people cannot take the same copy,
    // nor speed up the same scan by keeping two windows open.
    for (let j = 0; j < roster.length; j++) {
      const seat = roster[(state.tick - 1 + j) % roster.length]
      if (seat.saving) {
        publishResult(seat, persist, state.tick)
        continue
      }
      if (!seat.report) update(seat)
      if (!seat.report && !seat.saving) active.push(seat)
    }
    state.power = readyAt < 0 ? -1 : Math.max(0, (readyAt - state.tick) / TICK_HZ)
    // Resolve all contacts on the same world state before extraction. A
    // same-tick exchange can eliminate both players without reviving either.
    if (arenaCtrl?.isFrozen()) {
      arenaCtrl.advance(finalizeArenaMatch)
      return
    }
    const contacts = []
    if (patrol) patrol.advance(new Set(active.map((s) => s.p)))
    for (const { p } of active) advanceContact(p, state, solids)
    sweepContacts(state, active, contacts)
    for (const hit of contacts) resolveContact(hit, state.tick)
    patrol?.collect(addDrop)
    if (arenaCtrl) {
      arenaCtrl.advance(finalizeArenaMatch)
      return
    }
    for (const seat of active) finalize(seat, searching)
    for (const box of searching) advanceSearch(box, STEP)
  }
  return Object.freeze({
    hello,
    admit,
    withdraw,
    connect,
    step,
    // The lobby may release a finished player while others are still in the
    // field. A pending storage retry is deliberately not a final result.
    settled: (actor) => !!seats.get(actor)?.report,
    get tick() {
      return state.tick
    },
    get active() {
      return roster.reduce((n, s) => n + Number(!s.driver && !s.report), 0)
    },
  })
}
