import { ammoFor, ammunition } from '../content/ammunition.js'
import { mass, size, worth } from '../cargo.js'
import { currency } from '../currency.js'
import { statLines } from '../fitting/attributes.js'
import { icon } from '../fitting/art.js'
import { gearId, labels, parts, slotsFor } from '../kitCatalog.js'
import { gameStats } from '../simulation/gameStats.js'
import { loadedRounds } from '../simulation/weaponSlots.js'
import { art, tint, raidAssembly, weaponArt } from './inventoryView.js'
import { escapeHtml as esc } from './lobbyText.js'

function port(gun, part, id, locked) {
  const address = gun.slot ? `data-slot="${gun.slot}"` : `data-key="${gun.key}" data-parent="${gun.index}"`
  const source = id && !locked ? `data-from="${gun.from}" draggable="true"` : ''
  const name = labels[part] + ' · ' + (id ? parts[id].name : '空位')
  const hint = locked ? '已锁定' : id ? '拖出拆下，拖入替换' : '拖入兼容配件'
  return `<button type="button" class="rp-part ${id ? '' : 'rp-vacant'}"
    data-owner="${gun.from}" ${address} data-part="${part}" ${source} ${locked ? 'disabled' : ''}
    style="--tone:${tint(id)}" title="${esc(name)}　${hint}" aria-label="${esc(name)}">
    <span>${labels[part]}</span>${art(id || gearId(part, 1))}</button>`
}

function gunActions(gun, action) {
  const worn = gun.from === 'equipped'
  const take = gun.from === 'contents' ? action('collect', '拾取') : action('drop', '丢弃')
  const equip =
    parts[gun.id].k === 'sidearm'
      ? worn
        ? ''
        : action('equip', '装备')
      : (gun.slot === 'weapon' ? '' : action('equipPrimary', '装到主武器')) +
        (gun.slot === 'secondary' ? '' : action('equipSecondary', '装到副武器'))
  return `<div class="rp-gun-actions">${take}${equip}</div>`
}

export function weaponDetail(gun, { self, search }, action) {
  const { id, slot, from, index, key } = gun
  const { name, k, t } = parts[id]
  const ids = [id]
  const pos = from === 'contents' ? search.layout[index] : self.layout[key]?.[index]
  const gear = raidAssembly(id, pos, self.gear, slot)
  const ports = (k === 'weapon' ? slotsFor(t) : []).map((part) => {
    const child = pos?.attached?.[part]
    const mod = gearId(part, gear[part])
    if (mod) ids.push(mod)
    return port(gun, part, mod, child?.locked)
  })
  const stats = gameStats(gear, false, k === 'sidearm' ? 2 : 0)
  const [w, h] = size(id)
  const ammo = slot ? `余弹 ${loadedRounds(self, slot)} 发　` : ''
  return `<header data-handle><b id="rp-gun-name">${esc(name)}</b>
      <button type="button" aria-label="关闭武器详情" data-room-action="dismiss">${icon('close')}</button></header>
    <div class="rp-scroll">
      <div class="rp-preview">
        <b class="rp-money">${currency(worth(ids))}</b>${weaponArt(gear)}
        <div>${mass(ids).toFixed(2)} 千克 <i style="--w:${w};--h:${h}" title="占用 ${w} × ${h} 格"></i></div>
      </div>
      ${gunActions(gun, action)}
      <div class="rp-feed"><span>${stats.mode} · ${ammunition[ammoFor(gear, k)[0]].caliber}</span>${ammo}容量 ${stats.capacity} 发</div>
      ${
        ports.length
          ? `<div class="rp-port-head">枪械配件<small>已装 ${ids.length - 1} 件</small></div>
      <div class="rp-ports">${ports.join('')}</div>`
          : ''
      }
      ${statLines(stats)}
    </div>`
}

// A non-modal window leaves the other grids live. Constrain manual positioning
// to the inventory, including after an orientation change.
export function bindInspector(panel) {
  let start
  function place(x, y) {
    const frame = panel.parentElement.getBoundingClientRect()
    const left = Math.max(0, Math.min(x - frame.left, frame.width - panel.offsetWidth))
    const top = Math.max(0, Math.min(y - frame.top, frame.height - panel.offsetHeight))
    panel.style.left = left + 'px'
    panel.style.top = top + 'px'
  }
  panel.addEventListener('pointerdown', (e) => {
    if (e.button || !e.target.closest('[data-handle]') || e.target.closest('button')) return
    e.preventDefault()
    const rect = panel.getBoundingClientRect()
    start = { x: e.clientX - rect.left, y: e.clientY - rect.top, id: e.pointerId }
    panel.setPointerCapture(e.pointerId)
  })
  panel.addEventListener('pointermove', (e) => {
    if (start?.id === e.pointerId) place(e.clientX - start.x, e.clientY - start.y)
  })
  panel.addEventListener('lostpointercapture', () => {
    start = null
  })
  const observer = new ResizeObserver(() => {
    if (!panel.hidden && panel.style.left) {
      const { x, y } = panel.getBoundingClientRect()
      place(x, y)
    }
  })
  observer.observe(panel.parentElement)
  return () => observer.disconnect()
}
