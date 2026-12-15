import { linkedScenes } from './studio.js'
import { searchDesigns } from '../../src/armory.js'

const $ = (id) => document.getElementById(id)
const all = (s) => [...document.querySelectorAll(s)]
const { rows, archive } = JSON.parse($('payload').textContent)
$('payload').remove()
const groupList = rows.filter((x) => x.index === 0)
let index = -1,
  mode = 'screens',
  wipe = false,
  large = false,
  side = 1,
  studio
const set = (el, value) => el.setAttribute('aria-pressed', String(value))
const num = (n) => String(n).padStart(2, '0')
const txt = (id, s) => {
  $(id).textContent = s
}
const label = (it) => it.source.replace(/^q-guns50-/, '')
const title = (it) => it.code + '　' + it.subtitle
function button(text, data, action) {
  const b = document.createElement('button')
  b.textContent = text
  Object.assign(b.dataset, data)
  b.onclick = action
  return b
}
function deactivate() {
  $('results').hidden = true
  $('search').value = ''
  $('search').blur()
}
function select(id, replace = true) {
  const next = rows.findIndex((row) => row.id === id)
  if (next < 0) return
  const last = rows[index],
    row = rows[next]
  index = next
  if (!last || last.group !== row.group) {
    for (const b of $('groups').children) {
      const on = +b.dataset.group === row.group
      set(b, on)
      if (on && $('groups').scrollWidth > $('groups').clientWidth) {
        const bar = $('groups').getBoundingClientRect(),
          box = b.getBoundingClientRect()
        $('groups').scrollLeft += box.left - bar.left + 0.5 * (box.width - bar.width)
      }
    }
    $('cards').replaceChildren(
      ...rows
        .filter((item) => item.group === row.group)
        .map((item) => {
          const b = button('', { item: item.id }, () => select(item.id))
          b.setAttribute('aria-label', title(item))
          const img = new Image()
          img.alt = ''
          img.src = 'data:image/webp;base64,' + item.icon
          const text = document.createElement('span')
          const name = document.createElement('b'),
            type = document.createElement('em')
          name.textContent = item.code
          type.textContent = item.subtitle
          text.append(name, type)
          b.append(img, text)
          return b
        }),
    )
  }
  for (const b of $('cards').children) set(b, +b.dataset.item === row.id)
  txt('old', label(row))
  txt('oldType', '')
  $('sourceLink').href = row.url
  $('sourceLink').title = row.source
  txt('checksum', 'SHA-256　' + row.hash.slice(0, 12) + '…')
  $('checksum').title = row.hash
  txt('now', row.code)
  txt('nowType', row.subtitle)
  txt('progress', num(index + 1) + '  /  ' + rows.length)
  txt('oldLabel', '素材渲染　/　' + label(row))
  txt('newLabel', '游戏实机　/　' + title(row))
  for (const id of ['previous', 'a']) $(id).src = row.before
  for (const id of ['latest', 'b']) $(id).src = row.after
  document.title = row.code + ' · 随时随地搜打撤游戏模型来源核对'
  if (replace && location.hash !== '#' + row.id) {
    try {
      history.replaceState(null, '', '#' + row.id)
    } catch {
      location.hash = row.id
    }
  }
  if (studio && mode !== 'screens') studio.setModel(row.id)
  if ($('image').open) enlarge(side)
}
function move(delta) {
  select(rows[(index + rows.length + delta) % rows.length].id)
}
function start() {
  if (studio) return true
  try {
    studio = linkedScenes({
      canvas: $('webgl'),
      ports: all('.port'),
      archive,
      rows,
      toggle(auto, flat) {
        set($('auto'), auto)
        set($('side'), flat)
      },
    })
    return true
  } catch (err) {
    console.warn(err)
    $('fallback').hidden = false
    for (const b of all('[data-mode]:not([data-mode=screens])')) b.disabled = true
    return false
  }
}
function sizeWipe() {
  if (mode !== 'screens' || !wipe) return
  const c = $('proofs'),
    style = getComputedStyle(c)
  const w = c.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  const h = c.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
  $('wipe').style.width = Math.min(w, h * 2) + 'px'
}
function updateWipe() {
  $('couple').hidden = wipe
  $('wipe').hidden = !wipe
  set($('switch'), wipe)
  txt('switch', wipe ? '并排查看' : '拖动对照')
  sizeWipe()
}
function view(next) {
  if (next !== 'screens' && !start()) next = 'screens'
  const live = next !== 'screens'
  mode = next
  $('stage').dataset.view = next
  for (const b of all('[data-mode]')) set(b, b.dataset.mode === next)
  $('actions').hidden = !live
  $('proofTools').hidden = live
  $('proofs').hidden = live
  studio?.show(live)
  if (live) studio.setModel(rows[index].id)
  else updateWipe()
  txt(
    'hint',
    live
      ? next === 'pair'
        ? '拖动联动旋转　·　滚轮缩放　·　双击复位'
        : '拖动旋转　·　滚轮缩放　·　双击复位'
      : '同机位　·　素材渲染与全屏实机　/　1664 × 832',
  )
}
function expand(force) {
  large = force ?? !large
  $('focus').classList.toggle('large', large)
  document.body.style.overflow = large ? 'hidden' : ''
  set($('big'), large)
  txt('big', large ? '退出放大' : '放大展台')
  studio?.invalidate()
  sizeWipe()
}
function enlarge(which) {
  side = which
  const row = rows[index]
  txt(
    'imageTitle',
    which === 2 ? '游戏界面　' + title(row) : which ? '游戏实机　' + title(row) : '素材渲染　' + label(row),
  )
  $('flip').hidden = which === 2
  $('bigImage').src = which === 2 ? row.game : which ? row.after : row.before
  if (!$('image').open) $('image').showModal()
}
const normalize = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s‐‑—_-]/g, '')
function search() {
  const term = normalize($('search').value)
  const results = $('results')
  if (!term) {
    results.hidden = true
    return
  }
  const matches = new Set(searchDesigns(term, true).map((item) => item.id))
  const matching = rows.filter((r) => matches.has(r.id) || normalize(r.source).includes(term))
  results.replaceChildren(
    ...matching.map((row) => {
      const b = button(row.code, { result: row.id }, () => {
        select(row.id)
        deactivate()
      })
      const small = document.createElement('small')
      small.textContent = row.subtitle
      b.append(small)
      return b
    }),
  )
  if (!matching.length) {
    const p = document.createElement('p')
    p.textContent = '没有找到对应的游戏条目'
    results.append(p)
  }
  results.hidden = false
}
$('search').oninput = search
$('search').onfocus = search
$('search').onkeydown = (e) => {
  if (e.key === 'Enter') $('results').querySelector('button')?.click()
  else if (e.key === 'ArrowDown') $('results').querySelector('button')?.focus()
  else if (e.key === 'Escape') {
    e.preventDefault()
    deactivate()
  }
  e.stopPropagation()
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.query')) deactivate()
})
for (const row of groupList) $('groups').append(button(row.label, { group: row.group }, () => select(row.id)))
for (const b of all('[data-mode]')) b.onclick = () => view(b.dataset.mode)
for (const b of all('[data-enlarge]')) b.onclick = () => enlarge(+b.dataset.enlarge)
$('prev').onclick = () => move(-1)
$('next').onclick = () => move(1)
$('auto').onclick = () => studio.auto()
$('side').onclick = () => studio.side()
$('reset').onclick = () => studio.reset()
$('big').onclick = () => expand()
$('switch').onclick = () => {
  wipe = !wipe
  updateWipe()
}
$('zoomAfter').onclick = () => enlarge(1)
$('game').onclick = () => enlarge(2)
$('zoomBefore').onclick = () => enlarge(0)
$('flip').onclick = () => enlarge(1 - side)
$('close').onclick = () => $('image').close()
$('image').onclick = (e) => {
  if (e.target === $('image')) $('image').close()
}
$('scrub').oninput = (e) => $('wipe').style.setProperty('--edge', e.target.value + '%')
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return
  if (e.key === 'Escape') {
    if ($('image').open) return
    if (large) expand(false)
    else deactivate()
    return
  }
  if (e.target.matches('input')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    move(e.key === 'ArrowRight' ? 1 : -1)
  } else if (e.code === 'KeyV' && !e.repeat && !$('image').open) expand()
  else if (e.code === 'KeyR' && studio && !$('image').open) studio.reset()
})
new ResizeObserver(sizeWipe).observe($('proofs'))
const hashId = () => rows.find((r) => String(r.id) === location.hash.slice(1))?.id ?? rows[0].id
window.addEventListener('hashchange', () => select(hashId(), false))
select(hashId(), false)
view('screens')
