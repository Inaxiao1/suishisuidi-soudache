import { ammunition, boxRounds } from '../content/ammunition.js'
import { isGun, asWeapon, partName, accessorySlots, magSize, gradeColors, wearSlots } from '../kitCatalog.js'
import { items, size, canPack } from '../cargo.js'
import { library } from '../armory.js'
import { slotCount, sectionAt } from '../compartments.js'
import { sections, usageText } from '../compartmentUI.js'
import { planEntries } from '../planLibrary.js'
import { equipmentOrder, clean, occupied, cosmetics, num, names } from './data.js'
import { coin, icon, supplyArt, imageFor } from './art.js'

// Screen landmarks from the supplied 1280 × 720 source. The portrait sits
// in the live WebGL scene underneath this interface.
function plans({ q, ui }) {
  const book = planEntries(q)
  const row = (
    key,
    label,
    empty = false,
  ) => `<button data-fit="recall" data-plan="${key}" aria-pressed="${String(ui.active) === String(key)}"
   title="${empty ? '保存当前方案到此位置' : clean(label)}" class="${empty ? 'ft-empty-plan' : ''}"><span>${clean(label)}</span>
   ${String(ui.active) === String(key) && ui.dirty ? '<i aria-label="未保存"></i>' : ''}</button>`
  return `<nav class="ft-plans" aria-label="配装方案">
   <h2>我的方案</h2>
   ${row('last', '上次配装') + row('current', '当前配装')}
   <h2>自定义方案</h2>
   ${book.map((p, i) => row(i, p?.name ?? '＋　保存方案', !p)).join('')}
 </nav>`
}
const labelFor = { rig: '胸挂', pocket: '口袋', pack: '背包', safe: '安全箱' }
function gearImage(slot, tier, selecting) {
  const empty = slot !== 'safe' && !tier
  return `<button class="ft-container-icon ${empty ? 'absent' : ''}" data-fit="${selecting ? 'putIn' : slot === 'safe' ? 'supply' : 'inspect'}" data-slot="${slot}" data-zone="${slot}"
   title="${slot === 'safe' ? '安全箱 · 失利保留' : empty ? '选择' + names[slot] : partName(slot, tier)}">
   ${empty ? '' : `<small>${slot === 'safe' ? '' : partName(slot, tier)}</small>`}
   ${imageFor(slot, tier)}
   ${empty ? '' : '<em>' + icon('lock') + '</em>'}
 </button>`
}
function block(d, ctx) {
  const { owner, key, cols, rows, zone } = d
  const usage = occupied(d)
  const selecting = !!ctx.ui.beforeSupply
  const chosen = selecting && ctx.ui.zone === zone
  const tier = ctx.gear[zone]
  const closed = zone === 'pack' && !ctx.ui.packOpen
  const shown = zone === 'pocket' || zone === 'safe' || tier || usage || zone === 'rig' || !closed
  const covered = new Set()
  const occupiedTiles = owner[key]
    .map((id, i) => {
      const pos = owner.layout[key][i]
      if (pos.zone !== zone) return ''
      const [w, h] = size(id, pos.rot)
      for (let y = pos.y; y < pos.y + h; y++)
        for (let x = pos.x; x < pos.x + w; x++) covered.add(y * cols + x)
      const item = items[id]
      const job = ctx.stage.refs?.[key]?.[i]
      const market = typeof job === 'string' && job.startsWith('shop-')
      return `<button style="grid-area:${pos.y + 1}/${pos.x + 1}/span ${h}/span ${w};--shade:${gradeColors[item[3]]}"
    data-fit="returnItem" data-src="${key}" data-idx="${i}" data-supply="${id}"
    class="ft-tile" draggable="${canPack(id) && !pos.locked}" ${!canPack(id) || pos.locked ? 'disabled' : ''}
    title="${item[0]} · ${pos.locked ? '已锁定' : '点击退回，拖动换位'}" aria-label="退回${item[0]}">
    ${supplyArt(id)}<small>${ammunition[id]?.caliber ?? item[0]}</small><strong>${market ? icon('cart') : ''}</strong><em>${pos.bound ? icon('lock') : ''}</em>
    <b>${ammunition[id] ? `${ammunition[id].level}级 ${boxRounds}` : id === 'kit' ? '+3' : id === 'plate' ? '+1' : '×1'}</b>
  </button>`
    })
    .join('')
  const tiles = Array.from({ length: cols * rows }, (_, index) =>
    d.sections && !sectionAt(d, index % cols, Math.floor(index / cols))
      ? ''
      : `<button class="ft-cell" ${covered.has(index) ? 'disabled aria-hidden="true"' : ''} data-fit="${selecting ? 'putIn' : 'supply'}" ${chosen && ctx.ui.at?.x === index % cols && ctx.ui.at.y === Math.floor(index / cols) ? 'aria-pressed="true"' : ''} data-zone="${zone}" data-x="${index % cols}" data-y="${Math.floor(index / cols)}" aria-label="${labelFor[zone]}第${index + 1}格" style="grid-area:${1 + Math.floor(index / cols)}/${(index % cols) + 1}"></button>`,
  ).join('')
  const grid = `<div class="ft-grid" data-grid="${zone}" style="--cols:${cols};--rows:${rows}">${sections(d)}${tiles}${occupiedTiles}</div>`
  return `<section class="ft-zone ft-zone-${zone} ${closed ? 'folded' : ''} ${chosen ? 'ft-destination' : ''} ${tier || usage ? 'has-items' : ''}">
   <header><button data-fit="${selecting ? 'putIn' : zone === 'pack' ? 'togglePack' : 'supply'}" data-zone="${zone}" title="${selecting ? '放入' + labelFor[zone] : zone === 'pack' ? '展开或收起背包' : '放入补给'}">
     ${labelFor[zone]}${zone === 'pack' && !tier && !usage ? '' : '　' + usageText(d, usage)}</button>
     <button data-fit="capacity" data-zone="${zone}" class="ft-question" aria-label="查看${labelFor[zone]}格形">?</button>
   </header>
   <div class="ft-grid-row">${zone !== 'pocket' ? gearImage(zone, tier, selecting) : ''}${shown ? grid : ''}</div>
   ${zone === 'pack' ? `<button class="ft-unfold" data-fit="togglePack" aria-expanded="${!closed}" aria-label="${closed ? '展开背包' : '收起背包'}">${icon('down')}</button>` : ''}
 </section>`
}
export function containers(ctx) {
  return `<section class="ft-carrier" aria-label="随身容器">
  <div class="ft-compartments" data-fscroll="containers">
  ${['rig', 'pocket', 'pack', 'safe'].map((key) => block(ctx.zones[key], ctx)).join('')}
  </div>
  ${
    ctx.ui.beforeSupply
      ? ''
      : `<div class="ft-pair">
    <button data-fit="supply" data-type="ammo">弹药配置</button>
    <button data-fit="supply" data-type="med">药品配置</button>
  </div>`
  }
 </section>`
}
export function equipTile(slot, ctx) {
  const { gear, appearance, q, report, zones } = ctx
  const style = cosmetics.includes(slot),
    t = style ? appearance[slot] : gear[slot]
  const name = t == null || !t ? '未装备' : style ? library[t].name : partName(slot, t)
  const order = report.lines.find((row) => row.k === slot && row.type === '交易所')
  const bag = zones[slot]
  const life = report.condition[slot]
  const gun = asWeapon(gear, slot)
  const count = accessorySlots.filter((k) => gun[k]).length
  const details =
    !t && !(ctx.briefing && bag)
      ? ''
      : bag
        ? icon('pack') + '余 ' + (slotCount(bag) - occupied(bag)) + ' 格'
        : wearSlots.includes(slot)
          ? icon('armor') + (life ?? 100).toFixed(1) + '%'
          : isGun(slot)
            ? icon('rounds') + magSize(gun) + '　备 ' + (90 + (q.levels[3] ?? 0) * 30)
            : ''
  const title = names[slot] + ' · ' + name + (isGun(slot) && t ? ' · 含 ' + count + ' 件配件' : '')
  return `<div class="ft-slot ${!t ? 'is-vacant' : ''}">
   <button data-fit="inspect" data-slot="${slot}" aria-label="${title}" title="${title}">
    <span class="ft-photo">${imageFor(slot, t)}</span>
    <small>${names[slot]}</small>
    <span class="ft-caption"><span>${name}</span><span>${details}</span></span>
   </button>
   ${order ? `<button class="ft-buy-mark" data-fit="${wearSlots.includes(slot) ? 'condition' : 'review'}" data-slot="${slot}" aria-label="${names[slot]}补购${wearSlots.includes(slot) ? '成色' : '清单'}" title="补购　${num(order.cost)}">${icon('cart')}</button>` : ''}
   ${t && isGun(slot) ? `<button data-fit="edit" data-gun="${slot}" class="ft-quick-edit" title="单件改装" aria-label="单件改装">${icon('settings')}</button>` : ''}
 </div>`
}
function equipment(ctx) {
  return `<section class="ft-equipment" aria-label="装备">
   <header><h2>装备</h2><span title="携行重量，88 千克为参考刻度">${icon('scale')}${ctx.weight.toFixed(1)} 千克</span></header>
   ${equipmentOrder.map((k) => equipTile(k, ctx)).join('')}
 </section>`
}
export function overview(ctx) {
  const { report, value } = ctx
  const hint = ctx.locked
    ? '请先取消准备'
    : report.reason || '装备估值 ' + num(value) + ' · 本次补购 ' + num(report.cost)
  return `${plans(ctx)}${containers(ctx)}${equipment(ctx)}
 <div class="ft-order">
   ${report.reason || ctx.locked ? `<div class="ft-error">${clean(hint)}</div>` : ''}
   ${report.changed && !ctx.locked ? `<button data-fit="review" class="ft-accent" title="${clean(hint)}">${report.cost ? '核对补购　' + coin : ''}<span>${report.cost ? num(report.cost) : '使用方案'}</span></button>` : ctx.locked ? '' : `<button data-fit="acceptKit" class="ft-accent"><span>${ctx.preparing ? '确认并准备' : '确认配装'}</span></button>`}
   <button data-fit="save" ${ctx.locked ? 'disabled' : ''}>保存方案</button>
 </div>`
}
export function planFooter() {
  const button = (key, title, shape, cls = '') =>
    `<button data-fit="${key}" title="${title}" aria-label="${title}" class="${cls}">${icon(shape)}</button>`
  return `<footer class="ft-foot"><button data-fit="back" class="ft-back"><kbd>Esc</kbd> 返回</button>
 <nav>${
   button('ledger', '配装明细', 'chart') +
   button('codes', '导入或复制方案码', 'cases') +
   button('party', '行动大厅', 'people') +
   button('warehouse', '物资仓库', 'plus', 'ft-add') +
   button('saveAs', '另存方案', 'plus', 'ft-add')
 }
 <button data-fit="profile" class="ft-avatar" title="检视干员" aria-label="检视干员"><canvas width="96" height="96" class="ft-gear-pt" data-portrait aria-hidden="true"></canvas></button>
 </nav></footer>`
}
