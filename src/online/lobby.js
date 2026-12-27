import { record } from './behavior.js'
import { compactGraphics } from '../device.js'
import { changeScreen, clearDestination } from './navigation.js'
import { createCommunity } from './community.js'
import { checkpoint } from './toy.js'
import { chosenEntry, canChoose } from './entryPicker.js'
import { bindAttachmentIndex, indexOpen } from '../fitting/attachmentIndex.js'
import { createBenchCatalog } from './benchCatalog.js'
import { templateData, loadTemplate, previewTemplate } from './templateView.js'
import { createFitting } from '../fitting/controller.js'
import { bindAttributes, isAttributesOpen } from '../fitting/attributes.js'
import { planEntries } from '../planLibrary.js'
import { makeLeader } from './leader.js'
import { engine, loadAssets } from '../render.js'
import { createStage } from '../stage.js'
import { createGallery } from '../galleryStage.js'
import { loadProfile } from '../application/profile.js'
import { socket, labels, accessorySlots, compatible } from '../kitCatalog.js'
import { lootCatalog } from '../content/loot.js'
import { tryChoice } from '../fitting/data.js'
import { outfit, selectCopy } from '../kit.js'
import { rebaseDraft } from '../fitting/data.js'
import { readEditor, editorGear, editorLook, resumeWorkshop, workshopTarget } from './editor.js'
import { workshopTrial } from './workshopTrial.js'
import { workshopControls } from './workshopControls.js'
import { serviceIntent } from './services.js'
import { bindSettings } from './controlSettings.js'
import { preferences, saveCamera } from './preferences.js'
import { ids as facilities, suggestions } from '../outpost.js'
import { bulkQuote } from './lobbyStock.js'
import { bindPacking } from './packing.js'
import { nav, markup, self, locked } from './lobbyViews.js'
import { queueClock, announceMatch } from './queue.js'
import { rememberDesign, interruptedDesign } from './interruptedDesign.js'
import { lobbyStage } from './lobbyStage.js'
import { bindPreload } from './preload.js'
import { request } from './api.js'
import { purchaseIds } from '../application/procurement.js'
import {
  acceptMarket,
  chooseCatalogueItem,
  marketAction,
  marketInput,
  queryMarket,
  settlementNotice,
  startMarket,
  tradeMessage,
  walletOnly,
} from './market.js'

function invitation() {
  const code = new URLSearchParams(location.hash.slice(1)).get('join')?.trim().toUpperCase()
  return /^[A-Z0-9]{6}$/.test(code) ? code : ''
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    // Plain HTTP on a private network may not offer the Clipboard API.
    const area = document.createElement('textarea')
    area.style.cssText = 'position:fixed;left:-100%;top:0;user-select:text'
    area.value = value
    document.body.append(area)
    try {
      area.select()
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
}

export async function startLobby({ canvas, info, sound, initial }) {
  const root = document.getElementById('ops')
  const loading = document.getElementById('loading')
  root.className = 'sw-lobby'
  let render
  const dismissSettings = bindSettings(root, { info, sound, changed: (prefs) => render?.setQuality(prefs.quality) })
  bindAttributes(root)
  bindAttachmentIndex(root)
  // A deep link can request a preview. It never confirms a purchase or
  // bypasses account selection, and the live room always takes priority.
  let requestedStash = location.hash === '#stash'
  let requestedKit = location.hash.match(/^#kit(?:=([1-5]))?$/)
  const model = {
    data: { user: null, room: null, profile: null },
    view: 'home',
    key: '',
    login: !!requestedKit || requestedStash,
    draft: null,
    trail: [],
    facility: null,
    get previous() {
      return this.trail.at(-1) ?? 'home'
    },
    index: 0,
    confirm: '',
    joinCode: invitation(),
    playMode: location.hash === '#duel' ? 'duel' : 'raid',
    options: { capacity: 4, spread: true, patrols: true, entry: null, arenaZone: 'random' },
    unsecured: !window.isSecureContext,
    get queued() {
      return this.data.room?.phase === 'queued'
    },
    get locked() {
      return locked(this.data)
    },
  }
  bindPacking(root, model, { update, info })
  const fallbackProfile = loadProfile().profile
  const display = { raid: { profile: fallbackProfile }, page: 'stash', squad: null }
  let stage,
    timer,
    polling,
    busy = false,
    refreshRequired = false,
    redirect = false,
    offline = false,
    signature = ''
  // Only the page which readied this seat should take over the live game.
  // Other sessions of the same account can explicitly choose to reconnect.
  let armedRoom = ''
  const input = (key) => root.querySelector('[name="' + key + '"]')
  const bench = createBenchCatalog(root, model, display, {
    busy: () => busy || redirect,
    info,
    edit: (target, slot, preset) => {
      if (!openEditor(target, model.draft, preset)) return false
      if (slot) workshop.openSlot(slot)
      return true
    },
    equip: (row) => {
      if (model.locked) return info('请先取消准备')
      model.draft = tryChoice(model.data.profile, model.draft, row.k, row)
      fitting.applyWorkshop()
      view('kit')
    },
  })
  const fitting = createFitting(root, display, {
    bench,
    profile: () => model.data.profile,
    draft: () => model.draft,
    setDraft: (plan) => {
      model.draft = plan
    },
    locked: () => model.locked,
    busy: () => busy || redirect,
    info,
    revision: () => model.data.revision,
    preparing: () => model.data.room?.phase === 'lobby',
    approved: () => {
      record('confirmed', '', {mode:'raid'})
      view('home')
      if (model.data.room?.phase === 'lobby' && !self(model.data)?.ready)
        return update('ready', { ready: true, revision: model.data.revision })
    },
    navigate: (key) => (key === 'back' ? back() : view(key === 'party' ? 'home' : key)),
    catalogHeader: () => nav(model),
    apply: (body, ticket) =>
      update('kit', { ...body, orders: purchaseIds(ticket), revision: model.data.revision }),
    save: (body) => update('template', { ...body, revision: model.data.revision }),
    edit: (plan, slot, target, gun) => {
      if (openEditor(target, plan, undefined, gun) && slot) workshop.openSlot(slot)
    },
  })
  let range
  const workshop = workshopControls(model, { view, paint, info, update, trial: () => range?.open() })
  const syncQueue = queueClock()
  function status() {
    root.classList.toggle('sw-disconnected', offline)
    const message = root.querySelector('[data-server-state]')
    if (message) message.textContent = offline ? '正在重连' : model.data.user?.preview ? '预览联机' : model.data.user?.campaign ? 'B站云档' : model.data.user?.guest ? '离线模式' : '已连接'
    const warning = root.querySelector('.sw-offline,.ft-disconnected')
    if (warning) warning.hidden = !offline
    syncQueue(model.data.room, offline)
  }
  const crew = createCommunity({ model, update, inbox: () => act({ dataset: { lobby: 'inbox' } }) })
  function paint() {
    const { profile, user, room } = model.data
    if (!profile) model.view = 'home'
    if (model.view === 'home') {
      model.trail.length = 0
      model.catalog = null
    }
    if (model.view !== 'kit' && fitting.active())
      fitting.hide(model.view === 'workshop' || model.view === 'bench')
    if (model.view !== 'bench' && root.dataset.sw === 'bench') bench.hide()
    if ((model.view === 'home' || model.view === 'stash') && profile) {
      model.accepted = fitting.accepted()
      model.pending = !model.accepted && fitting.pending()
    }
    const editing = model.view === 'workshop'
    if (!editing) model.report = null
    const page = editing ? 'bench' : 'stash'
    if (!editing) range?.close()
    const switchingSlot = editing && display.page === 'bench' && display.bench?.detail !== model.editor.slot
    if (editing) {
      model.report = readEditor(model)
      display.bench = {
        slot: 'weapon',
        role: false,
        gear: editorGear(model, model.report),
        detail: model.editor.slot,
        look: model.editor.panel === 'paint' ? model.editor.look : editorLook(model),
      }
    }
    if (display.page !== page) {
      display.page = page
      stage?.pageChanged()
    }
    {
      // A pending match withholds the profile until this player's settlement.
      const member = self(model.data)
      display.raid.profile =
        profile || (member?.gear ? { ...fallbackProfile, gear: member.gear, characterId: member.characterId, wornSkins: member.wornSkins, slotSkins: member.slotSkins } : fallbackProfile)
    }
    if(model.view!=='settings'||!user||model.key)dismissSettings()
    root.dataset.sw = model.key || !user ? 'auth' : model.view
    const squad = root.dataset.sw === 'home' && room?.mode === 'squad' && room.capacity > 1
    display.squad = squad ? room.members.filter((m) => m.id !== user.id) : null
    root.toggleAttribute('data-squad', squad)
    if (root.dataset.sw === 'bench') {
      bench.paint()
      status()
      return
    }
    if (root.dataset.sw === 'kit') {
      fitting.paint({ header: nav(model) })
      status()
      return
    }
    const offsets = new Map(
      [...root.querySelectorAll('[data-scroll]')].map((e) => [e.dataset.scroll, e.scrollTop]),
    )
    const bands = new Map(
      [...root.querySelectorAll('[data-band]')].map((el) => [el.dataset.band, el.scrollLeft]),
    )
    const focused =
      root.contains(document.activeElement) &&
      ['mxQuery', 'mxPrice', 'code'].includes(document.activeElement.name)
        ? document.activeElement
        : null
    root.innerHTML = markup(model)
    root.querySelector('.sw-nav [aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (focused && !model.confirm) {
      const field = input(focused.name)
      if (field) {
        field.focus({ preventScroll: true })
        field.setSelectionRange(focused.selectionStart, focused.selectionEnd)
      }
    }
    if (editing) {
      if (switchingSlot) root.querySelector('.sw-mod-view').classList.add('ws-enter')
      display.bench.viewport = root.querySelector('.sw-inspect-view')
      display.bench.leader = makeLeader(root, display.bench)
    }
    for (const band of root.querySelectorAll('[data-band]'))
      band.scrollLeft = bands.get(band.dataset.band) ?? 0
    if (user && !model.key) bindPreload(root.querySelector('[data-preload]'), info)
    for (const el of root.querySelectorAll('[data-scroll]'))
      el.scrollTop = offsets.get(el.dataset.scroll) || 0
    root.querySelector('.fo-nav [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (editing && !model.confirm) {
      const selected = root.querySelector('.sw-choices [aria-pressed=true]')
      if (selected) {
        const pane = selected.closest('.sw-choices')
        const bounds = selected.getBoundingClientRect(),
          frame = pane.getBoundingClientRect()
        if (bounds.top < frame.top || bounds.bottom > frame.bottom)
          pane.scrollTop += bounds.top - frame.top - (frame.height - bounds.height) / 2
      }
    }
    if (editing && model.editor.switching) {
      for (const el of root.querySelectorAll('.sw-main > :not(.bc-discard)')) el.inert = true
      root.querySelector('.bc-discard button').focus({ preventScroll: true })
    }
    if (model.confirm) {
      root.querySelector('.sw-main').inert = true
      for (const node of root.querySelectorAll('.sw-nav,.sw-rail')) node.inert = true
      const choice = root.querySelector('.ep-list [aria-pressed=true]')
      if (choice) choice.focus()
      else root.querySelector('[data-lobby=cancel]').focus()
    }
    root.hidden = !!range?.active()
    status()
  }
  function launch(id = model.data.room?.matchId, fromQueue = false) {
    if (!id || redirect) return
    redirect = true
    record('matched', '', {mode:model.data.room?.mode === 'duel' ? 'duel' : 'raid',game:id})
    clearTimeout(timer)
    syncQueue(null)
    if (range?.active()) {
      range.close()
      root.hidden = true
    }
    const enter = () => {
      if (compactGraphics && render) {
        // A WebView can retain the old page until the next document paints.
        loading.hidden = false
        loading.querySelector('small').textContent = '正在进入战场'
        canvas.dataset.retiring = '1'
        try {
          render.renderer.dispose()
          render.renderer.forceContextLoss()
        } catch { /* The OS may already have retired the canvas. */ }
      }
      changeScreen('play', '#match=' + encodeURIComponent(id))
    }
    if (fromQueue) announceMatch(rememberDesign(model), enter, model.data.room?.mode === 'duel')
    else enter()
  }
  const showSupplies = () => ['kit', 'bench', 'workshop'].includes(model.view)
  function accept(next, force = false, preserveDraft = false, rebased = null, workshopWrite = null) {
    const old = model.data
    const { key, settlement, ...data } = next
    // Once a seat has been allocated the response no longer contains a
    // profile. Preserve the preview before clearing editors and confirmations.
    if (model.queued && data.room?.phase === 'loading' && data.room.code === armedRoom &&
        old.user?.id === data.user?.id && self(data)?.ready)
      return launch(data.room.matchId, true)
    const paid = !force && walletOnly(old, data)
    if (preserveDraft || paid) fitting.walletChanged(data.revision)
    if (paid) {
      if (model.confirm === 'trade') {
        model.confirm = ''
        model.market.ticket = null
      }
    }
    if (data.user?.id !== old.user?.id) {
      fitting.forget()
      model.options.entry = null
      model.joinCode = invitation()
      model.partyOpen = !!model.joinCode
      model.customOpen = false
      model.filter = ''
      display.gallery = null
      model.market = null
      model.facility = null
      model.view = 'home'
      model.key = ''
    }
    if (key) model.key = key
    if (data.room && !old.room) {
      model.view = 'home'
      model.joinCode = ''
      model.partyOpen = model.customOpen = false
      if (location.hash) clearDestination()
    }
    if (
      (!preserveDraft && !paid && data.revision !== old.revision) ||
      data.user?.id !== old.user?.id ||
      !model.draft
    ) {
      const resumePicker =
        model.view === 'workshop' &&
        (model.editor?.returnView === 'kit' ||
          (model.editor?.returnView === 'bench' && model.previous === 'kit'))
      // Resume only our own completed edit. Unrelated revisions still invalidate
      // the editor. Resolve inventory IDs before the first render of the reply.
      const resumed = workshopWrite && model.view === 'workshop' && model.editor && data.profile &&
        data.user?.id === old.user?.id && resumeWorkshop(model.editor, old.profile, data.profile, workshopWrite)
      if (!resumed) {
        if (model.view === 'workshop') model.view = model.editor?.returnView ?? 'home'
        model.editor = null
      }
      model.draft = rebased ?? (data.profile ? outfit(data.profile) : null)
      fitting.reset(resumePicker)
      if (rebased) fitting.markDirty()
      model.drawer = ''
      model.bulk = null
      model.index = resumed && model.editor.parent
        ? data.profile.layout.stash.findIndex((at) => at.uid === model.editor.parent)
        : 0
      model.confirm = ''
    }
    if (data.room?.phase === 'playing' && !data.room.settled) model.view = 'home'
    if ((model.confirm === 'entries' || model.confirm === 'arenaZones') && (!canChoose(data) || data.room?.code !== old.room?.code))
      model.confirm = ''
    const allowedDialog = data.room?.phase === 'queued' && ['trade', 'library'].includes(model.confirm)
    if (locked(data) && model.confirm !== 'entries' && model.confirm !== 'arenaZones' && !allowedDialog) {
      model.confirm = ''
      model.bulk = null
    }
    if (model.market && data.profile && model.view !== 'market' && data.revision !== old.revision && !paid)
      acceptMarket(model.market, data, true)
    if (model.view === 'market' && data.profile) {
      acceptMarket(model.market, data, !paid && data.revision !== old.revision)
      if (
        data.market?.paused &&
        model.confirm === 'trade' &&
        !['cancel', 'supply'].includes(model.market.ticket?.command.kind)
      ) {
        model.confirm = ''
        model.market.ticket = null
        info('交易行维护中，已取消本次确认')
      }
    }
    if (data.profile) {
      // Freeze the quote behind a confirmation. A changed order is rejected
      // by the server and must be reviewed, never silently substituted.
      const stable = paid || (old.user?.id === data.user?.id && old.revision === data.revision)
      const previous = stable ? old.profile?.marketOffers : null
      const frozen = fitting.active() && root.querySelector('.ft-dialog')
      data.profile.marketOffers = (frozen && previous) || data.offers || previous || {}
    }
    if (data.user?.id !== old.user?.id) crew.receive({})
    model.data = data
    if (data.room?.mode === 'duel') model.playMode = 'duel'
    crew.receive(data)
    checkpoint(data)
    if (!self(data)?.ready || data.user?.id !== old.user?.id) armedRoom = ''
    if (data.room?.phase === 'loading' && armedRoom === data.room.code) return launch()
    // Don't replace input fields on an unchanged heartbeat.
    // Keep the orbit surface, keyboard focus and scroll position while queue counters tick.
    const room = data.room?.queue ? { ...data.room, queue: null } : data.room
    const current = JSON.stringify([
      data.user?.id,
      data.registrationRequired,
      data.hub?.rev,
      data.hub?.invitation?.id,
      data.hub?.mail.map((e) => e.id),
      data.hub?.events.map((e) => e.id),
      data.revision,
      room,
      model.view === 'market' ? model.market.signature : null,
      showSupplies() ? data.profile?.marketOffers : null,
    ])
    offline = false
    if ((requestedKit || requestedStash) && data.profile && !model.key) {
      const slot = Number(requestedKit?.[1]) - 1
      const destination = requestedStash ? 'stash' : 'kit'
      requestedKit = null
      requestedStash = false
      if (/^#(kit|stash)$/.test(location.hash)) clearDestination()
      if (!data.room || data.room.phase === 'lobby' || data.room.settled) {
        view(destination)
        if (Number.isInteger(slot)) fitting.previewSlot(slot)
      } else paint()
    } else if (force || signature !== current) paint()
    else status()
    signature = current
    if (settlement) info(settlementNotice(settlement))
  }
  function schedule(delay) {
    clearTimeout(timer)
    if (redirect || (model.data.user?.guest && !refreshRequired)) return
    timer = setTimeout(
      poll,
      refreshRequired ? 0 : (delay ?? (model.view === 'market' ? 1800 : model.data.room ? 1500 : 3000)),
    )
  }
  function refresh() {
    refreshRequired = true
    if (!busy && !polling) schedule(0)
  }
  async function readLobby() {
    const action = model.view === 'market' ? 'market' : showSupplies() ? 'supply' : 'state'
    try {
      return await request(action, action === 'market' ? queryMarket(model.market) : {})
    } catch (error) {
      // A different tab can log out or change the session cookie. Refresh
      // the identity through the neutral endpoint before sending more reads.
      if (action !== 'state' && [401, 409].includes(error.status)) return request('state')
      throw error
    }
  }
  async function poll() {
    if (busy || polling || redirect) return
    refreshRequired = false
    polling = readLobby()
    try {
      accept(await polling)
    } catch (error) {
      offline = true
      if (!signature) paint()
      status()
    } finally {
      polling = null
      if (!busy) schedule()
    }
  }
  async function update(action, fields = {}, message = '') {
    if (busy || redirect) return
    busy = true
    root.setAttribute('aria-busy', 'true')
    clearTimeout(timer)
    const expected = model.data
    const launchKind = action === 'create' ? fields.launch : action
    const starting = launchKind === 'queue' || launchKind === 'start'
    const duel = (expected.room?.mode || fields.mode) === 'duel'
    let failed = false
    try {
      if (polling) await polling
      if (redirect) return
      if (
        expected.user?.id !== model.data.user?.id ||
        expected.room?.code !== model.data.room?.code ||
        (fields.revision !== undefined && fields.revision !== model.data.revision)
      ) {
        info('档案或房间状态已变化，请重新确认')
        return
      }
      const queuedWrite = expected.room?.phase === 'queued' &&
        ['trade', 'inventory', 'workshop', 'template'].includes(action)
      if (queuedWrite || ['ready', 'leave', 'start', 'queue', 'dequeue', 'entry', 'arenaZone'].includes(action))
        fields = { ...fields, stamp: expected.room?.stamp }
      if (starting) record(launchKind === 'queue' ? 'queue' : 'quick', '', {mode:duel ? 'duel' : 'raid'})
      const next = await request(action, fields)
      if (action === 'dequeue' || (action === 'leave' && expected.room?.phase === 'queued'))
        record('cancel', '', {mode:duel ? 'duel' : 'raid'})
      if (action === 'trade') {
        message = tradeMessage(next.receipt)
        model.confirm = ''
        model.market.ticket = null
      }
      if (
        (action === 'ready' && fields.ready) ||
        action === 'start' ||
        action === 'queue' ||
        (action === 'create' && fields.launch)
      )
        armedRoom = next.room?.code
      if (action === 'logout') model.login = true
      const target = action === 'detach' || action === 'workshop' ? fields.parent : null
      const keep = action === 'template' || (action === 'reward' && fields.kind === 'wearWeaponSkin') || (action === 'inventory' && fields.kind === 'look')
      const workshopWrite = model.view === 'workshop' && (action === 'kit' || action === 'workshop')
      const changedStock =
        !keep &&
        (workshopWrite || ['inventory', 'sell', 'claim', 'trade', 'workshop', 'detach'].includes(action))
      if (action === 'template' || action === 'entry' || action === 'arenaZone') model.confirm = ''
      let rebased
      if (changedStock && next.profile && next.user?.id === expected.user?.id && fitting.pending()) {
        rebased = rebaseDraft(expected.profile, next.profile, model.draft, target)
        if (!rebased) message = [message, '草稿物资已变动，已恢复当前配装'].filter(Boolean).join('，')
      }
      accept(next, true, keep, rebased, workshopWrite ? fields : null)
      if ((workshopWrite || target) && next.profile?.inbox.length > expected.profile.inbox.length)
        message = [message, '多余物品已转待收取'].filter(Boolean).join('，')
      if (target && next.profile && model.view === 'stash') {
        model.drawer = 'item'
        model.index = next.profile.layout.stash.findIndex((at) => at.uid === target)
        if (model.index < 0) model.drawer = ''
        paint()
      }
      if (model.view === 'market' || showSupplies()) refresh()
      if (message) info(message)
      return true
    } catch (error) {
      if (starting) record('matchError', error.status ? 'server' : 'network')
      failed = true
      crew.error(error.message)
      if (action === 'kit' || action === 'workshop') {
        fitting.invalidateQuote()
        refresh()
      }
      if (!error.status) {
        offline = true
        status()
      }
      if (model.queued && error.status === 409) refresh()
      if ((action === 'entry' || action === 'arenaZone') && error.status === 409) {
        // Leave the proposed selection visible after a concurrent roster change.
        // The state refresh below closes the picker if we lost ownership.
        refresh()
      } else if (model.confirm) {
        model.confirm = ''
        paint()
      }
      info(action === 'trade' && !error.status ? '交易结果待核对，连接恢复后请查看交易记录' : error.message)
    } finally {
      busy = false
      root.removeAttribute('aria-busy')
      schedule(failed ? 550 : undefined)
    }
  }

  function openEditor(target, plan = model.draft, preset, gun) {
    const q = model.data.profile
    const editor = workshopTarget(q, target, plan, gun)
    if (!editor) return info('该物品已锁定或无法编辑')
    if (preset && !previewTemplate(q, editor, readEditor({ editor, data: model.data, draft: plan }), preset))
      return info('方案无法预览，请检查库存与交易行供给')
    model.editor = { ...editor, returnView: model.view, origin: model.drawer }
    view('workshop')
    return true
  }
  function view(name, index, route = 'child') {
    const old = model.view
    const returning = route === 'resume' || route === 'back'
    const editor = model.editor
    if (editor?.applied) fitting.applyWorkshop()
    if (name === 'bench' && (!model.catalog || !returning))
      model.catalog = {
        group: 0,
        interrupted: interruptedDesign(model.data.user.id),
        scroll: {},
        target: editor?.parent || (editor?.equipped ? model.data.profile.gearUids[editor.gun] : editor?.preview ? model.report.id : null),
      }
    if (name !== 'workshop') model.editor = null
    if (route === 'tab') model.trail.length = 0
    if (old === 'home' && name !== 'home') model.partyOpen = model.customOpen = false
    if (old !== name) {
      if (['kit','stash','market','bench','workshop'].includes(name)) record(name, '', {mode:name === 'kit' ? 'raid' : ''})
      info('')
      model.drawer = ''
      model.bulk = null
      const source = old === 'workshop' ? editor?.returnView : old
      if (route === 'resume') {
        if (name === 'stash') model.drawer = editor.origin
      } else if (route === 'back') {
        model.trail.pop()
      } else if (route === 'child' && name !== 'workshop' && name !== source) {
        // Explicit shortcuts push their origin even when the destination was
        // just visited. Keep only the latest pass through a navigation loop.
        const i = model.trail.lastIndexOf(name)
        if (i >= 0) model.trail.length = i
        if (source && source !== 'home') model.trail.push(source)
      }
    }
    if (name === 'base') model.facility ??= model.data.profile?.goal || facilities[0]
    if (name === 'market') {
      if (!model.market || route === 'tab' || index !== undefined || !returning) {
        const item = typeof index === 'string' ? index : null
        model.market = startMarket(model.data.profile, item ? undefined : index)
        if (item) {
          chooseCatalogueItem(model.market, item)
          model.market.search = lootCatalog.byId[item].name
        }
      }
      refresh()
    }
    model.view = name
    if (showSupplies()) refresh()
    model.confirm = ''
    paint()
    stage?.action('recenter')
  }
  function sendForm(form) {
    const id = form.querySelector('button[data-lobby]').dataset.lobby
    const fields = Object.fromEntries(new FormData(form))
    if (id === 'join') return update('join', { code: fields.code.trim().toUpperCase() })
    if (id === 'login') return update('login', { key: fields.key.trim() })
    return update('register', { name: fields.name.trim(), registrationKey: fields.registrationKey || '' })
  }
  async function act(button) {
    const id = button.dataset.lobby
    const data = model.data
    const { revision, profile, room } = data
    const index = Number(button.dataset.index)
    if ((busy && id !== 'retry') || redirect) return
    if (
      model.confirm &&
      !(
        model.confirm === 'entries' ? ['entryPick', 'confirm', 'cancel'] :
        model.confirm === 'arenaZones' ? ['arenaZonePick', 'confirm', 'cancel'] :
        model.confirm === 'library' ? ['bookLoad', 'bookSlot', 'bookSave', 'cancel'] : ['confirm', 'cancel']
      ).includes(id)
    )
      return
    if (['gesture', 'recenter', 'loFlip'].includes(id)) return stage?.action(id)
    if (id === 'back') return back()
    if (id === 'hub') return crew.open(button.dataset.tab)
    if (id === 'arenaRank') return crew.open('rank', 'arena')
    if (id === 'inbox') {
      view('stash')
      model.drawer = 'mail'
      return paint()
    }
    if (id === 'consign') return view('market', model.index)
    if (['home', 'kit', 'stash', 'market', 'tasks', 'base', 'settings'].includes(id))
      return view(id, undefined, button.closest('.sw-nav nav') ? 'tab' : 'child')
    if (['showLogin', 'showRegister'].includes(id)) {
      model.login = id === 'showLogin'
      paint()
      return
    }
    if (model.editor && id.startsWith('edit')) return workshop.action(id, button)
    switch (id) {
      case 'facility':
        if (model.view !== 'base' || !facilities.includes(button.dataset.key)) return
        model.facility = button.dataset.key
        paint()
        root.querySelector('.fo-nav [aria-pressed=true]')?.focus({ preventScroll: true })
        return
      case 'findMaterial':
        if (model.view !== 'base' || !Object.hasOwn(lootCatalog.byId, button.dataset.key)) return
        return view('market', button.dataset.key)
      case 'service':
        model.intent = serviceIntent(model, button)
        if (['track', 'exhibit'].includes(model.intent.payload.kind))
          return update('inventory', model.intent.payload)
        model.confirm = 'service'
        return paint()
      case 'lock':
        return update('inventory', {
          kind: 'lock',
          index: model.index,
          locked: !profile.layout.stash[model.index].locked,
          revision,
        })
      case 'actor': {
        const origin = model.view
        view('kit')
        return fitting.previewOperator(origin === 'kit' ? '' : origin)
      }
      case 'bench':
        return view('bench')
      case 'wear':
        if (model.bulk) return info('请先退出批量出售')
        model.wearSlot = button.dataset.slot
        model.drawer = 'wear'
        return paint()
      case 'chooseWear':
        view('kit')
        return fitting.previewWear(model.wearSlot, 'stash')
      case 'stow':
        return update(
          'inventory',
          { kind: 'stow', slot: model.wearSlot, uid: profile.gearUids[model.wearSlot], revision },
          '装备已收回仓库',
        )
      case 'equipSecondary':
      case 'equip': {
        const slot = id === 'equipSecondary' ? 'secondary' : lootCatalog.byId[profile.stash[model.index]].slot
        return update(
          'inventory',
          { kind: 'equip', slot, uid: profile.layout.stash[model.index].uid, revision },
          '已装备',
        )
      }
      case 'library':
      case 'bookSlot': {
        const weapon = model.editor ? editorGear(model, model.report).weapon : 0
        const list = planEntries(profile, weapon)
        const idx =
          id === 'bookSlot'
            ? index
            : Math.max(
                0,
                list.findIndex((entry) => !entry),
              )
        model.book = { index: idx, name: list[idx]?.name ?? '' }
        model.confirm = 'library'
        paint()
        return
      }
      case 'bookLoad':
        if (!loadTemplate(model)) return info('当前方案暂不可用，请核对库存或交易所供给')
        model.confirm = ''
        paint()
        return
      case 'bookSave': {
        const row = templateData(model)
        if (!/^[\p{L}\p{N} _·-]{0,14}$/u.test(row.name))
          return info('名字可用 14 字以内的中英文、数字、空格或短横线')
        if (!model.book.replace && planEntries(profile, row.weapon)[row.index]) {
          model.book.replace = true
          paint()
          return
        }
        return update('template', row, '方案已保存')
      }
      case 'workshop': {
        return openEditor(model.drawer === 'wear' ? profile.gearUids[model.wearSlot] : profile.layout.stash[model.index]?.uid)
      }
      case 'reveal': {
        const field = input('personal')
        const hidden = field.type === 'password'
        field.type = hidden ? 'text' : 'password'
        button.textContent = hidden ? '隐藏' : '显示'
        if (hidden) field.select()
        return
      }
      case 'copyKey':
        return info((await copy(model.key)) ? '通行码已复制，请妥善保存' : '请点显示后手动复制通行码')
      case 'saved':
        model.key = ''
        paint()
        return
      case 'logout':
        return update('logout')
      case 'entries':
        if (!canChoose(data)) return
        model.entryDraft = chosenEntry(model) ?? -1
        model.confirm = 'entries'
        return paint()
      case 'entryPick':
        if (model.confirm !== 'entries') return
        model.entryDraft = index
        return paint()
      case 'playMode':
        model.playMode = button.dataset.mode === 'duel' ? 'duel' : 'raid'
        model.partyOpen = model.customOpen = false
        return paint()
      case 'arenaZones':
        if (!canChoose(data)) return
        model.arenaZoneDraft = room ? room.arenaZone || 'random' : model.options.arenaZone || 'random'
        model.confirm = 'arenaZones'
        return paint()
      case 'arenaZonePick':
        if (model.confirm !== 'arenaZones') return
        model.arenaZoneDraft = button.dataset.zone || 'random'
        return paint()
      case 'create':
        return update('create', { ...model.options })
      case 'duelQueue':
        return update('create', { mode: 'duel', capacity: 1, launch: 'queue' })
      case 'duelAi':
        return update('create', { mode: 'duel', capacity: 1, launch: 'start', arenaZone: model.options.arenaZone || 'random' })
      case 'duelRoom':
        return update('create', { mode: 'duel', capacity: 2, arenaZone: model.options.arenaZone || 'random' })
      case 'squad':
        return update('create', { mode: 'squad', entry: model.options.entry, capacity: Number(button.dataset.size) })
      case 'ready':
        if (room?.mode !== 'duel' && !self(data)?.ready && !fitting.accepted()) return view('kit')
        return update('ready', { ready: !self(data)?.ready, revision })
      case 'start':
      case 'queue':
        if (!room) {
          if (!fitting.accepted()) return view('kit')
          return update('create', { mode: 'squad', entry: model.options.entry, capacity: 1, revision, launch: id })
        }
        return update(id)
      case 'leave':
      case 'dequeue':
        return update(id)
      case 'return':
        return launch()
      case 'retry':
        return poll()
      case 'retryOnline':
        try { sessionStorage.removeItem('zhou.ai.mode') } catch {}
        location.reload()
        return
      case 'copyInvite': {
        const url = location.origin + location.pathname + '#join=' + room.code
        if (await copy(url)) return info('邀请链接已复制')
        window.prompt('复制邀请链接，或让玩家输入房间码', url)
        return
      }
      case 'mail':
      case 'dismiss':
        model.drawer = id === 'mail' ? 'mail' : ''
        return paint()
      case 'bulk':
        if (model.locked) return
        model.drawer = ''
        model.bulk = model.bulk ? null : new Set()
        return paint()
      case 'extras':
        model.bulk = new Set(suggestions(profile, model.filter, ''))
        return paint()
      case 'bulkSell':
        if (!model.bulk?.size || model.locked) return
        info('')
        model.confirm = 'bulkSell'
        return paint()
      case 'filter':
        model.bulk?.clear()
        model.filter = button.dataset.mode
        model.drawer = ''
        return paint()
      case 'sort':
        return update('inventory', { kind: 'sort', revision }, '已整理仓库')
      case 'inspect':
        if (model.bulk) {
          if (model.bulk.has(index)) model.bulk.delete(index)
          else model.bulk.add(index)
          return paint()
        }
        model.drawer = 'item'
        model.index = index
        paint()
        return
      case 'plan': {
        const item = lootCatalog.byId[profile.stash[model.index]]
        if (!item?.slot || profile.layout.stash[model.index].locked) return
        const gun = button.dataset.gun === 'secondary' ? 'secondary' : 'weapon'
        const mod = accessorySlots.includes(item.slot)
        if (mod && !model.draft.gear[gun]) return info('请先在配装中选择' + labels[gun])
        if (mod && !compatible(model.draft.gear[gun], item.slot, item.tier))
          return info('当前型号不支持此配件')
        const key = item.slot === 'weapon' ? gun : mod ? socket(gun, item.slot) : item.slot
        if (Object.entries(model.draft.pick ?? {}).some(([k,i]) => k !== key && i === model.index))
          return info('这件实物已在另一个栏位选用')
        selectCopy(profile, model.draft, key, item.tier, model.index)
        fitting.markDirty()
        return view('kit')
      }
      case 'detach': {
        const pos = profile.layout.stash[model.index]
        return update('detach', { parent: pos.uid, child: button.dataset.child, revision }, '已移入仓库')
      }
      case 'claim':
        return update('claim', { index, revision }, '物资已入库')
      case 'sell':
      case 'cancel':
        info('')
        model.confirm = id === 'cancel' ? '' : id
        paint()
        return
      case 'confirm':
        if (model.confirm === 'entries') {
          if (!canChoose(data)) return back()
          const entry = model.entryDraft === -1 ? null : model.entryDraft
          if (room) return update('entry', { entry })
          model.confirm = ''
          model.options.entry = entry
          return paint()
        }
        if (model.confirm === 'arenaZones') {
          if (!canChoose(data)) return back()
          const arenaZone = model.arenaZoneDraft || 'random'
          if (room) return update('arenaZone', { arenaZone })
          model.confirm = ''
          model.options.arenaZone = arenaZone
          return paint()
        }
        if (model.confirm === 'bulkSell' || model.confirm === 'sell')
          return update('inventory', bulkQuote(model), '物资已出售')
        if (model.confirm === 'service') return update('inventory', model.intent.payload, model.intent.message || '操作完成')
        if (model.confirm === 'trade') {
          const { command } = model.market.ticket
          if (command.kind === 'supply')
            return update('inventory', command, '系统补给 × ' + command.quantity + ' 已入库')
          return update('trade', command)
        }
        return
    }
  }
  root.addEventListener('input', (e) => {
    const t = e.target
    if (fitting.active()) return
    if (t.dataset.camera && model.editor?.panel === 'tune') {
      try {
        saveCamera(display.bench.gear.weapon, t.dataset.camera, t.valueAsNumber)
        t.nextElementSibling.textContent = t.value
      } catch {
        info('本机无法保存视角设置')
        paint()
      }
      return
    }
    if (model.view === 'market' && !e.isComposing) return marketInput(model.market, t, paint)
    if (t.name === 'bookName' && model.book) {
      model.book.name = t.value
      model.book.replace = false
    }
    if (t.name === 'code') model.joinCode = t.value.trim().toUpperCase()
    if (t.name === 'capacity') model.options.capacity = Number(t.value)
    if (t.name === 'patrols' || t.name === 'spread') model.options[t.name] = t.checked
    if (t.name === 'arenaZone' && model.data.room?.mode === 'duel') {
      update('arenaZone', { arenaZone: t.value })
    }
  })
  root.addEventListener('compositionend', (e) => {
    if (model.view === 'market') marketInput(model.market, e.target, paint)
  })
  root.addEventListener(
    'toggle',
    (event) => {
      const panel = event.target
      if (!panel.isConnected) return
      if (panel.matches('.sw-custom')) model.customOpen = panel.open
      if (panel.matches('.sw-party')) {
        model.partyOpen = panel.open
        if (!panel.open) panel.querySelector('.sw-custom').open = false
      }
    },
    true,
  )
  root.addEventListener('submit', (e) => {
    e.preventDefault()
    sendForm(e.target)
  })
  root.addEventListener('pointerdown', (e) => {
    if (!e.target?.closest?.('button, a, summary, input, select, [role="button"], [data-bc], [data-mx], [data-lobby]'))
      return
    if (sound.pcm) {
      if (!sound.ctx) sound.start(preferences().volume)
      sound.effect('ui')
    }
  })
  root.addEventListener('click', (e) => {
    const bc = e.target.closest('[data-bc]')
    if (bc && model.view === 'bench') {
      if (!busy && !redirect) bench.action(bc).catch((err) => info(err.message))
      return
    }
    const marketButton = e.target.closest('[data-mx]')
    if (marketButton && model.view === 'market') {
      if (!busy && !redirect && !model.confirm)
        marketAction(model, marketButton, { paint, refresh, info, update })
      return
    }
    const button = e.target.closest('[data-lobby]')
    if (!button || button.form) return
    act(button).catch((e) => info(e.message))
  })
  function back() {
    if (model.view === 'bench' && bench.back()) return
    if (!model.confirm && model.view === 'workshop') return workshop.back()
    if (model.confirm || model.drawer || model.bulk) {
      if (model.confirm) model.confirm = ''
      else if (model.bulk) model.bulk = null
      else model.drawer = ''
      return paint()
    }
    if (model.view !== 'home') return view(model.previous, undefined, 'back')
    const panel = root.querySelector('.sw-custom[open]') || root.querySelector('.sw-party[open]')
    if (panel) {
      panel.open = false
      panel.querySelector('summary').focus({ preventScroll: true })
    }
  }
  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || range?.active() || indexOpen() || isAttributesOpen() || e.repeat || e.isComposing || busy) return
    if (model.view === 'bench') bench.key(e)
    if (e.key === 'Escape' && !e.defaultPrevented) back()
  })
  window.addEventListener('hashchange', () => {
    requestedKit = location.hash.match(/^#kit(?:=([1-5]))?$/)
    requestedStash = location.hash === '#stash'
    if ((requestedKit || requestedStash) && !model.data.room && !busy && model.view === 'home') {
      if (!model.data.user) model.login = true
      return accept({ ...model.data }, true)
    }
    const target = invitation()
    if (target && !model.data.room) {
      model.joinCode = target
      model.partyOpen = true
      model.customOpen = false
      view('home')
    }
  })
  window.addEventListener('online', poll)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return poll()
    const field = input('personal')
    if (field) {
      field.type = 'password'
      root.querySelector('[data-lobby=reveal]').textContent = '显示'
    }
  })
  // Restore account/room first, so a reconnect does not wait for the 3D model.
  if (initial) {
    accept(initial)
    schedule()
  } else await poll()
  if (redirect) return
  loading.hidden = true
  record('lobby')
  if (location.search === '?cancelled' || location.hash === '#cancelled') info('候场结束，尚未开始行动，带入装备已保留')
  const statusLine = document.createElement('span')
  statusLine.className = 'sw-loading'
  document.body.append(statusLine)
  try {
    await Promise.all([
      loadAssets(
        (f) => {
          statusLine.textContent = '干员模型加载中　' + Math.floor(100 * f) + '%'
        },
        false,
        { lobbyOnly: true },
      ),
      sound.preload().catch(() => {}),
    ])
    if (redirect) return
    render = engine(canvas, preferences().quality)
    range = workshopTrial({ model, root, render, canvas, info, sound, syncStatus: status })
    stage = createStage(render, display, { createLineup: lobbyStage })
    stage.pageChanged()
    let catalog
    const draw = (dt) => {
      if (range.active()) return range.draw(dt)
      stage.paintOverlays?.()
      // Both screens cover the full canvas. Keep the rig loaded for instant return.
      if (model.view === 'base' || model.view === 'market') return
      if (display.gallery) {
        catalog ??= createGallery(render, display)
        catalog.draw(dt)
      } else stage.draw(dt)
    }
    draw(0.016)
    statusLine.remove()
    let last = performance.now()
    function frame(now) {
      if (redirect) return
      if (!document.hidden && (range.active() || now - last >= 1000 / (render.lowQuality ? 24 : 40))) {
        draw(Math.min(0.1, (now - last) / 1000))
        last = now
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    window.ready = true
    record('modelReady')
  } catch (error) {
    console.error(error)
    record('lobbyError', 'other')
    statusLine.textContent = '干员模型载入失败，请检查网络和 WebGL 2 后刷新'
  }
}
