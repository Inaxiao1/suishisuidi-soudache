import { stockLocked } from './queue.js'
import { mobile } from './controls.js'
import { characterOf } from '../content/characters.js'
import { usageText } from '../compartmentUI.js'
import { matches, saleValue } from '../outpost.js'
import { cosmetics, metrics, names } from '../fitting/data.js'
import { outfit } from '../kit.js'
import {
  art,
  tint,
  money,
  copyNote,
  carriers,
  equipment,
  shelves,
  itemCell,
  inventoryGrid,
  inventoryColumns,
} from './inventoryView.js'
import { lootCatalog } from '../content/loot.js'
import { blockedReason } from '../application/tradeRules.js'
import { childrenOf, packedGear } from '../equipmentCopies.js'
import { slots, worth, warehouse, mass, canPack } from '../cargo.js'
import { gunSlots, isGun, baseSlot, accessorySlots, parts, gearId, labels, partName, wearSlots } from '../kitCatalog.js'
import { icon } from '../icons.js'
import { attributeSummary } from '../fitting/attributes.js'
import { editorGear } from './editor.js'

export { art, tint, money }
const { byId } = lootCatalog
const shortId = (pos) => (pos?.uid ? '#' + pos.uid.slice(-6).toUpperCase() : '')
const place = (pos) => String.fromCharCode(65 + pos.x) + (pos.y + 1)
const legend = (name, value) => `<div><small>${name}</small><b>${value}</b></div>`
const cash = (action, label, off = false) =>
  `<button class="sw-cta" data-lobby="${action}" ${off ? 'disabled' : ''}>${label}</button>`

export function gearSummary(q) {
  const { gear } = q
  const actor = characterOf(q)
  const list = ['weapon', ...(gear.secondary ? ['secondary'] : []), 'helmet', 'vest', 'rig', 'pack']
  const title = list.map((k) => labels[k] + ' · ' + partName(k, gear[k])).join('\n')
  const current = list
    .map((k) => {
      const id = gearId(k, gear[k])
      const name = id ? partName(k, gear[k]) : '未装备'
      return `<span class="sw-piece${isGun(k) ? ' sw-long' : ''}" title="${labels[k]} · ${name}" style="--tone:${tint(id)}">
        <i>${id ? art(id) : ''}</i><small>${isGun(k) && id ? name : labels[k]}</small></span>`
    })
    .join('')
  return `<aside class="sw-stats">
    <small class="sw-mono">${actor.callSign}</small><h2>${actor.name}</h2>
    <div class="sw-tally">${legend('行动', q.runs)}${legend('撤离', q.wins)}${legend('淘汰', q.kills)}</div>
    <button type="button" class="sw-summary" data-lobby="stash" title="在仓库查看当前配装&#10;${title}">
      <span class="sw-line">当前配装${money(metrics(q, outfit(q)).value)}${icon('forward')}</span>
      <span class="sw-pieces">${current}</span>
    </button>
    ${q.inbox.length ? `<button class="sw-summary-link" data-lobby="inbox">${icon('vault')} 待收取　${q.inbox.length} 件${icon('forward')}</button>` : ''}
  </aside>`
}

function itemDetails(q, i, model, worn) {
  const id = worn?.id ?? q.stash[i]
  if (!id) return '<p>仓库暂无物资，撤离后可在这里查看带出的战利品。</p>'
  const item = byId[id],
    pos = worn ?? q.layout.stash[i]
  const attached = childrenOf(pos)
  // Inspect this exact assembly. The currently worn copy can have the same
  // model tier but a completely different set of attached items.
  const summary =
    item.slot === 'weapon'
      ? attributeSummary(editorGear({ editor: {} }, { id, after: pos.attached ?? {} }), { compact: true })
      : ''
  const blocked = model.locked || pos.locked
  const stockBlocked = stockLocked(model) || pos.locked
  const copies = q.stash.flatMap((v, j) => (v === id ? [j] : []))
  const comparison =
    !worn && item.slot && copies.length > 1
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
    ${item.slot ? `<small class="sw-serial">${worn ? '已装备' : '仓位 ' + place(pos)}　·　${shortId(pos)}　·　${pos.bound ? '已绑定' : '未绑定'}</small>` : ''}
    <p>${item.area} 格　·　${Number(mass([id], [pos]).toFixed(2))} kg　·　${item.slot === 'weapon' ? '枪械' : item.slot ? labels[item.slot] : pos.bound ? '已绑定' : '未绑定'}
    ${wearSlots.includes(item.slot) ? '　耐久 ' + (pos.condition ?? 100) + '%' : ''}</p>
    <section class="sw-controls sw-trade-buttons">
      <button class="sw-btn" data-lobby="sell" ${blocked ? 'disabled' : ''}>${pos.locked ? '已锁定' : attached.length ? '整件出售' : '出售'} ${money(worth([id], [pos]))}</button>
      ${
        worn
          ? `<button class="sw-btn" data-lobby="stow" ${blocked ? 'disabled' : ''}>卸入仓库</button>`
          : `<button class="sw-btn" data-lobby="consign" ${stockBlocked || blockedReason(q, i) ? 'disabled' : ''} title="${blockedReason(q, i) || '在交易行寄售此件'}">${pos.bound ? '已绑定' : '上架寄售'}</button>`
      }
    </section>
    ${!worn && item.slot === 'weapon' ? cash('equipSecondary', '装备到副武器', blocked) : ''}
    ${item.slot === 'weapon' ? cash('workshop', worn && model.queued ? '预览改装' : '单件改装', stockBlocked) : ''}
    ${!worn && item.slot && !accessorySlots.includes(item.slot) ? cash('equip', item.slot === 'weapon' ? '装备到主武器' : '立即装备', blocked) : ''}
    ${comparison}
    ${summary ? `<section class="sw-stock-attributes">${summary}</section>` : ''}
    ${
      attached.length
        ? `<section class="sw-contents"><small>随整件转移 ${attached.length} 件</small>
      ${attached
        .map(
          (c) => `<section>${art(c.id)}<span>${byId[c.id].name}<small>${shortId(c)}</small></span>
        ${worn ? '' : `<button data-lobby="detach" data-child="${c.uid}" ${blocked ? 'disabled' : ''}>取下</button>`}</section>`,
        )
        .join('')}</section>`
        : ''
    }

    </div>`
}

function carrierNotice(q, slot) {
  if (!['rig', 'pack'].includes(slot)) return ''
  const count = q.layout.prepared.filter((pos) => pos.zone === slot).length
  return count ? `<p>内含 ${count} 件物资，卸下或出售时自动存入仓库，不计入售价。</p>` : ''
}

function wornDrawer(model) {
  const {
    wearSlot: slot,
    data: { profile: q },
  } = model
  const cosmetic = cosmetics.includes(slot)
  const worn = !cosmetic && q.gear[slot] ? packedGear(q, slot) : null
  const candidates = q.stash.flatMap((id, i) => {
    if (parts[id]?.k !== baseSlot(slot)) return []
    const pos = q.layout.stash[i]
    return [
      `<button class="sw-parcel" data-lobby="inspect" data-index="${i}">
      ${art(id)}<b>${byId[id].name}</b><span class="sw-spacer"></span>${place(pos)}　${pos.locked ? '已锁定' : copyNote(id, pos)}</button>`,
    ]
  })
  return `<aside class="wh-drawer sw-pane sw-scroll" data-scroll="wornDetails">
    <div class="sw-line"><h3>${names[slot]}</h3><button data-lobby="dismiss" aria-label="关闭">关闭　×</button></div>
    ${cosmetic ? '<p>外观栏位，仅可更换外观。</p>' : worn ? carrierNotice(q, slot) + itemDetails(q, null, model, worn) : '<p>未装备</p>'}
    ${candidates.length ? '<small>可选库存</small>' + candidates.join('') : ''}
    ${cash('chooseWear', '到配装选择' + names[slot], model.locked)}
  </aside>`
}

const filters = {
  '': '全部',
  gear: '装备',
  supplies: '补给',
  goods: '材料',
  rare: '珍品',
  wanted: '追踪',
  locked: '锁定',
}

function stockCell(model) {
  return (id, pos, i) => {
    const { zone } = pos
    const stash = zone === 'stash'
    const q = model.data.profile
    const badge = pos.locked ? '已锁' : copyNote(id, pos)
    const { name } = byId[id]
    const forbidden = model.bulk && (!stash || pos.locked)
    const filtered = forbidden || (stash && !matches(q, i, model.filter))
    const selected = stash && (model.bulk ? model.bulk.has(i) : model.drawer === 'item' && model.index === i)
    const action = stash ? 'data-lobby="inspect"' : 'data-transfer="stash"'
    return itemCell(id, pos, i, {
      action: `${action} data-from="${zone}" draggable="${!model.bulk && !model.locked && !pos.locked && !filtered}" ${filtered ? 'disabled' : ''}`,
      label: `${name} ${place(pos)} ${badge}`,
      title: `${name}　${place(pos)} ${badge} ${shortId(pos)}　${stash ? '点击查看详情' : '点击收回仓库'}`,
      selected,
      badge,
    })
  }
}

function drawer(model) {
  const q = model.data.profile
  const i = model.index,
    selected = q.layout.stash[i],
    id = q.stash[i]
  if (model.drawer === 'wear') return wornDrawer(model)
  const mail = model.drawer === 'mail'
  if (!mail && (model.drawer !== 'item' || !selected)) return ''
  const blocked = model.locked || selected?.locked
  const extra = mail
    ? q.inbox
        .map(
          (
            { id, attached },
            j,
          ) => `<button class="sw-parcel" data-lobby="claim" data-index="${j}" ${model.locked ? 'disabled' : ''}>
    ${art(id)}<b>${byId[id].name}${attached ? '　+' + Object.keys(attached).length : ''}</b><span class="sw-spacer"></span>领取</button>`,
        )
        .join('') || '<p>仓库满时，多余的物资会暂存于此。</p>'
    : itemDetails(q, i, model) +
      (byId[id].slot
        ? (byId[id].slot === 'weapon' || accessorySlots.includes(byId[id].slot)
          ? gunSlots.map((gun) => `<button class="sw-btn" data-lobby="plan" data-gun="${gun}" ${blocked ? 'disabled' : ''}>加入${labels[gun]}草稿</button>`).join('')
          : `<button class="sw-btn" data-lobby="plan" ${blocked ? 'disabled' : ''}>加入出战配装草稿</button>`)
        : canPack(id)
          ? `<small>移入随身容器</small><div class="wh-moves">${Object.entries(carriers)
              .map(
                ([k, name]) =>
                  `<button class="sw-btn" data-transfer="${k}" data-from="stash" data-index="${i}" ${blocked ? 'disabled' : ''}>${name}</button>`,
              )
              .join('')}</div>`
          : '')
  return `<aside class="wh-drawer sw-pane sw-scroll" data-scroll="details">
    <div class="sw-line"><h3>${mail ? '待收取' : '物资详情'}</h3><button data-lobby="dismiss" aria-label="关闭">关闭　×</button></div>${extra}${mail ? '' : `<button class="sw-btn" data-lobby="lock" ${model.locked ? 'disabled' : ''}>${selected.locked ? '解除锁定' : '锁定物资'}</button>`}</aside>`
}

export function bulkQuote(model) {
  const {
    data: { profile: q, revision },
  } = model
  if (model.drawer === 'wear') {
    const slot = model.wearSlot
    const item = packedGear(q, slot)
    return { kind: 'sellWorn', slot, uid: item.uid, total: worth([item.id], [item]), revision }
  }
  const indices = model.bulk ? [...model.bulk] : [model.index]
  return { kind: 'bulk', indices, total: saleValue(q, indices), revision }
}
function bulkFooter(model) {
  const { indices, total } = bulkQuote(model)
  return `<div class="sw-line wh-bulk">
    <button data-lobby="extras" title="只选择当前分类中的多余材料，保留追踪项目所需物资">只选多余</button>
    <span>已选 ${indices.length}　${money(total)}</span>
    <button class="sw-btn" data-lobby="bulkSell" ${indices.length ? '' : 'disabled'}>出售</button></div>`
}

export function storage(model) {
  const q = model.data.profile
  const summary = { ...metrics(q, outfit(q)), readOnly: !!model.bulk || model.locked }
  const d = warehouse(q)
  const cell = stockCell(model)
  const columns = inventoryColumns({
    ...summary,
    worn: equipment({ ...summary, condition: q.condition }),
    carried: shelves(summary, cell),
    footer:
      model.previous === 'kit'
        ? ''
        : `<button data-lobby="kit" class="sw-btn">${model.locked ? '查看配装' : model.pending ? '继续配装' : '调整配装'}　›</button>`,
  })
  return `<article class="wh-room">${columns}
    <div class="wh-stored">
      <div class="sw-line"><b>物资仓库　${usageText(d, slots(q.stash))}</b>
        <button data-lobby="bulk" ${model.locked ? 'disabled' : ''}>${model.bulk ? '退出多选' : '批量出售'}</button>
        ${model.bulk ? '' : `${q.inbox.length ? `<button data-lobby="mail">待收取　${q.inbox.length}</button>` : ''}<button data-lobby="sort" ${model.locked ? 'disabled' : ''}>一键整理</button>`}</div>
      <div class="wh-stock" data-bulk="${!!model.bulk}"><div class="wh-filters">${Object.entries(filters)
        .map(
          ([mode, label]) =>
            `<button data-lobby="filter" data-mode="${mode}" aria-pressed="${(model.filter || '') === mode}">${label}</button>`,
        )
        .join('')}</div>
        <div class="wh-scroll" data-scroll="cells">${inventoryGrid(d, cell)}</div></div>
      ${model.bulk ? bulkFooter(model) : `<div class="sw-line"><small>${model.locked ? (model.data.room?.phase === 'queued' ? '匹配中，出战配装已锁定' : '已准备，物资已锁定') : mobile() ? '长按拖动 · 另一指轻点旋转' : '拖放装备与物资 · Shift 旋转 · 右键快移'}</small><span>估值　${money(worth(q.stash, q.layout.stash))}</span></div>`}
    </div>${drawer(model)}
  </article>`
}
export function confirmDialog(model) {
  const q = model.data.profile
  const { indices, slot, total } = bulkQuote(model)
  const items = slot ? [packedGear(q, slot)] : indices.map((i) => ({ ...q.layout.stash[i], id: q.stash[i] }))
  const list = items
    .map((item) => {
      const children = childrenOf(item)
      const name = byId[item.id].name + ' ' + shortId(item)
      return `<div>${name}　${money(worth([item.id], [item]))}
      ${children.length ? `<small>含 ${children.length} 件配件　${children.map((c) => byId[c.id].name).join('、')}</small>` : ''}</div>`
    })
    .join('')
  return `<div class="sw-modal"><section role="dialog" aria-modal="true" aria-label="${model.bulk ? '批量' : ''}出售确认">
    <h2>出售${slot ? '已装备的' + names[slot] : items.length + ' 件物资'}</h2>
    <div class="wh-sale-list">${list}</div>${carrierNotice(q, slot)}
    <p>收入 ${money(total)}。确认后无法撤销。</p>
    <div class="sw-controls"><button class="sw-btn" data-lobby="cancel">取消</button>${cash('confirm', '确认出售')}</div>
  </section></div>`
}
export { workshopView } from './workshopView.js'
