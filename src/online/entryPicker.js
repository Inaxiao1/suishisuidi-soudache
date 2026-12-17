import { currentMap } from '../content/maps/index.js'
import { perimeter, limits } from '../valley.js'
import { icon } from '../icons.js'
import { escapeHtml } from './lobbyText.js'

const { entries } = currentMap
const percent = (x, half) => (50 + (50 * x) / half).toFixed(3) + '%'
const place = (x, z) => percent(x, limits.x) + ' ' + percent(z, limits.z)
const outline = perimeter.map(([x, z]) => place(x, z)).join(',')
const number = (i) => String(i + 1).padStart(2, '0')
export const chosenEntry = ({ data, options }) => (data.room ? data.room.entry : options?.entry)
export const canChoose = ({ user, room }) => !room || (room.phase === 'lobby' && room.host === user.id)

export function entryButton(model) {
  const { room } = model.data
  const chosen = entries[chosenEntry(model)]
  const caption =
    room?.mode === 'custom' && (room.spread || room.members.length > 2) ? '房主出生点' : '出生点'
  return `<button class="sw-entry" data-lobby="entries" ${canChoose(model.data) ? '' : 'disabled'}>
    ${icon('pin')}<span>${caption}</span><b>${chosen ? escapeHtml(chosen.name) : '自动分配'}</b>
    ${canChoose(model.data) ? icon('forward') : ''}</button>`
}

export function entryDialog({ data, entryDraft }) {
  const { room } = data
  const selected = entries[entryDraft]
  const custom = room?.mode === 'custom'
  const hint = custom
    ? room.spread || room.members.length > 2
      ? '房主从选定位置入场，其他成员分散入场。'
      : '两人从同一片区域入场。'
    : '小队一起入场。真人匹配遇到选点冲突时，系统会分开安排。'
  const option = (e, i, marker) => {
    const label = e ? escapeHtml(e.name) : '自动分配'
    const attrs = `data-lobby="entryPick" data-index="${i}" aria-pressed="${i === entryDraft}"`
    return marker
      ? `<button ${attrs} class="ep-pin" style="left:${percent(e.x, limits.x)};top:${percent(e.z, limits.z)}"
          title="${label}" aria-label="${label}">${number(i)}</button>`
      : `<button ${attrs}><i>${e ? number(i) : '◇'}</i><b>${label}</b><small>${e ? escapeHtml(e.note) : ''}</small></button>`
  }
  return `<div class="sw-modal"><section class="ep" role="dialog" aria-modal="true" aria-label="选择出生点">
    <header><div><small>峡谷水电站</small><h2>选择出生点</h2></div>
    <button data-lobby="cancel" aria-label="关闭"><kbd>Esc</kbd> 返回</button></header>
    <div class="ep-grid">
      <div class="ep-map">
        <div class="ep-area">
          <div class="ep-land" style="clip-path:polygon(${outline})"></div>
          ${entries.map((e, i) => option(e, i, true)).join('')}
        </div>
        <span class="ep-north">▲<br>北</span>
        <strong>${selected ? number(entryDraft) + '　' + escapeHtml(selected.name) : '自动分配'}</strong>
      </div>
      <div class="ep-list">${option(null, -1, false)}${entries.map((e, i) => option(e, i, false)).join('')}</div>
    </div>
    <footer><span>${hint}</span><button class="sw-cta" data-lobby="confirm">确认出生点</button></footer>
  </section></div>`
}
