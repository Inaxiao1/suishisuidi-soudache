import { ammunition } from '../content/ammunition.js'
import { supplyIcon } from '../supplyIcon.js'
import { usageText } from '../compartmentUI.js'
import { lootCatalog } from '../content/loot.js'
import { size } from '../cargo.js'
import { childrenOf } from '../equipmentCopies.js'
import { designOf, gearId, isGun, parts, socket, slotsFor, accessorySlots, gradeColors, lifeOf, partName, wearSlots } from '../kitCatalog.js'
import { loadedRounds } from '../simulation/weaponSlots.js'
import { partIcon } from '../kitIcon.js'
import { library } from '../armory.js'
import { cosmetics, names, num, occupied } from '../fitting/data.js'
import { coin, currency } from '../currency.js'
import { imageFor } from '../fitting/art.js'
import { escapeHtml as esc } from './lobbyText.js'

const { byId } = lootCatalog
export const carriers = { rig: '胸挂', pocket: '口袋', pack: '背包', safe: '安全箱' }
export const money = (n) => `<strong class="sw-money">${currency(n)}</strong>`
export const tint = (id) => gradeColors[byId[id]?.grade] || '#8b999f'
export const firearm = id => ['weapon', 'sidearm'].includes(parts[id]?.k)

// Project only catalog tiers. All three live views use the same stage model
// and cache key, regardless of which player owns the underlying item.
export function raidAssembly(id, pos, gear, slot) {
  const { k, t } = parts[id]
  const build = { [k]: t }
  if (k === 'weapon') {
    for (const part of slotsFor(t)) {
      const tier = slot ? gear[socket(slot, part)] : parts[pos?.attached?.[part]?.id]?.t
      if (tier) build[part] = tier
    }
  }
  return build
}
export function weaponArt(build) {
  const k = build.sidearm ? 'sidearm' : 'weapon'
  const design = designOf(k, build[k])
  return `<canvas data-mini="${k}" data-design="${design.id}" data-assembly="${esc(JSON.stringify(build))}" aria-hidden="true"></canvas>`
}
export function art(id) {
  if (!id) return '<i class="sw-empty">＋</i>'
  const { tile } = byId[id]
  return partIcon(id) || supplyIcon(id, tile)
}

export function copyNote(id, pos) {
  if (ammunition[id]) return ammunition[id].level + '级'
  const count = childrenOf(pos).length
  if (wearSlots.includes(byId[id]?.slot)) return (pos.condition ?? 100) + '%'
  return count ? '含 ' + count + ' 件' : ''
}

// Layout, artwork and occupancy are identical before and after deployment.
// Each screen supplies its own commands, never the other screen's handlers.
export function itemCell(id, pos, i, { action, label, title, selected = false, badge, marker = '' }) {
  const { x, y, rot } = pos
  const [w, h] = size(id, rot)
  return `<button type="button" class="sw-cell" ${action} data-index="${i}"
    aria-pressed="${selected}" aria-label="${esc(label)}" title="${esc(title)}"
    style="--tone:${tint(id)};--unit:${Math.min(w, h)};--tilt:${rot ? 90 : 0}deg;grid-area:${y + 1}/${x + 1}/span ${h}/span ${w}">
    ${art(id)}<span>${esc(ammunition[id]?.caliber ?? byId[id].name)}</span>${badge ? `<b class="sw-badge">${esc(badge)}</b>` : ''}${marker}
  </button>`
}

export function gridFrame(d, contents = '') {
  const { cols, rows, zone } = d
  const sections =
    d.sections
      ?.map(
        ({ x, y, w, h }) =>
          `<i class="wh-section" style="grid-area:${y + 1}/${x + 1}/span ${h}/span ${w}"></i>`,
      )
      .join('') ?? ''
  const target = zone ? `data-zone="${zone}"` : ''
  return `<div class="sw-grid ${sections ? 'wh-divided' : ''}" ${target} style="--cols:${cols};--rows:${rows}">${sections}${contents}</div>`
}

export function inventoryGrid(d, cell) {
  const { owner, key, zone } = d
  const contents = owner[key]
    .map((id, i) => {
      const pos = owner.layout[key][i]
      return pos?.zone === zone ? cell(id, pos, i, key) : ''
    })
    .join('')
  return gridFrame(d, contents)
}

function wearing(slot, summary, live) {
  const { gear, appearance, condition, readOnly } = summary
  const style = cosmetics.includes(slot)
  const tier = style ? appearance[slot] : gear[slot]
  const label = !tier ? '未装备' : style ? library[tier].name : partName(slot, tier)
  const durability = tier && wearSlots.includes(slot) ? lifeOf({ condition }, slot) + '%' : ''
  const attached =
    isGun(slot) ? accessorySlots.filter((k) => gear[socket(slot,k)]).map((k) => partName(k, gear[socket(slot,k)])) : []
  const note = style && !live ? '外观' : durability || (attached.length ? '+' + attached.length : '')
  const title = [names[slot], label, durability, ...attached].filter(Boolean).join(' · ')
  const draggable = !style && tier && !readOnly
  const source = draggable ? 'data-from="equipped" draggable="true"' : ''
  const gun = isGun(slot) || slot === 'sidearm'
  const ammo = live && tier && gun ? `<b class="rp-rounds">${loadedRounds(summary, slot)} 发</b>` : ''
  const inspect = live && tier && gun ? 'aria-haspopup="dialog"' : ''
  const hint = draggable ? live ? (gun ? ' · 点击查看详情' : '') + ' · 拖到物品格卸下' : ' · 拖至仓库或右键卸下' : ''
  const image = live && gun && tier ? weaponArt(raidAssembly(gearId(slot, tier), null, gear, slot)) : imageFor(slot, tier)
  return `<button type="button" ${source} ${inspect} aria-label="${esc(title)}" class="wh-wear ${tier ? '' : 'wh-empty'}" ${live ? '' : 'data-lobby="wear"'} data-slot="${slot}" title="${esc(title + hint)}">
    <small>${names[slot]}${note ? `<b>${note}</b>` : ''}</small>${image}<span>${tier ? esc(label) : ''}</span>${ammo}</button>`
}

export function equipment(summary, live = false) {
  return ['helmet', 'vest', 'sidearm', 'melee', 'weapon', 'secondary']
    .map((slot) => wearing(slot, summary, live))
    .join('')
}

export function shelves(summary, cell, live = false) {
  return Object.entries(carriers)
    .map(([key, name]) => {
      const zone = summary.zones[key]
      const box =
        key === 'pocket'
          ? ''
          : key === 'safe'
            ? `<i class="wh-safe">${imageFor('safe', 1)}</i>`
            : wearing(key, summary, live)
      return `<section><header>${name}　<span>${usageText(zone, occupied(zone))}</span>${live && key === 'safe' ? (summary.practice ? '<small>仅本局</small>' : '<small>失利保留</small>') : ''}</header>
      <div class="wh-shelf">${box}${inventoryGrid(zone, cell)}</div></section>`
    })
    .join('')
}

export function inventoryColumns({ worn = '', carried = '', value = 0, weight = 0, footer, caption = '装备价值' }) {
  return `<div class="wh-equipped"><div data-rp="equipment">${worn}</div></div>
    <div class="wh-carried">
      <div class="sw-line"><b>${caption}　<strong class="sw-money">${coin}<span data-rp="worth">${num(value)}</span></strong></b><small data-rp="mass" title="参考重量 88 千克">${weight.toFixed(1)} 千克</small></div>
      <div class="wh-scroll" data-rp="personal" data-scroll="carried">${carried}</div>
      ${footer}
    </div>`
}
