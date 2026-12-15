import { previewKit, selectCopy, appearanceOf } from '../kit.js'
import { parts, accessorySlots } from '../kitCatalog.js'
import { library } from '../armory.js'
import { zoneNames } from '../carryPlan.js'
import { supplyName } from '../application/procurement.js'
import { receiptLine, names, cosmetics } from './data.js'

// Removing a line from the confirmation is a second, reversible preview.
// Keep a moved assembly intact if its parent is unchecked.
export function checkout(ctx) {
  const { q, draft, report, ui } = ctx,
    omitted = ui.omitted ?? new Set()
  const target = structuredClone(draft)
  const stored = structuredClone(draft)
  selectCopy(q, stored, 'weapon', draft.gear.weapon, draft.pick?.weapon)
  if (omitted.has('weapon')) selectCopy(q, target, 'weapon', q.gear.weapon)
  for (const k of omitted) {
    if (k === 'weapon' || k.startsWith('s:')) continue
    if (k.startsWith('refresh:')) {
      if (target.refresh) delete target.refresh[k.slice('refresh:'.length)]
      continue
    }
    if (target.refresh) delete target.refresh[k]
    if (cosmetics.includes(k)) {
      target.appearance[k] = appearanceOf(q)[k]
      continue
    }
    if (omitted.has('weapon') && accessorySlots.includes(k)) continue
    selectCopy(q, target, k, accessorySlots.includes(k) ? stored.gear[k] : q.gear[k])
  }
  if (target.moves) target.moves = target.moves.filter((m, i) => !omitted.has('s:' + i))
  const stage = previewKit(q, target)
  const lines = []
  if (draft.appearance) {
    const worn = appearanceOf(q)
    for (const key of cosmetics) {
      if (draft.appearance[key] === worn[key]) continue
      const design = library[draft.appearance[key] ?? worn[key]]
      lines.push({
        design,
        key,
        note: names[key] + (draft.appearance[key] == null ? ' · 取消展示' : ' · 收藏外观'),
        checked: !omitted.has(key),
      })
    }
  }
  for (const line of report.lines) {
    const included = line.type === '随整件取用'
    const disabledByParent = omitted.has('weapon') && accessorySlots.includes(line.k)
    if (line.type === '卸下') {
      const ret = report.returns.find((row) => row.id === line.id)
      const keep = omitted.has(line.k)
      lines.push({
        id: line.id,
        key: line.k,
        note: (keep ? '保留原件' : '退回仓库') + (ret?.uid ? ' · #' + ret.uid.slice(-6).toUpperCase() : ''),
        blocked: disabledByParent,
        checked: !disabledByParent && !keep,
      })
      continue
    }
    const repair = line.type === '恢复耐久'
    const key = repair ? 'refresh:' + line.k : line.k
    const blocked = disabledByParent || (repair && omitted.has(line.k))
    lines.push({
      id: line.id,
      key,
      cost: line.cost,
      note: receiptLine(q, line) + (line.uid ? ' · #' + line.uid.slice(-6).toUpperCase() : ''),
      blocked: blocked || included,
      checked: !blocked && (included || !omitted.has(key)),
    })
  }
  let nextMove = 0
  for (const [i, move] of report.moves.entries()) {
    const id = 's:' + i
    const selected = !omitted.has(id)
    const quoted = selected ? (stage?.report.moves[nextMove++] ?? move) : move
    lines.push({
      id: move.id,
      key: id,
      cost: quoted.cost,
      note:
        (move.from === 'shop'
          ? q.marketOffers
            ? supplyName(q, quoted)
            : '补购'
          : move.from === 'stash'
            ? '取用'
            : '移至') +
        ' · ' +
        zoneNames[move.to],
      checked: selected,
    })
  }
  lines.sort((a, b) => Number(!!b.cost) - Number(!!a.cost))
  for (const row of stage?.report.returns ?? []) {
    // A removal is a selectable line above, including while unchecked.
    if (report.lines.some((line) => line.k === parts[row.id].k && line.type === '卸下')) continue
    lines.push({
      id: row.id,
      note: '退回仓库 · #' + row.uid.slice(-6).toUpperCase(),
      key: null,
      checked: true,
      blocked: true,
    })
  }
  return { lines, draft: target, report: stage?.report }
}
