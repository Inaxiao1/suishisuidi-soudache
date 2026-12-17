import { currency } from './currency.js'
import { itemForDesign, catalogItem } from './kitCatalog.js'
import { buyQuote } from './exchange.js'
import { available } from './kit.js'
import { button as b } from './planUI.js'
import {
  families,
  library,
  selected,
  indexed,
  isDesign,
  install,
  favorites,
  star,
  newGallery,
  galleryList,
} from './armory.js'

const galleryPageSize = 4

export const searchButton = `<button type="button" data-ar-open aria-label="搜索武器库">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>搜索</button>`

export function catalogSearch() {
  return `<dialog class="ar-find" aria-label="搜索武器库"><div class="ar-find-bar">
    <input type="search" placeholder="搜索名称、分类或旧代号" autocomplete="off" aria-label="搜索名称、分类或旧代号" maxlength="48">
    <button type="button" data-ar-close>关闭　×</button></div>
    <div class="ar-find-items"></div></dialog>`
}

export function inspectionView(g, selectedId) {
  const item = library[g.id],
    other = library[g.compare]
  const button = (action, title, active = false) =>
    `<button type="button" data-action="${action}" class="${active ? 'sel' : ''}">${title}</button>`
  return `<section class="ft-inspection" aria-label="外观检视">
    <header><div><small>${item.slot === 'sidearm' ? '手枪' : item.label} · 外观检视</small><h2>${item.title}</h2></div>
      <div>${searchButton}${button('arCompare', other ? '退出对照' : '双款对照', !!other)}
      ${button('arFull', '返回选择 <kbd>Esc</kbd>')}</div>
    </header>
    <div class="ft-turntable" data-ar-orbit>
      ${other ? `<div class="ft-comparison"><b>A　${other.title}</b><b>B　${item.title}</b></div>` : ''}
      <button data-action="arPrev" aria-label="上一款">‹</button>
      <button data-action="arNext" aria-label="下一款">›</button>
    </div>
    <footer>
      ${button('arFlat', g.flat ? '立体视图' : '正侧视图', g.flat)}
      ${button('arFlip', '翻面', g.reverse)}
      ${button('arSpin', g.auto ? '停止旋转' : '自动旋转', g.auto)}
      ${button('arReset', '复位')}
      <span>← → 切换款式　·　拖动旋转　·　滚轮缩放</span>
      ${button('arPaint', g.painted ? '当前涂装' : '原始材质', g.painted)}
      ${g.id !== selectedId ? button('arFocus', other ? '选中 B 款' : '选中此款', true) : ''}
    </footer>
  </section>`
}

function isWorn(q, it) {
  const part = itemForDesign(it)
  return part ? q.gear?.[part.k] === part.t : selected(q, it.slot).id === it.id
}
function hint(q, it) {
  if (isWorn(q, it)) return '已装备'
  const part = itemForDesign(it)
  if (!part) return ''
  const have = available(q, part.id).length
  const amount = buyQuote(q, part.id)?.cost
  return have ? '库存 ×' + have : amount ? currency(amount) : '售罄'
}
export function armoryPage(s) {
  const q = s.raid.profile
  const g = (s.gallery ??= newGallery(q))
  if (s.catalogOnly) return inspectionView(g, g.id)
  const it = library[g.id],
    mine = isWorn(q, it),
    stock = itemForDesign(it)
  const fav = favorites(q),
    liked = fav.includes(it.id),
    list = galleryList(q, g)
  const ref = library[g.compare]
  const backLabel = g.origin === 'stash' ? '返回仓库' : g.origin === 'loadout' ? '返回配装' : '返回大厅'
  const left = families
    .map((f, i) =>
      b(
        'arGroup-' + f.group,
        `<small>${indexed(i + 1)}</small><span>${f.label}</span><em>${f.abbr}</em>`,
        !g.stars && it.group === f.group ? 'sel' : '',
      ),
    )
    .join('')
  const start = galleryPageSize * Math.floor(Math.max(0, list.indexOf(it)) / galleryPageSize)
  const cards = list
    .slice(start, start + galleryPageSize)
    .map((model) =>
      b(
        'arItem-' + model.id,
        `
 <span class="ar-card-meta">${model.code}<i></i>${fav.includes(model.id) ? '<strong>★</strong>' : ''}</span>
 <canvas data-design="${model.id}" aria-label="${model.title}"></canvas>
 <span class="ar-card-meta ar-card-title">${model.subtitle}<i></i>${'<small>' + (ref === model ? '对照' : hint(q, model)) + '</small>'}</span>`,
        'ar-card' + (model === it ? ' sel' : ''),
      ),
    )
    .join('')
  const label = it.family === 'marksman' ? '精确射手步枪（连狙）' : it.label
  return `<div class="arsenal${g.full ? ' ar-full' : ''}">
 <aside class="ar-aside"><div class="overline">随时随地搜打撤</div><h1>武器库 <small> ${library.length}</small></h1>
 <div class="ar-list">${left}</div>
 ${b('arStars', '<span>★　我的收藏</span><em>' + indexed(fav.length) + '</em>', g.stars ? 'sel' : '', !fav.length)}
 </aside>
 <div class="ar-desk">
 <header class="ar-top">
 <div><small>${label} · ${it.slotName}</small><h2>${it.code} <span>${it.subtitle}</span></h2></div>
 <div class="ar-tools">
 <button type="button" data-ar-open aria-label="搜索武器库" title="搜索名称或旧代号"><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6.7"/><path d="M15 15l6 6"/></svg></button>
 ${b('arStar', liked ? '★ 已收藏' : '☆ 收藏', liked ? 'starred' : '')}
 ${b('arCompare', ref ? '退出对照' : '双款对照', ref ? 'sel' : '')}
 ${b('arFull', '全屏检视 <kbd>V</kbd>')}
 </div>
 </header>
 <div class="ar-scene" data-ar-orbit>
 ${ref ? `<div class="ar-pair"><b>A　${ref.title}</b><b>B　${it.title}</b></div>` : ''}
 <div class="ar-brackets"></div>
 </div>
 <div class="ar-model-tools">
 ${b('arFlat', g.flat ? '立体视图' : '正侧视图', g.flat ? 'sel' : '')}
 ${b('arFlip', '翻面', g.reverse ? 'sel' : '', false, '翻到另一面　F')}
 ${b('arSpin', g.auto ? '停止旋转' : '自动旋转', g.auto ? 'sel' : '')}
 ${b('arReset', '复位')}
 <i></i>
 <small>拖动旋转　 ·　 滚轮缩放</small>
 ${b('arPaint', g.painted ? '✓ 当前涂装' : '原始材质', g.painted ? 'sel' : '', false, '在原始材质与个人涂装之间切换')}
 </div>
 <div class="ar-strip">
 ${b('arPrev', '‹', 'ar-dir', list.length < 2, '上一款')}
 <div class="ar-cards">${cards}</div>
 ${b('arNext', '›', 'ar-dir', list.length < 2, '下一款')}
 </div>
 </div>
 <footer class="ar-foot">${b('back', backLabel + '　<kbd>Esc</kbd>')}<span>←　→　切换款式</span><i></i>
 <span>当前${it.slotName}　<b>${stock && !q.gear?.[stock.k] ? '空位' : selected(q, it.slot).title}</b></span>
 ${b('arShow', '干员检视', '', !mine)}
 ${stock ? b('bench-' + it.id, mine ? '进入改装台　›' : '预装与采购　›', 'op-go') : b('arEquip', mine ? '✓ 已装配' : '装配到' + it.slotName + '　›', 'op-go', mine)}
 </footer>
 ${catalogSearch()}
 ${g.full ? `<div class="ar-restore">${b('arFlip', '翻面　<kbd>F</kbd>', g.reverse ? 'sel' : '')}${b('arFull', '退出检视　<kbd>V</kbd>')}</div>` : ''}
 </div>`
}
export function armoryAction(s, a, raw, { go, repaint, done, info }) {
  const q = s.raid.profile
  if (a === 'armory') {
    s.gallery = newGallery(q, raw === undefined ? selected(q).id : Number(raw))
    s.gallery.origin = ['loadout', 'stash'].includes(s.page) ? s.page : 'ready'
    if (s.page === 'loadout' && s.lo?.draft) s.gallery.draft = structuredClone(s.lo.draft)
    go('armory')
    return true
  }
  if (s.page !== 'armory' || !a.startsWith('ar')) return false
  const g = s.gallery,
    it = library[g.id],
    n = Number(raw),
    list = galleryList(q, g)
  if (s.catalogOnly && ['arEquip', 'arStars', 'arStar', 'arShow'].includes(a)) return false
  function choose(id) {
    if (!isDesign(id) || (s.catalogOnly && !catalogItem(library[id]))) return
    if (g.compare === id) g.compare = g.id
    g.id = id
  }
  switch (a) {
    case 'arGroup': {
      const category = families[n]
      if (!category) break
      g.stars = false
      const equipped = selected(q, category.slot)
      choose(equipped.group === n ? equipped.id : category.entries[0].id)
      break
    }
    case 'arPick':
      g.stars = false
      choose(n)
      break
    case 'arItem':
      choose(n)
      break
    case 'arPrev':
    case 'arNext':
      choose(list[(list.indexOf(it) + (a === 'arPrev' ? -1 : 1) + list.length) % list.length]?.id)
      break
    case 'arStar': {
      star(q, g.id)
      const saved = favorites(q)
      if (g.stars && !saved.includes(g.id)) {
        if (saved.length) choose(saved[0])
        else g.stars = false
      }
      done(saved.includes(it.id) ? '已收藏　' + it.name : '已移出收藏', 'menu')
      return true
    }
    case 'arStars':
      g.stars = !g.stars && favorites(q).length > 0
      if (g.stars && !favorites(q).includes(g.id)) choose(favorites(q)[0])
      break
    case 'arCompare':
      if (g.compare != null) g.compare = null
      else {
        g.compare = g.id
        if (list.length < 2) g.stars = false
        const options = galleryList(q, g)
        if (options.length < 2) {
          g.compare = null
          break
        }
        choose(options[(options.indexOf(it) + 1) % options.length].id)
      }
      g.revision++
      break
    case 'arFlip':
      g.reverse = !g.reverse
      g.auto = false
      break
    case 'arSpin':
      g.auto = !g.auto
      g.flat = false
      break
    case 'arPaint':
      g.painted = !g.painted
      break
    case 'arFlat':
      g.flat = !g.flat
      g.auto = false
      g.revision++
      break
    case 'arReset':
      g.reverse = false
      g.flat = false
      g.auto = false
      g.revision++
      break
    case 'arFull':
      g.full = !g.full
      g.revision++
      break
    case 'arShow':
      if (!isWorn(q, it)) return true
      s.fromLibrary = true
      go('operator')
      if (it.slot === 'special' || it.slot === 'sidearm' || it.slot === 'melee')
        globalThis.document
          ?.querySelector?.(
            it.slot === 'special' ? '[data-action="focus-pack"]' : '[data-action="focus-body"]',
          )
          ?.click()
      return true
    case 'arEquip':
      if (itemForDesign(it)) {
        info('请通过改装台核对库存和费用')
        return true
      }
      if (install(q, g.id)) {
        if (g.draft?.collection) g.draft.collection[it.slot] = it.id
        done('已装配　' + it.title, 'equip')
      } else info('款式不可用')
      return true
    default:
      return false
  }
  repaint()
  return true
}

export function galleryKey(s, code) {
  if (s.page !== 'armory') return null
  if (code === 'Escape') return s.gallery.full ? 'arFull' : null
  return {
    ArrowLeft: 'arPrev',
    ArrowRight: 'arNext',
    KeyV: 'arFull',
    KeyF: 'arFlip',
    KeyR: 'arReset',
    Space: 'arSpin',
    KeyC: 'arCompare',
  }[code]
}
