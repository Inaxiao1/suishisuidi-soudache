import { finishDrawing } from './linework.mjs'
import { Relief } from './relief.mjs'
import { sculpt } from './sculpt.mjs'
import { mainForms } from './long-forms.mjs'
import { denseForms } from './blocks.mjs'
import { panoramas } from './panoramas.mjs'
import { horizontal } from './horizontal.mjs'
import { small } from './small.mjs'
import { polish } from './polish.mjs'
export const studies = { ...small, ...sculpt, ...mainForms, ...denseForms, ...panoramas, ...horizontal }
export function drawing(id) {
  const p = new Relief(id)
  const draw = studies[id]
  if (!draw) return null
  draw(p)
  polish(p)
  finishDrawing(p)
  return p.export()
}
