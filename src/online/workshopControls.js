import { selectedSkin, skinById } from '../content/weaponSkins.js'
import { stockLocked, workshopLocked } from './queue.js'
import { encodeKit, outfit, selectCopy, selectedCopies } from '../kit.js'
import { skinTarget, editorLook, startSlot, finishSlot, clearAssembly, setChoice, readEditor, firstOffer, slotOffers } from './editor.js'
import { saveCamera } from './preferences.js'
import { lookOf, lookQuote } from '../livery.js'
import { purchaseIds } from '../application/procurement.js'
import { slotsFor, parts, socket } from '../kitCatalog.js'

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
        e.look = e.panel === 'paint' ? editorLook(model) : null
        e.dyes = false
        break
      }
      case 'editSkinTab':
        e.dyes = button.dataset.tab === 'dyes'
        e.look = e.dyes ? { ...lookOf(profile), wornSkins: {} } : editorLook(model)
        break
      case 'editDefaults':
        saveCamera(parts[model.report.id].t)
        break
      case 'editSkin': {
        const weapon = model.report.id
        const id = button.dataset.skin
        if (id && skinById(id)?.weapon !== weapon) return
        e.look = { ...lookOf(profile), wornSkins: id ? { [weapon]: id } : {} }
        break
      }
      case 'editSkinSave': {
        const weapon = model.report.id
        const id = selectedSkin(e.look, weapon)
        if (model.locked || (id && !profile.career?.weaponSkins?.includes(id))) return
        const one = button.dataset.scope === 'copy'
        const uid = one ? skinTarget(model) : undefined
        if (one && !uid) return
        await update('reward', { kind: 'wearWeaponSkin', weapon, id, uid, revision },
          one ? '已应用到当前武器' : '已更新该型号的默认外观')
        return
      }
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
      case 'editCommit': {
        if (!e.slot || e.original || e.panel) return
        const { active: row, target, loose, reason } = slotOffers(model)
        if (reason || (target.gun ? workshopLocked(model) : stockLocked(model))) return
        const quote = { cost: row.cost ?? 0, orders: row.offer ? purchaseIds({ buys: [row.offer] }) : [], revision }
        if (loose) return update('workshop', { ...quote, loose: row.id })
        if (target.parent) {
          const changes = { [e.slot]: row.token || null }
          return update('workshop', { ...quote, parent: target.parent, changes })
        }
        // Never submit other previewed parts, a draft weapon or supplies here.
        const plan = outfit(profile)
        const index = row.uid ? profile.layout.stash.findIndex((at) => at.uid === row.uid) : undefined
        selectCopy(profile, plan, socket(target.gun, e.slot), parts[row.id]?.t ?? 0, index)
        return update('kit', { ...quote, code: encodeKit(plan), copies: selectedCopies(profile, plan) })
      }
      case 'editSave':
        if (e.slot || e.original || workshopLocked(model)) return
        if (!e.parent && !e.equipped) {
          e.applied = true
          model.draft = e.plan
          return view('kit')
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
