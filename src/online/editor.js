import { gearOffer, supplyName } from '../application/procurement.js'
import { place } from '../fitting/data.js'
import { socket, gearOf, gearId, parts, accessorySlots, compatible } from '../kitCatalog.js'
import { mass, worth } from '../cargo.js'
import { outfit, previewKit, selectCopy } from '../kit.js'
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
      const original = editor.basePlan ?? model.draft
      plan.gear[key] = original.gear[key]
      plan.pick ??= {}
      if (Number.isInteger(original.pick?.[key])) plan.pick[key] = original.pick[key]
      else delete plan.pick[key]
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
  editor.original = editor.paying = false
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
  editor.original = editor.paying = editor.filtersOpen = false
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

export function slotOffers(model) {
  const design = parts[model.report.id].t
  const {
    editor: { parent, slot },
    data: { profile: q },
    report: { before, after },
  } = model
  const original = before[slot],
    selected = after[slot]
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
      return { id, token: 'buy:' + id, cost: offer?.cost, disabled: !offer, source: supplyName(q, offer) }
    })
  const current = original ? [{ ...original, token: parent ? original.uid : 'original', source: '原件' }] : []
  const empty = { token: '', source: '留空' }
  const rows = [...current, ...copies, ...sale, empty]
  const active =
    rows.find((r) => r.token === model.editor.candidate) ??
    rows.find((r) => r.id === selected?.id && (!r.uid || selected?.uid === r.uid)) ??
    empty
  return { current, copies, sale, empty, active }
}

export function firstOffer(model) {
  const { slot } = model.editor
  if (model.report.after[slot]) return
  const { copies, sale } = slotOffers(model)
  return [...copies, ...sale].find((r) => !r.disabled)?.token
}
