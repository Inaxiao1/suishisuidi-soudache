import { searchDesigns } from './armory.js'
import { renders } from './galleryIcons.js'

// Reuse the item action in both offline and online galleries. No profile
// state is written here. The modal owns its focus and IME keystrokes.
export function bindGallerySearch(root, scene) {
  function populate(panel) {
    const list = panel.querySelector('.ar-find-items')
    const rows = searchDesigns(panel.querySelector('input').value, scene.catalogOnly)
    list.replaceChildren()
    for (const d of rows) {
      const button = document.createElement('button')
      button.dataset.action = 'arPick-' + d.id
      button.type = 'button'
      if (renders[d.id]) {
        const img = new Image()
        img.alt = ''
        img.src = 'data:image/webp;base64,' + renders[d.id]
        button.append(img)
      } else {
        const text = document.createElement('i')
        text.textContent = d.label
        button.append(text)
      }
      const title = document.createElement('strong')
      title.textContent = d.code
      const sub = document.createElement('small')
      sub.textContent = d.subtitle
      button.append(title, sub)
      button.onclick = () => panel.close()
      list.append(button)
    }
    if (!rows.length) {
      const message = document.createElement('p')
      message.textContent = '没有找到对应款式'
      list.append(message)
    }
    list.scrollTop = 0
  }
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-ar-open]')) {
      const panel = root.querySelector('.ar-find')
      populate(panel)
      panel.showModal()
      panel.querySelector('input').focus()
    }
    if (e.target.closest('[data-ar-close]') || e.target.matches('.ar-find'))
      root.querySelector('.ar-find')?.close()
  })
  root.addEventListener('input', (e) => {
    if (e.target.matches('.ar-find input')) populate(e.target.closest('dialog'))
  })
  root.addEventListener('keydown', (e) => {
    const panel = e.target.closest('.ar-find')
    if (!panel) return
    e.stopPropagation()
    if (e.isComposing) return
    const input = panel.querySelector('input')
    const rows = [...panel.querySelectorAll('.ar-find-items button')]
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault()
      if (!e.repeat) rows[0]?.click()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = rows.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)
      if (n < 0) input.focus()
      else rows[Math.min(n, rows.length - 1)]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      panel.close()
    }
  })
}
