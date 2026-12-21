import launch from '../../docs/开服雷渊活动.json' with { type: 'json' }
import { gearId, parts } from '../kitCatalog.js'
import { validUid } from '../equipmentCopies.js'
import { skinById } from '../content/weaponSkins.js'
import { levelBase as floor, levelOf } from './level.js'
import { items, deposit } from '../cargo.js'
import { applyLook, validLook } from '../livery.js'

export function reject(message, status = 409) {
  throw Object.assign(new Error(message), { status })
}
const key = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(value)
const cost = (n, limit = 1e8) => Number.isSafeInteger(n) && n > 0 && n <= limit
const defaults = {
  dropPercent: 8,
  pool: [
    { id: 'contour', name: '等高线 · 石墨', weight: 40, pattern: 1, accent: 0 },
    { id: 'fracture', name: '冰裂 · 冰川青', weight: 30, pattern: 2, accent: 2 },
    { id: 'slant', name: '斜切 · 琥珀橙', weight: 20, pattern: 3, accent: 1 },
    { id: 'gilt', name: '等高线 · 鎏金', weight: 10, pattern: 1, accent: 3 },
  ],
  events: [
    ...launch.events,
    {
      id: 'first-return',
      title: '首次撤离',
      conditions: [{ type: 'wins', count: 1 }],
      rewards: [
        { kind: 'ticket', count: 1 },
        { kind: 'xp', count: 100 },
      ],
    },
  ],
  mail: [
    {
      id: 'opening',
      title: '行动补给已送达',
      body: '欢迎加入行动。正式行动搜索物资有机会发现抽奖券，成功撤离后入账。训练对局不消耗装备，也不结算经验。',
      rewards: [{ kind: 'ticket', count: 1 }],
    },
  ],
}
const look = (skin) => ({ finish: 'graphite', livery: { pattern: skin.pattern, accent: skin.accent } })
// A prize is a durable entitlement. The rotating pool only controls future
// draws. Persist its recipe so retired skins remain selectable and unchanged.
function unlock(c, skin) {
  if (!c.owned.includes(skin.id)) c.owned.push(skin.id)
  const saved = (c.skins ??= [])
  if (!saved.some((s) => s.id === skin.id)) {
    const { id, name, pattern, accent } = skin
    saved.push({ id, name, pattern, accent })
  }
}
function collection(c, cfg) {
  const library = new Map(cfg.pool.map((s) => [s.id, s]))
  for (const id of c.owned) {
    const skin =
      c.skins?.find((s) => s.id === id) ?? defaults.pool.find((s) => s.id === id) ?? library.get(id)
    if (skin) library.set(id, { ...skin, weight: 0 })
  }
  return library
}
const catalog = {
  xp: (q, c, r) => (c.xp += r.count),
  ticket: (q, c, r) => (c.tickets += r.count),
  credits: (q, c, r) => (q.credits += r.count),
  item(q, c, r) {
    for (let i = 0; i < r.count; i++) deposit(q, r.id, { bound: true, source: 'reward' })
  },
  weaponSkin(q, c, r) {
    const owned = (c.weaponSkins ??= [])
    if (!owned.includes(r.id)) owned.push(r.id)
  },
  skin(q, c, r, cfg) {
    unlock(
      c,
      cfg.pool.find((s) => s.id === r.id),
    )
  },
}
const metrics = ['wins', 'runs', 'kills', 'total', 'level', 'xp']
export function validatePrograms(input = {}) {
  if (
    !input ||
    Array.isArray(input) ||
    typeof input !== 'object' ||
    Object.keys(input).some((k) => !Object.hasOwn(defaults, k))
  )
    throw Error('运营配置无效')
  const config = { ...defaults, ...input }
  const { dropPercent, pool, events, mail } = config
  if (
    !Number.isInteger(dropPercent) ||
    dropPercent < 0 ||
    dropPercent > 100 ||
    ![pool, events, mail].every(Array.isArray) ||
    !pool.length ||
    pool.length > 100 ||
    events.length + mail.length > 250
  )
    throw Error('掉落或活动数量无效')
  const skins = new Set(),
    ids = new Set(),
    styles = new Set()
  for (const s of pool) {
    if (
      !key(s.id) ||
      skins.has(s.id) ||
      typeof s.name !== 'string' ||
      !s.name ||
      s.name.length > 64 ||
      !cost(s.weight, 100000) ||
      !validLook(look(s)) ||
      !(s.pattern || s.accent)
    )
      throw Error('皮肤配置无效')
    const recipe = s.pattern + ':' + s.accent
    if (styles.has(recipe)) throw Error('奖池含有重复涂装')
    styles.add(recipe)
    skins.add(s.id)
  }
  for (const e of [...events, ...mail]) {
    if (
      !key(e.id) ||
      ids.has(e.id) ||
      typeof e.title !== 'string' ||
      !e.title ||
      e.title.length > 70 ||
      (e.body != null && (typeof e.body !== 'string' || e.body.length > 2000))
    )
      throw Error('活动与邮件必须有不重复的编号和标题')
    ids.add(e.id)
    for (const t of [e.start, e.end])
      if (t != null && !Number.isFinite(Date.parse(t))) throw Error('起止时间无效')
    if (e.start && e.end && Date.parse(e.start) >= Date.parse(e.end)) throw Error('起止时间颠倒')
    if (
      e.users != null &&
      (!Array.isArray(e.users) || !e.users.length || e.users.some((v) => typeof v !== 'string' || !v))
    )
      throw Error('收件人无效')
    if (!events.includes(e) && e.conditions != null) throw Error('邮件不能附带活动条件')
    if (events.includes(e)) {
      if (
        !Array.isArray(e.conditions) ||
        !e.conditions.length ||
        e.conditions.length > 12 ||
        !e.rewards?.length
      )
        throw Error('活动需要条件和奖励')
      for (const c of e.conditions) {
        if (
          c.type === 'follow' &&
          (c.mid === undefined || (typeof c.mid === 'string' && /^[1-9][0-9]{0,19}$/.test(c.mid)))
        )
          continue
        if (c.type === 'triple' && typeof c.bvid === 'string' && /^BV[0-9A-Za-z]{10}$/.test(c.bvid)) continue
        if (!metrics.includes(c.type) || !cost(c.count, Number.MAX_SAFE_INTEGER)) throw Error('活动条件无效')
      }
    }
    if (!Array.isArray(e.rewards ?? []) || (e.rewards?.length ?? 0) > 20) throw Error('奖励数量无效')
    for (const r of e.rewards ?? []) {
      if (
        typeof r.kind !== 'string' ||
        !Object.hasOwn(catalog, r.kind) ||
        (r.kind === 'weaponSkin' ? !skinById(r.id) || r.count !== undefined
          : r.kind === 'skin' ? !skins.has(r.id) : !cost(r.count)) ||
        (r.kind === 'item' && (typeof r.id !== 'string' || !Object.hasOwn(items, r.id) || r.count > 30))
      )
        throw Error('奖励配置无效')
    }
  }
  return config
}
function progress(q) {
  return (
    q.career ?? {
      xp: q.runs * 40 + q.wins * 100 + q.kills * 10,
      tickets: 0,
      owned: [],
      claims: [],
      read: [],
      draws: 0,
    }
  )
}
export function summary(q) {
  const c = progress(q),
    level = levelOf(c.xp)
  return { level, xp: c.xp, base: floor(level), next: floor(level + 1), tickets: c.tickets, draws: c.draws }
}
// Each player rolls once per fixed cache after its first item is visible.
// A found ticket travels with the run, never with a client inventory command.
export function rollTicket(seat, box, percent, roll) {
  if (
    !percent ||
    seat.p.foundTicket ||
    !box?.revealed ||
    box.dynamic ||
    box.loose ||
    box.calibration ||
    box.fallen
  )
    return
  const tried = (seat.ticketChecks ??= new Set())
  if (tried.has(box.id)) return
  tried.add(box.id)
  if (roll(100) < percent) seat.p.foundTicket = true
}
export function settleCareer(q, p, report) {
  if (report.practice || report.reason === 'storage') return
  const earned =
    40 + Math.min(500, p.kills * 10) + (report.win ? 100 + Math.min(200, Math.floor(report.value / 1000)) : 0)
  const c = (q.career ??= {
    ...progress(q),
    xp: Math.max(0, (q.runs - 1) * 40 + (q.wins - Number(report.win)) * 100 + (q.kills - p.kills) * 10),
  })
  if (report.reason === 'abandoned' || report.reason === 'disconnected') return
  const ticket = report.win && p.foundTicket ? 1 : 0
  c.xp += earned
  c.tickets += ticket
  report.earned = { xp: earned, ticket, level: levelOf(c.xp) }
}
function available(event, user, now) {
  return (
    (!event.start || Date.parse(event.start) <= now) &&
    (!event.end || now < Date.parse(event.end)) &&
    (!event.users || event.users.includes(user.id))
  )
}
const social = (c) => c.type === 'triple' || c.type === 'follow'
const value = (q, c) => (c.type === 'level' ? summary(q).level : c.type === 'xp' ? progress(q).xp : q[c.type])
export function offerings(q, user, cfg, now, preview = false) {
  const c = progress(q)
  const describe = ({ users, ...e }) => ({
    ...e,
    claimed: c.claims.includes(e.id),
    read: c.read.includes(e.id),
    conditions: e.conditions?.map((v) => ({ ...v, current: social(v) ? null : value(q, v) })),
  })
  return {
    ...summary(q),
    events: cfg.events
      .filter((e) => available(e, user, now) && (!e.conditions.some(social) || user.toy || user.campaign || preview))
      .map(describe),
    mail: cfg.mail.filter((e) => available(e, user, now)).map(describe),
    dropPercent: cfg.dropPercent,
    pool: Array.from(collection(c, cfg).values(), (s) => ({
      ...s,
      owned: c.owned.includes(s.id),
      equipped: q.finish === 'graphite' && q.livery?.pattern === s.pattern && q.livery?.accent === s.accent,
    })),
  }
}
// SDK action results describe the client session. Match each configured video
// independently. An unrelated video or a caller-supplied "passed" flag never qualifies.
export function matchesSocial(condition, proof) {
  if (condition.type === 'follow')
    return proof?.follow?.status === 'ok' && proof.follow.data?.isFollowing === true
  const video = proof?.video
  if (!['ok', 'partial'].includes(video?.status) || !Array.isArray(video.items)) return false
  return video.items.some(
    (it) =>
      it?.status === 'ok' &&
      it.bvid === condition.bvid &&
      it.liked === true &&
      it.favorited === true &&
      cost(it.coinCount, 2),
  )
}
export function redeem(q, user, cfg, data, now, roll) {
  const c = (q.career ??= progress(q))
  if (data.kind === 'draw') {
    if (data.draws !== c.draws) reject('抽奖结果已更新，请刷新')
    if (!c.tickets) reject('抽奖券不足')
    const choices = cfg.pool.filter((s) => !c.owned.includes(s.id))
    if (!choices.length) reject('本期皮肤已全部集齐')
    let n = roll(choices.reduce((sum, s) => sum + s.weight, 0))
    const prize = choices.find((s) => (n -= s.weight) < 0)
    c.draws++
    c.tickets--
    unlock(c, prize)
    return '获得皮肤　' + prize.name
  }
  if (data.kind === 'wearWeaponSkin') {
    const { weapon, id, uid } = data
    if (typeof weapon !== 'string' || parts[weapon]?.k !== 'weapon') reject('枪型无效')
    const skin = skinById(id)
    if (id !== null && (!skin || skin.weapon !== weapon || !c.weaponSkins?.includes(id)))
      reject('皮肤未解锁或枪型不匹配')
    if (uid !== undefined) {
      const copies = new Map()
      for (const slot of ['weapon', 'secondary'])
        if (q.gear[slot]) copies.set(q.gearUids[slot], gearId(slot, q.gear[slot]))
      q.layout.stash.forEach((at, i) => {
        if (at.uid && !at.locked) copies.set(at.uid, q.stash[i])
      })
      if (!validUid(uid) || copies.get(uid) !== weapon) reject('请重新选择自己的枪械')
      const chosen = (c.copySkins ??= {})
      // Trim references to lost or sold copies on the next edit.
      const kept = new Set([
        ...copies.keys(),
        ...(q.layout?.stash ?? []).map(at => at.uid),
        ...(q.inbox ?? []).map(at => at.uid),
        ...(q.layout?.prepared ?? []).map(at => at.uid),
        ...(q.layout?.secured ?? []).map(at => at.uid),
      ])
      for (const key of Object.keys(chosen)) if (!kept.has(key)) delete chosen[key]
      if (id === (c.wornSkins?.[weapon] ?? null)) delete chosen[uid]
      else chosen[uid] = id
      return '已应用到当前武器'
    }
    if (id === null) {
      if (!c.wornSkins?.[weapon]) reject('当前已是基础样式')
      delete c.wornSkins[weapon]
    } else {
      c.wornSkins ??= {}
      c.wornSkins[weapon] = id
    }
    return '已更新该型号的默认外观'
  }
  if (data.kind === 'equip') {
    const skin = collection(c, cfg).get(data.id)
    if (!skin || !c.owned.includes(data.id)) reject('尚未获得该皮肤')
    const style = look(skin)
    q.unlockedLooks = { ...q.unlockedLooks, ['pattern' + skin.pattern]: true, ['accent' + skin.accent]: true }
    if (!applyLook(q, style)) reject('皮肤不可用')
    return '已装备　' + skin.name
  }
  const letter = cfg.mail.find((e) => e.id === data.id)
  const event = letter ?? cfg.events.find((e) => e.id === data.id)
  if (!event || !available(event, user, now)) reject('活动或邮件已失效')
  if (data.kind === 'read' && letter) {
    if (!c.read.includes(event.id)) c.read.push(event.id)
    return '已读'
  }
  if (data.kind !== 'claim' || !event.rewards?.length || c.claims.includes(event.id))
    reject('没有可领取的奖励')
  for (const rule of letter ? [] : event.conditions) {
    if (social(rule) ? !(user.toy || user.campaign) || !matchesSocial(rule, data.proof) : !(value(q, rule) >= rule.count))
      reject('条件尚未达成，请核验后重试')
  }
  for (const r of event.rewards) catalog[r.kind](q, c, r, cfg)
  c.claims.push(event.id)
  if (letter && !c.read.includes(event.id)) c.read.push(event.id)
  return '奖励已到账'
}
