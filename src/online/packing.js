import { canPack, fits, personal, room, size, warehouse } from '../cargo.js'
import { accessorySlots, baseSlot, compatible, gearId, isGun, parts, socket } from '../kitCatalog.js'
import { regions } from '../fitting/data.js'

// Item indices are valid only for the revision that supplied the grid.
// Drag feedback is speculative. Only a successful response replaces inventory.
export function bindPacking(root, model, { update, info }) {
  const grids = () => ({ ...regions(model.data.profile), stash: warehouse(model.data.profile) })
  const current = () => model.view === 'stash' && !model.confirm && !model.bulk && !model.locked
  function source(cell) {
    const from = cell.dataset.from
    if (from === 'equipped') {
      const { slot } = cell.dataset
      const { profile: q, revision } = model.data
      const id = gearId(slot, q.gear[slot])
      if (id) return { from, id, slot, uid: q.gearUids[slot], revision }
      return
    }
    const index = Number(cell.dataset.index)
    const d = grids()[from]
    const pos = d.owner.layout[d.key][index]
    if (!pos || pos.locked) return
    return {
      from,
      index,
      uid: pos.uid,
      id: d.owner[d.key][index],
      rot: pos.rot,
      revision: model.data.revision,
    }
  }
  function move({ from, index, slot, uid, revision }, to, at) {
    if (!current() || model.data.revision !== revision) return info('物资已更新，请重新选择')
    if (from === 'equipped') {
      if (to !== 'stash') return info('请拖到仓库空格')
      return update('inventory', { kind: 'stow', revision, slot, uid, at }, '装备已收回仓库')
    }
    if (to === 'equipped')
      return update('inventory', { kind: 'equip', slot: at.slot, uid, revision }, '已装备')
    return update('inventory', { kind: 'move', revision, from, index, to, at })
  }
  function quick(cell, to) {
    if (!cell || !current()) return
    const item = source(cell)
    if (!item) return info('物资已锁定')
    const all = grids()
    if (item.from !== 'stash') return move(item, 'stash')
    const type = parts[item.id]?.k
    const { gear } = model.data.profile
    const slot = type === 'weapon' && gear.weapon && !gear.secondary ? 'secondary' : type
    if (slot && root.querySelector(`.wh-wear[data-slot="${slot}"]`)) return move(item, 'equipped', { slot })
    if (!canPack(item.id)) return info('这件物资无法装入随身容器')
    const zone = to || ['rig', 'pocket', 'pack'].find((k) => room(all[k], item.id))
    if (!zone) return info('随身空间不足')
    return move(item, zone)
  }
  root.addEventListener('contextmenu', (e) => {
    const cell = e.target.closest('.sw-grid [data-from],.wh-wear[data-from],.rp-part[data-from]')
    if (!cell) return
    e.preventDefault()
    quick(cell)
  })
  root.addEventListener('click', (e) => {
    const button = e.target.closest('[data-transfer]')
    if (button) quick(button, button.dataset.transfer)
  })
  bindGridDrag(root, {
    grids,
    source,
    move,
    info,
    current: (drag) => current() && (!drag || drag.revision === model.data.revision),
    wear: true,
    allowed: (item, dest) => dest.zone === 'stash' || (item.from !== 'equipped' && canPack(item.id)),
  })
}

export const raidRegions = (p) =>
  Object.fromEntries(personal(p, (p.capacity ?? 12) / 4).map((d) => [d.zone, d]))

// A container can change independently of the player's bag. Remember both
// versions at drag start. Only revealed items are present in the search view.
export function bindRaidPacking(root, { read, issue, info }) {
  function current(item, dragging = false) {
    const state = read()
    if (!state) return false
    if (!item) return true
    if (item.inventory !== state.self.inventory) return false
    // Losing the target mid-drag must never turn a socket drop into a ground drop.
    if (!dragging && item.from !== 'contents') return true
    return state.search?.id === item.box && state.search?.revision === item.revision
  }
  function source(cell, parent = false) {
    const state = read()
    if (!state || !cell || cell.disabled) return
    const { self: p, search } = state
    const shared = search ? { box: search.id, revision: search.revision } : {}
    const { key, slot, rot } = cell.dataset
    const from = parent ? cell.dataset.owner : cell.dataset.from
    const part = parent ? undefined : cell.dataset.part
    if (from === 'equipped') {
      const k = part ? socket(slot, part) : slot
      const id = gearId(k, p.gear[k])
      return id ? { id, slot, from, part, inventory: p.inventory, ...shared } : undefined
    }
    const index = Number(cell.dataset.parent ?? cell.dataset.index)
    const taking = from === 'contents'
    const pos = taking ? search?.layout[index] : p.layout[key]?.[index]
    if (!pos || pos.locked || (!taking && pos.zone !== from)) return
    const id = part ? pos.attached?.[part]?.id : taking ? search.items[index] : p[key][index]
    if (!id) return
    return {
      id, key, part,
      rot: part ? false : rot === 'true',
      index,
      from,
      inventory: p.inventory,
      ...shared,
    }
  }
  function endpoint(item) {
    return {
      ...(item.from === 'equipped' ? { key: 'equipped', slot: item.slot } : { key: item.key, index: item.index }),
      ...(item.part ? { part: item.part } : {}),
    }
  }
  function exchange(item, dst) {
    const src = endpoint(item)
    const { inventory, box, revision } = item
    const world = src.key === 'contents' || dst.key === 'contents'
    const search = read()?.search
    if (!current(item) || (world && (search?.id !== box || search?.revision !== revision)))
      return info('物资已更新，请重新选择')
    issue('swap', { src, dst, inventory, ...(world ? { box, revision } : {}) })
  }
  function quick(item) {
    if (!current(item) || !item) return
    if (item.from !== 'contents') return exchange(item, { key: 'ground' })
    if (item.part) return exchange(item, { key: 'collect' })
    const { box, index, revision } = item
    issue('take', { box, index, revision })
  }
  function move(item, to, at) {
    if (to === 'swap') return exchange(item, at.dst)
    const { index, from, inventory, box, revision, slot, key, part } = item
    if (!current(item)) return info('物资已更新，请重新选择')
    if (to === 'equipped' || from === 'equipped' || part) {
      issue('gear', {
        inventory,
        ...(from === 'equipped' ? { from, slot } : { from: key, index }),
        ...(from === 'contents' ? { box, revision } : {}),
        ...(part ? { part } : {}),
        ...(to === 'equipped' ? { target: at.slot } : { to, ...at }),
      })
      return
    }
    const fields = { index, inventory, to, ...at }
    if (from === 'contents') issue('take', { ...fields, box, revision })
    else issue('repack', { ...fields, from })
  }
  function special(item, node) {
    const hit = (grid, dst, ok) => ({
      grid, d: { zone: 'swap', cols: 1, rows: 1 }, w: 1, h: 1, at: { x: 0, y: 0, dst }, ok,
    })
    const tile = node.closest('.wh-wear[data-slot]')
    if (tile) return
    const cell = node.closest('[data-from],.rp-part[data-owner]')
    const kind = parts[item.id]
    if (cell) {
      // An empty socket has a target parent but no draggable source.
      const port = cell.dataset.owner && cell.dataset.part
      const other = source(cell, !!port)
      if (!other) return hit(cell, null, false)
      const src = endpoint(item), dst = endpoint(other)
      if (port) dst.part = port
      if (src.key === dst.key && src.index === dst.index && src.slot === dst.slot)
        return src.part || dst.part ? hit(cell, dst, false) : undefined
      if (dst.key === 'contents' && (src.key === 'contents' || item.box !== other.box || item.revision !== other.revision))
        return hit(cell, dst, false)
      if (port && port !== kind?.k) return hit(cell, dst, false)
      const target = parts[other.id]
      if (target?.k === 'weapon' && accessorySlots.includes(kind?.k))
        return hit(cell, dst, compatible(target.t, kind.k, kind.t))
      if (item.from === 'equipped' || item.part) {
        if (target?.k !== kind?.k) return hit(cell, dst, false)
      }
      return hit(cell, dst, true)
    }
    if (node.closest('.rp-fallen')) return
    const outside = node.closest('.rp-drop, .rp-box, .rp-tour, .doll')
    if (outside) return hit(outside, { key: 'ground' }, item.from !== 'contents')
  }
  const check = bindGridDrag(root, {
    special,
    grids: () => raidRegions(read().self),
    wear: true,
    canWear(item, target) {
      if (item.from === 'equipped' && target === item.slot) return false
      const part = parts[item.id]
      if (!part) return false
      if (accessorySlots.includes(part.k))
        return isGun(target) && compatible(read().self.gear[target], part.k, part.t)
      return part.k === baseSlot(target)
    },
    source,
    move,
    current: item => current(item, true),
    suggest(item) {
      const k = parts[item.id]?.k
      if (!accessorySlots.includes(k)) return
      const port = root.querySelector('.rp-part[data-part="' + k + '"]')
      if (port && special(item, port)?.ok) return port
    },
    info,
  })
  return { source, move, quick, check }
}

function bindGridDrag(root, { special, suggest, grids, current, source, move, info, wear = false, allowed = () => true,
  canWear = (item, slot) => item.from === 'stash' && parts[item.id]?.k === baseSlot(slot),
}) {
  let drag, hold, suggested
  const selector = wear ? '.sw-grid [data-from],.wh-wear[data-from],.rp-part[data-from],.rp-loot-card[data-from]' : '.sw-grid [data-from]'
  function clear() {
    suggested?.removeAttribute('data-compatible')
    suggested = null
    root.querySelector('.wh-drop')?.remove()
    clearTimeout(hold?.timer)
    hold?.cell.classList.remove('tc-grab')
    hold = drag = null
  }
  function begin(cell,x,y) {
    if (!current() || !root.contains(cell) || !(drag = source(cell))) return false
    const box = cell.getBoundingClientRect()
    drag.dx = (x - box.left) / box.width
    drag.dy = (y - box.top) / box.height
    suggested = suggest?.(drag)
    suggested?.setAttribute('data-compatible', '')
    return true
  }
  root.addEventListener('dragstart', (e) => {
    if (hold) return e.preventDefault()
    const cell = e.target.closest(selector)
    if (!cell) return
    clear()
    if (!begin(cell,e.clientX,e.clientY))return e.preventDefault()
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', cell.getAttribute('aria-label'))
  })
  function target(e) {
    if (!current(drag)) return
    const custom = special?.(drag, e.target)
    if (custom) return custom
    const tile = wear && e.target.closest('.wh-wear[data-slot]')
    if (tile)
      return {
        grid: tile,
        d: { zone: 'equipped', cols: 1, rows: 1 },
        w: 1,
        h: 1,
        at: { slot: tile.dataset.slot, x: 0, y: 0 },
        ok: canWear(drag, tile.dataset.slot),
      }
    const grid = e.target.closest('.sw-grid[data-zone]')
    if (!grid) return
    const all = grids(),
      d = all[grid.dataset.zone],
      src = all[drag.from]
    if (!d) return
    const box = grid.getBoundingClientRect()
    const rot = e.shiftKey ? !drag.rot : !!drag.rot
    const [w, h] = size(drag.id, rot)
    // Keep the grabbed tile under the pointer when the rectangle turns.
    const [dx, dy] = !e.shiftKey ? [drag.dx, drag.dy] : rot ? [1 - drag.dy, drag.dx] : [drag.dy, 1 - drag.dx]
    const anchor = (ratio, span) => Math.max(0, Math.min(span - 1, Math.floor(ratio * span)))
    const x = Math.floor(((e.clientX - box.left) * d.cols) / box.width) - anchor(dx, w)
    const y = Math.floor(((e.clientY - box.top) * d.rows) / box.height) - anchor(dy, h)
    const ok = allowed(drag, d) && fits(d, drag.id, x, y, rot, !drag.part && src?.key === d.key ? drag.index : -1)
    return { grid, d, w, h, at: { x, y, rot }, ok }
  }
  root.addEventListener('dragover', (e) => {
    if (!drag) return
    e.preventDefault()
    previewAt(target(e),e.dataTransfer)
  })
  function previewAt(hit,transfer) {
    const preview = root.querySelector('.wh-drop') || document.createElement('i')
    if (!hit) {
      if(transfer)transfer.dropEffect = 'none'
      return preview.remove()
    }
    const {
      grid,
      w,
      h,
      d,
      at: { x, y },
      ok,
    } = hit
    if(transfer)transfer.dropEffect = ok ? 'move' : 'none'
    preview.className = 'wh-drop' + (ok ? '' : ' wh-invalid')
    preview.style.cssText = `left:${(100 * x) / d.cols}%;top:${(100 * y) / d.rows}%;width:${(100 * w) / d.cols}%;height:${(100 * h) / d.rows}%`
    if (preview.parentNode !== grid) grid.append(preview)
  }
  root.addEventListener('drop', (e) => {
    if (!drag) return
    e.preventDefault()
    drop(target(e))
  })
  function drop(hit){
    if (hit?.ok) move(drag, hit.d.zone, hit.at)
    else info(hit?.d.zone === 'swap' ? '这两件物品无法互换' : hit?.d.zone === 'equipped' ? '装备栏或枪械型号不匹配' : '请放在容器内的空格')
    clear()
  }

  // A quick swipe scrolls the container. A stationary press transfers the
  // same revision-checked item as native desktop drag and drop.
  function touchTarget(t){
    const node=document.elementFromPoint(t.clientX,t.clientY)
    if(node && root.contains(node))return target({target:node,clientX:t.clientX,clientY:t.clientY,shiftKey:hold.rotate})
  }
  root.addEventListener('touchstart',e=>{
    if(hold){
      if(!drag)return clear()
      e.preventDefault()
      hold.rotate=!hold.rotate
      const primary=[...e.touches].find(t=>t.identifier===hold.id)
      if(primary)previewAt(touchTarget(primary))
      return
    }
    const cell=e.target.closest(selector)
    if(!cell||e.touches.length!==1||!current())return
    const {clientX:x,clientY:y,identifier:id}=e.touches[0]
    hold={cell,x,y,id,rotate:false}
    hold.timer=setTimeout(()=>{
      if(!begin(cell,x,y))return clear()
      cell.classList.add('tc-grab')
    },260)
  },{passive:false})
  root.addEventListener('touchmove',e=>{
    if(!hold)return
    const t=[...e.touches].find(t=>t.identifier===hold.id)
    if(!t)return clear()
    if(!drag){
      if(Math.hypot(t.clientX-hold.x,t.clientY-hold.y)>7)clear()
      return
    }
    e.preventDefault()
    hold.moved=true
    previewAt(touchTarget(t))
  },{passive:false})
  root.addEventListener('touchend',e=>{
    if(!hold)return
    const t=[...e.changedTouches].find(t=>t.identifier===hold.id)
    if(!t)return
    if(!drag)return clear()
    e.preventDefault()
    if(hold.moved && current(drag))drop(touchTarget(t))
    else clear()
  },{passive:false})
  root.addEventListener('contextmenu',e=>{
    if(!hold)return
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  root.addEventListener('touchcancel',clear)
  window.addEventListener('blur',clear)
  root.addEventListener('dragleave', (e) => {
    if (drag && !root.contains(e.relatedTarget)) root.querySelector('.wh-drop')?.remove()
  })
  root.addEventListener('dragend', clear)
  return () => {
    if ((drag && !current(drag)) || (hold && !root.contains(hold.cell))) clear()
  }
}
