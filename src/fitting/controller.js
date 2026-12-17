import { briefing, briefingFooter } from './briefing.js'
import { catalogSearch, inspectionView } from '../armoryUI.js'
import { bindCatalog, catalogSlot, inGroup, sidearmGroup, meleeGroup } from './catalog.js'
import { wornStamp } from '../packingRoom.js'
import { isAttributesOpen } from './attributes.js'
import { outfit, decodeKit, previewKit, selectedCopies } from '../kit.js'
import { accessorySlots, designOf, isGun, asWeapon, socket, baseSlot } from '../kitCatalog.js'
import { planEntries } from '../planLibrary.js'
import { overview, planFooter } from './overview.js'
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
  let returnFocus,
    confirmed,
    bar = ''
  const pending = () =>
    !!host.draft() && !!host.profile() && !!previewKit(host.profile(), host.draft())?.report.changed
  function accepted() {
    if (!confirmed || !host.profile() || !host.draft() || confirmed !== wornStamp(host.profile()))
      return false
    const report = previewKit(host.profile(), host.draft())?.report
    return !!report && !report.reason && !report.changed
  }
  function approve() {
    confirmed = wornStamp(host.profile())
    return host.approved()
  }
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
  function reset(resumeWorkshop = false) {
    scene.gallery = null
    ui = fresh()
    revision = undefined
    returnFocus = undefined
    if (!resumeWorkshop) afterWorkshop = null
    drag = null
  }
  function hide(suspend = false) {
    if (suspend) {
      const row = ctx.selection?.row
      afterWorkshop = { ui: { ...ui }, row, uid: ctx.q.layout.stash[row?.i]?.uid }
    }
    active = false
    scene.gallery = null
    ui.fromLobby = false
    if (!afterWorkshop) ui.plans = false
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
    const result = {
      ...base,
      q,
      ui,
      draft: host.draft(),
      preparing: host.preparing?.(),
      locked: !!host.locked?.(),
    }
    if (ui.slot) {
      const list = options(q, result.draft, ui.slot)
      const row = list[ui.index] ?? list[0]
      const trial = tryChoice(q, result.draft, ui.slot, row)
      if (isGun(ui.slot) && ui.preset >= 0) {
        const saved = planEntries(q, row.t)[ui.preset]
        if (saved)
          for (const k of accessorySlots) {
            const key = socket(ui.slot,k)
            if (trial.pick && trial.gear[key] !== saved.gear[k]) delete trial.pick[key]
            trial.gear[key] = saved.gear[k]
          }
      }
      result.selection = { row, list, trial, preview: metrics(q, trial) }
    }
    return result
  }
  function revealTabs() {
    if (!active || !catalogSlot(ui.slot)) return
    for (const tab of root.querySelectorAll(
      '.sw-nav [aria-current=page], .ft-categories [aria-pressed=true]',
    ))
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  window.addEventListener('resize', revealTabs)
  function paint({ focus = false, header } = {}) {
    if (header !== undefined) bar = header
    active = true
    const token = host.revision?.()
    if (revision !== undefined && revision !== token) reset()
    revision = token
    if (afterWorkshop) {
      const { ui: saved, row, uid } = afterWorkshop
      afterWorkshop = null
      ui = saved
      if (row && ui.slot) {
        // A successful edit may have consumed a lower warehouse index.
        // Restore the originating copy by identity, never by its old index.
        const q = host.profile()
        const list = options(q, host.draft(), ui.slot)
        const same = list.findIndex(
          (r) =>
            r.t === row.t &&
            (uid ? q.layout.stash[r.i]?.uid === uid : r.worn === row.worn && r.market === row.market),
        )
        ui.index =
          same < 0
            ? Math.max(
                0,
                list.findIndex((r) => r.t === row.t),
              )
            : same
      }
    }
    ctx = state()
    const offsets = new Map(
      [...root.querySelectorAll('[data-fscroll]')].map((node) => [node.dataset.fscroll, node.scrollTop]),
    )
    const previous = keyboardTarget()
    const spin = ui.profile
      ? 'profile'
      : ui.beforeSupply
        ? 'supplies'
        : ui.slot || (ui.plans ? 'body' : 'briefing')
    ctx.briefing = spin === 'briefing'
    const catalog = catalogSlot(spin)
    if (!catalog) scene.gallery = null
    const carrier = ctx.selection?.preview?.stage.next ?? ctx.stage.next
    root.dataset.fitting = baseSlot(spin)
    root.hidden = false
    const search = catalog ? catalogSearch() : ''
    if (scene.gallery) {
      root.innerHTML = inspectionView(scene.gallery, designOf(ui.slot, ctx.selection.row.t).id) + search
      return
    }
    const chrome = ui.profile
      ? ''
      : ui.beforeSupply
        ? supplies(ctx)
        : ui.slot
          ? selector(ctx)
          : ctx.briefing
            ? briefing(ctx)
            : overview(ctx)
    const modal = dialogs(ctx)
    const top = catalog ? host.catalogHeader() : ctx.briefing ? bar : ''
    root.innerHTML = `${top ? '<div class="bf-bar"' + (modal ? ' inert' : '') + '>' + top + '</div>' : ''}<main class="ft-page">
     <div class="ft-orbit" data-orbit aria-label="拖动旋转，滚轮缩放，双击复位"></div>
     <div class="ft-world"></div>
     <div class="ft-layout" ${modal ? 'inert' : ''}>
       <div class="ft-label" aria-hidden="true">${ui.beforeSupply ? (ui.type === 'ammo' ? '弹药配置' : ui.type === 'med' ? '药品配置' : '物资配置') : '预配装'}</div>
       <div class="ft-bank" aria-label="账户余额">${coin}<strong>${num(ctx.q.credits)}</strong></div>
       ${chrome}${spin === 'body' ? planFooter() : briefingFooter(ctx)}
     </div>
     ${modal}
     <div class="ft-disconnected" hidden>与服务器的连接已中断</div>
    </main>${search}`
    if (catalog) revealTabs()
    scene.fittingStage = { profile: spin === 'secondary' ? { ...carrier, gear: asWeapon(carrier.gear, spin) } : carrier, slot: baseSlot(spin), viewport: root.querySelector('.ft-world') }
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
    if (ui.fromLobby) return host.navigate('back')
    if (ui.beforeSupply && !ui.profile) return cancelSupplies()
    if (ui.slot || ui.profile) {
      ui.slot = null
      ui.profile = false
      paint()
      return
    }
    if (ui.plans) {
      ui.plans = false
      return paint()
    }
    host.navigate('back')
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
    ui.plans = true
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
  function inspect(slot, tier, group = slot === 'melee' ? meleeGroup : slot === 'sidearm' ? sidearmGroup : -1) {
    if (isGun(slot)) ui.gun = slot
    const list = choices(ctx.q, ctx.draft, slot)
    ui.slot = slot
    ui.group = group
    ui.presets = false
    ui.preset = -1
    const exact = (row) => (!tier || row.t === tier) && inGroup(group, row.t)
    const activeRow = list.findIndex((row) => row.active && exact(row))
    const target = activeRow >= 0 ? activeRow : list.findIndex(exact)
    if (tier && target < 0) {
      ui.slot = null
      return info('这件物资暂不可预览')
    }
    ui.index = Math.max(0, target)
    ui.dialog = ''
    paint({ focus: true })
  }
  const catalogKey = bindCatalog(root, scene, {
    current: () =>
      host.bench?.current() ?? (active && canEdit() && !ui.dialog && catalogSlot(ui.slot) ? ctx : null),
    select(item) {
      if (host.bench?.current()) return host.bench.select(item)
      if (!item) return
      if (item.k === 'weapon' && ui.gun === 'secondary') item = { ...item, k: 'secondary' }
      const group = item.k === ui.slot && inGroup(ui.group, item.t) ? ui.group : undefined
      if (item.k === ui.slot && item.t === ctx.selection.row.t) return paint({ focus: true })
      inspect(item.k, item.t, group)
    },
    repaint: () => (host.bench?.current() ? host.bench.paint(true) : paint({ focus: true })),
  })
  function equip(draft) {
    const result = previewKit(ctx.q, draft)
    if (!result?.refs) return info(result?.report.reason || '物资超出容量，请先整理容器')
    change(draft)
    ui.fromLobby = false
    ui.slot = null
    ui.dialog = ''
    paint()
  }
  function edit(draft, slot, gun = ui.slot) {
    if (!draft.gear[gun]) return info('请先选择武器')
    const row = ctx.selection?.row
    const target =
      ui.fromLobby && row && ui.preset < 0
        ? row.worn
          ? 'current'
          : row.market
            ? row.id
            : ctx.q.layout.stash[row.i]?.uid
        : 'draft'
    host.edit(draft, slot, target, gun)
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
    const approving = ui.approving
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
    if (approving && active && host.profile()) return approve()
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
        return host.navigate('party')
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
      case 'discard':
        if (ctx.locked) return
        reset()
        change(outfit(ctx.q), false)
        return paint()
      case 'plans':
        ui.plans = true
        return paint()
      case 'acceptKit':
        if (ctx.locked) return
        if (!ctx.report.changed && !ctx.report.reason) return approve()
        return open('review', { approving: true, omitted: new Set() })
      case 'review':
        return open(fit, { approving: false, omitted: new Set() })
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
        const nextSlot = idx === meleeGroup ? 'melee' : idx === sidearmGroup ? 'sidearm' : (ui.gun ?? 'weapon')
        if (ui.slot === nextSlot && inGroup(idx, ctx.selection.row.t)) {
          ui.group = idx
          return paint({ focus: true })
        }
        return inspect(nextSlot, undefined, idx)
      }
      case 'presets':
        ui.presets = !ui.presets
        return paint()
      case 'preset':
        ui.presets = false
        ui.preset = idx
        return paint()
      case 'edit':
        return edit(ctx.selection?.trial ?? ctx.draft, slot, btn.dataset.gun)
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
      if (isAttributesOpen() || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target.closest?.('.ar-find') || catalogKey(e) || !active) return
      const dialog = root.querySelector('[role=dialog]')
      if (
        !dialog &&
        ctx.briefing &&
        !e.shiftKey &&
        (e.code === 'KeyL' || (e.key === 'Tab' && !root.contains(document.activeElement)))
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (canEdit() && !e.repeat)
          root.querySelector(e.code === 'KeyL' ? '[data-fit=plans]' : '[data-fit=warehouse]')?.click()
        return
      }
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
        catalogSlot(ui.slot) &&
        !scene.gallery &&
        !ui.dialog &&
        ['KeyQ', 'KeyE'].includes(e.code)
      ) {
        const n = meleeGroup + 1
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
    accepted,
    pending,
    forget() {
      confirmed = null
    },
    previewOperator(origin = '') {
      ui.slot = null
      ui.fromLobby = origin
      ui.profile = true
      paint()
    },
    previewWear(slot, origin = '') {
      ui.fromLobby = origin
      if (active) inspect(slot)
    },
    previewSlot,
    active: () => active,
    applyWorkshop() {
      afterWorkshop = null
      ui.dirty = true
    },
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
      if (afterWorkshop) afterWorkshop.ui.dirty = true
    },
  }
}
