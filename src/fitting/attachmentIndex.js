import { gameName } from '../branding.js'
import { accessorySlots, compatible, labels, parts, gradeColors, partName } from '../kitCatalog.js'
import { kitArt } from '../kitArt.js'

const aliases = {
  optic: [
    '红点镜 小红点',
    '全息镜',
    '三倍镜 3倍镜',
    '二倍镜 四倍镜 2倍镜 4倍镜 变倍镜 2/4倍瞄准镜',
    '全景镜 大红点',
    '八倍镜 8倍镜',
  ],
  muzzle: ['消音 静音', '抑制', '补偿', '补偿'],
  device: ['红镭射 红激光', '绿镭射 绿激光', '蓝镭射 蓝激光'],
  mag: ['35发', '40发', '50发'],
}
const either = {
  optic: '瞄具 倍镜',
  mag: '弹匣 弹夹',
  muzzle: '枪口',
  device: '镭射 激光 战术设备',
  mount: '增高座',
  magwell: '弹匣座',
  sideSight: '侧瞄 侧镜',
}
const fold = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(\d)\s*[x×]/g, '$1倍')
    .replace(/\s+/g, '')
export function attachmentMatches(part, query) {
  const { k, t, name } = part
  const terms = fold([name, labels[k], either[k] || '', aliases[k]?.[t - 1] || ''].join('·'))
  return query
    .trim()
    .split(/\s+/)
    .every((word) => terms.includes(fold(word)))
}

const order = [
  'optic',
  'muzzle',
  'frontGrip',
  'rearGrip',
  'stock',
  'barrel',
  'guard',
  'mag',
  'magwell',
  'support',
  'device',
  'mount',
  'sideSight',
  'leftRail',
  'rightRail',
  'topRail',
  'leftPanel',
  'rightPanel',
]
const list = Object.values(parts)
  .filter((p) => accessorySlots.includes(p.k))
  .sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k) || a.t - b.t)
const shortcuts = ['红点', '全息', '4倍', '消音']
const icon =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>'
export const indexButton = (weapon) =>
  weapon
    ? `<button type="button" class="ai-launch" aria-haspopup="dialog" data-find-attachment="${weapon}">${icon}配件图鉴</button>`
    : ''
export const indexOpen = () => !!document.querySelector('dialog.ai-sheet[open]')

export function renderIndex(root, { weapon = 0, select, source } = {}) {
  const standalone = !weapon
  root.innerHTML = `<header><div><small>${gameName} · ${standalone ? '装备资料' : partName('weapon', weapon)}</small><h1>配件图鉴</h1></div>
 <p>${standalone ? '名称来源为《三角洲行动》非官方图鉴，图标与分类为本作设计。' : '选择配件定位到改枪台，当前方案保持不变。'}</p>
 ${standalone ? '' : '<button type="button" data-ai-close aria-label="关闭配件图鉴">关闭　Esc</button>'}</header>
 <div class="ai-tools"><label>${icon}<input autofocus type="search" maxlength="48" autocomplete="off" spellcheck="false" aria-label="搜索配件" placeholder="搜索名称或类型"></label>
 <div class="ai-fast">${shortcuts.map((term) => `<button type="button" data-ai-query="${term}">${term}</button>`).join('')}</div>
 <select aria-label="配件部位"><option value="">全部部位</option>${order.map((k) => `<option value="${k}">${labels[k]}</option>`).join('')}</select>
 <button type="button" data-ai-reset>重置</button></div>
 <div class="ai-meta"><output aria-live="polite"></output>${standalone ? '<span>点击条目可查看对应的资料页</span>' : '<label><input type="checkbox" checked>仅显示当前可选</label>'}</div>
 <section class="ai-results"></section>`
  const find = root.querySelector('[type=search]'),
    slots = root.querySelector('select'),
    valid = root.querySelector('[type=checkbox]')
  const grid = root.querySelector('.ai-results'),
    out = root.querySelector('output')
  function refresh() {
    const hits = list.filter(
      (p) =>
        (!slots.value || p.k === slots.value) &&
        attachmentMatches(p, find.value) &&
        (!valid?.checked || compatible(weapon, p.k, p.t)),
    )
    out.textContent = `找到 ${hits.length} 件，共 ${list.length} 件　·　${new Set(hits.map((it) => it.k)).size} 个部位`
    for (const button of root.querySelectorAll('[data-ai-query]'))
      button.setAttribute('aria-pressed', fold(button.dataset.aiQuery) === fold(find.value))
    grid.innerHTML =
      hits
        .map((p) => {
          const disabled = !standalone && !compatible(weapon, p.k, p.t)
          const ref = source?.[p.id]
          const label = ref ? (ref.full ? '图鉴原名' : '通用简称') : disabled ? '不适配' : '定位'
          const tag = ref ? 'a' : 'button'
          const attr = ref
            ? `href="${ref.url}" target="_blank" rel="noopener noreferrer"`
            : `type="button" ${disabled ? 'disabled' : ''}`
          return `<${tag} ${attr} style="--q:${gradeColors[p.grade]}" data-ai-item="${p.id}">
      <i>${kitArt(p.k, p.t)}</i>
      <span><small>${labels[p.k]}</small><b>${p.name}</b><em>${label}${disabled ? '' : ref ? ' ↗' : '　›'}</em></span>
     </${tag}>`
        })
        .join('') ||
      '<div class="ai-empty">没有匹配的配件<button type="button" data-ai-reset>清除筛选</button></div>'
    grid.scrollTop = 0
  }
  root.addEventListener('input', refresh)
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.hasAttribute('data-ai-close')) return root.close()
    if (b.dataset.aiItem) return select(parts[b.dataset.aiItem])
    if (b.hasAttribute('data-ai-reset')) {
      find.value = ''
      slots.value = ''
      if (valid) valid.checked = true
    } else if (b.dataset.aiQuery) {
      find.value = b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.aiQuery
      slots.value = ''
    } else return
    refresh()
    find.focus()
  })
  refresh()
}

export function bindAttachmentIndex(root) {
  root.addEventListener('click', (e) => {
    const launch = e.target.closest('[data-find-attachment]')
    if (!launch || indexOpen()) return
    const weapon = Number(launch.dataset.findAttachment)
    const dialog = document.createElement('dialog')
    dialog.className = 'ai-sheet'
    dialog.setAttribute('aria-label', '配件图鉴')
    const close = () => dialog.close()
    dialog.addEventListener('close', () => dialog.remove(), { once: true })
    dialog.addEventListener('click', (e) => {
      if (e.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
        close()
    })
    // Use the existing slot controls, never the inventory/payment actions.
    renderIndex(dialog, {
      weapon,
      select(p) {
        close()
        const trigger = root.querySelector('[data-find-attachment]')
        if (!p || trigger?.dataset.findAttachment !== String(weapon) || !compatible(weapon, p.k, p.t)) return
        const section = root.querySelector(
          `.kt-bays [data-action="ktSlot-${p.k}"],[data-lobby=editSlot][data-part="${p.k}"]`,
        )
        if (!section) return
        // Index navigation should not auto-preview an unrelated first offer.
        section.setAttribute('data-locate', '')
        section.click()
        section.removeAttribute('data-locate')
        const wanted = `.kt-choices [data-action="ktTry-${p.t}"],.sw-choices [data-item-id="${p.id}"]`
        const options = [...root.querySelectorAll(wanted)]
        const card = options.find((el) => !el.disabled) || options[0]
        if (card) {
          card.focus({ preventScroll: true })
          card.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          card.classList.add('ai-located')
        }
      },
    })
    document.body.append(dialog)
    dialog.showModal()
  })
}
