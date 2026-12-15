import { createFitting } from './controller.js'
import { applyKit, outfit, previewKit } from '../kit.js'
import { writeTemplate } from '../planLibrary.js'
import { entries } from '../basin.js'
import { newPlayer } from '../rules.js'

// Local and online have the same draft, quote and action flow. Only the
// authority that verifies the ticket and writes the profile is different.
export function localFitting(root, state, { go, save, info, sound, locker }) {
  const raid = state.raid,
    q = raid.profile
  let draft, revision, inventory
  const stamp = () =>
    JSON.stringify([
      q.runs,
      q.gear,
      q.gearUids,
      q.condition,
      q.credits,
      q.showSpecial,
      q.collection,
      q.stash,
      q.prepared,
      q.secured,
      q.layout,
      q.levels,
    ])
  function sync() {
    const next = stamp()
    if (inventory !== next) {
      draft = outfit(q)
      inventory = next
      revision = (revision ?? 0) + 1
    }
    return revision
  }
  const fitting = createFitting(root, state, {
    profile: () => q,
    draft: () => draft,
    setDraft: (next) => {
      draft = next
    },
    revision: sync,
    offline: true,
    locked: () => !!q.pending,
    info,
    sound: () => sound.effect('menu'),
    navigate: (key) => {
      if (key === 'supplies') {
        state.supplyWorkshop = true
        go('loadout')
      } else go(key === 'home' ? 'ready' : key)
    },
    save: (body) => {
      if (!writeTemplate(q, body)) {
        info('保存失败，请检查名称和物资格位')
        return false
      }
      return save() !== 'conflict'
    },
    apply: (_, ticket, target) => {
      if (!applyKit(q, target, ticket)) {
        info('物资或报价有变化，请重新核对')
        return false
      }
      raid.p = Object.assign(newPlayer(q), entries[raid.entry], { dispatch: raid.manifest })
      sound.effect('equip')
      sync()
      return save() !== 'conflict'
    },
    edit: (plan, slot) => {
      state.fittingEdit = {
        start: structuredClone(plan),
        accept: (view) => {
          const { gear, pick, orderLife, refresh } = view
          const next = structuredClone({ ...plan, gear, pick, orderLife, refresh })
          const quote = previewKit(q, next)
          if (!quote?.refs) {
            info(quote?.report.reason || '当前配装无法使用，请检查随身容器')
            return
          }
          draft = next
          fitting.markDirty()
          go('loadout')
        },
      }
      locker.action('bench', slot || 'optic')
    },
  })
  return fitting
}
