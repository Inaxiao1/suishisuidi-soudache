import {isAttributesOpen} from './attributes.js'
import { outfit, decodeKit, previewKit, selectedCopies } from '../kit.js'
import { primaryGroups, accessorySlots } from '../kitCatalog.js'
import { planEntries } from '../planLibrary.js'
import { overview, footer } from './overview.js'
import { coin } from './art.js'
import { dialogs, selector } from './panels.js'
import { supplies } from './supplies.js'
import { checkout } from './receipt.js'
import { choices, metrics, modifySupply, num, recall, saveRow, tryChoice } from './data.js'

function fresh() {
  return {
    active: 'current',
    packOpen: false,
    dirty: false,
    current: null,
    dialog: '',
    zone: 'rig',
    popup: null,
  }
}
export function createFitting(root, scene, host) {
  let ui = fresh(),
    ctx,
    drag,
    locked = false,
    active = false,
    revision,
    afterWorkshop
  const defaults = {}
  let returnFocus
  const keyboardTarget = () => {
    const node = document.activeElement
    if (!root.contains(node) || !node?.matches('button[data-fit]:focus-visible')) return
    return Object.entries(node.dataset)
  }
  function restoreTarget(entries) {
    if (!entries) return
    const btn = Array.from(root.querySelectorAll('button[data-fit]:not(:disabled)')).find((node) =>
      entries.every(([k, v]) => node.dataset[k] === v),
    )
    btn?.focus({ preventScroll: true })
  }
  const options = (q, draft, slot) =>
    choices(q, draft, slot).map((entry) =>
      entry.market && !entry.active && defaults[slot] ? { ...entry, life: defaults[slot] } : entry,
    )
  const input = (name) => root.querySelector('[name="' + name + '"]')
  const canEdit = () => !locked && !host.busy?.()
  const info = host.info
  const change = (draft, dirty = true) => {
    host.setDraft(draft)
    ui.dirty = dirty
  }
  function reset() {
    ui = fresh()
    revision = undefined
    returnFocus = undefined
    afterWorkshop = null
    drag = null
  }
  function hide() {
    active = false
    root.removeAttribute('data-fitting')
    returnFocus = undefined
    scene.fittingStage = null
    if (ui.beforeSupply) {
      change(ui.beforeSupply.draft, ui.beforeSupply.dirty)
      ui.packOpen = ui.beforeSupply.packOpen
      ui.beforeSupply = null
    }
    ui.dialog = ''
    ui.slot = null
    ui.profile = false
    drag = null
  }
  function state() {
    const q = host.profile()
    const draft = host.draft()
    let base = metrics(q, draft)
    if (!base) {
      reset()
      change(outfit(q), false)
      base = metrics(q, host.draft())
    }
    const result = { ...base, q, ui, draft: host.draft(), offline: !!host.offline, locked: !!host.locked?.() }
    if (ui.slot) {
      const list = options(q, result.draft, ui.slot)
      const row = list[ui.index] ?? list[0]
      const trial = tryChoice(q, result.draft, ui.slot, row)
      if (ui.slot === 'weapon' && ui.preset >= 0) {
        const saved = planEntries(q, row.t)[ui.preset]
        if (saved)
          for (const k of accessorySlots) {
            if (trial.pick && trial.gear[k] !== saved.gear[k]) delete trial.pick[k]
            trial.gear[k] = saved.gear[k]
          }
      }
      result.selection = { row, list, trial, preview: metrics(q, trial) }
    }
    return result
  }
  function paint({ focus = false } = {}) {
    active = true
    const token = host.revision?.()
    if (revision !== undefined && revision !== token) reset()
    revision = token
    if (afterWorkshop) {
      if (JSON.stringify(host.draft()) !== afterWorkshop) ui.dirty = true
      afterWorkshop = null
    }
    ctx = state()
    const offsets = new Map(
      [...root.querySelectorAll('[data-fscroll]')].map((node) => [node.dataset.fscroll, node.scrollTop]),
    )
    const previous = keyboardTarget()
    const spin = ui.profile ? 'profile' : ui.beforeSupply ? 'supplies' : ui.slot || 'body'
    const carrier = ctx.selection?.preview?.stage.next ?? ctx.stage.next
    root.dataset.fitting = spin
    root.hidden = false
    const chrome = ui.profile ? '' : ui.beforeSupply ? supplies(ctx) : ui.slot ? selector(ctx) : overview(ctx)
    const modal = dialogs(ctx)
    root.innerHTML = `<main class="ft-page">
     <div class="ft-orbit" data-orbit aria-label="拖动旋转，滚轮缩放，双击复位"></div>
     <div class="ft-world"></div>
     <div class="ft-layout" ${modal ? 'inert' : ''}>
       <div class="ft-label" aria-hidden="true">${ui.beforeSupply ? (ui.type === 'ammo' ? '弹药配置' : ui.type === 'med' ? '药品配置' : '物资配置') : '预配装'}</div>
       <div class="ft-bank" aria-label="账户余额">${coin}<strong>${num(ctx.q.credits)}</strong></div>
       ${chrome}${footer(ctx)}
     </div>
     ${modal}
     <div class="ft-disconnected" hidden>与服务器的连接已中断</div>
    </main>`
    scene.fittingStage = { profile: carrier, slot: spin, viewport: root.querySelector('.ft-world') }
    for (const node of root.querySelectorAll('[data-fscroll]'))
      node.scrollTop = offsets.get(node.dataset.fscroll) ?? 0
    if (ui.focusPack || ui.focusSafe) {
      const box = root.querySelector('.ft-compartments')
      if (box)
        box.scrollTop = ui.focusSafe
          ? box.scrollHeight
          : root.querySelector('.ft-zone-pack').offsetTop - box.offsetTop
      ui.focusPack = ui.focusSafe = false
    }
    if (focus && ui.slot)
      root.querySelector('.ft-products [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
    if (ui.dialog === 'save' && focus) input('bookName')?.select()
    else if (ui.dialog === 'codes' && focus) input('kitCode')?.select()
    else if (modal && focus)
      root.querySelector('[role=dialog] button:not(:disabled)')?.focus({ preventScroll: true })
    else restoreTarget(previous)
  }
  function close() {
    ui.dialog = ''
    ui.popup = null
    paint()
    restoreTarget(returnFocus)
    returnFocus = undefined
  }
  function cancelSupplies() {
    const original = ui.beforeSupply
    if (original) {
      change(original.draft, original.dirty)
      ui.packOpen = original.packOpen
    }
    ui.beforeSupply = null
    close()
  }
  function back() {
    if (ui.dialog) return close()
    if (ui.beforeSupply && !ui.profile) return cancelSupplies()
    if (ui.slot || ui.profile) {
      ui.slot = null
      ui.profile = false
      paint()
      return
    }
    host.navigate('home')
  }
  function open(type, extra = {}) {
    if (!ui.dialog) returnFocus = keyboardTarget()
    Object.assign(ui, extra, { dialog: type })
    paint({ focus: true })
  }
  function adjust(spec) {
    let result = modifySupply(ctx.q, ctx.draft, spec)
    if (result.error && spec.add && ui.autoZone && spec.x == null) {
      for (const to of ['rig', 'pocket', 'pack']) {
        if (to === spec.to) continue
        const test = modifySupply(ctx.q, ctx.draft, { ...spec, to })
        if (!test.error) {
          result = test
          spec.to = to
          break
        }
      }
    }
    if (result.error) {
      info(result.error)
      return false
    }
    change(result.plan)
    if (spec.to === 'pack') ui.packOpen = ui.focusPack = true
    if (spec.to === 'safe') ui.focusSafe = true
    if (spec.to !== 'stash') ui.zone = spec.to
    ui.at = null
    paint()
    return true
  }
  function load(key) {
    if (key === 'current') {
      change(outfit(ctx.q), false)
    } else {
      const last = decodeKit(ctx.q.lastKit)
      const record =
        key === 'last'
          ? last && { ...last, supplies: ctx.q.lastSupplies, appearance: ctx.q.lastAppearance }
          : planEntries(ctx.q)[Number(key)]
      if (!record) {
        if (key === 'last') return info('还没有上次出战记录')
        return saveDialog(Number(key))
      }
      const candidate = recall(ctx.q, ctx.draft, record)
      if (!candidate || !previewKit(ctx.q, candidate)?.refs)
        return info('原有容器或锁定状态已变化，当前配装已保留')
      change(candidate, false)
    }
    ui.active = key
    ui.packOpen = false
    ui.dialog = ''
    paint()
    const box = root.querySelector('.ft-compartments')
    if (box) box.scrollTop = 0
  }
  function saveDialog(index) {
    const rows = planEntries(ctx.q)
    const selected =
      index ??
      (Number.isInteger(Number(ui.active))
        ? Number(ui.active)
        : Math.max(
            0,
            rows.findIndex((it) => !it),
          ))
    open('save', { bookIndex: selected, name: rows[selected]?.name ?? '', replace: false })
  }
  function conditionDialog(slot) {
    const trial = ctx.selection?.trial ?? ctx.draft
    const life = trial.orderLife?.[slot] ?? 100
    open('condition', { lifeSlot: slot, life, preferred: defaults[slot] ?? life })
  }
  function inspect(slot, tier) {
    const list = choices(ctx.q, ctx.draft, slot)
    ui.slot = slot
    ui.group = -1
    ui.presets = false
    ui.preset = -1
    const exact = (row) => row.t === tier
    const activeRow = list.findIndex(row => row.active && (!tier || exact(row)))
    const target = activeRow >= 0 ? activeRow : list.findIndex(exact)
    if (tier && target < 0) {
      ui.slot = null
      return info('这件物资暂不可预览')
    }
    ui.index = Math.max(0, target)
    ui.dialog = ''
    paint({ focus: true })
  }
  function equip(draft) {
    const result = previewKit(ctx.q, draft)
    if (!result?.refs) return info(result?.report.reason || '物资超出容量，请先整理容器')
    change(draft)
    ui.slot = null
    ui.dialog = ''
    paint()
  }
  function edit(draft, slot) {
    if (!draft.gear.weapon) return info('请先选择主武器')
    afterWorkshop = JSON.stringify(ctx.draft)
    host.edit(draft, slot)
  }
  async function save() {
    const index = ui.bookIndex
    if (!/^[\p{L}\p{N} _·-]{0,14}$/u.test(ui.name.trim()))
      return info('请使用 14 字以内的中英文、数字或短横线')
    if (!ui.replace && planEntries(ctx.q)[index]) {
      ui.replace = true
      paint()
      root.querySelector('[data-fit=write]')?.focus({ preventScroll: true })
      return
    }
    const row = saveRow(ctx.q, ctx.draft, index, ui.name)
    if (!row) return info('请先整理携行物资后再保存')
    const success = await host.save(row)
    if (!success) return
    revision = host.revision?.()
    ui.active = String(index)
    ui.dirty = false
    close()
    info('方案已保存')
  }
  async function submit() {
    const { draft, report: ticket } = checkout(ctx)
    if (ctx.locked || host.locked?.()) return info('请先取消准备')
    if (!ticket?.ready) return info(ticket?.reason || '与当前配装相同')
    const { q } = ctx
    const success = await host.apply(
      {
        code: ticket.code,
        copies: selectedCopies(q, draft),
        moves: draft.moves,
        orderLife: draft.orderLife,
        cost: ticket.cost,
        appearance: draft.appearance,
      },
      ticket,
      draft,
    )
    if (!success) return
    reset()
    if (active && host.profile()) paint()
    info('配装已更新')
  }
  async function act(btn) {
    const { fit, slot, zone, plan, src, type } = btn.dataset
    const idx = Number(btn.dataset.idx)
    switch (fit) {
      case 'back':
      case 'close':
        return back()
      case 'warehouse':
        return host.navigate('stash')
      case 'party':
        return host.navigate(host.offline ? 'supplies' : 'party')
      case 'profile':
        ui.profile = !ui.profile
        ui.slot = null
        return paint()
      case 'recall':
        return load(plan)
      case 'save':
        return saveDialog()
      case 'saveAs':
        return saveDialog(
          Math.max(
            0,
            planEntries(ctx.q).findIndex((entry) => !entry),
          ),
        )
      case 'saveTo':
        return saveDialog(idx)
      case 'write':
        return save()
      case 'codes':
      case 'ledger':
        return open(fit)
      case 'review':
        return open(fit, { omitted: new Set() })
      case 'togglePurchase': {
        const key = btn.dataset.key
        if (ui.omitted.has(key)) ui.omitted.delete(key)
        else ui.omitted.add(key)
        return paint()
      }
      case 'checkAll': {
        if (ui.omitted.size) ui.omitted.clear()
        else for (const line of checkout(ctx).lines) if (line.key && !line.blocked) ui.omitted.add(line.key)
        return paint()
      }
      case 'copy': {
        const field = input('kitCode')
        try {
          await navigator.clipboard.writeText(field.value)
          info('方案码已复制')
        } catch {
          field.select()
          info('已选中方案码，可以手动复制')
        }
        return
      }
      case 'import': {
        const parsed = decodeKit(input('kitCode').value)
        if (!parsed) return info('方案码无效，请核对后再试')
        const draft = recall(ctx.q, ctx.draft, parsed)
        if (!draft || !previewKit(ctx.q, draft)?.refs) return info('请先腾出容器空间')
        change(draft)
        return close()
      }
      case 'confirm':
        return submit()
      case 'togglePack':
        ui.packOpen = !ui.packOpen
        ui.focusPack = ui.packOpen
        return paint()
      case 'capacity':
        return open('capacity', { capacityZone: zone })
      case 'inspect':
        return inspect(slot)
      case 'pick':
        ui.index = idx
        ui.preset = -1
        ui.presets = false
        return paint()
      case 'category': {
        ui.group = idx
        ui.index =
          idx < 0 ? 0 : ctx.selection.list.findIndex((row) => primaryGroups[idx].tiers.includes(row.t))
        ui.preset = -1
        return paint({ focus: true })
      }
      case 'presets':
        ui.presets = !ui.presets
        return paint()
      case 'preset':
        ui.presets = false
        ui.preset = idx
        return paint()
      case 'edit':
        return edit(ctx.selection?.trial ?? ctx.draft, slot)
      case 'equip':
        return equip(ctx.selection.trial)
      case 'remove':
        return equip(tryChoice(ctx.q, ctx.draft, ui.slot, null))
      case 'condition':
        return conditionDialog(slot)
      case 'grade':
        ui.life = idx
        return paint()
      case 'gradeDefault':
        ui.preferred = ui.life = idx
        return paint()
      case 'setLife': {
        const draft = structuredClone(ctx.selection?.trial ?? ctx.draft)
        draft.orderLife = { ...draft.orderLife, [ui.lifeSlot]: ui.life }
        defaults[ui.lifeSlot] = ui.preferred
        return equip(draft)
      }
      case 'supply': {
        const at = btn.dataset.x === undefined ? null : { x: Number(btn.dataset.x), y: Number(btn.dataset.y) }
        ui.beforeSupply = { draft: ctx.draft, dirty: ui.dirty, packOpen: ui.packOpen }
        ui.type = type || 'all'
        ui.zone = zone || (type === 'ammo' ? 'pocket' : 'rig')
        ui.autoZone = !zone
        ui.at = at
        if (zone === 'safe') ui.focusSafe = true
        if (zone === 'pack') ui.packOpen = ui.focusPack = true
        return paint()
      }
      case 'putIn': {
        ui.zone = zone
        ui.autoZone = false
        if (zone === 'pack' && !ui.packOpen) ui.packOpen = ui.focusPack = true
        ui.at = btn.dataset.x === undefined ? null : { x: Number(btn.dataset.x), y: Number(btn.dataset.y) }
        return paint()
      }
      case 'add':
        return adjust({ add: btn.dataset.id, to: ui.zone, ...ui.at })
      case 'returnItem':
        return adjust({ key: src, i: idx, to: 'stash' })
      case 'acceptSupply':
        ui.beforeSupply = null
        return close()
    }
  }
  root.addEventListener('click', (e) => {
    if (!active || !canEdit()) return
    const btn = e.target.closest('button[data-fit]')
    if (!btn || btn.disabled) return
    e.preventDefault()
    host.sound?.()
    locked = true
    act(btn)
      .catch((err) => info(err.message))
      .finally(() => {
        locked = false
      })
  })
  root.addEventListener('input', (e) => {
    if (active && e.target.name === 'bookName') {
      ui.name = e.target.value
      ui.replace = false
    }
  })
  root.addEventListener('dragstart', (e) => {
    if (!active) return
    const el = e.target.closest('[draggable=true]')
    if (!el || !canEdit()) return e.preventDefault()
    drag = { key: el.dataset.src, i: Number(el.dataset.idx), add: el.dataset.id, revision }
    e.dataTransfer.setData('text/plain', el.dataset.supply)
    e.dataTransfer.effectAllowed = 'move'
  })
  function clearDrag() {
    drag = null
    root.querySelectorAll('.ft-grid .drop,.ft-grid.drop').forEach((el) => el.classList.remove('drop'))
  }
  root.addEventListener('dragover', (e) => {
    if (!active || !drag) return
    const target = e.target.closest('[data-grid]')
    if (target) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      root.querySelectorAll('.ft-grid .drop,.ft-grid.drop').forEach((el) => el.classList.remove('drop'))
      target.classList.add('drop')
      e.target.closest('button')?.classList.add('drop')
    }
  })
  root.addEventListener('dragend', clearDrag)
  root.addEventListener('drop', (e) => {
    if (!active || !drag) return
    const target = e.target.closest('[data-grid]')
    const source = drag
    clearDrag()
    if (!target || source.revision !== revision || !canEdit()) return
    e.preventDefault()
    const to = target.dataset.grid,
      rect = target.getBoundingClientRect(),
      d = ctx.zones[to]
    const x = Math.floor(((e.clientX - rect.left) * d.cols) / rect.width)
    const y = Math.floor(((e.clientY - rect.top) * d.rows) / rect.height)
    adjust({ ...source, to, x, y, rotate: e.shiftKey })
  })
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active || isAttributesOpen() || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      const dialog = root.querySelector('[role=dialog]')
      if (e.key === 'Tab' && dialog) {
        const rows = [...dialog.querySelectorAll('input,button:not(:disabled)')]
        if (rows.length && document.activeElement === rows[e.shiftKey ? 0 : rows.length - 1]) {
          e.preventDefault()
          rows[e.shiftKey ? rows.length - 1 : 0].focus()
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (canEdit() && !e.repeat) back()
      } else if (e.key === 'Enter' && e.target.matches('input')) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.repeat)
          root.querySelector(ui.dialog === 'save' ? '[data-fit=write]' : '[data-fit=import]')?.click()
      } else if (
        !e.target.matches('input') &&
        ui.slot === 'weapon' &&
        !ui.dialog &&
        ['KeyQ', 'KeyE'].includes(e.code)
      ) {
        const n = primaryGroups.length
        const next = ((ui.group + (e.code === 'KeyQ' ? n : 1) + 1) % (n + 1)) - 1
        root.querySelector(`[data-fit=category][data-idx="${next}"]`)?.click()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  function previewSlot(index) {
    if (active && planEntries(ctx.q)[index]) load(String(index))
  }
  return {
    paint,
    hide,
    reset,
    previewSlot,
    previewItem(slot,tier) {
      if (active && ['weapon','sidearm'].includes(slot) && Number.isInteger(tier)) inspect(slot,tier)
    },
    active: () => active,
    // The lobby has verified that no carried or stored object changed.
    // Reuse the current selection, including any unfinished supply edits.
    walletChanged(nextRevision) {
      revision = nextRevision
      drag = null
    },
    invalidateQuote() {
      if (active && ui.dialog === 'review') close()
    },
    markDirty: () => {
      ui.dirty = true
    },
  }
}
