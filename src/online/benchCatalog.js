import { queueBadge } from './queue.js'
import { clearDesign } from './interruptedDesign.js'
import { catalogSearch, inspectionView, searchButton } from '../armoryUI.js'
import { renders } from '../galleryIcons.js'
import {
  asWeapon, accessorySlots,
  designOf,
  gearId,
  labels,
  levels,
  meleeItems,
  overviewSlots,
  parts,
  primaryGroups,
  slotsFor,
} from '../kitCatalog.js'
import { appearanceOf, decodeKit, encodeKit, outfit, selectCopy, syncRack } from '../kit.js'
import { planEntries, singleGear } from '../planLibrary.js'
import { attributeSummary, isAttributesOpen } from '../fitting/attributes.js'
import { currency } from '../currency.js'
import { clean, place } from '../fitting/data.js'
import { imageFor } from '../fitting/art.js'

const families = ['rifle', 'smg', 'shotgun', 'lmg', 'marksman', 'sniper']
const groups = [
  { label: '全部武器' },
  ...families.flatMap((key) => primaryGroups.filter((g) => g.family === key)),
  ...primaryGroups.filter((g) => !families.includes(g.family)),
  { label: '手枪', family: 'sidearm', tiers: Array.from({ length: levels.sidearm }, (_, i) => i + 1) },
  { label: '近战', family: 'melee', tiers: meleeItems.map((it) => it.t) },
]
const eligible = (part) => part?.k === 'weapon' || part?.k === 'sidearm'
const inGroup = (part, g) =>
  !g || (g.family !== 'melee' && (part.k === 'sidearm') === (g.family === 'sidearm') && g.tiers.includes(part.t))
const short = (uid) => '#' + uid.slice(-6).toUpperCase()
const picture = (part) => {
  const img = renders[designOf(part.k, part.t).id]
  return img ? `<img draggable="false" alt="" src="data:image/webp;base64,${img}">` : imageFor(part.k, part.t)
}

// A selection is a copy ID or a bare catalogue ID. It never holds a mutable warehouse index.
export function benchRows(q, group = 0) {
  const filter = group ? groups[group] : null
  const rows = []
  for (const k of ['weapon', 'secondary', 'sidearm']) {
    const part = parts[gearId(k, q.gear[k])]
    if (part && inGroup(part, filter)) rows.push({ ...part, target: q.gearUids[k], worn: true, gun: k })
  }
  q.stash.forEach((id, i) => {
    const part = parts[id]
    if (!eligible(part) || !inGroup(part, filter)) return
    const pos = q.layout.stash[i]
    rows.push({ ...part, target: pos.uid, i, locked: pos.locked })
  })
  for (const g of filter ? [filter] : groups.slice(1)) {
    if (g.family === 'melee') {
      const worn = appearanceOf(q).melee
      for (const item of meleeItems) rows.push({ ...item, target: item.id, worn: item.t === worn })
      continue
    }
    const slot = g.family === 'sidearm' ? 'sidearm' : 'weapon'
    for (const t of g.tiers) {
      const id = gearId(slot, t)
      rows.push({ ...parts[id], target: id, preview: true })
    }
  }
  return rows
}

export function benchSelection(q, ui) {
  const rows = benchRows(q, ui.group)
  const row = rows.find((it) => it.target === ui.target) ?? rows.find((it) => !it.locked) ?? rows[0]
  if (ui.target !== row.target) {
    ui.target = row.target
    ui.preset = null
  }
  if (row.permanent) {
    const profile = { ...q, collection: { ...q.collection, [row.k]: row.t } }
    return { q, rows, row, profile, ui: { ...ui, slot: row.k }, selection: { row } }
  }
  const plan = outfit(q)
  if (row.gun === 'secondary') plan.gear = asWeapon(plan.gear, row.gun)
  else selectCopy(q, plan, row.k, row.t, row.i)
  if (row.k === 'weapon') {
    for (const k of accessorySlots) {
      if (row.preview) plan.gear[k] = 0
      if (ui.preset) plan.gear[k] = ui.preset.gear[k]
    }
  }
  const gearUids = { ...q.gearUids }
  // asWeapon projects the selected long gun into the display slot only.
  gearUids[row.k] = row.preview ? null : row.target
  const profile = { ...q, gear: plan.gear, gearUids }
  syncRack(profile)
  return { q, rows, row, profile, ui: { ...ui, slot: row.k }, selection: { row } }
}

function categories({ ui }) {
  return groups
    .map((g, i) => {
      const symbol = g.family === 'melee' ? picture(meleeItems[0]) : i
        ? picture(parts[gearId(g.family === 'sidearm' ? 'sidearm' : 'weapon', g.tiers[0])])
        : '<i class="bc-all"></i>'
      return `<button data-bc="group" data-index="${i}" aria-pressed="${i === ui.group}">${symbol}<span>${g.label}</span></button>`
    })
    .join('')
}
function list({ rows, row, q }) {
  let section = ''
  return rows
    .map((r) => {
      const title = r.permanent ? '近战收藏' : r.preview ? '改装新枪' : '改装已有'
      const heading = title !== section ? `<h3>${title}</h3>` : ''
      section = title
      const tag = r.permanent ? (r.worn ? '已装备' : '已拥有') : r.preview
        ? ''
        : (r.worn ? (r.gun === 'secondary' ? '已装备副武器' : r.gun === 'weapon' ? '已装备主武器' : '已装备') : r.locked ? '已锁定' : '仓库 ' + place(q.layout.stash[r.i])) +
          '　' +
          short(r.target)
      return `${heading}<button data-bc="pick" data-tier="${r.t}" data-copy="${r.i ?? ''}" data-target="${r.target}" aria-pressed="${r === row}">
      <span>${r.name}</span>${picture(r)}<small>${tag}</small></button>`
    })
    .join('')
}
function details({ row, profile }) {
  if (row.permanent)
    return `<h2>${row.name}</h2><div class="bc-scroll" data-bc-scroll="stats">
      <div class="bc-facts"><p>类别<b>近战武器</b></p><p>来源<b>个人收藏</b></p>
      <p>状态<b>${row.worn ? '已装备' : '已拥有'}</b></p></div>
      <p>永久保留，撤离失败不会丢失。</p><p>局内切换到近战后，按 I 检视。</p></div>`
  const gear = profile.gear
  const slots = row.k === 'weapon' ? overviewSlots(row.t, gear) : []
  return `<h2>${row.name}</h2><div class="bc-scroll" data-bc-scroll="stats">
    ${row.k === 'weapon' ? attributeSummary(gear) : ''}
    ${
      slots.length
        ? `<h4>枪械配件　已装 ${slotsFor(row.t).filter((k) => gear[k]).length} 件，共 ${slotsFor(row.t).length} 槽</h4>
    <div class="bc-parts">${slots.map((k) => `<button data-bc="edit" data-part="${k}" title="${labels[k]} · ${gear[k] ? parts[gearId(k, gear[k])].name : '未安装'}" ${row.locked ? 'disabled' : ''} class="${gear[k] ? 'installed' : ''}">${imageFor(k, gear[k] || 1)}<span>${labels[k]}</span></button>`).join('')}</div>`
        : ''
    }
    <div class="bc-facts"><p>参考价值<b>${currency(row.value)}</b></p>
    <p>占用空间<b>${row.width} × ${row.height}</b></p><p>重量<b>${row.kg} kg</b></p></div>
    ${row.k === 'sidearm' ? '<p>手枪可检视和加入出战配装，当前没有开放改装槽位。</p>' : ''}
    </div>`
}
function presets({ q, row, ui, profile }) {
  const resume = ui.interrupted ? `<button data-bc="resume">继续改装 · ${clean(parts[gearId('weapon', ui.interrupted.weapon)].name)}</button>` : ''
  if (row.k !== 'weapon') return resume ? `<aside class="bc-plans">${resume}</aside>` : ''
  const entries = planEntries(q, row.t)
  const code = encodeKit({ gear: singleGear(profile.gear) })
  return `<aside class="bc-plans">
    <button data-bc="presets" aria-expanded="${!!ui.presets}">${clean(ui.preset?.name || '预设方案')}<i>⌄</i></button>
    ${
      ui.presets
        ? `<div class="bc-menu">
      <button data-bc="preset" data-index="-1">${row.preview ? '基础型号' : '当前组合'}</button>
      ${entries.map((entry, i) => (entry ? `<button data-bc="preset" data-index="${i}">${clean(entry.name)}</button>` : '')).join('')}
      ${!entries.some(Boolean) ? '<small>暂无预设，在改装页「方案」中保存</small>' : ''}</div>`
        : ''
    }
    <button data-bc="import">导入方案</button>
    ${resume}
    </aside>
    ${
      ui.importing
        ? `<dialog class="bc-import" aria-label="导入方案">
      <h2>导入方案</h2><p>填入本游戏的方案码，仅预览其中的主武器和配件。</p>
      <input name="benchCode" maxlength="64" aria-label="方案码" placeholder="输入方案码" value="${clean(ui.input ?? '')}">
      <p class="bc-message" role="status"></p>
      <button data-bc="copy" data-code="${code}">复制当前方案码</button>
      <footer><button data-bc="cancel">取消</button><button data-bc="apply">导入预览</button></footer>
    </dialog>`
        : ''
    }`
}
function markup(ctx, model) {
  const { row, q } = ctx
  const name = row.locked ? '已锁定' : row.k === 'weapon' ? '改装' : '加入配装'
  return `<main class="bc-page">
    <div class="bc-world"></div><div data-orbit class="bc-orbit" aria-label="拖动旋转，滚轮缩放"></div>
    <header><button data-lobby="back" title="返回　Esc"><i></i>改枪台</button>${queueBadge(model)}<span aria-label="账户余额">${currency(q.credits)}</span></header>
    <nav class="bc-groups bc-scroll" data-bc-scroll="groups" aria-label="武器分类">${categories(ctx)}</nav>
    <section class="bc-list bc-scroll" data-bc-scroll="rows" aria-label="武器列表">${list(ctx)}</section>
    <section class="bc-details">${details(ctx)}</section>
    ${presets(ctx)}
    <div class="ft-catalog-tools">${searchButton}
      <button data-action="arCompare" title="双款对照　C">双款对照</button>
      <button data-action="arFull" title="全屏检视　V">全屏检视</button>
    </div>
    <button class="bc-go" data-bc="edit" ${row.locked ? 'disabled' : ''}>${name}</button>
    <footer><span data-server-state>已连接</span><small>Q、E　切换分类　　Esc　返回</small></footer>
    <div class="ft-disconnected" hidden>与服务器的连接已中断</div>
  </main>`
}

export function createBenchCatalog(root, model, scene, { edit, equip, info, busy }) {
  let ctx
  const active = () => model.view === 'bench'
  const current = () => (active() && !model.catalog.importing && !busy() ? ctx : null)
  function paint(reveal = false) {
    const ui = model.catalog
    if (!active()) return
    for (const node of root.querySelectorAll('[data-bc-scroll]'))
      ui.scroll[node.dataset.bcScroll] = node.scrollTop
    const previous = ctx?.row.target
    ctx = benchSelection(model.data.profile, ui)
    if (previous && previous !== ctx.row.target) ui.scroll.stats = 0
    const { row, profile } = ctx
    root.dataset.fitting = row.k
    root.hidden = false
    if (scene.gallery) {
      root.innerHTML = inspectionView(scene.gallery, designOf(row.k, row.t).id) + catalogSearch()
      return
    }
    root.innerHTML = markup(ctx, model) + catalogSearch()
    scene.fittingStage = { profile, slot: row.k, catalog: true, viewport: root.querySelector('.bc-world') }
    for (const node of root.querySelectorAll('[data-bc-scroll]'))
      node.scrollTop = ui.scroll[node.dataset.bcScroll] ?? 0
    if (reveal || ui.reveal) {
      for (const node of root.querySelectorAll('.bc-page [aria-pressed=true]'))
        node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      delete ui.reveal
    }
    const dialog = root.querySelector('.bc-import')
    if (dialog) {
      dialog.showModal()
      dialog.addEventListener('cancel', (event) => {
        event.preventDefault()
        back()
      })
      const field = dialog.querySelector('input')
      field.oninput = () => (ui.input = field.value)
      field.focus()
    }
  }
  function back() {
    const ui = model.catalog
    if (ui.importing) {
      ui.importing = false
      ui.input = ''
    } else if (ui.presets) ui.presets = false
    else return false
    paint()
    return true
  }
  function choose(row, preset = null) {
    const ui = model.catalog
    ui.target = row.target
    ui.preset = preset
    ui.presets = false
    ui.importing = false
    ui.input = ''
    paint(true)
    const stats = root.querySelector('[data-bc-scroll=stats]')
    if (stats) stats.scrollTop = 0
  }
  function select(item) {
    if (!item) return
    const ui = model.catalog
    if (!ctx.rows.some((r) => r.id === item.id)) ui.group = 0
    const rows = benchRows(ctx.q, ui.group)
    const row = rows.find((r) => r.id === item.id && !r.locked)
    if (row && row.target !== ctx.row.target) choose(row)
    else paint(true)
  }
  function group(index) {
    const ui = model.catalog
    ui.group = index
    ui.presets = false
    paint(true)
  }
  async function action(button) {
    const ui = model.catalog
    const { row, q } = ctx
    const { bc, index, target, part, code } = button.dataset
    switch (bc) {
      case 'group':
        return group(Number(index))
      case 'pick':
        return choose(ctx.rows.find((r) => r.target === target))
      case 'edit':
        ui.presets = false
        if (row.locked) return info('请先在仓库解除锁定')
        if (row.k !== 'weapon') return equip(row)
        return edit(row.target, part, ui.preset?.gear)
      case 'presets':
        ui.presets = !ui.presets
        return paint()
      case 'preset':
        return choose(row, planEntries(q, row.t)[Number(index)])
      case 'resume': {
        const gear = ui.interrupted
        if (!gear) return
        const target = benchRows(q).find(r => r.k === 'weapon' && r.t === gear.weapon && !r.locked)
        if (!target) return info('暂时没有可用的对应型号')
        if (edit(target.target, null, gear)) {
          clearDesign(model.data.user.id)
          ui.interrupted = null
          ui.group = 0
          ui.target = target.target
          ui.preset = null
        }
        return
      }
      case 'import':
        ui.importing = true
        ui.presets = false
        return paint()
      case 'cancel':
        return back()
      case 'copy': {
        try {
          await navigator.clipboard.writeText(code)
        } catch {
          const input = root.querySelector('[name=benchCode]')
          if (input) {
            ui.input = input.value = code
            input.select()
          }
          return
        }
        const text = root.querySelector('.bc-message')
        if (text) text.textContent = '已复制当前方案码'
        return
      }
      case 'apply': {
        const parsed = decodeKit(ui.input)
        if (!parsed?.gear.weapon) {
          root.querySelector('.bc-message').textContent = '方案码无效或缺少主武器'
          return
        }
        const gear = singleGear(parsed.gear)
        if (row.t === gear.weapon) return choose(row, { name: '已导入方案', gear })
        ui.group = 0
        const base = benchRows(q).find((r) => r.preview && r.k === 'weapon' && r.t === gear.weapon)
        return choose(base, { name: '已导入方案', gear })
      }
    }
  }
  function key(event) {
    if (!active() || isAttributesOpen() || event.isComposing || busy()) return
    if (model.catalog.importing) {
      if (event.key === 'Enter' && event.target.name === 'benchCode')
        root.querySelector('[data-bc=apply]').click()
      return
    }
    if (scene.gallery || event.repeat || event.target.closest?.('.ar-find')) return
    const direction = { KeyQ: -1, KeyE: 1 }[event.code]
    if (direction) group((model.catalog.group + direction + groups.length) % groups.length)
  }
  function hide() {
    if (model.catalog) {
      for (const node of root.querySelectorAll('[data-bc-scroll]'))
        model.catalog.scroll[node.dataset.bcScroll] = node.scrollTop
    }
    root.removeAttribute('data-fitting')
    scene.fittingStage = null
    scene.gallery = null
    ctx = null
  }
  return { paint, current, select, action, key, back, hide }
}
