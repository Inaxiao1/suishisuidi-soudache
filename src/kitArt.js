import { dressImages } from './fitting/dressImages.js'
import { renders } from './galleryIcons.js'
import { attachmentIcon } from './attachmentIcon.js'
import { baseSlot } from './kitCatalog.js'
import { equipment } from './content/equipment.js'

// Material finishes are independent of the quality tint on the slot.
const path = (d, fill, stroke = 'none', w = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
const line = (d, color, w = 1) => path(d, 'none', color, w)
let serial = 0

function materials() {
  const prefix = 'k' + (++serial).toString(36) + '_'
  let defs = ''
  function ramp(key, colors, axis = 'x2="56%" y2="100%"') {
    const id = prefix + key
    const stops = colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`)
    defs += `<linearGradient id="${id}" ${axis}>${stops.join('')}</linearGradient>`
    return `url(#${id})`
  }
  const dark = ramp('d', ['#747775', '#3b4041', '#242727', '#16181a', '#101214', '#393a38'])
  const alloy = ramp('a', ['#adaea6', '#565c5e', '#838887', '#3a3e3f', '#232629', '#141618', '#565958'], 'x2="8%" y2="100%"')
  const glass = ramp('g', ['#dfaa58', '#845331', '#344645', '#17282c', '#081016'], 'x2="24%" y2="100%"')
  const gloss = ramp('l', ['#ffffffa8', '#d8fcff30', '#9bd0f500'], 'x2="8%" y2="100%"')
  const graphite = ramp('p', ['#676760', '#393a37', '#292a27', '#181a19'])
  const sand = ramp('s', ['#c0ab84', '#907d5d', '#534637'])
  return { defs, dark, alloy, glass, gloss, graphite, sand }
}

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
  if (entry?.category === 'accessory') {
    const m = materials()
    return svg('120 92', `<defs>${m.defs}</defs>${attachmentIcon(slot, tier, m)}`)
  }
  return ''
}
