import { copySkin } from '../content/weaponSkins.js'
import { lookOf } from '../livery.js'
import { gearOffer, supplyName } from '../application/procurement.js'
import { place } from '../fitting/data.js'
import { socket, gearOf, gearId, parts, accessorySlots, compatible } from '../kitCatalog.js'
import { canDeposit, mass, worth } from '../cargo.js'
import { outfit, previewKit, selectCopy, selectedCopies, resolveCopies } from '../kit.js'
import { previewStored } from '../workshop.js'

// Root entry always reads the confirmed profile. Draft and catalogue entry
// are explicit choices, never aliases for the currently worn copy.
export function workshopTarget(q, target = 'current', draft, gun = 'weapon') {
  if (target && target === q.gearUids.secondary) gun = 'secondary'
  if (target === 'current' && !q.gear[gun]) return
  if (target === 'current' || (target && target === q.gearUids[gun])) {
    const basePlan = outfit(q)
    return { gun, equipped: true, basePlan, plan: structuredClone(basePlan) }
  }
  if (target === 'draft') return { gun, basePlan: draft, plan: structuredClone(draft) }
  if (parts[target]?.k === 'weapon') {
    const basePlan = structuredClone(draft ?? outfit(q))
    selectCopy(q, basePlan, gun, parts[target].t)
    for (const k of accessorySlots) basePlan.gear[socket(gun, k)] = 0
    return { gun, preview: true, basePlan, plan: structuredClone(basePlan) }
  }
  if (previewStored(q, target, {})) return { parent: target, changes: {} }
}
function bundle(q, plan, gun = 'weapon') {
  const staged = previewKit(q, plan)
  const attached = {}
  for (const k of accessorySlots) {
    const key = socket(gun, k)
    if (plan.gear[key]) attached[k] = { id: gearId(k, plan.gear[key]), uid: staged.next.gearUids[key] }
  }
  const id = gearId(gun, plan.gear[gun])
  return {
    attached,
    uid: staged.next.gearUids[gun],
    report: staged.report,
    id,
    value: worth([id], [{ attached }]),
    weight: mass([id], [{ attached }]),
  }
}
export function readEditor(model) {
  const {
    editor,
    draft,
    data: { profile: q },
  } = model
  if (editor.parent) return previewStored(q, editor.parent, editor.changes)
  const original = bundle(q, editor.basePlan ?? draft, editor.gun),
    pending = bundle(q, editor.plan, editor.gun)
  const { id, attached: after, weight, value, report } = pending,
    before = original.attached
  const take = [],
    back = [],
    buys = []
  let changed = false
  for (const k of accessorySlots) {
    if (after[k]?.uid === before[k]?.uid && after[k]?.id === before[k]?.id) continue
    changed = true
    if (before[k] && q.gearUids[socket(editor.gun, k)] === before[k].uid && before[k].uid)
      back.push(before[k])
    const line = report.lines.find((it) => it.k === socket(editor.gun, k))
    if (line?.from !== undefined) take.push(line)
    if (line?.cost) buys.push(line)
  }
  return {
    id,
    uid: editor.preview ? undefined : pending.uid,
    before,
    after,
    weight,
    value,
    oldValue: original.value,
    oldWeight: original.weight,
    cost: buys.reduce((n, b) => n + b.cost, 0),
    changed,
    ready: editor.equipped ? report.ready : true,
    reason: editor.equipped ? report.reason : '',
    take,
    back,
    buys,
    mail: report.mail,
  }
}
export function skinTarget(model) {
  const { editor, report, data: { profile: q } } = model
  const uid = editor.parent ?? report.uid
  if (!uid || editor.preview) return
  return Object.values(q.gearUids).includes(uid) || q.layout.stash.some(at => at.uid === uid && !at.locked) ? uid : undefined
}
export function editorLook(model) {
  const q = model.data.profile
  const weapon = model.report.id
  const id = copySkin(q, weapon, skinTarget(model))
  return { ...lookOf(q), wornSkins: id ? { [weapon]: id } : {} }
}
export function editorGear(model, report) {
  const gear = gearOf(null)
  gear.weapon = parts[report.id].t
  for (const [k, item] of Object.entries(model.editor.original ? report.before : report.after))
    gear[k] = parts[item.id].t
  return gear
}
export function setChoice(model, token) {
  const {
    editor,
    data: { profile: q },
  } = model
  const { slot, plan, gun = 'weapon' } = editor
  const key = socket(gun, slot)
  if (editor.parent) {
    const changes = { ...editor.changes, [slot]: token || null }
    if (!previewStored(q, editor.parent, changes)) return false
    editor.changes = changes
  } else {
    if (token === 'original') {
      const original = slotTarget(q, editor).item
      selectCopy(q, plan, key, parts[original?.id]?.t ?? 0)
    } else {
      const market = token.startsWith('buy:')
      const index = token && !market ? q.layout.stash.findIndex((at) => at.uid === token) : undefined
      const item = parts[market ? token.slice(4) : q.stash[index]]
      if (token && (item?.k !== slot || !compatible(plan.gear[gun], slot, item.t))) return false
      selectCopy(q, plan, key, item?.t ?? 0, index)
    }
  }
  editor.original = false
  return true
}

// Each slot edits a temporary copy. Cancelling only rewinds the current selection,
// leaving all earlier staged changes (including exact inventory UIDs) intact.
export function startSlot(editor, slot) {
  if (editor.slot && editor.slot !== slot) finishSlot(editor, false)
  if (!editor.slot) {
    editor.restore = structuredClone(editor.parent ? editor.changes : editor.plan)
    editor.slot = slot
  }
  editor.panel = ''
  editor.original = false
  editor.filter = 'all'
  editor.filtersOpen = false
  editor.candidate = undefined
}
export function finishSlot(editor, keep) {
  if (!keep && editor.restore) {
    if (editor.parent) editor.changes = editor.restore
    else editor.plan = editor.restore
  }
  editor.slot = null
  editor.panel = ''
  editor.original = editor.filtersOpen = false
  delete editor.restore
  delete editor.candidate
}
export function clearAssembly(model) {
  const {
    editor,
    report,
    data: { profile },
  } = model
  finishSlot(editor, true)
  if (editor.parent) {
    editor.changes = Object.fromEntries(Object.keys(report.before).map((k) => [k, null]))
  } else {
    for (const slot of accessorySlots) selectCopy(profile, editor.plan, socket(editor.gun, slot), 0)
  }
}

// A catalogue model is never authority to modify a gun, even if the player
// also owns an identical one. Drafts may explicitly point to a stored copy.
function slotTarget(q, { parent, gun, plan, preview, slot }) {
  if (preview) return {}
  const i = parent ? q.layout.stash.findIndex((at) => at.uid === parent) : plan.pick?.[gun]
  if (Number.isInteger(i)) {
    const at = q.layout.stash[i]
    if (!at || at.locked || (!parent && q.stash[i] !== gearId(gun, plan.gear[gun]))) return {}
    return { parent: at.uid, item: at.attached?.[slot] }
  }
  if (!q.gear[gun] || q.gear[gun] !== plan.gear[gun]) return {}
  const key = socket(gun, slot)
  const item = q.gear[key] ? { id: gearId(slot, q.gear[key]), uid: q.gearUids[key] } : undefined
  return { gun, item }
}

export function slotOffers(model) {
  const design = parts[model.report.id].t
  const {
    editor: { parent, slot },
    data: { profile: q },
    report: { after },
  } = model
  const target = slotTarget(q, model.editor)
  const original = target.item
  const selected = after[slot]
  const copies = q.stash.flatMap((id, i) => {
    const p = parts[id]
    if (p?.k !== slot || !compatible(design, slot, p.t)) return []
    if (
      Object.entries(model.editor.plan?.pick ?? {}).some(
        ([k, j]) => j === i && k !== socket(model.editor.gun, slot),
      )
    )
      return []
    const at = q.layout.stash[i]
    if (at.uid && original?.uid === at.uid) return []
    return [{ id, token: at.uid, source: '仓位 ' + place(at), disabled: at.locked, uid: at.uid }]
  })
  const own = new Set(copies.filter((v) => !v.disabled).map((v) => v.id))
  const sale = Object.values(parts)
    .filter((p) => p.k === slot && compatible(design, slot, p.t) && original?.id !== p.id && !own.has(p.id))
    .map(({ id }) => {
      const offer = gearOffer(q, id)
      return { id, token: 'buy:' + id, cost: offer?.cost, offer, disabled: !offer, source: supplyName(q, offer) }
    })
  const current = original ? [{ ...original, token: parent ? original.uid : 'original', source: '原件' }] : []
  const empty = { token: '', source: '留空' }
  const rows = [...current, ...copies, ...sale, empty]
  const active =
    rows.find((r) => r.token === model.editor.candidate) ??
    rows.find((r) => r.id === selected?.id && (!r.uid || selected?.uid === r.uid)) ??
    empty
  const { filter } = model.editor
  const hidden = (filter === 'owned' && !copies.includes(active)) ||
    (filter === 'sale' && !sale.includes(active)) ||
    (['low', 'high'].includes(filter) && active === empty)
  const loose = !target.gun && !target.parent
  const installed = active === current[0]
  const stored = loose && !!active.uid && !active.disabled
  let reason = ''
  if (hidden) reason = '请在列表中选择'
  else if (active.disabled) reason = active.uid ? '已锁定' : '已售罄'
  else if (installed) reason = '已安装'
  else if (!active.id && !original) reason = '已留空'
  else if (stored) reason = '已入库'
  else if (active.cost > q.credits) reason = '余额不足'
  else if (loose && active.cost && !canDeposit(q, active.id)) reason = '仓库空间不足'
  const label = active.cost ? (loose ? '购买入库' : '购买安装') : active.id ? '安装' : '卸下'
  const previewLabel = installed ? '保留原件' : active.id ? '预安装' : '预卸下'
  const owned = !hidden && (stored || installed)
  return { current, copies, sale, empty, active, target, loose, reason, label, previewLabel, owned, hidden }
}

// Re-anchor the open slot to the committed copy before the lobby paints.
// Keep other staged slots, resolving their indices by UID after a withdrawal.
export function resumeWorkshop(editor, previous, q, fields) {
  const { slot, gun, parent } = editor
  if (parent) {
    if (slot) delete editor.changes[slot]
    else editor.changes = {}
    if (!previewStored(q, parent, editor.changes)) return false
  } else if (!slot) {
    editor.basePlan = outfit(q)
    editor.plan = structuredClone(editor.basePlan)
  } else {
    const key = socket(gun, slot)
    const installed = fields.parent
      ? parts[q.layout.stash.find((at) => at.uid === fields.parent)?.attached?.[slot]?.id]?.t ?? 0
      : q.gear[key] ?? 0
    const remap = (source) => {
      const plan = structuredClone(source)
      const copies = selectedCopies(previous, plan)
      if (!fields.loose) {
        delete copies[key]
        plan.gear[key] = installed
      }
      return resolveCopies(q, plan, copies) ? plan : null
    }
    editor.basePlan = remap(editor.basePlan)
    editor.plan = remap(editor.plan)
    if (!editor.basePlan || !editor.plan) return false
    if (fields.loose) {
      const existing = new Set(previous.layout.stash.map((at) => at.uid))
      const i = q.stash.findIndex((id, j) => id === fields.loose && !existing.has(q.layout.stash[j].uid))
      if (i < 0) return false
      // This copy is already paid for. Only independent unsaved changes
      // should prompt before switching to a different gun.
      selectCopy(q, editor.basePlan, key, parts[fields.loose].t, i)
      selectCopy(q, editor.plan, key, parts[fields.loose].t, i)
    }
  }
  finishSlot(editor, true)
  if (slot) startSlot(editor, slot)
  return true
}

export function firstOffer(model) {
  const { slot } = model.editor
  if (model.report.after[slot]) return
  const { copies, sale } = slotOffers(model)
  return [...copies, ...sale].find((r) => !r.disabled)?.token
}
