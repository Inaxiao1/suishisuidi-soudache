import { ammoFor, ammunition, boxRounds } from '../content/ammunition.js'
import { sidearmBases } from '../content/gameBalance.js'
import { items } from '../cargo.js'
import { goodsOffer } from '../application/procurement.js'
import { gunSlots, asWeapon, gradeColors, partName, magSize } from '../kitCatalog.js'
import { currency } from '../currency.js'
import { icon, imageFor, supplyArt } from './art.js'
import { containers } from './overview.js'
import { num } from './data.js'

// Only list actual catalog entries. Each copy in the right-hand tally points
// back to a real item in the draft grid or a separately priced pending order.
const groups = [
  { key: 'med', title: '伤害救治', ids: ['aid', 'kit'] },
  { key: 'med', title: '护甲修复', ids: ['plate'] },
  { key: 'pass', title: '任务物品', ids: ['pass'] },
]
function product(ctx, id) {
  const { carrier, stage } = ctx
  const item = items[id],
    unit = ammunition[id] ? boxRounds : 1
  const available = carrier.stash.filter((v, i) => v === id && !carrier.layout.stash[i].locked).length
  const held = []
  for (const key of ['prepared', 'secured']) {
    for (const [i, v] of carrier[key].entries()) {
      if (id !== v) continue
      const pos = carrier.layout[key][i]
      const ref = stage.refs?.[key]?.[i]
      held.push({ key, i, pos, shop: String(ref).startsWith('shop-') })
    }
  }
  const ordered = held.filter((r) => r.shop).length
  const last = held.findLast((r) => r.shop) ?? held.findLast((r) => !r.pos.locked)
  const hint = `${item[0]}${ammunition[id] ? ' · 每盒 ' + boxRounds + ' 发' : ''} · ${item[6]} × ${item[7]}　${item[8]} 千克　库存 ${available}　待补购 ${ordered}`
  return `<div class="ft-product">
   <button data-fit="add" data-id="${id}" data-supply="${id}" draggable="true" title="${hint}" aria-label="添加${item[0]}">
    <span style="--shade:${gradeColors[item[3]]}">${item[0]}</span>
    ${supplyArt(id)}
    <small>${available ? icon('pack') + num(available * unit) : ''}</small>
    <strong>${currency(goodsOffer(ctx.q, id, ordered).cost)}</strong>
   </button>
   ${
     held.length
       ? `<div class="ft-minus"><span>${num(held.length * unit)}</span>
     <button data-fit="returnItem" data-src="${last?.key ?? ''}" data-idx="${last?.i ?? ''}" ${last ? '' : 'disabled'} aria-label="减少${item[0]}" title="移除一件${item[0]}">−</button></div>`
       : ''
   }
 </div>`
}
export function supplies(ctx) {
  const { ui, gear, report } = ctx
  const rows = groups.filter((g) => ui.type === 'all' || g.key === ui.type)
  if (ui.type === 'ammo' || ui.type === 'all') {
    const families = new Map()
    for (const k of [...gunSlots, 'sidearm']) {
      const ids = ammoFor(gear, k)
      if (!ids) continue
      if (!families.has(ids)) families.set(ids, { key: 'ammo', ids, guns: [] })
      families.get(ids).guns.push(k)
    }
    rows.unshift(...families.values())
  }
  const visible = new Set(rows.flatMap((g) => g.ids))
  const cost = report.moves.reduce((n, m) => n + (m.from === 'shop' && visible.has(m.id) ? m.cost : 0), 0)
  return `<div class="ft-issue">
   ${containers(ctx)}
   <section class="ft-shelf" aria-label="物资配置" data-fscroll="shelf-${ui.type}">
    ${ui.type === 'ammo' ? `<section class="ft-ammo-note">${rows.length ? '每盒 ' + boxRounds + ' 发　·　等级越高，穿甲越强　·　换弹优先使用携带的高级弹' : '请先装备枪械，再选择适配弹药'}</section>` : ''}
    ${rows
      .map(
        (group) => `<section>
      ${group.key === 'ammo'
        ? group.guns.map((k) => {
          const capacity = k === 'sidearm' ? sidearmBases[gear[k]].capacity : magSize(asWeapon(gear, k))
          return `<header><h2>${k === 'secondary' ? '副武器' : k === 'sidearm' ? '手枪' : '主武器'} · ${ammunition[group.ids[0]].caliber}</h2>
            <span>${partName(k, gear[k])}</span>
            ${imageFor(k, gear[k])}<small>${icon('rounds')}${capacity} 发</small>
          </header>`
        }).join('')
        : `<header><h2>${group.title}</h2></header>`}
      <div class="ft-offers${group.guns ? ' ft-ammo' : ''}">${group.ids.map((id) => product(ctx, id)).join('')}</div>
    </section>`,
      )
      .join('')}
   </section>
   <div class="ft-order">
     <button class="ft-accent" data-fit="acceptSupply" title="带回配装台，确认整套清单后扣款" aria-label="确认带回，本类待补购 ${num(cost)}">${cost ? currency(cost) : '确认'}</button>
   </div>
 </div>`
}
