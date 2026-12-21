// Pure 1v1 Ranked ladder, RP calculation, and rank-scaled AI skill curves.
// Zero I/O or DOM dependencies so server, worker, client, and tests share identical math.

export const ARENA_START_RP = 1000

export const RANK_TIERS = Object.freeze([
  Object.freeze({
    id: 'bronze',
    name: '青铜',
    code: 'BRZ',
    min: 0,
    max: 1000,
    divisions: Object.freeze(['III', 'II', 'I']),
    cuts: Object.freeze([0, 700, 850]),
    color: '#cf9568',
    accent: '#8a5532',
    glow: '#cf95684d',
  }),
  Object.freeze({
    id: 'silver',
    name: '白银',
    code: 'SLV',
    min: 1000,
    max: 1400,
    divisions: Object.freeze(['III', 'II', 'I']),
    cuts: Object.freeze([1000, 1134, 1267]),
    color: '#d4e4ee',
    accent: '#7d98ab',
    glow: '#c9dfee47',
  }),
  Object.freeze({
    id: 'gold',
    name: '黄金',
    code: 'GLD',
    min: 1400,
    max: 1800,
    divisions: Object.freeze(['III', 'II', 'I']),
    cuts: Object.freeze([1400, 1534, 1667]),
    color: '#ffd179',
    accent: '#b9832c',
    glow: '#ffd17955',
  }),
  Object.freeze({
    id: 'platinum',
    name: '铂金',
    code: 'PLT',
    min: 1800,
    max: 2200,
    divisions: Object.freeze(['III', 'II', 'I']),
    cuts: Object.freeze([1800, 1934, 2067]),
    color: '#72dbff',
    accent: '#2885b2',
    glow: '#58c5f566',
  }),
  Object.freeze({
    id: 'diamond',
    name: '钻石',
    code: 'DMD',
    min: 2200,
    max: 2600,
    divisions: Object.freeze(['III', 'II', 'I']),
    cuts: Object.freeze([2200, 2334, 2467]),
    color: '#8db8ff',
    accent: '#4276d4',
    glow: '#7aaeff66',
  }),
  Object.freeze({
    id: 'blackhawk',
    name: '黑鹰',
    code: 'BHK',
    min: 2600,
    max: 3000,
    divisions: Object.freeze(['III', 'II', 'I']),
    cuts: Object.freeze([2600, 2734, 2867]),
    color: '#ff9c78',
    accent: '#c45238',
    glow: '#ff946e66',
  }),
  Object.freeze({
    id: 'marshal',
    name: '最高统帅',
    code: 'MSL',
    min: 3000,
    max: Infinity,
    divisions: Object.freeze(['']),
    cuts: Object.freeze([3000]),
    color: '#ffe9a8',
    accent: '#58c5f5',
    glow: '#ffe2947a',
  }),
])

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function rankOf(rawRp = ARENA_START_RP) {
  const rp = Math.max(0, Math.round(Number.isFinite(rawRp) ? rawRp : ARENA_START_RP))
  let tierIndex = RANK_TIERS.length - 1
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (rp < RANK_TIERS[i].max) {
      tierIndex = i
      break
    }
  }
  const tier = RANK_TIERS[tierIndex]
  const cuts = tier.cuts
  let divIdx = 0
  for (let i = 0; i < cuts.length; i++) {
    if (rp >= cuts[i]) divIdx = i
  }
  const division = tier.divisions[divIdx] || ''
  const isTop = !Number.isFinite(tier.max)
  const floor = cuts[divIdx]
  const nextCut = divIdx + 1 < cuts.length ? cuts[divIdx + 1] : tier.max
  const nextLabel = isTop
    ? ''
    : divIdx + 1 < cuts.length
      ? `${tier.name} ${tier.divisions[divIdx + 1]}`
      : `${RANK_TIERS[tierIndex + 1].name}${RANK_TIERS[tierIndex + 1].divisions[0] ? ' ' + RANK_TIERS[tierIndex + 1].divisions[0] : ''}`
  const progress = isTop ? 1 : clamp((rp - floor) / Math.max(1, nextCut - floor), 0, 1)
  const toNext = isTop ? 0 : Math.max(0, nextCut - rp)
  const label = division ? `${tier.name} ${division}` : tier.name
  return {
    tierId: tier.id,
    tierName: tier.name,
    code: tier.code,
    division,
    label,
    rp,
    tierIndex,
    divIndex: divIdx,
    floor,
    nextCut: isTop ? null : nextCut,
    nextLabel,
    progress,
    toNext,
    color: tier.color,
    accent: tier.accent,
    glow: tier.glow,
    isTop,
  }
}

export function normalizeArenaStats(raw) {
  const safeInt = (v, fallback = 0) => (Number.isSafeInteger(v) && v >= 0 ? v : fallback)
  const rp = safeInt(raw?.rp, ARENA_START_RP)
  const peakRp = Math.max(rp, safeInt(raw?.peakRp, rp))
  const games = safeInt(raw?.games, 0)
  const wins = Math.min(games, safeInt(raw?.wins, 0))
  const streak = safeInt(raw?.streak, 0)
  const shots = safeInt(raw?.shots, 0)
  const hits = Math.min(shots, safeInt(raw?.hits, 0))
  const headshots = Math.min(hits, safeInt(raw?.headshots, 0))
  return { rp, peakRp, games, wins, streak, shots, hits, headshots }
}

// Compute transparent, anti-farm 1v1 RP delta from outcome, Elo tier gap,
// accuracy, headshot rate, round margin, and average round damage.
export function calculateArenaRankDelta({
  myRp = ARENA_START_RP,
  opponentRp = ARENA_START_RP,
  win = false,
  reason = 'eliminated',
  myScore = 0,
  enemyScore = 0,
  rounds = 1,
  shots = 0,
  hits = 0,
  headshots = 0,
  damageDealt = 0,
} = {}) {
  const beforeRp = Math.max(0, Math.round(Number.isFinite(myRp) ? myRp : ARENA_START_RP))
  const oppRp = Math.max(0, Math.round(Number.isFinite(opponentRp) ? opponentRp : ARENA_START_RP))
  const safeShots = Math.max(0, Math.round(shots || 0))
  const safeHits = Math.min(safeShots, Math.max(0, Math.round(hits || 0)))
  const safeHeadshots = Math.min(safeHits, Math.max(0, Math.round(headshots || 0)))
  const safeDamage = Math.max(0, Math.round(damageDealt || 0))
  const safeRounds = Math.max(1, Math.round(rounds || myScore + enemyScore || 1))

  const accuracy = safeShots > 0 ? safeHits / safeShots : 0
  const headshotRate = safeHits > 0 ? safeHeadshots / safeHits : 0
  const avgDamage = Math.round(safeDamage / safeRounds)

  const expected = 1 / (1 + 10 ** ((oppRp - beforeRp) / 400))
  const abandoned = reason === 'abandoned' || reason === 'disconnected'

  // Tier scaling: gentler losses in Bronze, tighter parity in Blackhawk/Marshal.
  const lossTierScale = beforeRp < 700 ? 0.65 : beforeRp < 1000 ? 0.78 : beforeRp >= 2600 ? 1.12 : 1.0
  const winTierScale = beforeRp >= 2600 ? 0.92 : 1.0

  // Base win/loss RP incorporating Elo opponent-tier gap.
  const rawBase = win
    ? Math.round(24 * (1.5 - expected) * winTierScale)
    : -Math.round(22 * (0.5 + expected) * lossTierScale)

  let accuracyBonus = 0
  let headshotBonus = 0
  let dominanceBonus = 0
  let damageBonus = 0
  let abandonPenalty = 0
  let delta = rawBase

  if (abandoned) {
    abandonPenalty = -10
    delta = clamp(rawBase + abandonPenalty, -45, -24)
  } else {
    // Anti-farm thresholds: need real combat engagement to earn accuracy/headshot bonuses.
    if (safeShots >= 8) {
      accuracyBonus = Math.round(clamp((accuracy - 0.18) / 0.28, 0, 1) * 5)
    }
    if (safeHits >= 3) {
      headshotBonus = Math.round(clamp((headshotRate - 0.12) / 0.36, 0, 1) * 6)
    }
    if (avgDamage >= 95) {
      damageBonus = Math.round(clamp((avgDamage - 95) / 85, 0, 1) * 3)
    }
    if (win) {
      const margin = Math.max(0, myScore - enemyScore)
      dominanceBonus = margin >= 3 ? 4 : margin === 2 ? 2 : 0
      const perf = Math.min(14, accuracyBonus + headshotBonus + dominanceBonus + damageBonus)
      delta = clamp(rawBase + perf, 12, 48)
    } else {
      // Valiant close defeat (2:3) and crisp gunplay soften the RP loss, but loss is always negative.
      dominanceBonus = myScore >= 2 ? 4 : myScore === 1 ? 2 : 0
      const gunplayMitigation = Math.round((accuracyBonus + headshotBonus + damageBonus) * 0.65)
      const mitigation = Math.min(10, gunplayMitigation + dominanceBonus)
      delta = clamp(rawBase + mitigation, -38, -6)
    }
  }

  const afterRp = Math.max(0, beforeRp + delta)
  const actualDelta = afterRp - beforeRp
  const before = rankOf(beforeRp)
  const after = rankOf(afterRp)
  const promoted = after.tierIndex > before.tierIndex || (after.tierIndex === before.tierIndex && after.divIndex > before.divIndex)
  const demoted = after.tierIndex < before.tierIndex || (after.tierIndex === before.tierIndex && after.divIndex < before.divIndex)

  return {
    beforeRp,
    afterRp,
    delta: actualDelta,
    opponentRp: oppRp,
    beforeTier: before.tierId,
    afterTier: after.tierId,
    beforeLabel: before.label,
    afterLabel: after.label,
    opponentTier: rankOf(oppRp).tierId,
    opponentLabel: rankOf(oppRp).label,
    promoted,
    demoted,
    breakdown: {
      base: rawBase,
      accuracy: abandoned ? 0 : win ? accuracyBonus : Math.round(accuracyBonus * 0.65),
      headshot: abandoned ? 0 : win ? headshotBonus : Math.round(headshotBonus * 0.65),
      dominance: abandoned ? 0 : dominanceBonus,
      damage: abandoned ? 0 : win ? damageBonus : Math.round(damageBonus * 0.65),
      abandon: abandonPenalty,
    },
    stats: {
      shots: safeShots,
      hits: safeHits,
      headshots: safeHeadshots,
      damageDealt: safeDamage,
      accuracyPct: safeShots > 0 ? Math.round(accuracy * 1000) / 10 : 0,
      headshotPct: safeHits > 0 ? Math.round(headshotRate * 1000) / 10 : 0,
      avgDamage,
    },
  }
}

// Smooth human-like AI tactical difficulty curve scaled by opponent RP (600 -> 3000+).
// Bound strictly by real line-of-sight, real weapon recoil/spread, and real movement physics.
export function botSkillFromRp(rp = ARENA_START_RP) {
  const s = clamp(((Number.isFinite(rp) ? rp : ARENA_START_RP) - 600) / 2400, 0, 1)
  const lerp = (a, b) => a + (b - a) * s
  return {
    skill: Math.round(s * 100) / 100,
    range: lerp(38, 62),
    reactionMin: lerp(0.46, 0.13),
    reactionSpan: lerp(0.18, 0.05),
    inaccuracyMin: lerp(1.42, 0.36),
    inaccuracySpan: lerp(0.32, 0.12),
    lagMin: lerp(0.58, 0.1),
    lagSpan: lerp(0.28, 0.08),
    turnYaw: lerp(0.27, 0.64),
    turnPitch: lerp(0.18, 0.42),
    headAimChance: lerp(0.04, 0.42),
    burstMin: Math.round(lerp(2, 3)),
    burstSpan: Math.round(lerp(2, 4)),
    burstPauseMin: lerp(0.5, 0.16),
    burstPauseSpan: lerp(0.36, 0.16),
    listenRange: lerp(18, 34),
    coverHpRatio: lerp(0.62, 0.86),
    healHpRatio: lerp(0.5, 0.72),
    dodgeIntervalMin: lerp(0.95, 0.42),
    dodgeIntervalSpan: lerp(0.65, 0.32),
  }
}
