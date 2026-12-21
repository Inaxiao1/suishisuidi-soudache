import { stockLocked } from './queue.js'
import { currency } from '../currency.js'
import { planEntries } from '../planLibrary.js'
import { encodeKit, previewKit } from '../kit.js'
import { socket, accessorySlots, partName, kitValue, gearId } from '../kitCatalog.js'
import { previewStored } from '../workshop.js'
import { editorGear } from './editor.js'

const title = (s) => String(s).replace(/[<>&"']/g, '')
const count = (gear) => accessorySlots.filter((k) => gear[k]).length
const current = (model) =>
  editorGear({ ...model, editor: { ...model.editor, original: false } }, model.report)
export function templateData(model) {
  const gear = current(model)
  return {
    weapon: gear.weapon,
    index: model.book.index,
    code: encodeKit({ gear }),
    name: model.book.name.trim(),
    revision: model.data.revision,
  }
}
export function libraryView(model) {
  const gear = current(model),
    weapon = gear.weapon
  const rows = planEntries(model.data.profile, weapon),
    { index, name, replace } = model.book
  const tab = rows[index]
  return `<div class="sw-modal"><section class="sw-library" role="dialog" aria-modal="true" aria-label="我的方案">
  <header class="sw-line"><h2>单件方案</h2><small>${partName('weapon', weapon)}</small></header>
  <div class="sw-templates">${rows
    .map(
      (entry, i) => `<button data-lobby="bookSlot" data-index="${i}" aria-pressed="${i === index}">
     <small>0${i + 1}</small><div><b>${entry ? title(entry.name) : '空方案位'}</b>
     <small>${entry ? partName('weapon', entry.gear.weapon) + '　·　' + count(entry.gear) + ' 件配件' : '可保存当前预览'}</small></div>
     <span>${entry ? '估值 ' + currency(kitValue(entry.gear)) : '＋'}</span></button>`,
    )
    .join('')}</div>
   <label>方案名称<input name="bookName" value="${title(name)}" maxlength="14" placeholder="输入名称，如 轻装探索"></label>
   <small>${replace ? '再次点击确认覆盖「' + title(tab.name) + '」。' : '只记录本型号的配件。载入时优先保留原件，再取库存，缺件列入补购。'} 保存或载入均不扣款。</small>
   <div class="sw-controls"><button class="sw-btn" data-lobby="cancel">返回</button>
   <button class="sw-btn" data-lobby="bookLoad" ${!tab ? 'disabled' : ''}>载入预览</button>
   <button class="sw-cta" data-lobby="bookSave" ${stockLocked(model) ? 'disabled' : ''}>${replace ? '确认覆盖' : tab ? '覆盖方案' : '保存方案'}</button></div></section></div>`
}

export function loadTemplate(model) {
  const q = model.data.profile,
    editor = model.editor
  const record = planEntries(q, current(model).weapon)[model.book.index]
  if (!record) return false
  return previewTemplate(q, editor, model.report, record.gear)
}

export function previewTemplate(q, editor, report, gear) {
  if (editor.parent) {
    const changes = {}
    for (const slot of accessorySlots) {
      const id = gearId(slot, gear[slot])
      if ((report.before[slot]?.id ?? '') === id) continue
      const i = q.stash.findIndex((value, i) => id === value && !q.layout.stash[i].locked)
      changes[slot] = !id ? null : i >= 0 ? q.layout.stash[i].uid : 'buy:' + id
    }
    if (!previewStored(q, editor.parent, changes)) return false
    editor.changes = changes
  } else {
    const next = structuredClone(editor.plan)
    for (const k of accessorySlots) {
      const key = socket(editor.gun,k)
      if (next.gear[key] !== gear[k] && next.pick) delete next.pick[key]
      next.gear[key] = gear[k]
    }
    if (!previewKit(q, next)) return false
    editor.plan = next
  }
  editor.original = false
  return true
}
