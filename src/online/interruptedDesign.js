import { encodeKit, decodeKit } from '../kit.js'
import { singleGear } from '../planLibrary.js'
import { editorGear, readEditor, finishSlot } from './editor.js'

// A tab-local wishlist only. No instance IDs, purchase orders or loadout changes
// cross a deployment. The editor resolves the design against post-raid stock.
const key = (id) => 'workshop.interrupted.' + id
export function rememberDesign(model) {
  if (model.view !== 'workshop' || !model.editor) return false
  try {
    const editor = structuredClone(model.editor)
    // Opening a slot automatically highlights an offer. Only keep staged parts.
    if (editor.slot) finishSlot(editor, false)
    editor.original = false
    const report = readEditor({ ...model, editor })
    if (!report?.changed) return false
    const gear = editorGear({ editor }, report)
    sessionStorage.setItem(key(model.data.user.id), encodeKit({ gear }))
    return true
  } catch {
    // Storage may be unavailable inside an embedded browser. Never block entry.
    return false
  }
}

export function interruptedDesign(id) {
  try {
    const plan = decodeKit(sessionStorage.getItem(key(id)))
    if (plan?.gear.weapon) return singleGear(plan.gear)
  } catch {
    return null
  }
}

export function clearDesign(id) {
  try {
    sessionStorage.removeItem(key(id))
  } catch {
    // Loss of storage access does not invalidate the restored preview.
  }
}
