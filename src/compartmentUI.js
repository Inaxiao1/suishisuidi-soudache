import { slotCount } from './compartments.js'

export const usageText = (zone, used) => `已用 ${used} 格，共 ${slotCount(zone)} 格`

// Both the small capacity view and the drag targets come from the collision areas.
const areaCSS = ({ x, y, w, h }) => `${y + 1}/${x + 1}/span ${h}/span ${w}`
export const sections = (d) =>
  (d.sections ?? [])
    .map((r) => `<i aria-hidden="true" class="ft-bin" style="grid-area:${areaCSS(r)}"></i>`)
    .join('')
export const dividers = (d) =>
  (d.sections ?? [])
    .map(
      ({ x, y, w, h }) =>
        `<i aria-hidden="true" class="op-section" style="--x:${x};--y:${y};--w:${w};--h:${h}"></i>`,
    )
    .join('')
