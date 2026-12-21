import {
  ARENA_DEFAULTS,
  ARENA_REWARDS,
  buildArenaGear,
  pickArenaLoadouts,
  pickArenaZone,
} from '../../content/arena.js'
import { ARENA_START_RP, calculateArenaRankDelta, rankOf } from '../../content/rank.js'
import { armorBonus } from '../../kitCatalog.js'
import { actionState } from '../../action.js'
import { initAmmo } from '../ammo.js'
import { loadWeapons } from '../weaponSlots.js'
import { idle } from '../protocol.js'
import { STEP, TICK_HZ } from '../timing.js'

const PREP_ALLOWED = new Set(['move', 'abandon', 'switch', 'module'])
const FIGHT_ALLOWED = new Set([...PREP_ALLOWED, 'jump', 'slide', 'fire', 'reload', 'heal'])

export function applyArenaLoadout(p, preset) {
  const gear = buildArenaGear(preset)
  p.gear = gear
  p.gearUids = {}
  p.gearFound = {}
  p.carrierLayout = null
  p.fallStart = undefined
  p.precise = false
  p.slideDir = { x: 0, z: 0 }
  p.condition = { helmet: 100, vest: 100 }
  p.armorBase = 0
  const prot = armorBonus(gear, p.condition)
  p.armor = prot
  p.maxArmor = prot
  p.hp = p.maxHp
  p.stamina = p.maxStamina
  p.meds = preset.meds ?? 2
  Object.assign(p, loadWeapons(gear), actionState(gear))
  p.slot = gear.weapon ? 0 : 2
  p.switchTarget = p.slot
  p.bag = []
  p.secured = []
  p.layout = { bag: [], secured: [] }
  p.reload = 0
  p.heal = 0
  p.switching = 0
  p.swing = 0
  p.slide = 0
  p.crouch = 0
  p.sprint = 0
  p.aim = 0
  p.pain = 0
  p.hit = 0
  p.escape = 0
  p.traversal = null
  p.eliminated = false
  p.moduleOn = false
  p.request = null
  p.shots = []
  p.lastShot = -10
  p.burst = 0
  p.wait = 0
  p.fireBuffer = 0
  p.firedAt = 0
  p.hurtTick = 0
  p.hitTick = 0
  p.fallTick = 0
  p.landedAt = 0
  p.glide = 0
  p.roll = 0
  p.strafe = 0
  p.height = p.height || 1.69
  initAmmo(p, 120)
}

export function createArenaController({ config = {}, seed, roster, squads, state, onRoundReset }) {
  const zone = pickArenaZone(seed, config.zoneId)
  const roundsToWin = config.roundsToWin ?? ARENA_DEFAULTS.roundsToWin
  const maxRounds = config.maxRounds ?? ARENA_DEFAULTS.maxRounds
  const roundSeconds = config.roundSeconds ?? ARENA_DEFAULTS.roundSeconds
  const prepSeconds = config.prepSeconds ?? ARENA_DEFAULTS.prepSeconds
  const intermissionSeconds = config.intermissionSeconds ?? ARENA_DEFAULTS.intermissionSeconds
  const captureActivateAt = config.captureActivateAt ?? ARENA_DEFAULTS.captureActivateAt
  const captureSeconds = config.captureSeconds ?? ARENA_DEFAULTS.captureSeconds
  const rewardTier = config.rewardTier || 'pvp'
  const ranked = !!config.ranked
  const ratings = config.ratings && typeof config.ratings === 'object' ? config.ratings : {}
  const loadouts = pickArenaLoadouts(seed, Math.max(10, maxRounds * 2))

  let round = 0
  let phase = 'prep'
  let phaseEndTick = 0
  let fightStartTick = 0
  let lastRound = null
  let matchWinner = null
  let decided = false
  let finished = false
  const roundHistory = []
  const scores = new Map()
  const capture = { active: false, owner: null, progress: 0, contested: false }

  const squadIds = () => {
    if (squads.size) return [...squads.keys()]
    const seen = []
    for (const s of roster) {
      const id = s.p.squadId || s.p.id
      if (!seen.includes(id)) seen.push(id)
    }
    return seen
  }
  const squadOf = (seat) => seat.p.squadId || seat.p.id
  const ensureScores = () => {
    for (const id of squadIds()) if (!scores.has(id)) scores.set(id, 0)
  }

  function startRound(nextRound) {
    ensureScores()
    round = nextRound
    const preset = loadouts[(round - 1) % loadouts.length]
    const ids = squadIds()
    for (const seat of roster) {
      const p = seat.p
      const sId = squadOf(seat)
      const sIdx = Math.max(0, ids.indexOf(sId))
      const spawn = zone.spawns[(sIdx + round - 1) % zone.spawns.length]
      p.x = spawn.x
      p.y = spawn.y ?? 0
      p.z = spawn.z
      p.yaw = spawn.yaw ?? 0
      p.pitch = 0.04
      p.vx = 0
      p.vy = 0
      p.vz = 0
      p.ground = true
      p.actionTick = state.tick
      applyArenaLoadout(p, preset)
      seat.input = idle
      seat.inputUntil = 0
      // Discard buffered actions from the previous life without leaving a
      // permanent gap between received and ack on the next round.
      seat.ack = seat.received
      seat.queue.length = 0
      seat.focus = null
      seat.inventory++
      state.actors.update(p)
    }
    state.traces.length = 0
    capture.active = false
    capture.owner = null
    capture.progress = 0
    capture.contested = false
    phase = 'prep'
    phaseEndTick = state.tick + Math.round(prepSeconds * TICK_HZ)
    onRoundReset?.()
  }

  function resolveRound(winnerSquad, reason) {
    ensureScores()
    if (winnerSquad) scores.set(winnerSquad, (scores.get(winnerSquad) ?? 0) + 1)
    lastRound = { round, winner: winnerSquad, reason }
    roundHistory.push(lastRound)
    if (winnerSquad && scores.get(winnerSquad) >= roundsToWin) {
      matchWinner = winnerSquad
    }
    if (!matchWinner && round >= maxRounds) {
      const leaders = squadIds().filter(id => scores.get(id) === Math.max(...scores.values()))
      matchWinner = leaders.length === 1 ? leaders[0] : null
    }
    decided = !!matchWinner || round >= maxRounds
    state.traces.length = 0
    for (const seat of roster) {
      seat.p.request = null
      seat.p.fireBuffer = 0
    }
    phase = 'roundEnd'
    phaseEndTick = state.tick + Math.round(intermissionSeconds * TICK_HZ)
  }

  function canAct(type) {
    if (decided) return false
    return (phase === 'fight' ? FIGHT_ALLOWED : PREP_ALLOWED).has(type)
  }

  function isFrozen() {
    return phase !== 'fight'
  }

  function advance(finalizeMatch) {
    if (finished) return
    ensureScores()
    if (round === 0) {
      startRound(1)
      return
    }
    const ids = squadIds()
    // Once a decisive round ends, a late quit or grace timeout cannot flip the result.
    if (decided) {
      if (state.tick >= phaseEndTick) {
        finished = true
        finalizeMatch(matchWinner, matchWinner ? 'victory' : 'draw')
      }
      return
    }
    // Check permanent forfeit (a squad abandoned or timed out reconnect grace).
    if (ids.length >= 2) {
      const remaining = ids.filter((id) => roster.some((s) => squadOf(s) === id && !s.forfeited))
      if (remaining.length === 1) {
        finished = true
        matchWinner = remaining[0]
        finalizeMatch(matchWinner, 'forfeit')
        return
      }
      if (remaining.length === 0) {
        finished = true
        finalizeMatch(null, 'abandoned')
        return
      }
    }

    if (phase === 'prep') {
      const remainingSec = Math.max(0, (phaseEndTick - state.tick) / TICK_HZ)
      for (const s of roster) s.p.clock = remainingSec
      if (state.tick >= phaseEndTick) {
        phase = 'fight'
        fightStartTick = state.tick
        phaseEndTick = state.tick + Math.round(roundSeconds * TICK_HZ)
      }
      return
    }

    if (phase === 'fight') {
      const remainingSec = Math.max(0, (phaseEndTick - state.tick) / TICK_HZ)
      for (const s of roster) s.p.clock = remainingSec
      const aliveBySquad = new Map()
      for (const id of ids) aliveBySquad.set(id, 0)
      for (const seat of roster) {
        if (!seat.forfeited && seat.p.hp > 0) {
          const id = squadOf(seat)
          aliveBySquad.set(id, (aliveBySquad.get(id) ?? 0) + 1)
        }
      }
      const aliveSquads = ids.filter((id) => (aliveBySquad.get(id) ?? 0) > 0)
      if (aliveSquads.length <= 1) {
        resolveRound(aliveSquads.length === 1 ? aliveSquads[0] : null, aliveSquads.length === 1 ? 'eliminated' : 'draw')
        return
      }
      // Center capture beacon activation & scoring.
      const elapsedFight = (state.tick - fightStartTick) / TICK_HZ
      capture.active = elapsedFight >= captureActivateAt
      if (capture.active) {
        const pt = zone.point
        const insideSquads = new Set()
        for (const seat of roster) {
          if (seat.forfeited || seat.p.hp <= 0) continue
          const p = seat.p
          if (Math.hypot(p.x - pt.x, p.z - pt.z) <= pt.radius && Math.abs(p.y - pt.y) < 2.2) {
            insideSquads.add(squadOf(seat))
          }
        }
        if (insideSquads.size === 1) {
          const [holder] = insideSquads
          capture.contested = false
          if (capture.owner === holder) {
            capture.progress = Math.min(1, capture.progress + STEP / captureSeconds)
          } else if (capture.owner && capture.progress > 0) {
            capture.progress = Math.max(0, capture.progress - (STEP / captureSeconds) * 1.4)
            if (capture.progress === 0) capture.owner = holder
          } else {
            capture.owner = holder
            capture.progress = Math.min(1, capture.progress + STEP / captureSeconds)
          }
          if (capture.progress >= 1) {
            resolveRound(holder, 'captured')
            return
          }
        } else if (insideSquads.size >= 2) {
          capture.contested = true
        } else {
          capture.contested = false
          if (capture.progress > 0) {
            capture.progress = Math.max(0, capture.progress - STEP * 0.15)
            if (capture.progress === 0) capture.owner = null
          }
        }
      }
      if (state.tick >= phaseEndTick) {
        let winner = null
        if (capture.owner && capture.progress > 0) {
          winner = capture.owner
        } else {
          let bestAlive = -1, bestPool = -1, tie = false
          for (const id of ids) {
            const alive = aliveBySquad.get(id) ?? 0
            const pool = roster
              .filter((s) => squadOf(s) === id && !s.forfeited && s.p.hp > 0)
              .reduce((sum, s) => sum + s.p.hp + s.p.armor, 0)
            if (alive > bestAlive || (alive === bestAlive && pool > bestPool)) {
              bestAlive = alive
              bestPool = pool
              winner = id
              tie = false
            } else if (alive === bestAlive && pool === bestPool) {
              tie = true
            }
          }
          if (tie) winner = null
        }
        resolveRound(winner, winner ? 'timeout' : 'draw')
      }
      return
    }

    if (phase === 'roundEnd' && state.tick >= phaseEndTick) {
      startRound(round + 1)
    }
  }

  function rewardFor(win) {
    const tier = ARENA_REWARDS[rewardTier] ?? ARENA_REWARDS.pvp
    return win ? tier.win : tier.loss
  }

  function enemyInfo(seat) {
    const mySquad = squadOf(seat)
    const opp = roster.find((s) => squadOf(s) !== mySquad)
    const enemySquad = opp ? squadOf(opp) : null
    const myRp = Number.isFinite(ratings[mySquad]) ? ratings[mySquad] : ARENA_START_RP
    const enemyRp = enemySquad && Number.isFinite(ratings[enemySquad]) ? ratings[enemySquad] : ARENA_START_RP
    return {
      mySquad,
      enemySquad,
      myRp,
      enemyRp,
      enemyName: opp?.name || '对手',
    }
  }

  function viewFor(seat) {
    ensureScores()
    const { mySquad, enemySquad, myRp, enemyRp, enemyName } = enemyInfo(seat)
    const preset = loadouts[(Math.max(1, round) - 1) % loadouts.length]
    const elapsedFight = phase === 'fight' ? (state.tick - fightStartTick) / TICK_HZ : 0
    const activateIn = phase === 'fight' ? Math.max(0, Math.ceil(captureActivateAt - elapsedFight)) : captureActivateAt
    const scoreObj = {}
    for (const [k, v] of scores) scoreObj[k] = v
    const enemyRank = rankOf(enemyRp)
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      bounds: zone.bounds,
      ranked,
      round,
      maxRounds,
      roundsToWin,
      phase,
      phaseTimer: Math.max(0, (phaseEndTick - state.tick) / TICK_HZ),
      loadoutId: preset.id,
      loadoutName: preset.name,
      mySquad,
      myRp,
      scores: scoreObj,
      myScore: scores.get(mySquad) ?? 0,
      enemyScore: enemySquad ? (scores.get(enemySquad) ?? 0) : 0,
      enemyName,
      enemyRp,
      enemyTier: enemyRank.tierId,
      enemyRankLabel: enemyRank.label,
      point: {
        ...zone.point,
        active: capture.active,
        owner: capture.owner,
        progress: Math.round(capture.progress * 1000) / 1000,
        contested: capture.contested,
        activateIn,
      },
      lastWinner: lastRound?.winner ?? null,
      lastReason: lastRound?.reason ?? null,
    }
  }

  function summaryFor(seat, win, reason) {
    const { mySquad, enemySquad, myRp, enemyRp, enemyName } = enemyInfo(seat)
    // A private lobby can be reopened immediately. Do not mint credits for
    // starting it and quitting before a single round has been decided.
    const forfeit = reason === 'forfeit'
    const emptyPrivate = forfeit && rewardTier === 'private' && !roundHistory.length
    const rewardCredits = emptyPrivate || ['draw', 'abandoned', 'disconnected'].includes(reason) ? 0 : rewardFor(win)
    const myScore = scores.get(mySquad) ?? 0
    const enemyScore = enemySquad ? (scores.get(enemySquad) ?? 0) : 0
    const rounds = Math.max(1, roundHistory.length)
    const p = seat.p
    const shots = p.gunShots || 0
    const hits = Math.min(shots, p.gunHits || 0)
    const headshots = Math.min(hits, p.headshots || 0)
    const damageDealt = p.damageDealt || 0
    const stats = {
      shots,
      hits,
      headshots,
      damageDealt,
      accuracyPct: shots > 0 ? Math.round((hits / shots) * 1000) / 10 : 0,
      headshotPct: hits > 0 ? Math.round((headshots / hits) * 1000) / 10 : 0,
      avgDamage: Math.round(damageDealt / rounds),
    }
    const enemyRank = rankOf(enemyRp)
    const rank = ranked && reason !== 'draw'
      ? calculateArenaRankDelta({
          myRp,
          opponentRp: enemyRp,
          win,
          reason,
          myScore,
          enemyScore,
          rounds,
          shots,
          hits,
          headshots,
          damageDealt,
        })
      : null
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      ranked,
      myScore,
      enemyScore,
      rounds: roundHistory.length,
      forfeit,
      rewardCredits,
      opponentName: enemyName,
      opponentRp: enemyRp,
      opponentTier: enemyRank.tierId,
      opponentRankLabel: enemyRank.label,
      stats,
      rank,
    }
  }

  return {
    zone,
    get round() {
      return round
    },
    get phase() {
      return phase
    },
    get decided() { return decided },
    get finished() {
      return finished
    },
    get matchWinner() {
      return matchWinner
    },
    canAct,
    isFrozen,
    advance,
    startRound,
    viewFor,
    summaryFor,
    rewardFor,
    squadOf,
  }
}
