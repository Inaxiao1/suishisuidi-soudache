// Keep the exact staged copy while browsing other designs in the inspector.
import { library, newGallery } from '../armory.js'
import { armoryAction, galleryKey, searchButton } from '../armoryUI.js'
import { designOf, catalogItem, primaryGroups } from '../kitCatalog.js'
import { bindGallerySearch } from '../gallerySearch.js'

export const catalogSlot = (slot) => slot === 'weapon' || slot === 'secondary' || slot === 'sidearm' || slot === 'melee'
export const sidearmGroup = primaryGroups.length
export const meleeGroup = sidearmGroup + 1
export const inGroup = (index, tier) => !primaryGroups[index] || primaryGroups[index].tiers.includes(tier)

export function catalogControls({ ui }) {
  const tabs = [ui.slot === 'secondary' ? '全部副武器' : '全部主武器', ...primaryGroups.map((g) => g.label), '手枪', '近战']
  return `<nav class="ft-categories" aria-label="武器分类"><kbd>Q</kbd>
    ${tabs.map((name, i) => `<button data-fit="category" data-idx="${i - 1}" aria-pressed="${i - 1 === ui.group}">${name}</button>`).join('')}
    <kbd>E</kbd></nav>
    <div class="ft-catalog-tools">${searchButton}
      <button data-action="arCompare" title="对照外观　C">双款对照</button>
      <button data-action="arFull" title="检视原始外观　V">全屏检视 <kbd>V</kbd></button>
    </div>`
}

export function bindCatalog(root, scene, { current, select, repaint }) {
  const studio = {
    page: 'armory',
    raid: scene.raid,
    catalogOnly: true,
    get gallery() {
      return scene.gallery
    },
  }
  bindGallerySearch(root, studio)
  function action(key) {
    const ctx = current()
    if (!ctx) return
    const item = designOf(ctx.ui.slot, ctx.selection.row.t)
    const [name, arg] = key.split('-')
    if (!scene.gallery && name === 'arPick') return select(catalogItem(library[Number(arg)]))
    if (scene.gallery && (name === 'arFull' || name === 'arFocus')) {
      const id = scene.gallery.id
      scene.gallery = null
      if (name === 'arFocus') return select(catalogItem(library[id]))
      return repaint()
    }
    if (!scene.gallery) {
      scene.gallery = newGallery(ctx.q, item.id)
      scene.gallery.full = true
      if (name === 'arFull') return repaint()
    }
    armoryAction(studio, name, arg, { repaint })
  }
  root.addEventListener('click', (e) => {
    const target = e.target.closest(
      '.ft-catalog-tools [data-action],.ft-inspection [data-action],.ar-find [data-action]',
    )
    if (target) action(target.dataset.action)
  })
  return (event) => {
    if (!current()) return false
    if (!scene.gallery && ['ArrowLeft', 'ArrowRight'].includes(event.code)) {
      const list = [...root.querySelectorAll('.ft-products [data-fit=pick],.bc-list [data-bc=pick]')]
      const i = list.findIndex((row) => row.getAttribute('aria-pressed') === 'true')
      const next = (i + (event.code === 'ArrowLeft' ? -1 : 1) + list.length) % list.length
      event.preventDefault()
      event.stopImmediatePropagation()
      list[next]?.click()
      root.querySelector('.ft-products [aria-pressed=true],.bc-list [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
      return true
    }
    if (!scene.gallery && !['KeyV', 'KeyC', 'KeyF'].includes(event.code)) return false
    if (event.code === 'Space' && event.target.closest?.('button')) return false
    const key = galleryKey(studio, event.code)
    if (!key) return false
    event.preventDefault()
    event.stopImmediatePropagation()
    if (!event.repeat || event.code.startsWith('Arrow')) action(key)
    return true
  }
}
