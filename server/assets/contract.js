import { skinById } from '../../src/content/weaponSkins.js'
// The storage contract is separate from the client build, the balance table,
// and the wire protocol. Add an ordered migration for each format change.
import { isDeepStrictEqual } from 'node:util'
import { loadProfile } from '../../src/application/profile.js'
import { gearId, loadoutSlots, parts } from '../../src/kitCatalog.js'
import { items } from '../../src/cargo.js'
import { validUid } from '../../src/equipmentCopies.js'
import { validLook } from '../../src/livery.js'

export function protect(ok, reason) {
  if (!ok) throw Object.assign(new Error('玩家资产校验失败，已保留原档 · ' + reason), { status: 409 })
}
const count = (n) => Number.isSafeInteger(n) && n >= 0
const object = (v) => v && typeof v === 'object' && !Array.isArray(v)
const key = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(v)
const skins = (c) => c?.skins ?? []
function career(c) {
  protect(object(c) && ['xp', 'draws', 'tickets'].every((k) => count(c[k])), '经验或券余额异常')
  for (const field of ['owned', 'claims', 'read']) {
    const ids = c[field]
    protect(Array.isArray(ids) && ids.every(key) && new Set(ids).size === ids.length, '权益编号异常')
  }
  const owned = c.weaponSkins === undefined ? [] : c.weaponSkins
  protect(Array.isArray(owned) && owned.every(skinById) && new Set(owned).size === owned.length, '专属皮肤权益异常')
  if (c.copySkins !== undefined)
    protect(object(c.copySkins) && Object.entries(c.copySkins).every(([uid, id]) =>
      validUid(uid) && (id === null || owned.includes(id))), '单件枪械外观异常')
  if (c.wornSkins !== undefined)
    protect(object(c.wornSkins) && Object.entries(c.wornSkins).every(([weapon, id]) =>
      owned.includes(id) && skinById(id)?.weapon === weapon), '专属皮肤与枪型不匹配')
  const seen = new Set()
  protect(Array.isArray(skins(c)), '涂装记录异常')
  for (const s of skins(c)) {
    protect(
      object(s) &&
        c.owned.includes(s.id) &&
        !seen.has(s.id) &&
        typeof s.name === 'string' &&
        validLook({ finish: 'graphite', livery: s }),
      '涂装记录异常',
    )
    seen.add(s.id)
  }
}

// Permanent entitlements are monotone. Consumables may change in gameplay.
// The only debit for tickets is the corresponding successful skin draw.
export function protectRights(before, after) {
  if (after.career !== undefined) career(after.career)
  const old = before?.career,
    c = after.career
  if (old) {
    protect(c && c.xp >= old.xp && c.draws >= old.draws, '成长记录回退')
    for (const k of ['owned', 'claims', 'read']) {
      const ids = new Set(c[k])
      protect(
        old[k].every((id) => ids.has(id)),
        '永久权益减少',
      )
    }
    protect((old.weaponSkins ?? []).every(id => c.weaponSkins?.includes(id)), '专属皮肤权益减少')
    for (const s of skins(old))
      protect(
        skins(c).some((x) => isDeepStrictEqual(s, x)),
        '已获得的涂装被改写',
      )
  }
  const draws = (c?.draws ?? 0) - (old?.draws ?? 0)
  if (old || draws) {
    protect(
      draws === 0
        ? c.tickets >= old.tickets
        : draws === 1 && old && c.tickets === old.tickets - 1 && c.owned.length === old.owned.length + 1,
      '抽奖扣券与发奖不一致',
    )
  }
  for (const [id, value] of Object.entries(before?.unlockedLooks ?? {})) {
    if (value === true) protect(after.unlockedLooks?.[id] === true, '已解锁外观减少')
  }
}

// Compare exact holdings, not their price. Grid packing can change, including
// overflow to the inbox. A parent and its mounted copies remain one tree.
export function holdings(q, { includeUids = true, onUid } = {}) {
  const owned = [],
    seen = new Set()
  function uid(value) {
    if (!includeUids) return null
    protect(validUid(value) && !seen.has(value), '装备编号缺失或重复')
    seen.add(value)
    onUid?.(value)
    return value
  }
  function entry(id, meta, child = false) {
    protect(typeof id === 'string' && Object.hasOwn(items, id), '未知物资')
    const overrides = q.career?.copySkins
    if (meta?.uid && overrides && Object.hasOwn(overrides, meta.uid)) {
      const skin = overrides[meta.uid]
      protect(parts[id]?.k === 'weapon' && (skin === null || skinById(skin)?.weapon === id),
        '单件外观与枪型不匹配')
    }
    const life = meta?.condition ?? 100
    protect(count(life) && life <= 100, '物资耐久异常')
    if (meta?.attached != null) protect(!child && object(meta.attached), '附件结构异常')
    const children = Object.entries(meta?.attached ?? {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k, entry(v?.id, v, true)])
    return [
      id,
      Object.hasOwn(parts, id) ? uid(meta?.uid) : null,
      life,
      !!meta?.bound,
      !!meta?.locked,
      !!meta?.brought,
      children,
    ]
  }
  function grid(owner, k, where) {
    const list = owner[k] ?? []
    protect(Array.isArray(list), '物资分区格式异常')
    for (const [i, id] of list.entries())
      owned.push(JSON.stringify([where, entry(id, owner.layout?.[k]?.[i])]))
  }
  for (const k of ['stash', 'prepared', 'secured']) grid(q, k, 'inventory')
  for (const m of q.inbox ?? []) owned.push(JSON.stringify(['inventory', entry(m.id, m)]))
  if (q.pending) grid(q.pending, 'secured', 'pending')
  for (const o of q.exchange?.orders ?? [])
    owned.push(JSON.stringify(['escrow', o.serial, o.price, o.expiry, entry(o.id, o.item)]))
  for (const [k, tier] of Object.entries(q.gear ?? {})) {
    if (!tier) continue
    const id = gearId(k, tier)
    protect(loadoutSlots.includes(k) && id, '无法识别的穿戴槽位')
    owned.push(
      JSON.stringify(['equipped', k, entry(id, { uid: q.gearUids?.[k], condition: q.condition?.[k] })]),
    )
  }
  for (const k of Object.keys(q.gearUids ?? {})) protect(q.gear?.[k], '装备编号没有对应栏位')
  return owned.sort()
}
export function assertPreserved(from, to) {
  const options = { includeUids: from.copyVersion === 1 }
  protect(isDeepStrictEqual(holdings(from, options), holdings(to, options)), '迁移改变了物资或装备')
  for (const k of [
    'credits',
    'career',
    'unlockedLooks',
    'exhibits',
    'stamps',
    'levels',
    'reserves',
    'pending',
  ]) {
    if (from[k] !== undefined) protect(isDeepStrictEqual(from[k], to[k]), '迁移改变了 ' + k)
  }
  for (const [id, level] of Object.entries(from.baseLevels ?? {})) {
    protect(to.baseLevels?.[id] === level, '设施等级变化')
  }
}
// Keep read-only operations and grants from accidentally spending a
// wallet or replacing the inventory when adding a new reward handler.
export function protectChange(before, after, reason) {
  protectRights(before, after)
  if (reason === 'template') assertPreserved(before, after)
  if (!reason.startsWith('reward.')) return
  protect(after.credits >= before.credits, '发奖不能扣除余额')
  const owned = new Map()
  for (const item of holdings(after)) owned.set(item, (owned.get(item) ?? 0) + 1)
  for (const item of holdings(before)) {
    const copies = owned.get(item)
    protect(copies > 0, '发奖不能移除已有物资')
    owned.set(item, copies - 1)
  }
}
export function validateProfile(q) {
  protect(object(q) && count(q.credits) && q.copyVersion === 1 && q.equipmentVersion === 2, '档案或余额缺失')
  if (q.career !== undefined) career(q.career)
  for (const key of ['stash', 'prepared', 'secured', 'inbox']) protect(Array.isArray(q[key]), '物资分区缺失')
  protect(object(q.gear) && object(q.gearUids) && object(q.layout), '装备结构缺失')
  holdings(q)
}
// Format 0 is the pre-journal JSON. The original equipment-v1 redemption
// (retired parts -> credits) is handled only by the existing legacy converter.
const migrations = [
  (data) => {
    protect(object(data) && count(data.credits), '旧档余额缺失')
    protect(!(data.copyVersion === 1 && data.equipmentVersion !== 2), '装备版本缺失')
    const next = loadProfile(data, { settle: false }).profile
    return next
  },
]
export const assetVersion = migrations.length
export function migrateProfile(data, version = 0) {
  protect(count(version) && version <= assetVersion, '请使用支持该版本的服务端')
  let q = structuredClone(data)
  for (let i = version; i < assetVersion; i++) {
    const next = migrations[i](structuredClone(q))
    if (i === 0 && q.equipmentVersion !== 2) protect(next.credits >= q.credits, '历史折算余额减少')
    else assertPreserved(q, next)
    q = next
  }
  validateProfile(q)
  const canonical = loadProfile(q, { settle: false }).profile
  assertPreserved(q, canonical)
  return canonical
}
