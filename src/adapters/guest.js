import { campaignEnabled, openArchive } from './toyArchive.js'
import { offerings, redeem, validatePrograms } from '../application/career.js'
import { loadProfile } from '../application/profile.js'
import { edit } from '../application/editProfile.js'
import { arenaZoneById } from '../content/arena.js'
import { normalizeArenaStats } from '../content/rank.js'
import { policy } from '../application/tradeRules.js'

const cfg = validatePrograms()
export const localRoll = limit => {
  const data = new Uint32Array(1)
  const bound = 2 ** 32 - (2 ** 32 % limit)
  do { crypto.getRandomValues(data) } while (data[0] >= bound)
  return data[0] % limit
}
// This namespace is never used by an authenticated account or sent to the API.
export const guestKey = 'anytime-zhou.guest.v1'
const launchKey = guestKey + '.launch'
const trialKey = guestKey + '.trial'
export function trialActive() {
  try { return sessionStorage.getItem(trialKey) === '1' } catch { return false }
}
export function selectTrial(enabled) {
  if (enabled) sessionStorage.setItem(trialKey, '1')
  else sessionStorage.removeItem(trialKey)
}
const edits = new Set(['inventory', 'kit', 'template', 'workshop', 'detach', 'sell', 'claim'])
const conflict = '游客存档已在其他页面更新，请刷新后再试'
const random = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')

export function pendingGuestMatch(matchId, session) {
  if (!matchId?.startsWith('guest-')) return false
  try {
    return JSON.parse((session ?? sessionStorage).getItem(launchKey))?.matchId === matchId
  } catch {
    return false
  }
}

// One owner for the lifetime of this document, including a deployed raid.
// A second tab must not recover a pending raid while the first is playing.
async function claimStorage() {
  if (!navigator.locks) return
  await new Promise((resolve, reject) => {
    navigator.locks.request(guestKey, { ifAvailable: true }, lock => {
      if (!lock) throw Error('游客账号已在其他标签页打开，请先关闭该页面再重试')
      return new Promise(release => {
        window.addEventListener('pagehide', () => release(), { once: true })
        resolve()
      })
    }).catch(reject)
  })
}

export async function openBrowserGuest(report = () => {}, { tryCloud = false } = {}) {
  if (trialActive()) return openGuest(sessionStorage, sessionStorage, trialKey + '.profile')
  await claimStorage()
  let storage
  try {
    storage = localStorage
    storage.getItem(guestKey)
  } catch {
    storage = sessionStorage
  }
  let session
  try {
    session = sessionStorage
  } catch {
    throw Error('请允许浏览器存储，以使用游客账号')
  }
  if ((tryCloud || campaignEnabled()) && storage !== session && globalThis.toy?.getUserProfile && globalThis.toy?.getCloudStorage) {
    try {
      const archive = await openArchive(globalThis.toy, storage, report)
      const result = openGuest(storage, session, archive.key, archive)
      await archive.initialize()
      document.addEventListener('visibilitychange', () => { if (document.hidden) void archive.flush() })
      return result
    } catch { report('云档未读取，当前为本机存档') }
  }
  return openGuest(storage, session)
}

export function openGuest(storage, session, key = guestKey, archive = null) {
  let raw = storage.getItem(key)
  let account, initial
  try {
    account = raw === null ? { version: 1, id: archive?.id ?? 'guest-' + random(), revision: 0 } : JSON.parse(raw)
    if (raw !== null && (account?.version !== 1 || !/^guest-[a-f0-9]{32}$/.test(account.id) ||
        !Number.isSafeInteger(account.revision) || account.revision < 1 || !account.profile))
      throw Error()
    initial = loadProfile(account.profile, { recover: true })
  } catch {
    throw Error('游客存档无法读取，已保留原始数据。请检查浏览器存储或更新游戏')
  }
  const user = { id: account.id, name: archive?.name ?? '游客' + account.id.slice(-4).toUpperCase(), campaign: !!archive, guest: true, temporary: storage === session }
  function check() {
    if (storage.getItem(key) !== raw) throw Error(conflict)
  }
  function save(profile) {
    check()
    const next = { version: 1, id: user.id, revision: account.revision + 1, profile: structuredClone(profile) }
    const bytes = JSON.stringify(next)
    try {
      storage.setItem(key, bytes)
    } catch {
      throw Error('无法保存游客进度，请检查浏览器存储权限和可用空间')
    }
    raw = bytes
    account = next
    if (!profile.pending) archive?.schedule()
  }
  if (raw === null || initial.interrupted) save(initial.profile)
  else account.profile = initial.profile

  function state() {
    const hub = { ...offerings(account.profile, user, cfg, Date.now(), true), contacts: [], rev: account.revision }
    return structuredClone({ user, revision: account.revision, profile: account.profile, room: null, offers: {}, hub })
  }
  function request(action, data = {}) {
    check()
    if (['state', 'supply', 'leave'].includes(action)) return state()
    if (action === 'market') return { ...state(), market: {
      now: Date.now(), stock: [], orders: [], history: [], purchases: [], favorites: [], paused: true, policy, book: null,
    } }
    if (action === 'rank') {
      const a = normalizeArenaStats(account.profile?.arena)
      return {
        ...state(),
        ranking: {
          list: [],
          mine: { rank: 0, score: 0, ranked: false },
          arena: { list: [], mine: { rank: 0, rp: a.rp, wins: a.wins, games: a.games, peakRp: a.peakRp, ranked: false }, offline: true },
        },
      }
    }
    if (action === 'create' && data.launch === 'start' && data.capacity === 1 && data.mode === 'duel') {
      const matchId = 'guest-' + random()
      const arenaZone = arenaZoneById(data.arenaZone)?.id ?? null
      session.setItem(launchKey, JSON.stringify({ id: user.id, revision: account.revision, matchId, arena: true, arenaZone }))
      return { ...state(), room: { phase: 'loading', code: matchId, matchId, mode: 'duel', capacity: 1, arenaZone: arenaZone || 'random',
        members: [{ id: user.id, name: user.name, ready: true, online: true }] } }
    }
    if (action === 'create' && data.launch === 'start' && data.capacity === 1) {
      if (data.revision !== account.revision) throw Error(conflict)
      const matchId = 'guest-' + random()
      session.setItem(launchKey, JSON.stringify({ id: user.id, revision: account.revision, matchId, entry: data.entry }))
      return { ...state(), room: { phase: 'loading', code: matchId, matchId, mode: 'squad', capacity: 1,
        members: [{ id: user.id, name: user.name, ready: true, online: true }] } }
    }
    if (action === 'seat' && pendingGuestMatch(data.matchId, session)) {
      const launch = JSON.parse(session.getItem(launchKey))
      session.removeItem(launchKey)
      if (launch.id !== user.id || launch.revision !== account.revision) throw Error(conflict)
      if (launch.arena) {
        return { ...state(), matchId: launch.matchId, arena: true, arenaZone: launch.arenaZone, practice: true,
          seat: 'player-1', count: 1, seed: crypto.getRandomValues(new Uint32Array(1))[0], botTeams: 1 }
      }
      return { ...state(), matchId: launch.matchId, entry: launch.entry, seat: 'player-1', count: 1,
        seed: crypto.getRandomValues(new Uint32Array(1))[0], botTeams: 2 }
    }
    if (action === 'reward' && archive) {
      if (data.revision !== account.revision) throw Error(conflict)
      const profile = structuredClone(account.profile)
      const notice = redeem(profile, user, cfg, data, Date.now(), localRoll)
      save(profile)
      return { ...state(), notice }
    }
    if (!edits.has(action)) throw Error('该功能需要登录 Toy 账号')
    const profile = structuredClone(account.profile)
    edit(profile, account.revision, action, data)
    save(profile)
    return state()
  }
  return { request, save, flush: archive?.flush }
}
