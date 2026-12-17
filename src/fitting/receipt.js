import { previewKit, selectCopy, appearanceOf } from '../kit.js'
import { accessorySlots, gunSlots, baseSlot, parentGun, isGun } from '../kitCatalog.js'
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
  for (const gun of gunSlots) {
    selectCopy(q, stored, gun, draft.gear[gun] ?? 0, draft.pick?.[gun])
    if (omitted.has(gun)) selectCopy(q, target, gun, q.gear[gun] ?? 0)
  }
  for (const k of omitted) {
    if (isGun(k) || k.startsWith('s:')) continue
    if (k.startsWith('refresh:')) {
      if (target.refresh) delete target.refresh[k.slice('refresh:'.length)]
      continue
    }
    if (target.refresh) delete target.refresh[k]
    if (cosmetics.includes(k)) {
      target.appearance[k] = appearanceOf(q)[k]
      continue
    }
    if (omitted.has(parentGun(k)) && accessorySlots.includes(baseSlot(k))) continue
    selectCopy(q, target, k, accessorySlots.includes(baseSlot(k)) ? stored.gear[k] : q.gear[k])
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
    const disabledByParent = omitted.has(parentGun(line.k)) && accessorySlots.includes(baseSlot(line.k))
    if (line.type === '卸下') {
      const ret = report.returns.find((row) => row.id === line.id && row.uid === q.gearUids?.[line.k])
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
      note:
        (parentGun(line.k) === 'secondary' ? '副武器 · ' : '') +
        receiptLine(q, line) +
        (line.uid ? ' · #' + line.uid.slice(-6).toUpperCase() : ''),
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
    if (report.lines.some((line) => line.type === '卸下' && q.gearUids?.[line.k] === row.uid)) continue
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
