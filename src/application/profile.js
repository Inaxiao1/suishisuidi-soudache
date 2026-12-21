import { base, recoverInterrupted, upgrades } from '../rules.js'
import { initOutpost } from '../outpost.js'
import { initGear } from '../kit.js'
import { catalog, items } from '../cargo.js'
import { settleExchange } from '../exchange.js'
import { characterOf, characters } from '../content/characters.js'
import { normalizeArenaStats } from '../content/rank.js'
import { validGear, gearOf, kitSlots } from '../kitCatalog.js'
import { ensureCopies } from '../equipmentCopies.js'

export const PROFILE_VERSION = 1
export const PROFILE_KEY = 'spillway17.profile.v1'
const starter = [
  'aid',
  'aid',
  'ammo',
  'ammo',
  'plate',
  'kit',
  'cell',
  'part',
  'wire',
  'relay',
  'watch',
  'board',
]
const counter = (n) => Number.isSafeInteger(n) && n >= 0
function checkRecord(data) {
  if (
    !data?.settings ||
    typeof data.settings !== 'object' ||
    Array.isArray(data.settings) ||
    !Array.isArray(data.stash) ||
    !Array.isArray(data.levels) ||
    data.levels.length !== upgrades.length ||
    !upgrades.every((row, i) => counter(data.levels[i]) && data.levels[i] <= row[3]) ||
    (data.schemaVersion !== undefined && data.schemaVersion !== PROFILE_VERSION) ||
    (data.copyVersion !== undefined && data.copyVersion !== 1) ||
    (data.characterId !== undefined && !Object.hasOwn(characters, data.characterId)) ||
    (data.equipmentVersion !== undefined && ![1, 2].includes(data.equipmentVersion)) ||
    (data.equipmentVersion === 2 && !validGear(data.gear))
  )
    throw Error('存档结构或版本不兼容')
  for (const key of ['credits', 'runs', 'wins', 'total', 'kills', 'mission']) {
    if (data[key] !== undefined && !counter(data[key])) throw Error('存档计数错误 ' + key)
  }
  if (data.arena !== undefined) {
    if (!data.arena || typeof data.arena !== 'object' || Array.isArray(data.arena))
      throw Error('竞技场档案结构无效')
    for (const key of ['rp', 'peakRp', 'games', 'wins', 'streak', 'shots', 'hits', 'headshots']) {
      if (data.arena[key] !== undefined && !counter(data.arena[key])) throw Error('竞技场档案计数错误 ' + key)
    }
  }
  if (data.pending && (!Array.isArray(data.pending.secured) || !counter(data.pending.kills)))
    throw Error('未完成的行动记录不完整')
}

// No I/O here. Only the owner of an offline save should request recovery.
// A temporarily disconnected room member still belongs to the live run.
export function loadProfile(data = null, { recover = false, settle = true } = {}) {
  const fresh = data === null
  const defaults = base()
  if (!fresh) {
    // A complete pre-DL3 record has the original nine slots. Never hide a
    // damaged legacy slot by replacing it with defaults.
    if (
      data?.equipmentVersion === 2 &&
      data.gear &&
      Object.keys(data.gear).length === 9 &&
      kitSlots.slice(0, 9).every((k) => Object.hasOwn(data.gear, k)) &&
      data.gear.muzzle <= 2 &&
      data.gear.support <= 1
    )
      data = { ...data, gear: { ...gearOf(null), ...data.gear } }
    checkRecord(data)
  }
  const q = fresh
    ? defaults
    : { ...defaults, ...structuredClone(data), settings: { ...defaults.settings, ...data.settings } }
  if (fresh) {
    q.stash = [...starter]
    // Neutral studio finish on newly created accounts. Stored looks and
    // legacy snapshots keep their own original finish.
    q.finish = 'graphite'
  }
  q.schemaVersion = PROFILE_VERSION
  q.showSpecial = false
  q.characterId = characterOf(q).id
  q.arena = normalizeArenaStats(q.arena)
  initOutpost(q)
  const credit = initGear(q, fresh)
  if (credit) q.showConversion = true
  for (const ids of [q.stash, q.prepared, q.secured, q.pending?.secured ?? [], q.inbox.map((it) => it.id)]) {
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && Object.hasOwn(items, id)))
      throw Error('存档含未知的物资编号')
  }
  catalog(q)
  if (fresh) for (const at of q.layout.stash) Object.assign(at, { source: 'starter', bound: true })
  const interrupted = recover ? recoverInterrupted(q) : null
  if (settle) settleExchange(q)
  ensureCopies(q)
  return { profile: q, interrupted }
}
