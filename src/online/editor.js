import { gearOf, gearId, parts, accessorySlots, compatible } from '../kitCatalog.js'
import { mass, worth } from '../cargo.js'
import { previewKit, selectCopy } from '../kit.js'
import { previewStored } from '../workshop.js'

function bundle(q, plan) {
  const staged = previewKit(q, plan)
  const attached = {}
  for (const k of accessorySlots)
    if (plan.gear[k]) attached[k] = { id: gearId(k, plan.gear[k]), uid: staged.next.gearUids[k] }
  const id = gearId('weapon', plan.gear.weapon)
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
  const original = bundle(q, draft),
    pending = bundle(q, editor.plan)
  const { id, attached: after, weight, value, report } = pending,
    before = original.attached
  const take = [],
    back = [],
    buys = []
  let changed = false
  for (const k of accessorySlots) {
    if (after[k]?.uid === before[k]?.uid && after[k]?.id === before[k]?.id) continue
    changed = true
    if (before[k] && q.gearUids[k] === before[k].uid && before[k].uid) back.push(before[k])
    const line = report.lines.find((it) => it.k === k)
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
    ready: true,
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
  const { slot, plan } = editor
  if (editor.parent) {
    const changes = { ...editor.changes, [slot]: token || null }
    if (!previewStored(q, editor.parent, changes)) return false
    editor.changes = changes
  } else {
    if (token === 'original') {
      plan.gear[slot] = model.draft.gear[slot]
      plan.pick ??= {}
      if (Number.isInteger(model.draft.pick?.[slot])) plan.pick[slot] = model.draft.pick[slot]
      else delete plan.pick[slot]
    } else {
      const market = token.startsWith('buy:')
      const index = token && !market ? q.layout.stash.findIndex((at) => at.uid === token) : undefined
      const item = parts[market ? token.slice(4) : q.stash[index]]
      if (token && (item?.k !== slot || !compatible(plan.gear.weapon, slot, item.t))) return false
      selectCopy(q, plan, slot, item?.t ?? 0, index)
    }
  }
  editor.original = false
  return true
}
