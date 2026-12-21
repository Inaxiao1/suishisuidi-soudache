import { dressImages } from './fitting/dressImages.js'
import { renders } from './galleryIcons.js'
import { attachmentRenders } from './attachmentRenders.js'
import { baseSlot } from './kitCatalog.js'
import { equipment } from './content/equipment.js'

// Material finishes are independent of the quality tint on the slot.
const path = (d, fill, stroke = 'none', w = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
const line = (d, color, w = 1) => path(d, 'none', color, w)
const svg = (size, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" class="kit-art" viewBox="0 0 ${size}" width="100%" height="100%" style="width:100%;height:100%;pointer-events:none" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`
export function kitArt(slot, tier = 0, catalog = equipment) {
  if (!Number.isInteger(tier) || tier < 0) return ''
  slot = baseSlot(slot)
  const photo = dressImages[slot]?.[tier - 1]
  if (photo) return svg('192 192', `<image width="192" height="192" href="data:image/webp;base64,${photo}"/>`)
  if (slot === 'weapon' || slot === 'sidearm') {
    const item = catalog.bySlot[slot][tier - 1]
    if (!item) return svg('120 92', line('M34 46H86', '#b5c5cd77', 3))
    const render = renders[item.designId]
    if (!render) {
      // An unpublished preview must never use artwork from a neighbouring item.
      const code = catalog.library[item.designId].code
      return svg(
        '120 92',
        `<text x="60" y="51" font-size="15" fill="#d6e4ef" text-anchor="middle">${code}</text>`,
      )
    }
    const [w, h] = slot === 'weapon' ? [200, 92] : [136, 108]
    return svg(w + ' ' + h, `<image width="${w}" height="${h}" href="data:image/webp;base64,${render}"/>`)
  }
  const entry = catalog.bySlot[slot]?.[tier - 1]
  if (entry?.category !== 'accessory') return ''
  const art = attachmentRenders[entry.id]
  if (!art) return ''
  const [w, h, webp] = art
  return svg(w + ' ' + h, `<image width="${w}" height="${h}" href="data:image/webp;base64,${webp}"/>`)
}
