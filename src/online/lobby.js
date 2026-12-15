import { bindAttachmentIndex, indexOpen } from '../fitting/attachmentIndex.js'
import { templateData, loadTemplate } from './templateView.js'
import { createFitting } from '../fitting/controller.js'
import { bindAttributes, isAttributesOpen } from '../fitting/attributes.js'
import { planEntries } from '../planLibrary.js'
import { makeLeader } from './leader.js'
import { engine, loadAssets } from '../render.js'
import { createStage } from '../stage.js'
import { createGallery } from '../galleryStage.js'
import { armoryPage, armoryAction, galleryKey } from '../armoryUI.js'
import { library, newGallery } from '../armory.js'
import { loadProfile } from '../application/profile.js'
import { accessorySlots, compatible, itemForDesign, designOf } from '../kitCatalog.js'
import { lootCatalog } from '../content/loot.js'
import { outfit, selectCopy, selectedCopies, resolveCopies } from '../kit.js'
import { readEditor, editorGear, setChoice } from './editor.js'
import { previewStored } from '../workshop.js'
import { markup, catalogView, self, locked, queueTime, queueCount } from './lobbyViews.js'
import { lobbyStage } from './lobbyStage.js'
import { bindPreload } from './preload.js'
import { request } from './api.js'
import { purchaseIds } from '../application/procurement.js'
import {
  acceptMarket, marketAction, marketInput, queryMarket, settlementNotice, startMarket, tradeMessage, walletOnly,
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

export async function startLobby({ canvas, info, sound }) {
  const root = document.getElementById('ops')
  const loading = document.getElementById('loading')
  root.className = 'sw-lobby'
  bindAttributes(root)
  bindAttachmentIndex(root)
  // A deep link can request a preview. It never confirms a purchase or
  // bypasses account selection, and the live room always takes priority.
  let requestedKit = location.hash.match(/^#kit(?:=([1-5]))?$/)
  const model = {
    data: { user: null, room: null, profile: null },
    view: 'home',
    key: '',
    login: !!requestedKit,
    draft: null,
    index: 0,
    confirm: '',
    joinCode: invitation(),
    options: { capacity: 4, spread: true, patrols: true },
    unsecured: !window.isSecureContext,
    get locked() {
      return locked(this.data)
    },
  }
  const guest = loadProfile().profile
  const display = { raid: { profile: guest }, page: 'stash', squad: null, catalogOnly: true }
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
  const fitting = createFitting(root, display, {
    profile: () => model.data.profile,
    draft: () => model.draft,
    setDraft: (plan) => {
      model.draft = plan
    },
    locked: () => model.locked,
    busy: () => busy || redirect,
    info,
    revision: () => model.data.revision,
    navigate: (key) => view(key === 'party' ? 'home' : key),
    apply: (body, ticket) => update('kit', { ...body, orders: purchaseIds(ticket), revision: model.data.revision }),
    save: (body) => update('template', { ...body, revision: model.data.revision }),
    edit: (plan, slot) => {
      model.editor = { plan: structuredClone(plan), slot: slot || 'optic', returnPlan: model.draft }
      model.draft = plan
      view('workshop')
    },
  })
  function status() {
    root.classList.toggle('sw-disconnected', offline)
    const message = root.querySelector('[data-server-state]')
    if (message) message.textContent = offline ? '正在重连' : '已连接'
    const warning = root.querySelector('.sw-offline,.ft-disconnected')
    if (warning) warning.hidden = !offline
    const queue = model.data.room?.queue
    const counter = root.querySelector('[data-queue-time]')
    if (queue && counter) {
      counter.textContent = queueTime(queue)
      root.querySelector('[data-queue-count]').textContent = queueCount(queue)
    }
  }
  function centerSelection() {
    const active = root.querySelector('.sw-ports button[aria-pressed=true]')
    if (!active) return
    const band = active.parentElement
    if (band.scrollWidth > band.clientWidth)
      band.scrollLeft = active.offsetLeft - (band.clientWidth - active.offsetWidth) / 2
  }
  window.addEventListener('resize', centerSelection)
  function paint() {
    const { profile, user, room } = model.data
    if (!profile) model.view = 'home'
    const editing = model.view === 'workshop'
    const page = editing ? 'bench' : model.view === 'armory' ? 'armory' : 'stash'
    if (editing) {
      model.report = readEditor(model)
      display.bench = { slot: 'weapon', role: false, gear: editorGear(model, model.report) }
    }
    if (display.page !== page) {
      display.page = page
      stage?.pageChanged()
    }
    {
      // A pending match withholds the profile until this player's settlement.
      const member = self(model.data)
      display.raid.profile =
        profile || (member?.gear ? { ...guest, gear: member.gear, characterId: member.characterId } : guest)
    }
    root.dataset.sw = model.key || !user ? 'auth' : model.view
    const squad = root.dataset.sw === 'home' && room?.mode === 'squad'
    display.squad = squad ? room.members.filter((m) => m.id !== user.id) : null
    root.toggleAttribute('data-squad', squad)
    root.classList.toggle('screen-armory', root.dataset.sw === 'armory')
    if (root.dataset.sw === 'kit') {
      fitting.paint()
      status()
      return
    }
    if (fitting.active()) fitting.hide()
    if (root.dataset.sw === 'armory') {
      if (!display.gallery) display.gallery=newGallery(profile,designOf('weapon',profile.gear?.weapon)?.id)
      root.innerHTML=catalogView(model,armoryPage(display))
      root.hidden=false
      status()
      return
    }
    const offsets = new Map(
      [...root.querySelectorAll('[data-scroll]')].map((e) => [e.dataset.scroll, e.scrollTop]),
    )
    const bands = new Map(
      [...root.querySelectorAll('[data-band]')].map((el) => [el.dataset.band, el.scrollLeft]),
    )
    const focused = model.view === 'market' && root.contains(document.activeElement) &&
      ['mxQuery', 'mxPrice'].includes(document.activeElement.name) ? document.activeElement : null
    root.innerHTML = markup(model)
    if (focused && !model.confirm) {
      const field = input(focused.name)
      if (field) {
        field.focus({ preventScroll: true })
        field.setSelectionRange(focused.selectionStart, focused.selectionEnd)
      }
    }
    if (editing) {
      display.bench.viewport = root.querySelector('.sw-inspect-view')
      display.bench.leader = makeLeader(root, display.bench)
    }
    for (const band of root.querySelectorAll('[data-band]'))
      band.scrollLeft = bands.get(band.dataset.band) ?? 0
    if (editing) centerSelection()
    if (user && !model.key) bindPreload(root.querySelector('[data-preload]'), info)
    for (const el of root.querySelectorAll('[data-scroll]'))
      el.scrollTop = offsets.get(el.dataset.scroll) || 0
    if (editing && !model.confirm) {
      const selected = root.querySelector('.sw-choices [aria-pressed=true]')
      if (selected) {
        const pane = selected.parentElement
        const bounds = selected.getBoundingClientRect(),
          frame = pane.getBoundingClientRect()
        if (bounds.top < frame.top || bounds.bottom > frame.bottom)
          pane.scrollTop += bounds.top - frame.top - (frame.height - bounds.height) / 2
      }
    }
    if (model.confirm) {
      root.querySelector('.sw-main').inert = true
      root.querySelector('.sw-nav').inert = true
      root.querySelector('.sw-rail').inert = true
      root.querySelector('[data-lobby=cancel]').focus()
    }
    root.hidden = false
    status()
  }
  function launch() {
    const id = model.data.room?.matchId
    if (!id || redirect) return
    redirect = true
    clearTimeout(timer)
    location.replace('/?play#match=' + encodeURIComponent(id))
  }
  const showSupplies = () => model.view === 'kit' || model.view === 'workshop'
  function accept(next, force = false, preserveDraft = false) {
    const old = model.data
    const { key, settlement, ...data } = next
    const paid = !force && walletOnly(old, data)
    if (paid) {
      fitting.walletChanged(data.revision)
      if (model.confirm === 'trade') {
        model.confirm = ''
        model.market.ticket = null
      }
    }
    if (data.user?.id !== old.user?.id) {
      display.gallery=null
      model.market=null
      model.view = 'home'
      model.key = ''
    }
    if (key) model.key = key
    if (data.room && !old.room) {
      model.view = 'home'
      model.joinCode = ''
      if (location.hash) history.replaceState(null, '', location.pathname)
    }
    if (
      (!preserveDraft && !paid && data.revision !== old.revision) ||
      data.user?.id !== old.user?.id ||
      !model.draft
    ) {
      if (model.view === 'workshop') model.view = model.editor?.parent ? 'stash' : 'kit'
      model.editor = null
      model.draft = data.profile ? outfit(data.profile) : null
      fitting.reset()
      model.index = 0
      model.confirm = ''
    }
    if (data.room?.phase === 'playing' || (data.room?.phase === 'queued' && old.room?.phase !== 'queued'))
      model.view = 'home'
    if (locked(data)) model.confirm = ''
    if (model.view === 'market' && data.profile) {
      acceptMarket(model.market, data, !paid && data.revision !== old.revision)
      if (data.market?.paused && model.confirm==='trade' && model.market.ticket?.command.kind!=='cancel') {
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
      const frozen = model.editor?.paying || (fitting.active() && root.querySelector('.ft-dialog'))
      data.profile.marketOffers = (frozen && previous) || data.offers || previous || {}
    }
    model.data = data
    if (!self(data)?.ready || data.user?.id !== old.user?.id) armedRoom = ''
    if (data.room?.phase === 'loading' && armedRoom === data.room.code) return launch()
    // Don't replace input fields on an unchanged heartbeat.
    // Keep the orbit surface, keyboard focus and scroll position while queue counters tick.
    const room = data.room?.queue ? { ...data.room, queue: null } : data.room
    const current = JSON.stringify([data.user?.id, data.registrationRequired, data.revision, room,
      model.view === 'market' ? model.market.signature : null,
      showSupplies() ? data.profile?.marketOffers : null])
    offline = false
    if (requestedKit && data.profile && !model.key && !data.room) {
      const slot = Number(requestedKit[1]) - 1
      requestedKit = null
      model.view = 'kit'
      refresh()
      paint()
      fitting.previewSlot(slot)
    } else if (force || signature !== current) paint()
    else status()
    signature = current
    if (settlement) info(settlementNotice(settlement))
  }
  function schedule(delay) {
    clearTimeout(timer)
    if (!redirect) timer = setTimeout(poll, refreshRequired ? 0 :
      delay ?? (model.view === 'market' ? 1800 : model.data.room ? 1500 : 3000))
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
    let failed = false
    try {
      if (polling) await polling
      if (
        expected.user?.id !== model.data.user?.id ||
        expected.room?.code !== model.data.room?.code ||
        (fields.revision !== undefined && fields.revision !== model.data.revision)
      ) {
        info('档案或房间状态已变化，请重新确认')
        return
      }
      if (['ready', 'leave', 'start', 'queue', 'dequeue'].includes(action))
        fields.stamp = expected.room?.stamp
      const next = await request(action, fields)
      if (action === 'trade') {
        message = tradeMessage(next.receipt)
        model.confirm = ''
        model.market.ticket = null
      }
      if ((action === 'ready' && fields.ready) || action === 'start' || action === 'queue')
        armedRoom = next.room?.code
      if (action === 'logout') model.login = true
      const target = action === 'detach' || action === 'workshop' ? fields.parent : null
      const draft = model.draft
      const selection = target ? selectedCopies(expected.profile, draft) : null
      if (action === 'template') model.confirm = ''
      accept(next, true, action === 'template')
      if (target && next.profile) {
        model.index = Math.max(
          0,
          next.profile.layout.stash.findIndex((at) => at.uid === target),
        )
        // Single-item edits can shift supply indices, but never change the
        // relative order of supplies. Remap queued moves to the same copies.
        for (const move of draft.moves ?? [])
          if (move.from === 'stash') {
            const id = expected.profile.stash[move.i]
            const ordinal = expected.profile.stash.slice(0, move.i).filter((v) => v === id).length
            move.i = next.profile.stash.flatMap((v, i) => (v === id ? [i] : []))[ordinal]
          }
        if (resolveCopies(next.profile, draft, selection)) {
          if (selection.weapon === target)
            selectCopy(next.profile, draft, 'weapon', draft.gear.weapon, model.index)
          model.draft = draft
        } else message += '，占用的物品已变更，配装预览已重置'
        if (next.profile.inbox.length > expected.profile.inbox.length) message += '，多余物品已转待收取'
        paint()
      }
      if (showSupplies()) refresh()
      if (message) info(message)
      return true
    } catch (error) {
      failed = true
      if (action === 'kit' || action === 'workshop') {
        if (model.editor) model.editor.paying = false
        fitting.invalidateQuote()
        refresh()
      }
      if (!error.status) {
        offline = true
        status()
      }
      if (model.confirm) {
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

  function view(name, index) {
    if (name !== 'workshop') {
      if (model.editor?.returnPlan) model.draft = model.editor.returnPlan
      model.editor = null
    }
    if (name !== model.view) info('')
    if (name === 'market') {
      model.market = startMarket(model.data.profile, index)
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
        model.confirm === 'library' ? ['bookLoad', 'bookSlot', 'bookSave', 'cancel'] : ['confirm', 'cancel']
      ).includes(id)
    )
      return
    if (['gesture', 'recenter', 'loFlip'].includes(id)) return stage?.action(id)
    if (id==='armory' && !profile) return
    if (id === 'consign') return view('market', model.index)
    if (['home', 'kit', 'stash','armory', 'market'].includes(id)) return view(id)
    if (['showLogin', 'showRegister'].includes(id)) {
      model.login = id === 'showLogin'
      paint()
      return
    }
    if (model.editor && id !== 'editSave') model.editor.paying = false
    switch (id) {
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
      case 'editStats':
        button.setAttribute('aria-expanded',button.getAttribute('aria-expanded')!=='true')
        return
      case 'editCompare':
        model.editor.original = !model.editor.original
        paint()
        return
      case 'workshop': {
        const parent = profile.layout.stash[model.index]?.uid
        if (!previewStored(profile, parent, {})) return info('无法编辑该物品')
        model.editor = { parent, slot: 'optic', changes: {} }
        return view('workshop')
      }
      case 'editSlot':
        model.editor.slot = button.dataset.part
        paint()
        return
      case 'editCopy': {
        if (!setChoice(model, button.dataset.uid)) return info('该选项无法使用')
        paint()
        root.querySelector('.sw-choices [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
        return
      }
      case 'editReset':
        model.editor.changes = {}
        model.editor.original = false
        if (!model.editor.parent) model.editor.plan = structuredClone(model.draft)
        paint()
        return
      case 'editSave':
        if (!model.editor.parent) {
          delete model.editor.returnPlan
          model.draft = model.editor.plan
          return view('kit')
        }
        if (model.report.cost && !model.editor.paying) {
          model.editor.paying = true
          paint()
          return
        }
        return update(
          'workshop',
          { parent: model.editor.parent, changes: model.editor.changes, cost: model.report.cost,
            orders: purchaseIds(model.report), revision },
          '组合已存回原仓位',
        )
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
      case 'create':
        return update('create', { ...model.options })
      case 'squad':
        return update('create', { mode: 'squad', capacity: Number(button.dataset.size) })
      case 'ready':
        return update('ready', { ready: !self(data)?.ready })
      case 'leave':
      case 'start':
      case 'queue':
      case 'dequeue':
        return update(id)
      case 'return':
        return launch()
      case 'retry':
        return poll()
      case 'copyInvite': {
        const url = location.origin + '/#join=' + room.code
        if (await copy(url)) return info('邀请链接已复制')
        window.prompt('复制邀请链接，或让玩家输入房间码', url)
        return
      }
      case 'inspect':
        model.index = index
        paint()
        return
      case 'plan': {
        const item = lootCatalog.byId[profile.stash[model.index]]
        if (!item?.slot || profile.layout.stash[model.index].locked) return
        if (!model.draft.gear.weapon && accessorySlots.includes(item.slot))
          return info('请先在配装台选择主武器')
        if (accessorySlots.includes(item.slot) && !compatible(model.draft.gear.weapon, item.slot, item.tier))
          return info('当前型号不支持此配件，请先更换主装备')
        selectCopy(profile, model.draft, item.slot, item.tier, model.index)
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
        model.confirm = id === 'cancel' ? '' : id
        paint()
        return
      case 'confirm':
        if (model.confirm === 'trade') return update('trade', model.market.ticket.command)
        if (model.confirm === 'sell') return update('sell', { index: model.index, revision }, '物资已回收')
        return
    }
  }
  root.addEventListener('input', (e) => {
    const t = e.target
    if (fitting.active()) return
    if (model.view === 'market' && !e.isComposing) return marketInput(model.market, t, paint)
    if (t.name === 'bookName' && model.book) {
      model.book.name = t.value
      model.book.replace = false
    }
    if (t.name === 'code') model.joinCode = t.value.trim().toUpperCase()
    if (t.name === 'capacity') model.options.capacity = Number(t.value)
    if (t.name === 'patrols' || t.name === 'spread') model.options[t.name] = t.checked
  })
  root.addEventListener('compositionend', (e) => {
    if (model.view === 'market') marketInput(model.market, e.target, paint)
  })
  root.addEventListener('submit', (e) => {
    e.preventDefault()
    sendForm(e.target)
  })
  root.addEventListener('pointerdown', () => {
    if (sound.pcm) {
      if (!sound.ctx) sound.start(model.data.profile?.settings.volume ?? 0.35)
      sound.play(840, 440, 0.043, 0.022)
    }
  })
  function browse(key) {
    if (!key || busy || redirect || model.view!=='armory' || !model.data.profile) return
    if (key==='back') return view('home')
    if (key==='arFit') {
      const item=itemForDesign(library[display.gallery.id])
      if (!item) return
      view('kit')
      fitting.previewItem(item.k,item.t)
      return
    }
    const [action,arg]=key.split('-')
    armoryAction(display,action,arg,{repaint:paint,info})
  }
  root.addEventListener('click', (e) => {
    const marketButton = e.target.closest('[data-mx]')
    if (marketButton && model.view === 'market') {
      if (!busy && !redirect && !model.confirm)
        marketAction(model, marketButton, { paint, refresh, info, update })
      return
    }
    const catalogButton=e.target.closest('.arsenal [data-action]')
    if (catalogButton) return browse(catalogButton.dataset.action)
    const button = e.target.closest('[data-lobby]')
    if (!button || button.form) return
    act(button).catch((e) => info(e.message))
  })
  window.addEventListener('keydown', (e) => {
    if (indexOpen() || isAttributesOpen()) return
    if (model.view==='armory' && !e.metaKey && !e.altKey && !e.ctrlKey) {
      const key=galleryKey(display,e.code)
      if (key) {
        e.preventDefault()
        if (!e.repeat||e.code.startsWith('Arrow')) browse(key)
        return
      }
    }
    if (e.key === 'Escape' && !busy) {
      const statsButton = root.querySelector('[data-lobby="editStats"][aria-expanded=true]')
      if(statsButton && statsButton.offsetWidth) {
        statsButton.setAttribute('aria-expanded','false')
        statsButton.focus({preventScroll:true})
        return
      }
      if (model.confirm) {
        model.confirm = ''
        paint()
      } else if (model.view !== 'home')
        view(model.view === 'workshop' ? (model.editor.parent ? 'stash' : 'kit') : 'home')
    }
  })
  window.addEventListener('hashchange', () => {
    requestedKit = location.hash.match(/^#kit(?:=([1-5]))?$/)
    if (requestedKit && !model.data.room && !busy && model.view === 'home') {
      if (!model.data.user) model.login = true
      return accept({ ...model.data }, true)
    }
    const target = invitation()
    if (target && !model.data.room) {
      model.joinCode = target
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
  await poll()
  if (redirect) return
  loading.hidden = true
  if (location.search === '?cancelled') info('候场结束，尚未开始行动，带入装备已保留')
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
    const render = engine(canvas)
    stage = createStage(render, display, lobbyStage)
    stage.pageChanged()
    let catalog
    const draw = (dt) => {
      if (display.page === 'armory') {
        catalog ??= createGallery(render,display)
        catalog.draw(dt)
      } else stage.draw(dt)
    }
    draw(0.016)
    statusLine.remove()
    let last = performance.now()
    function frame(now) {
      if (redirect) return
      if (!document.hidden && now - last >= 1000 / 40) {
        draw(Math.min(0.1, (now - last) / 1000))
        last = now
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    window.ready = true
  } catch (error) {
    console.error(error)
    statusLine.textContent = '干员模型载入失败，请检查网络和 WebGL 2 后刷新'
  }
}
