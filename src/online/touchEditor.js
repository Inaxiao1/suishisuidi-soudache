import { loadLayout, orientation, padName, place, positions, renderPads, saveLayout } from './touchLayout.js'

// A draft survives a rotation. Cancel never writes to storage.
export function editLayout() {
  const dialog = document.createElement('dialog')
  dialog.className = 'tc-editor'
  dialog.setAttribute('aria-label', '自定义按键布局')
  dialog.innerHTML = `<div class="tc-pad"></div><div class="tc-guide">＋</div>
    <section class="tc-tools">
      <header><button data-edit="fold" aria-label="收起或展开工具">−</button><b></b><button data-edit="reset">重置</button><button data-edit="cancel">取消</button><button data-edit="save">保存</button></header>
      <label>大小<input type="range" min="75" max="150" data-size="size"><output></output></label>
      <label>透明度<input type="range" min="35" max="100" data-size="opacity"><output></output></label>
      <small role="status">拖动按键调整位置</small>
    </section>`
  const pad = dialog.querySelector('.tc-pad')
  const tools = dialog.querySelector('.tc-tools')
  const note = tools.querySelector('small')
  const layouts = {}
  let side,
    layout,
    selected = 'Fire',
    drag
  function select(k) {
    selected = k
    tools.querySelector('b').textContent = padName(k) + ' · ' + (side === 'landscape' ? '横屏' : '竖屏')
    for (const btn of pad.children) btn.classList.toggle('tc-selected', btn.dataset.pad === k)
    for (const range of tools.querySelectorAll('input')) {
      range.value = layout[k][range.dataset.size]
      range.nextElementSibling.textContent = range.value + '%'
    }
    tools.classList.toggle('tc-bottom', layout[k].y < 42)
  }
  function render() {
    drag = null
    tools.classList.remove('tc-moving')
    side = orientation()
    layout = layouts[side] ??= loadLayout(side)
    renderPads(pad, layout)
    select(selected)
  }
  function close() {
    window.removeEventListener('resize', render)
    dialog.close()
    dialog.remove()
  }
  pad.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-pad]')
    if (!btn || drag) return
    e.preventDefault()
    btn.setPointerCapture(e.pointerId)
    select(btn.dataset.pad)
    const rect = btn.getBoundingClientRect(),
      area = pad.getBoundingClientRect()
    drag = {
      id: e.pointerId,
      btn,
      w: area.width,
      h: area.height,
      x: e.clientX - rect.left - rect.width / 2 + area.left,
      y: e.clientY - rect.top - rect.height / 2 + area.top,
    }
    tools.classList.add('tc-moving')
  })
  pad.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    const { btn, w, h, x, y } = drag
    const limit = (n) => Math.min(100, Math.max(0, n))
    Object.assign(layout[selected], {
      x: limit((100 * (e.clientX - x)) / w),
      y: limit((100 * (e.clientY - y)) / h),
    })
    place(btn, layout, w, h)
  })
  function finish(e) {
    if (drag?.id !== e.pointerId) return
    drag = null
    tools.classList.remove('tc-moving')
    select(selected)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, finish)
  tools.oninput = (e) => {
    const t = e.target
    layout[selected][t.dataset.size] = t.valueAsNumber
    t.nextElementSibling.textContent = t.value + '%'
    place(pad.querySelector('.tc-selected'), layout, pad.clientWidth, pad.clientHeight)
  }
  tools.onclick = (e) => {
    const k = e.target.dataset.edit
    if (k === 'fold') {
      const folded = tools.classList.toggle('tc-fold')
      e.target.textContent = folded ? '+' : '−'
    }
    if (k === 'cancel') return close()
    if (k === 'reset') {
      layouts[side] = positions(side)
      render()
      note.textContent = '当前方向已重置，保存后生效'
    }
    if (k === 'save') {
      try {
        for (const [s, data] of Object.entries(layouts)) saveLayout(s, data)
        close()
      } catch {
        note.textContent = '保存失败，请检查浏览器存储权限'
      }
    }
  }
  dialog.oncancel = close
  document.body.append(dialog)
  dialog.showModal()
  window.addEventListener('resize', render)
  render()
  return close
}
