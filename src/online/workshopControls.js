import { encodeKit, selectedCopies } from '../kit.js'
import { startSlot, finishSlot, clearAssembly, setChoice, readEditor, firstOffer } from './editor.js'
import { saveCamera } from './preferences.js'
import { lookOf, lookQuote } from '../livery.js'
import { purchaseIds } from '../application/procurement.js'
import { slotsFor, parts } from '../kitCatalog.js'

export function workshopControls(model, { view, paint, info, update, trial }) {
  function choose(token) {
    if (!setChoice(model, token)) return info('该选项无法使用')
    model.editor.candidate = token
  }
  function openSlot(slot, locate = false) {
    const report = readEditor(model)
    if (!slotsFor(parts[report.id].t).includes(slot)) return
    const e = model.editor
    if (e.slot === slot) {
      e.filter = 'all'
      e.filtersOpen = false
      return paint()
    }
    startSlot(e, slot)
    model.report = readEditor(model)
    const token = !locate && firstOffer(model)
    if (token) choose(token)
    paint()
  }
  function back() {
    const e = model.editor
    if (e.switching) e.switching = false
    else if (e.filtersOpen) e.filtersOpen = false
    else if (e.panel) {
      e.panel = ''
      e.paying = false
      delete e.look
    } else if (e.slot) finishSlot(e, false)
    else return view(e.returnView ?? (e.parent ? 'stash' : 'kit'), undefined, 'resume')
    paint()
  }
  async function action(id, button) {
    const e = model.editor
    const { profile, revision } = model.data
    if (id !== 'editBack' && id !== 'editFilter') e.filtersOpen = false
    switch (id) {
      case 'editBack':
        return back()
      case 'editPicker':
        if (model.report.changed && !e.switching) {
          e.switching = true
          break
        }
        return view('bench', undefined, e.returnView === 'bench' ? 'resume' : 'child')
      case 'editExpand':
        e.expanded = !e.expanded
        break
      case 'editSlot':
        return openSlot(button.dataset.part, button.hasAttribute('data-locate'))
      case 'editFilter':
        e.filtersOpen = !e.filtersOpen
        break
      case 'editFilterBy':
        e.filter = button.dataset.filter
        e.filtersOpen = false
        break
      case 'editCopy':
        choose(button.dataset.uid)
        e.filtersOpen = false
        break
      case 'editInstall':
        finishSlot(e, true)
        break
      case 'editClear':
        clearAssembly(model)
        break
      case 'editReset':
        finishSlot(e, false)
        e.changes = {}
        if (!e.parent) e.plan = structuredClone(e.basePlan ?? model.draft)
        break
      case 'editCompare':
        e.original = !e.original
        break
      case 'editStats':
        e.panel = e.panel === 'stats' ? '' : 'stats'
        break
      case 'editHome':
      case 'editPanel': {
        const tab = button.dataset.panel
        e.panel = tab === 'edit' || e.panel === tab ? '' : tab
        e.look = e.panel === 'paint' ? lookOf(profile) : null
        break
      }
      case 'editDefaults':
        saveCamera(parts[model.report.id].t)
        break
      case 'editLook': {
        const { key, index } = button.dataset
        if (key === 'finish') e.look.finish = Number(index) ? 'prism' : 'graphite'
        else e.look.livery[key] = Number(index)
        break
      }
      case 'editPaintSave':
        if (!model.locked && lookQuote(profile, e.look).unlocked) {
          if (
            (await update('inventory', { kind: 'look', look: e.look, revision }, '外观已应用')) &&
            model.editor === e
          ) {
            e.panel = ''
            delete e.look
            paint()
          }
        }
        return
      case 'editTrial':
        return trial()
      case 'editReview':
        e.panel = 'bill'
        e.paying = !!(e.parent || e.equipped)
        break
      case 'editSave':
        if (model.locked) return
        if (!e.parent && !e.equipped) {
          e.applied = true
          model.draft = e.plan
          return view('kit')
        }
        if (model.report.cost && (!e.paying || e.panel !== 'bill')) {
          e.paying = true
          e.panel = 'bill'
          break
        }
        if (!model.report.changed || !model.report.ready) return
        if (e.equipped) {
          return update(
            'kit',
            {
              code: encodeKit(e.plan),
              copies: selectedCopies(profile, e.plan),
              cost: model.report.cost,
              orders: purchaseIds(model.report),
              revision,
            },
            '已保存到当前装备',
          )
        }
        return update(
          'workshop',
          {
            parent: e.parent,
            changes: e.changes,
            cost: model.report.cost,
            orders: purchaseIds(model.report),
            revision,
          },
          '组合已存回原仓位',
        )
    }
    paint()
  }
  return { action, back, openSlot }
}
