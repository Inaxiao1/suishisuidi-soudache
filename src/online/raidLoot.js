import { arrange, container, size, slots } from '../cargo.js'
import { usageText } from '../compartmentUI.js'
import { lootCatalog } from '../content/loot.js'
import { imageFor } from '../fitting/art.js'
import { labels, wearSlots } from '../kitCatalog.js'
import { carriers, gridFrame, art, tint, copyNote, raidAssembly, weaponArt } from './inventoryView.js'
import { escapeHtml as esc } from './lobbyText.js'

const { byId } = lootCatalog
const rack = ['weapon', 'secondary', 'helmet', 'vest', 'sidearm', 'melee']
const rows = ['rig', 'pocket', 'pack']
const number = { weapon: 1, secondary: 2 }
const numberTag = (slot) => (number[slot] ? `<b class="rp-index">${number[slot]}</b>` : '')

function placeholder(slot) {
  const image =
    slot === 'melee'
      ? '<svg class="rp-blade" viewBox="0 0 110 26"><path fill="currentColor" d="M3 12l20-5h43v-4h4v6h32v9H70v5h-4v-6H23z"/></svg>'
      : imageFor(slot, 1)
  return `<div class="rp-empty" aria-label="${labels[slot] ?? '近战武器'}">${numberTag(slot)}${image}</div>`
}
const stand = (slot) => `<div class="rp-stand" data-stand="${slot}">${placeholder(slot)}</div>`

function card(slot, id, index, pos) {
  const name = esc(byId[id].name)
  const note = wearSlots.includes(slot) ? (pos.condition ?? 100) + '%' : copyNote(id, pos)
  const gun = number[slot] || slot === 'sidearm'
  return `<button type="button" class="rp-loot-card" data-room-action="take" data-from="contents"
    data-key="contents" data-index="${index}" draggable="true" style="--tone:${tint(id)}"
    aria-label="收取 ${name}" ${gun ? 'aria-haspopup="dialog"' : ''} title="${name}　${gun ? '点击查看武器详情 · ' : ''}双击拾取">
    ${numberTag(slot)}<span>${name}</span>${gun ? weaponArt(raidAssembly(id, pos)) : art(id)}${note ? `<b class="sw-badge">${note}</b>` : ''}
    </button>`
}

function skeleton() {
  return `<div class="rp-rack">${rack.map(stand).join('')}</div>
    ${rows
      .map(
        (zone) => `<section data-loot-zone="${zone}">
      <header>${carriers[zone]}　<span></span></header>
      <div class="wh-shelf">${zone === 'pocket' ? '' : stand(zone)}<div class="rp-bins"></div></div>
    </section>`,
      )
      .join('')}
    <section data-loose hidden><header>散落物品</header></section>`
}

// Keep the server's flat index on every tile. A search tick only inserts
// newly revealed items so an ongoing drag never loses its source node.
export function drawFallen(root, search, shown, itemButton) {
  const {
    fallen: { places, zones },
    items,
    layout,
  } = search
  if (!shown) root.innerHTML = skeleton()
  for (const zone of rows) {
    const grid = zones[zone]
    const section = root.querySelector(`[data-loot-zone="${zone}"]`)
    const count = section.querySelector('header span')
    if (!grid) {
      count.textContent = '搜索中'
      continue
    }
    const used = slots(items.filter((_, i) => places[i]?.zone === zone))
    count.textContent = usageText(grid, used)
    const bins = section.querySelector('.rp-bins')
    if (!bins.firstChild) bins.innerHTML = gridFrame(grid)
  }
  const loose = []
  for (let i = 0; i < items.length; i++) {
    const place = places[i]
    if (!place) {
      loose.push(i)
      continue
    }
    if (i < shown) continue
    const { slot, zone } = place
    const pos = { ...layout[i], ...place }
    if (slot) {
      root.querySelector(`[data-stand="${slot}"]`).innerHTML = card(slot, items[i], i, pos)
    } else {
      const grid = root.querySelector(`[data-loot-zone="${zone}"] .sw-grid`)
      grid.insertAdjacentHTML('beforeend', itemButton(items[i], pos, i, 'contents'))
    }
  }
  // A returned attachment that cannot mount on the donor gun is still loot.
  if (loose.some((i) => i >= shown)) {
    const section = root.querySelector('[data-loose]')
    const box = { contents: loose.map((i) => items[i]) }
    arrange([container(box)])
    let height = 1
    const cells = loose.map((index, i) => {
      const at = box.layout.contents[i]
      height = Math.max(height, at.y + size(items[index], at.rot)[1])
      return itemButton(items[index], { ...at, attached: layout[index].attached }, index, 'contents')
    })
    section.querySelector('.sw-grid')?.remove()
    section.hidden = false
    section.insertAdjacentHTML('beforeend', gridFrame({ cols: 4, rows: height }, cells.join('')))
  }
}
