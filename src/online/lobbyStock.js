import { indexButton } from '../fitting/attachmentIndex.js'
import { lootCatalog } from '../content/loot.js'
import { blockedReason } from '../application/tradeRules.js'
import { gearOffer, supplyName } from '../application/procurement.js'
import { childrenOf } from '../equipmentCopies.js'
import { slots, worth, warehouse, size, mass } from '../cargo.js'
import {
  slotsFor,
  compatible,
  parts,
  grades,
  gradeColors,
  gearId,
  kitValue,
  labels,
  partName,
  wearSlots,
} from '../kitCatalog.js'
import { partIcon } from '../kitIcon.js'
import { icon } from '../icons.js'
import { attributeSummary } from '../fitting/attributes.js'
import { editorGear } from './editor.js'

const { byId } = lootCatalog
const num = (n) => n.toLocaleString('en-US')
export const money = (n) => `<strong class="sw-money">◈ ${num(n)}</strong>`
export function art(id) {
  if (!id) return '<i class="sw-empty">＋</i>'
  const { tile } = byId[id]
  return (
    partIcon(id) ||
    `<i class="atlas" style="--u:${((tile % 4) * 100) / 3}%;--v:${(Math.floor(tile / 4) * 100) / 3}%"></i>`
  )
}
export const tint = (id) => gradeColors[byId[id]?.grade] || '#8b999f'
const shortId = (pos) => (pos?.uid ? '#' + pos.uid.slice(-6).toUpperCase() : '')
const place = (pos) => String.fromCharCode(65 + pos.x) + (pos.y + 1)
const copyNote = (id, pos) => {
  const count = childrenOf(pos).length
  if (wearSlots.includes(byId[id]?.slot)) return (pos.condition ?? 100) + '%'
  return count ? '含 ' + count + ' 件' : ''
}
const legend = (name, value) => `<div><small>${name}</small><b>${value}</b></div>`
function lockNote(model) {
  if (!model.locked) return ''
  const hint = model.data.room.phase === 'queued' ? '先取消匹配，再取消准备' : '取消准备'
  return `<div class="sw-alert">准备后配装已锁定，请返回大厅${hint}。</div>`
}
const cash = (action, label, off = false) =>
  `<button class="sw-cta" data-lobby="${action}" ${off ? 'disabled' : ''}>${label}</button>`

export function gearSummary(q) {
  const { gear } = q
  const current = ['weapon', 'helmet', 'vest', 'pack']
    .map((k) => {
      const id = gearId(k, gear[k])
      return `<div><i style="--tone:${tint(id)}">${art(id)}</i>
      <div><small>${labels[k]}</small><b>${partName(k, gear[k])}</b></div></div>`
    })
    .join('')
  return `<aside class="sw-stats">
    <small class="sw-mono">FALCON　 /　 01</small><h2>游隼</h2>
    <div class="sw-tally">${legend('行动', q.runs)}${legend('撤离', q.wins)}${legend('淘汰', q.kills)}</div>
    <button class="sw-summary" data-lobby="kit">
    <div class="sw-line">当前配装　${money(kitValue(gear))}${icon('forward')}</div>
    ${current}</button>
    <button class="sw-summary-link" data-lobby="stash">${icon('vault')} 仓库　${q.stash.length} 件<span class="sw-spacer"></span>${icon('forward')}</button>
  </aside>`
}

function grid(q, selected) {
  const { cols, rows } = warehouse(q)
  return `<div class="sw-scroll" data-scroll="cells"><div class="sw-grid" style="--cols:${cols};--rows:${rows}">
    ${q.stash
      .map((id, i) => {
        const pos = q.layout.stash[i],
          { x, y, rot } = pos
        const badge = pos.locked ? '已锁' : copyNote(id, pos)
        const [w, h] = size(id, rot)
        const { name } = byId[id]
        return `<button class="sw-cell" aria-label="${name} ${place(pos)} ${badge}" title="${name}　${place(pos)} ${badge} ${shortId(pos)}" aria-pressed="${selected === i}" data-lobby="inspect" data-index="${i}"
      style="--tone:${tint(id)};--unit:${Math.min(w, h)};--tilt:${rot ? '90deg' : '0deg'};grid-area:${y + 1}/${x + 1}/span ${h}/span ${w}">${art(id)}
      ${badge ? `<b class="sw-badge">${badge}</b>` : ''}<span>${name}</span></button>`
      })
      .join('')}</div></div>`
}

function itemDetails(q, i, disabled) {
  const id = q.stash[i]
  if (!id) return '<p>仓库暂无物资，撤离后可在这里查看带出的战利品。</p>'
  const item = byId[id],
    pos = q.layout.stash[i]
  const attached = childrenOf(pos)
  // Inspect this exact assembly. The currently worn copy can have the same
  // model tier but a completely different set of attached items.
  const summary =
    item.slot === 'weapon'
      ? attributeSummary(editorGear({ editor: {} }, { id, after: pos.attached ?? {} }), { compact: true })
      : ''
  const blocked = disabled || pos.locked
  const copies = q.stash.flatMap((v, j) => (v === id ? [j] : []))
  const comparison =
    item.slot && copies.length > 1
      ? `<section class="sw-compare"><small>同款库存　${copies.length} 件</small>
    <section>${copies
      .map((j) => {
        const at = q.layout.stash[j]
        return `<button data-lobby="inspect" data-index="${j}" aria-pressed="${i === j}">${place(at)}　${copyNote(id, at) || shortId(at)}${at.locked ? ' · 锁' : ''}</button>`
      })
      .join('')}</section></section>`
      : ''
  return `<div class="sw-item" style="--tone:${tint(id)}">
    <div>${art(id)}</div>
    <section class="sw-line"><h3>${item.name}</h3>${money(worth([id], [pos]))}</section>
    ${item.slot ? `<small class="sw-serial">仓位 ${place(pos)}　·　${shortId(pos)}　·　${pos.bound ? '已绑定' : '未绑定'}</small>` : ''}
    <p>${item.area} 格　·　${Number(mass([id], [pos]).toFixed(2))} kg　·　${item.slot ? labels[item.slot] : pos.bound ? '已绑定' : '未绑定'}
    ${wearSlots.includes(item.slot) ? '　耐久 ' + (pos.condition ?? 100) + '%' : ''}</p>
    ${comparison}
    ${summary ? `<section class="sw-stock-attributes">${summary}</section>` : ''}
    ${
      attached.length
        ? `<section class="sw-contents"><small>随整件转移　/　${attached.length} 件</small>
      ${attached
        .map(
          (c) => `<section>${art(c.id)}<span>${byId[c.id].name}<small>${shortId(c)}</small></span>
        <button data-lobby="detach" data-child="${c.uid}" ${blocked ? 'disabled' : ''}>取下</button></section>`,
        )
        .join('')}</section>`
        : ''
    }

    ${
      attached.length
        ? '<small>回收前请先取下所含物品。仓库满时，取下的物品转入待收取。</small>'
        : `<div class="sw-controls sw-trade-buttons">
        <button class="sw-btn" data-lobby="sell" ${blocked ? 'disabled' : ''}>
      ${pos.locked ? '已锁定' : '回收一件'} ${money(item.value)}</button>
        <button class="sw-btn" data-lobby="consign" ${blocked || blockedReason(q,i) ? 'disabled' : ''} title="${blockedReason(q,i) || '在交易行寄售此件'}">${pos.bound ? '已绑定' : '上架寄售'}</button></div>`
    }</div>`
}

export function storage(model) {
  const q = model.data.profile
  const selected = q.layout.stash[model.index]
  const { cols, rows } = warehouse(q)
  return `<article class="sw-pane sw-wide">
    <div class="sw-line"><h2>物资仓库</h2>
    <span>已占 ${slots(q.stash)} / ${cols * rows} 格　　总估值 ${money(worth(q.stash, q.layout.stash))}</span></div>
    ${lockNote(model)}
    <div class="sw-vault">${grid(q, model.index)}
      <section class="sw-scroll" data-scroll="details">${itemDetails(q, model.index, model.locked)}
        <div class="sw-rule">待收取　${q.inbox.length} 件</div>
        ${
          q.inbox
            .map(
              (
                { id, attached },
                i,
              ) => `<button class="sw-parcel" data-lobby="claim" data-index="${i}" ${model.locked ? 'disabled' : ''}>
          ${art(id)}<b>${byId[id].name}${attached ? '　+' + Object.keys(attached).length : ''}</b><span class="sw-spacer"></span>领取</button>`,
            )
            .join('') || '<p>仓库满时，多余的物资会暂存于此。</p>'
        }
      </section>
    </div>
    <div class="sw-line"><button data-lobby="home" class="sw-btn">返回大厅</button>
      ${
        byId[q.stash[model.index]]?.slot
          ? `${byId[q.stash[model.index]].slot === 'weapon' ? `<button class="sw-btn" data-lobby="workshop" ${model.locked || selected.locked ? 'disabled' : ''}>单件改装</button>` : `<small>仓位 ${place(selected)}　${shortId(selected)}</small>`}${cash('plan', selected.locked ? '物品已锁定' : '将这件加入配装', model.locked || selected.locked)}`
          : '<small>回收一件物资后会直接增加账号资金。</small>'
      }</div>
  </article>`
}
export function confirmDialog(model) {
  const q = model.data.profile
  const item = byId[q.stash[model.index]]
  return `<div class="sw-modal"><section role="dialog" aria-modal="true" aria-label="订单确认"><h2>回收物资</h2>
    <p>回收「${item.name}」一件，收入 ${money(item.value)}。此操作无法撤销。</p><div class="sw-controls">
      <button class="sw-btn" data-lobby="cancel">取消</button>
      ${cash('confirm', '确认回收')}</div></section></div>`
}
const portRows = [
  ['stock', 'sideSight', 'mount', 'optic', 'device', 'topRail', 'leftRail', 'guard', 'barrel'],
  ['rearGrip', 'magwell', 'mag', 'frontGrip', 'support', 'leftPanel', 'rightPanel', 'rightRail', 'muzzle'],
]
export function workshopView(model) {
  const q = model.data.profile,
    { parent, slot, original, paying } = model.editor
  const {
    id,
    before,
    after,
    take,
    buys,
    back,
    weight,
    oldWeight,
    value,
    oldValue,
    mail,
    changed,
    cost,
    ready,
  } = model.report
  const design = parts[id].t
  const slots = slotsFor(design)
  const selected = after[slot],
    previous = before[slot]
  const active = original ? before : after
  const current = editorGear(model, model.report)
  const baseline = editorGear({ editor: { original: true } }, model.report)
  const cards = (row) =>
    `<div class="sw-ports" data-band="${row[0]}" style="--count:${row.filter((k) => slots.includes(k)).length}">${row
      .filter((k) => slots.includes(k))
      .map((k) => {
        const item = active[k]
        const modified = before[k]?.uid !== after[k]?.uid || before[k]?.id !== after[k]?.id
        return `<button data-lobby="editSlot" data-part="${k}" title="${item ? byId[item.id].name : labels[k] + ' · 空位'}" style="--tone:${tint(item?.id)}"
      aria-pressed="${slot === k}" class="${item ? 'filled' : ''} ${modified ? 'altered' : ''}">
      <span>${labels[k]}</span>${art(item?.id)}</button>`
      })
      .join('')}</div>`
  const candidates = Object.values(parts).filter((it) => it.k === slot && compatible(design, slot, it.t))
  const copies = q.stash.flatMap((it, i) =>
    byId[it].slot === slot && compatible(design, slot, byId[it].tier)
      ? [{ id: it, ...q.layout.stash[i] }]
      : [],
  )
  const choice = (it, origin, token, price, off = false) => {
    const isCurrent = selected?.id === it?.id && selected?.uid === it?.uid
    const quality = it ? byId[it.id].grade : null
    return `<button data-lobby="editCopy" data-item-id="${it?.id || ''}" data-uid="${token}" aria-pressed="${isCurrent}" ${off ? 'disabled' : ''} style="--tone:${tint(it?.id)}">
      ${art(it?.id)}<span><b>${it ? byId[it.id].name : '留空'}</b>
      <small>${it ? `<i>${grades[quality]}色</i>　` : ''}${origin}${it?.uid ? ' · ' + shortId(it) : ''}</small></span>
      <strong>${isCurrent ? '✓ 已选' : off ? (it?.locked ? '已锁定' : '售罄') : price ? money(price) : '选择'}</strong></button>`
  }
  const stock = copies.map((it) => choice(it, '仓位 ' + place(it), it.uid, 0, it.locked)).join('')
  const market = candidates
    .filter((it) => previous?.id !== it.id && !copies.some((c) => !c.locked && c.id === it.id))
    .map((it) => {
      const offer = gearOffer(q, it.id)
      return choice(it, supplyName(q, offer), 'buy:' + it.id, offer?.cost, !offer)
    })
    .join('')
  const currentPos = parent
    ? '仓位 ' + place(q.layout.stash[model.index]) + '　' + shortId(q.layout.stash[model.index])
    : '出战配装　/　预改装'
  const identity = `<section class="sw-inspect sw-mod-view">
    <header class="sw-line"><section><small class="sw-mono">${currentPos}</small><h1>${byId[id].name}</h1></section>
      <section class="sw-mod-tally"><small>${original ? '原组合' : '当前预览'}　${Object.keys(active).length} / ${slots.length}</small>
      <div>${money(original ? oldValue : value)}　${(original ? oldWeight : weight).toFixed(2)} kg</div></section></header>
    <aside class="sw-mod-attributes" id="sw-mod-attributes" data-scroll="previewAttributes" aria-label="武器属性">
      ${attributeSummary(current, { base: baseline })}
    </aside>
    ${cards(portRows[0])}
    <div class="sw-inspect-view" data-orbit aria-label="拖动旋转，滚轮缩放，双击复位">
      <svg class="sw-leader" aria-hidden="true"><path/><circle r="4"/></svg>
    </div>
    ${cards(portRows[1])}
    <div class="sw-line sw-compare-bar"><button data-lobby="editCompare" ${changed ? '' : 'disabled'}>${original ? '返回预览' : '对比原件'}</button>
    <small>${changed ? '估值变化　' + (value >= oldValue ? '+' : '−') + num(Math.abs(value - oldValue)) : '选择栏位查看适配物品'}</small>
    <button type="button" data-art-open aria-haspopup="dialog">全屏检视 <kbd>V</kbd></button>
    <button data-lobby="editStats" aria-controls="sw-mod-attributes" aria-expanded="false">武器属性</button>
    <button data-lobby="library">单件方案</button>
    <button data-lobby="loFlip">另一侧　↻</button></div>
  </section>`
  const summary = changed
    ? `<div class="sw-edit-summary">
    ${take.map(({ from }) => `<div class="sw-line"><span>取用　${byId[q.stash[from]].name}</span><small>${place(q.layout.stash[from])} · ${shortId(q.layout.stash[from])}</small></div>`).join('')}
    ${back.map((it) => `<div class="sw-line"><span>退回　${byId[it.id].name}</span><small>${shortId(it)}</small></div>`).join('')}
    ${buys.map((it) => `<div class="sw-line"><span>${supplyName(q,it)}　${byId[it.id].name}</span>${money(it.cost)}</div>`).join('')}
    ${mail ? `<p class="sw-alert">${mail} 件转入待收取</p>` : ''}</div>`
    : ''
  const saveLabel = parent
    ? cost
      ? paying
        ? '确认支付 ' + num(cost)
        : '补购并保存'
      : '保存组合'
    : '带回配装台'
  const pane = `<article class="sw-pane sw-edit">
    <header class="sw-line"><h2>${labels[slot]}</h2><small>适配 ${candidates.length} 款　库存 ${copies.length} 件</small>${indexButton(design)}</header>
    ${lockNote(model)}
    <div class="sw-scroll sw-choices" data-scroll="options-${slot}">
    <div class="sw-rule">当前组合</div>
    ${previous ? choice(previous, '原件', parent ? previous.uid : 'original') : ''}
    ${choice(null, previous ? '移出此组合' : '当前为空', '')}
    ${stock ? '<div class="sw-rule">仓库库存</div>' + stock : ''}
    ${market ? '<div class="sw-rule">补购报价</div>' + market : ''}
    </div>
    <div class="sw-line"><b>变更预览${changed ? ' · ' + (take.length + buys.length + back.length) + ' 项' : ''}　${cost ? money(cost) : ''}</b><button data-lobby="editReset" ${!changed ? 'disabled' : ''}>重置</button></div>
    ${summary}
    <small class="${!ready ? 'sw-alert' : ''}">${!ready ? '余额不足，无法保存' : parent ? (cost ? '确认后扣款并绑定补购物品，当前穿戴不变。' : '保存后留在原仓位，当前穿戴不变。') : '先带回配装台预览，确认整套配装后再结算。'}</small>
    <div class="sw-controls"><button class="sw-btn" data-lobby="${parent ? 'stash' : 'kit'}">${changed ? '放弃修改' : parent ? '返回仓库' : '返回配装台'}</button>
      ${cash('editSave', saveLabel, (parent && !changed) || !ready || model.locked)}</div>
  </article>`
  return { identity, pane }
}
