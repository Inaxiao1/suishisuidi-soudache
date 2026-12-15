import { available, appearanceOf, encodeKit, previewKit, selectCopy } from '../kit.js'
import { personal, mass, worth, items, canPack, room, fits, slots } from '../cargo.js'
import { accessorySlots, kitValue, kitSlots, gearId, labels, levels, partName } from '../kitCatalog.js'
import { planMoves, packingList } from '../packingList.js'
import { library } from '../armory.js'
import { gearOffer, supplyName } from '../application/procurement.js'
import { sectionAt } from '../compartments.js'
import { zoneNames } from '../carryPlan.js'

export const names = {
  ...labels,
  weapon: '主武器',
  special: '副武器',
  sidearm: '手枪',
  melee: '近战武器',
  vest: '防弹衣',
  pack: '背包',
  rig: '胸挂',
}
export const equipmentOrder = ['weapon', 'special', 'sidearm', 'melee', 'helmet', 'vest', 'pack', 'rig']
export const cosmetics = ['special', 'melee']
export const grids = (q) => personal(q, 3 + q.levels[0])
export const regions = (q) => Object.fromEntries(grids(q).map((d) => [d.zone, d]))
export const num = (n) => Number(n).toLocaleString('en-US')
export const clean = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const occupied = (d) =>
  slots(d.owner[d.key].filter((id, i) => d.owner.layout[d.key][i].zone === d.zone))
export function metrics(q, draft) {
  const stage = previewKit(q, draft)
  if (!stage) return null
  const { report, next } = stage
  const carrier = stage.refs ? next : q
  const weight =
    mass(kitSlots.map((k) => gearId(k, draft.gear[k])).filter(Boolean)) +
    mass(carrier.prepared, carrier.layout.prepared) +
    mass(carrier.secured, carrier.layout.secured)
  const value =
    kitValue(draft.gear) +
    worth(carrier.prepared, carrier.layout.prepared) +
    worth(carrier.secured, carrier.layout.secured)
  return {
    stage,
    carrier,
    weight,
    value,
    gear: draft.gear,
    zones: regions(carrier),
    report,
    appearance: appearanceOf(next),
  }
}

export function recall(q, draft, row) {
  if (!row) return null
  const { gear, orderLife, appearance, supplies } = row
  const pick = Object.fromEntries(
    Object.entries(draft.pick ?? {}).filter(
      ([k]) =>
        gear[k] === draft.gear[k] && (!accessorySlots.includes(k) || gear.weapon === draft.gear.weapon),
    ),
  )
  const plan = { gear: { ...gear }, orderLife: { ...orderLife }, pick }
  if (appearance) plan.appearance = { ...appearance }
  if (supplies) {
    plan.moves = planMoves(q, supplies, plan.gear)
    if (!plan.moves) return null
  } else if (draft.moves) plan.moves = structuredClone(draft.moves)
  return plan
}
export function saveRow(q, draft, index, name) {
  const result = previewKit(q, draft)
  if (!result?.refs) return null
  return {
    weapon: 0,
    index,
    code: encodeKit(draft),
    name: name.trim(),
    orderLife: draft.orderLife ?? {},
    supplies: packingList(result.next),
    appearance: appearanceOf(result.next),
  }
}
export function modifySupply(q, draft, { add, key, i, to, x, y, rotate }) {
  const state = previewKit(q, draft)
  if (!state?.refs) return { error: state?.report.reason || '配装已变化，请重新选择' }
  const cargo = state.next
  const id = add || cargo[key]?.[i]
  if (!canPack(id)) return { error: '这件物品不能放入随身容器' }
  const prev = add ? null : cargo.layout[key][i]
  if (prev?.locked) return { error: '该物品已锁定' }
  const list = packingList(cargo)
  if (prev) {
    const idx = list.findIndex(([v, z, a, b]) => z === prev.zone && a === prev.x && b === prev.y && v === id)
    if (idx < 0) return { error: '补给位置已变化' }
    list.splice(idx, 1)
    cargo[key].splice(i, 1)
    cargo.layout[key].splice(i, 1)
  }
  if (to !== 'stash') {
    const d = regions(cargo)[to]
    if (!d) return { error: '分区不可用' }
    let target
    if (x !== undefined) {
      const rot = rotate ? !prev?.rot : !!prev?.rot
      if (fits(d, id, x, y, rot)) target = { x, y, rot }
      const bin = sectionAt(d, x, y)
      if (!target && bin && !rotate && items[id][2] > 1) {
        for (const turn of [rot, !rot]) {
          if (fits(d, id, bin.x, bin.y, turn)) {
            target = { x: bin.x, y: bin.y, rot: turn }
            break
          }
        }
      }
    } else target = room(d, id)
    if (!target)
      return {
        error: zoneNames[to] + (to === 'pocket' && items[id][2] > 1 ? '只能放单格物资' : '没有连续空格'),
      }
    list.push([id, to, target.x, target.y, ...(target.rot ? [1] : [])])
  }
  const moves = planMoves(q, list, draft.gear)
  if (!moves) return { error: '请先核对锁定的物品与格位' }
  const plan = { ...draft, moves }
  const result = previewKit(q, plan)
  if (!result?.refs) return { error: result?.report.reason || '无法放入该位置' }
  return { plan }
}

export function choices(q, draft, slot) {
  if (cosmetics.includes(slot)) {
    const active = (draft.appearance ?? appearanceOf(q))[slot]
    return library
      .filter((p) => p.slot === slot)
      .map((p) => ({ t: p.id, name: p.name, active: p.id === active, style: true }))
  }
  const list = []
  for (let t = 1; t <= levels[slot]; t++) {
    const id = gearId(slot, t),
      name = partName(slot, t),
      active = t === draft.gear[slot]
    const owned = available(q, id)
    const worn = t === q.gear[slot]
    const current = draft.pick?.[slot]
    if (worn)
      list.push({
        id,
        t,
        name,
        worn,
        active: active && !Number.isInteger(current),
        life: q.condition?.[slot] ?? 100,
      })
    for (const { i, life } of owned)
      list.push({
        id,
        t,
        i,
        name,
        life,
        active: active && (current === i || (!worn && !Number.isInteger(current) && i === owned[0].i)),
        count: owned.length,
      })
    if (!owned.length && !worn)
      list.push({ id, t, name, active, market: true, life: draft.orderLife?.[slot] ?? 100 })
  }
  return list
}
export function tryChoice(q, draft, slot, row) {
  const trial = structuredClone(draft)
  if (cosmetics.includes(slot)) {
    trial.appearance = { ...(trial.appearance ?? appearanceOf(q)), [slot]: row?.t ?? null }
    return trial
  }
  if (!row?.active) {
    selectCopy(q, trial, slot, row?.t ?? 0, row?.i)
    if (trial.refresh) delete trial.refresh[slot]
  }
  if (row?.market)
    trial.orderLife = {
      ...trial.orderLife,
      ...(slot === 'helmet' || slot === 'vest' ? { [slot]: row.life } : {}),
    }
  return trial
}
export const receiptLine = (q, line) =>
  line.type === '交易所'
    ? supplyName(q, line) + (['helmet', 'vest'].includes(line.k) ? ' · ' + (line.life ?? 100) + '%' : '')
    : line.from !== undefined
      ? '仓库 ' +
        place(q.layout.stash[line.from]) +
        (['helmet', 'vest'].includes(line.k) ? ' · ' + line.life + '%' : '')
      : line.type
export const place = (at) => String.fromCharCode(65 + at.x) + (at.y + 1)
export function quoteForRow(q, row) {
  if (!row?.market) return null
  return gearOffer(q, row.id, row.life)
}
