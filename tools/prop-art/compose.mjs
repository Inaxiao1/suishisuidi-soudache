import { finishDrawing } from './linework.mjs'
import { Relief } from './relief.mjs'
import { sculpt } from './sculpt.mjs'
import { mainForms } from './long-forms.mjs'
import { denseForms } from './blocks.mjs'
import { panoramas } from './panoramas.mjs'
import { horizontal } from './horizontal.mjs'
import { small } from './small.mjs'
import { polish } from './polish.mjs'
import { additions, rigId } from '../../src/content/armoryExpansion.js'
import { registerStamp } from './registration.mjs'
import { refit } from './refit.mjs'
import { expand } from './expansion.mjs'
const originals = { ...small, ...sculpt, ...mainForms, ...denseForms, ...panoramas, ...horizontal }
export const studies = {
  ...originals,
  ...Object.fromEntries(additions.map(({ id, rig }) => [id, originals[rig]])),
}
export function drawing(id) {
  const p = new Relief(rigId(id))
  const draw = studies[id]
  if (!draw) return null
  draw(p)
  polish(p)
  finishDrawing(p)
  refit(p)
  if (id !== p.id) expand(p, id)
  return registerStamp(p.export())
}
