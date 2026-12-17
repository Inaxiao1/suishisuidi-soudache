import { attributeSummary } from './attributes.js'
import { catalogControls, catalogSlot, inGroup } from './catalog.js'
import { conditions } from '../exchange.js'
import { gearOffer, supplyName } from '../application/procurement.js'
import {
  gearId, isGun, asWeapon,
  partName,
  labels,
  gradeColors,
  parts,
  wearSlots,
  slotsFor,
  overviewSlots,
  protection,
  kitValue,
} from '../kitCatalog.js'
import { encodeKit } from '../kit.js'
import { items } from '../cargo.js'
import { zoneNames } from '../carryPlan.js'
import { planEntries } from '../planLibrary.js'
import { currency as money } from '../currency.js'
import { icon, supplyArt, imageFor } from './art.js'
import { num, clean, names, place, occupied, quoteForRow, grids } from './data.js'
import { slotCount } from '../compartments.js'
import { sections } from '../compartmentUI.js'
import { checkout } from './receipt.js'
const grades = { 100: '全新', 85: '几乎全新', 55: '破损' }
const button = (action, caption, primary = false, off = false, extra = '') =>
  `<button class="${primary ? 'ft-accent' : ''}" data-fit="${action}" ${extra} ${off ? 'disabled' : ''}>${caption}</button>`
const row = (label, value) => `<div class="ft-stat"><span>${label}</span><b>${value}</b></div>`
const gridIcon = (d) =>
  `<div class="ft-shape" style="--count:${d.cols}">${sections(d) || Array.from({ length: slotCount(d) }, () => '<i></i>').join('')}</div>`
function product(ctx, entry) {
  const { q, ui } = ctx
  const { slot } = ui
  if (!entry.id)
    return `<div class="ft-descriptor"><h2>${entry.name}</h2>${row('类别', '近战武器')}${row('来源', '个人收藏')}</div>`
  const item = parts[entry.id],
    armor = wearSlots.includes(slot)
  const offer = quoteForRow(q, entry)
  const life = offer?.life ?? entry.life
  const capacity = ['pack', 'rig'].includes(slot)
    ? grids(ctx.selection.preview.stage.next).find((d) => d.zone === slot)
    : null
  const g = asWeapon(ctx.selection.trial.gear, slot)
  const attach = isGun(slot) ? overviewSlots(entry.t, g) : []
  return `<section class="ft-descriptor" data-fscroll="descriptor">
   <h2><i style="--tone:${gradeColors[item.grade]}"></i>${entry.name}</h2>
   ${isGun(slot) ? attributeSummary(g, { base: asWeapon(ctx.draft.gear, slot) }) : ''}
   ${row('价值', money(item.value))}
   ${
     armor
       ? `${row('耐久度', life.toFixed(1) + '%')}<div class="ft-life"><i style="width:${life}%"></i></div>
    ${row('防护等级', entry.t + '级')}${row('防护值', Math.ceil((protection[slot][entry.t] * life) / 100))}`
       : ''
   }
   ${capacity ? `<div class="ft-capacity"><button class="ft-stat" data-fit="capacity" data-zone="${slot}" aria-label="查看${names[slot]}格形"><span>容量</span><b>${slotCount(capacity)}　?</b></button><div class="ft-popshape">${gridIcon(capacity)}</div></div>` : ''}
   ${row('装备重量', item.kg.toFixed(2) + ' KG') + row('仓库占格', item.width + ' × ' + item.height)}
   ${row('来源', entry.worn ? '身上' : entry.market ? supplyName(q, offer) : '仓库 ' + place(q.layout.stash[entry.i]))}
   ${Number.isInteger(entry.i) ? row('实物编号', '#' + q.layout.stash[entry.i].uid.slice(-6).toUpperCase()) : ''}
   ${
     attach.length
       ? `<p>枪械配件　${attach.filter((k) => g[k]).length} 件，共 ${slotsFor(entry.t).length} 槽</p>
   <div class="ft-parts">${attach.map((k) => `<button data-fit="edit" data-slot="${k}" title="${labels[k]} · ${partName(k, g[k])}">${g[k] ? imageFor(k, g[k]) : '<small>' + labels[k] + '</small>'}</button>`).join('')}</div>`
       : ''
   }
 </section>`
}
export function selector(ctx) {
  const {
    q,
    ui,
    selection: { row: entry, list, preview },
  } = ctx
  const slot = ui.slot,
    primary = isGun(slot)
  const categories = catalogSlot(slot) ? catalogControls(ctx) : ''
  const options = list
    .map((opt, i) => {
      if (primary && !inGroup(ui.group, opt.t)) return ''
      const grade = gradeColors[parts[opt.id]?.grade ?? 1]
      const price = opt.market && catalogSlot(slot) ? quoteForRow(q, opt)?.cost : null
      const note = opt.worn
        ? '已穿戴'
        : opt.style
          ? opt.active ? '已装备' : '已拥有'
          : opt.market
            ? catalogSlot(slot)
              ? price == null
                ? '售罄'
                : num(price)
              : ''
            : '库存 ' + place(q.layout.stash[opt.i]) + (wearSlots.includes(slot) ? '　' + opt.life + '%' : '')
      return `<button data-fit="pick" data-idx="${i}" data-tier="${opt.t}" data-copy="${opt.i ?? ''}" aria-pressed="${i === ui.index}" style="--tone:${grade}" title="${opt.name} ${note}">
      <span>${opt.name}</span>${opt.style ? `<canvas data-mini="${slot}" data-design="${opt.t}" width="220" height="92"></canvas>` : imageFor(slot, opt.t)}
      <em>${opt.market && !opt.worn && !opt.style && price != null ? money(price) : note}</em></button>`
    })
    .join('')
  const offer = quoteForRow(q, entry)
  const owned = entry.active && ui.preset < 0
  const removing = owned && slot !== 'melee'
  const action = removing ? '卸下' : !entry.market ? '装备' : offer ? '选用 ' + money(offer.cost) : '本期售罄'
  const presets = primary ? planEntries(q, entry.t) : []
  const hint =
    owned && entry.market
      ? '待补购　' + (offer ? num(offer.cost) : '售罄')
      : entry.count
        ? '仓库数量　' + entry.count + '　（优先使用）'
        : entry.market
          ? wearSlots.includes(slot)
            ? grades[entry.life] + ' · ' + (offer?.life ?? entry.life) + '%'
            : supplyName(q, offer) + '补购'
          : entry.worn
            ? '当前穿戴'
            : ''
  return `${categories}
   <section class="ft-products" data-fscroll="list-${slot}-${ui.group}" aria-label="${names[slot]}列表">${options}</section>
   ${product(ctx, entry)}
   ${
     primary
       ? `<div class="ft-presets">
    <button data-fit="presets">预设方案　${ui.preset >= 0 ? clean(presets[ui.preset]?.name) : ''}<span>⌄</span></button>
    ${ui.presets ? `<div>${[null, ...presets].map((r, i) => (i && !r ? '' : `<button data-fit="preset" data-idx="${i - 1}" aria-pressed="${ui.preset === i - 1}">${r ? imageFor(slot, entry.t) : icon('reset')}<b>${r ? clean(r.name) : '无方案'}</b></button>`)).join('')}</div>` : ''}</div>`
       : ''
   }
   <div class="bf-actions ft-choice-actions">
     ${primary ? button('edit', '单件改装') : ''}
     <div class="ft-hint">${hint}</div>
     ${entry.market && wearSlots.includes(slot) ? `<button data-fit="condition" data-slot="${slot}" title="选择补购成色">${icon('settings')} 成色</button>` : ''}
     ${button(removing ? 'remove' : 'equip', action, true, !!(!owned && entry.market && !offer) || !preview?.stage.refs)}
   </div>`
}
function modal(title, type, body) {
  return `<div class="ft-mask"><div class="ft-dialog ft-${type}" role="dialog" aria-modal="true" aria-label="${title}">
   <header><b>◬</b> ${title}</header>
   <div class="ft-body">${body}</div>
   <button class="ft-back" data-fit="close"><kbd>Esc</kbd> 返回</button>
 </div></div>`
}
function receipt(ctx) {
  const { lines, report } = checkout(ctx)
  const rows = lines
    .map(
      ({
        id,
        note,
        cost,
        key,
        checked,
        blocked,
        design,
      }) => `<button data-fit="togglePurchase" data-key="${key ?? ''}" role="checkbox" aria-checked="${checked}" ${blocked ? 'disabled' : ''}>
     <i class="ft-mark">${checked ? icon('check') : ''}</i>
     <i class="ft-goods" style="--tone:${gradeColors[design ? 1 : items[id][3]]}">${design ? `<canvas data-mini="${design.slot}" data-design="${design.id}"></canvas>` : supplyArt(id)}</i>
     <span><b>${design?.name ?? items[id][0]}</b><small>${note}</small></span>
     <strong>${cost ? money(cost) : '—'}</strong></button>`,
    )
    .join('')
  const checked = lines.every((p) => p.checked)
  return modal(
    ctx.ui.approving ? '核对出战配装' : '核对配装方案',
    'receipt',
    `<div data-fscroll="confirm" class="ft-lines">
   ${rows || '<p>当前装备与所选方案相同</p>'}
   ${report?.mail ? '<p>' + report.mail + ' 件物品将转入待收取。</p>' : ''}
  </div>
  <div class="ft-actions">
   <button data-fit="checkAll" role="checkbox" aria-checked="${checked}"><i class="ft-mark">${checked ? icon('check') : ''}</i>全选</button>
   ${button('confirm', (ctx.ui.approving ? (ctx.preparing ? '确认并准备' : '确认配装') : '应用方案') + (report?.cost ? '　' + money(report.cost) : ''), true, !report?.ready || ctx.locked)}
   <span>${report?.reason || (!report ? '请先核对勾选项' : '')}</span>
  </div>`,
  )
}
function lifeModal(ctx) {
  const { q, ui } = ctx
  const slot = ui.lifeSlot,
    gear = ctx.selection?.trial.gear ?? ctx.gear,
    t = gear[slot]
  const id = gearId(slot, t),
    item = parts[id]
  const options = conditions
    .map((n) => {
      const offer = gearOffer(q, id, n)
      return `<div class="ft-grade-row" data-selected="${ui.life === n}">
     <button data-fit="grade" data-idx="${n}" ${!offer ? 'disabled' : ''}><b>${grades[n]}</b><small>耐久度：${(offer?.life ?? n).toFixed(1)}%</small></button>
     <span>${offer ? money(offer.cost) : '售罄'}</span>
     <button data-fit="gradeDefault" data-idx="${n}" ${!offer ? 'disabled' : ''}>默认<i class="ft-mark">${ui.preferred === n ? '<i></i>' : ''}</i></button></div>`
    })
    .join('')
  return modal(
    '购买',
    'quality',
    `<section class="ft-grade-item">
   ${imageFor(slot, t)}<h2 style="--tone:${gradeColors[item.grade]}">${item.name}</h2>${row('防护等级', t + '级') + row('装备重量', item.kg.toFixed(2) + ' KG')}
   </section><section class="ft-grades">${options}<div class="ft-actions">${button('setLife', '确认', true, !gearOffer(q, id, ui.life))}</div></section>`,
  )
}
function saveDialog(ctx) {
  const { ui, q } = ctx
  const rows = planEntries(q)
  return modal(
    '保存方案',
    'save',
    `<div class="ft-save-list">${rows
      .map(
        (r, i) => `<button data-fit="saveTo" data-idx="${i}" aria-pressed="${ui.bookIndex === i}">
 <span>${clean(r?.name) || '＋　空方案'}</span><small>${r ? [r.gear.weapon,r.gear.secondary].filter(Boolean).map(t => partName('weapon', t)).join(' · ') || '未装备' : ''}</small></button>`,
      )
      .join('')}</div>
 <div class="ft-save-current">
   <h2>方案名称</h2><input name="bookName" maxlength="14" placeholder="输入自定义方案名" value="${clean(ui.name)}">
   ${row('装备估值', money(kitValue(ctx.gear))) + row('随身物资', ctx.carrier.prepared.length + ctx.carrier.secured.length + ' 件')}
   <p>${ui.replace ? '再次确认将覆盖「' + clean(rows[ui.bookIndex]?.name) + '」。' : '保存当前装备、成色和补给格位。保存不会扣款。'}</p>
   <div class="ft-actions">${button('write', ui.replace ? '确认覆盖' : '保存方案', true, ctx.locked)}</div>
 </div>`,
  )
}
export function dialogs(ctx) {
  const { ui, draft, zones } = ctx
  switch (ui.dialog) {
    case 'review':
      return receipt(ctx)
    case 'save':
      return saveDialog(ctx)
    case 'condition':
      return lifeModal(ctx)
    case 'codes':
      return modal(
        '配装方案码',
        'codes',
        `<input name="kitCode" maxlength="64" value="${encodeKit(draft)}" aria-label="方案码">
   <p>分享码只包含装备型号与配件。载入后可先预览，再核对物资。</p>
   <div class="ft-actions">${button('copy', '复制方案码') + button('import', '导入方案', true)}</div>`,
      )
    case 'capacity': {
      const d =
        ctx.selection && ui.slot === ui.capacityZone
          ? grids(ctx.selection.preview.stage.next).find((grid) => grid.zone === ui.slot)
          : zones[ui.capacityZone]
      return modal(
        zoneNames[ui.capacityZone],
        'capacity-box',
        `${gridIcon(d)}${row('已占格位', occupied(d) + ' 格，共 ' + slotCount(d) + ' 格')}`,
      )
    }
    case 'ledger':
      return modal(
        '配装明细',
        'ledger',
        `${row('带入估值', money(ctx.value)) + row('负重', ctx.weight.toFixed(2) + ' 千克') + row('补购费用', money(ctx.report.cost)) + row('账户余额', money(ctx.q.credits))}
   <div class="ft-actions">${button('codes', '配装方案码') + (ctx.report.changed && !ctx.locked ? button('review', '核对清单', true) : '')}</div>`,
      )
    default:
      return ''
  }
}
