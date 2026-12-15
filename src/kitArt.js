import { renders } from './galleryIcons.js'
import { attachmentIcon } from './attachmentIcon.js'
import { equipment } from './content/equipment.js'

// Color denotes quality. Keep the textile color neutral and vary the silhouette,
// so adjacent grades are still distinguishable without the inventory backdrop.
const pigments = [
  ['#ced4d4', '#9ba3a7', '#5e696d', '#394446', '#596165', '#353e40'],
  ['#e3e6de', '#d5d9d8', '#a5aeac', '#4c5557', '#808481', '#545752'],
  ['#d7e1ca', '#94bf8a', '#658661', '#405a39', '#727c5e', '#434b37'],
  ['#d1dfed', '#88b5dc', '#527fa7', '#2c4b68', '#657786', '#3e505a'],
  ['#e6dcee', '#bdabd8', '#7f73a1', '#493e69', '#706c77', '#46434f'],
  ['#f4e7ca', '#ddba72', '#b68d41', '#685022', '#9a896a', '#665b48'],
  ['#f3d4ce', '#d97d6d', '#9f5148', '#5f332e', '#585657', '#333338'],
]
const edge = '#b1ced8'
const ink = '#101b25'
const path = (d, fill, stroke = 'none', w = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
const line = (d, color, w = 1) => path(d, 'none', color, w)
const rect = (x, y, w, h, fill, r = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const wrap = (transform, art) => `<g transform="${transform}">${art}</g>`
const pair = (art) => art + wrap('translate(120 0) scale(-1 1)', art)
const times = (n, step) => Array.from({ length: n }, (_, i) => step(i)).join('')
let serial = 0

function materials(tier, grade = tier) {
  const [rim, hi, mid, shade, cloth, base] = pigments[grade] || pigments[0]
  const prefix = 'k' + (++serial).toString(36) + '_'
  let defs = ''
  function ramp(key, colors, axis = 'x2="56%" y2="100%"') {
    const id = prefix + key
    const stops = colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`)
    defs += `<linearGradient id="${id}" ${axis}>${stops.join('')}</linearGradient>`
    return `url(#${id})`
  }
  const dark = ramp('d', ['#53616b', '#26313a', '#121c25', '#2a3840'])
  const alloy = ramp('a', ['#d5e1e2', '#6b818d', '#414e57', '#212d36', '#536a77'])
  const foil = ramp('f', [rim, hi, mid, shade, mid], 'x2="90%" y2="56%"')
  const fabric = ramp('b', ['#9ba5a8', cloth, base, '#1b262e'])
  const glass = ramp('g', [hi, mid, shade, '#0a1523', base], 'x2="24%" y2="100%"')
  const gloss = ramp('l', ['#ffffffa8', '#d8fcff30', '#9bd0f500'], 'x2="8%" y2="100%"')
  return { tier, defs, rim, hi, mid, shade, cloth, base, dark, alloy, foil, fabric, glass, gloss }
}

function gradeTabs(m, x, y, n, unit = 3) {
  return wrap(
    `translate(${x} ${y})`,
    rect(-2, -1, unit * n + 4, 7, ink, 1) + times(n, (i) => rect(i * unit, 0, unit - 0.9, 5, m.hi, 0.4)),
  )
}

function helmet(m) {
  const { tier: t, rim, hi, mid, shade, alloy, dark, fabric, cloth, foil, glass, gloss } = m
  const cap = [
    'M15 55 18 36 Q26 9 57 11 Q89 10 97 37 L106 40 94 46 56 47 42 63 20 62Z',
    'M14 54 Q15 13 52 12 Q91 9 98 38 L109 41 98 45 60 47 40 63 19 60Z',
    'M14 57 Q13 12 54 9 Q91 7 99 37 L105 39 97 44 56 45 39 61 22 63Z',
    'M12 61 15 36Q19 11 53 7Q86 6 98 31L105 39 100 43 59 46 43 65 24 66Z',
    'M13 61 13 35 23 22Q38 4 59 7 Q87 8 99 33L107 38 102 44 60 47 41 64 17 62Z',
    'M12 63 13 35 22 21 36 12 43 7 66 6 83 11 95 23 101 34 108 39 101 44 55 48 42 68 18 66Z',
    'M12 65 12 36 19 24 27 21 34 10 52 5 76 7 88 12 101 30 104 39 96 45 58 48 41 69 18 69Z',
  ][t]
  const chin =
    t >= 5
      ? path('M51 64 68 65 91 61 94 65 84 81 70 86 51 78Z', fabric, ink, 2) +
        path('M57 69 73 71 90 64 85 75 70 82 60 79Z', dark, cloth) +
        line('M62 73 70 76 85 69', hi, 1.4) +
        (t === 6 ? line('M65 78 71 80 83 75', mid, 2) : '')
      : ''
  const visor =
    t >= 3
      ? path(
          t === 6 ? 'M51 38 101 36 104 60 94 69 63 70 50 61Z' : 'M52 39 99 38 97 57 91 61 79 58 72 63 51 60Z',
          dark,
          ink,
          2,
        ) +
        path(
          t === 6 ? 'M59 41 98 40 100 59 92 65 67 66 56 58Z' : 'M58 43 96 41 93 55 90 57 79 54 69 60 57 57Z',
          glass,
          cloth,
          1.4,
        ) +
        path('M57 45 96 41 91 50 60 54Z', gloss) +
        line('M61 47 94 44 M75 46 69 53 M82 46 79 50', '#c5d0d788', 1.1)
      : ''
  return (
    path('M25 54 41 39 92 40 94 49 62 50 44 57 33 67 27 65Z', ink, ink, 1) +
    line('M21 50 39 70 68 81 86 80 51 43', ink, 6) +
    line('M22 50 39 69 68 80 84 80 51 43', '#646f71', 2.6) +
    rect(62, 76, 12, 7, alloy, 1) +
    rect(64, 78, 8, 3, ink, 1) +
    chin +
    visor +
    path(cap, fabric, ink, 2.4) +
    path('M20 44Q25 11 58 11L76 14 94 34 60 38 41 45Z', gloss) +
    line('M20 37Q27 12 56 11 L73 13 M14 51 14 59 20 61', edge, 1.4) +
    path('M31 31Q45 10 68 13L78 18 55 16 39 31Z', cloth) +
    line('M69 13Q82 17 89 33 M67 14Q80 19 85 32', '#202b33cc', 1.3) +
    (t >= 2
      ? path('M15 42 34 34 56 34 62 39 55 48 44 49 35 56 14 54Z', dark, ink, 1.7) +
        path('M18 42 37 36 54 36 54 41 34 43 25 50 18 49Z', fabric) +
        times(4, (i) => line(`M${34 + i * 5} 39l-3 4`, ink, 2)) +
        dot(20, 46, 2, alloy) +
        dot(54, 39, 2, alloy)
      : '') +
    path('M54 36 93 33 103 39 99 42 57 45Z', dark, ink, 1.2) +
    line('M61 38 95 35 M57 44 95 41', rim, 1.2) +
    line('M64 40 90 38', mid, 1.5) +
    (t >= 4
      ? path('M35 13 46 7 72 9 81 16 66 12 46 12 29 24 21 28Z', dark) +
        path('M52 14 66 14 74 19 58 31 38 30Z', fabric, cloth) +
        times(3, (i) => line(`M${53 + i * 5} 19l-6 8`, '#212b2d', 1.7)) +
        path('M91 26 96 24 101 30 101 37 92 35Z', alloy, ink, 1.1)
      : '') +
    (t >= 2
      ? path('M34 42 49 40 57 48 55 66 47 74 33 70 26 54Z', alloy, ink, 2) +
        path('M34 45 47 44 53 51 51 64 46 70 35 67 30 52Z', fabric, ink) +
        path('M36 47 47 47 50 53 48 63 38 66 34 58Z', dark) +
        line('M33 49 36 45 45 44 M35 66 44 70', hi, 1.5) +
        times(3, (i) => line(`M38 ${54 + i * 3}l9-1`, cloth, 1.2))
      : '') +
    (t > 0 ? gradeTabs(m, 62, 25, t, 3.5) : '') +
    (t >= 5 ? path('M16 53 24 50 27 62 24 69 17 67Z', fabric, ink, 1.4) + line('M20 55v9', mid, 2) : '')
  )
}

function vest(m) {
  const { tier: t, cloth, hi, mid, dark, fabric, ink: unused, alloy, foil, rim } = m
  const wide = t >= 4
  const strap = t >= 3
  const center =
    t >= 5
      ? 'M31 29 41 24 49 28 71 28 79 24 89 29 91 60 85 84H35L29 60Z'
      : 'M33 29 44 26 50 31 70 31 76 26 87 29 87 74 81 81 39 81 33 74Z'
  return (
    path('M29 13 41 9H79L91 13 80 52H40Z', dark, ink, 2) +
    path('M42 12H78L70 29H50Z', ink) +
    pair(
      path('M24 13 41 6 51 30 60 33V83H37L21 77 18 49 26 38Z', fabric, ink, 2.4) +
        path('M25 12 40 7 46 24 41 32 27 31Z', dark, cloth) +
        path('M28 14 38 10 42 23 30 26Z', fabric, ink) +
        line('M30 15 37 13M32 21 39 19 M19 48 21 72', rim, 1.2) +
        path('M18 46 34 42 35 79 21 75Z', dark, ink, 1.8) +
        times(3, (i) => line(`M22 ${51 + i * 9}l11 1`, cloth, 5)) +
        (strap
          ? path('M24 21 44 17 47 24 26 28Z', alloy, ink, 1.1) + path('M28 22 41 20 42 22 29 25Z', ink)
          : '') +
        (wide
          ? path('M26 12 16 16 8 34 22 39 30 32Z', fabric, ink, 2) +
            path('M25 17 19 19 12 32 21 35 26 29Z', dark) +
            line('M14 27 20 18 24 17', rim, 1.3) +
            line('M15 31 21 33 24 27', mid, 2.1)
          : '') +
        (t >= 5 ? path('M9 35 23 41 21 48 7 42Z', dark, ink, 1.6) + line('M11 38 19 42', cloth, 2.2) : ''),
    ) +
    path(center, fabric, ink, 2.1) +
    line('M35 38V72L40 78H80L85 72V38', cloth, 1.2) +
    line('M35 31 43 29 51 34 69 34 76 29 85 31', rim, 1.3) +
    rect(38, 36, 44, 13, dark, 2) +
    rect(42, 39, 36, 7, ink, 1) +
    times(4, (i) => rect(44 + i * 8, 41, 6, 3, cloth, 0.4)) +
    (t > 0 ? gradeTabs(m, 60 - 2 * t, 27, t, 4) : '') +
    times(
      3,
      (i) =>
        rect(36, 51 + i * 9, 48, 7, dark, 1.6) +
        times(6, (j) => rect(37 + j * 8, 52 + i * 9, 6, 4, fabric, 0.6)),
    ) +
    (t >= 2 ? pair(path('M23 57 31 57 32 77 24 75Z', fabric, ink) + line('M25 61 30 62', hi, 1.6)) : '') +
    (t >= 3
      ? pair(
          rect(36, 52, 6, 23, dark) +
            rect(37, 52, 3, 19, fabric) +
            rect(35, 59, 8, 6, alloy) +
            rect(36, 60, 6, 3, ink),
        )
      : '') +
    (t >= 5 ? pair(pouch(m, 44, 52, 16, 27)) : '') +
    (t === 6
      ? pair(path('M36 11 44 3 53 4 48 18Z', fabric, ink, 1.6) + line('M39 10 44 6 50 6', hi, 1.2)) +
        pair(path('M38 78 54 78 60 81 60 88 41 87Z', dark, ink) + line('M41 82 55 83', mid, 2))
      : '')
  )
}
function pouch(m, x, y, width, height) {
  const { dark, fabric, foil, cloth } = m
  const w = width,
    h = height
  return wrap(
    `translate(${x} ${y})`,
    rect(0, 0, w, h, ink, 3) +
      rect(1.8, 2, w - 3.6, h - 4, fabric, 2) +
      path(`M2 8H${w - 2}L${w - 3} ${h / 2 + 3}L${w / 2} ${h / 2 + 7} 3 ${h / 2 + 3}Z`, dark) +
      path(`M2 3H${w - 2}V${h / 2}L${w / 2} ${h / 2 + 3} 2 ${h / 2}Z`, fabric, cloth) +
      line(`M3 3H${w - 3}M3 ${h - 7}l${w - 7} 1`, '#ffffff59') +
      rect(w / 2 - 3.5, 1, 7, h - 6, '#17232ad9') +
      rect(w / 2 - 3.5, 2, 7, h / 2 - 3, foil) +
      rect(w / 2 - 4, h / 2, 8, 5, '#9cabae') +
      rect(w / 2 - 2.5, h / 2 + 1, 5, 2.6, ink),
  )
}

function rig(m) {
  const { tier, rim, hi, mid, dark, alloy, foil, fabric } = m
  return (
    pair(
      line('M34 13 76 45', ink, 10) +
        line('M34 13 76 45', dark, 6) +
        line('M33 11 64 34', '#657683', 1.1) +
        path('M22 52 26 13Q28 5 41 8L49 12 43 20 40 38 52 45 44 54Z', fabric, ink, 2.3) +
        line('M26 29 29 13Q32 6 43 10M32 40 40 15', edge, 1.2) +
        path('M27 36 30 14 37 13 34 38Z', dark, ink) +
        path('M28 34 31 14 36 13 32 36Z', foil) +
        wrap('rotate(8 31 27)', rect(24, 23, 16, 8, alloy, 1) + rect(26, 25, 12, 4, ink, 1)) +
        line('M26 33H36', rim, 1.1),
    ) +
    path('M13 45 32 41 42 36H78L88 41 107 45 105 72 89 81 31 81 15 72Z', dark, ink, 2.2) +
    path('M32 48 44 36H76L88 48 84 61H36Z', fabric, '#6a7a7f') +
    pair(
      path('M13 45 30 41V78L14 72Z', fabric, ink) +
        times(3, (i) => line(`M16 ${50 + i * 8}h12`, ink, 3)) +
        (tier !== 0 ? wrap('rotate(-8 20 60)', pouch(m, 8, 46, 17, 31)) : '') +
        (tier > 1 ? path('M9 46 7 38 23 36 24 44Z', foil, ink) : '') +
        line('M38 45 47 43', hi, 1.8),
    ) +
    rect(48, 37, 24, 14, dark, 3) +
    rect(50, 40, 20, 7, ink) +
    line('M53 43H67', hi, 2) +
    times(tier === 3 ? 4 : 3, (i) => {
      const w = tier === 3 ? 17 : 22
      return pouch(m, 60 - (tier === 3 ? 34 : 33) + i * w, 49, w, 35)
    }) +
    pair(line('M33 78h7', mid, 1.4))
  )
}

function pack(m) {
  const { tier, hi, rim, mid, fabric, dark, foil, alloy, glass, gloss, cloth } = m
  return (
    line('M46 19Q46 4 56 6H66Q72 6 72 18', dark, 6) +
    line('M47 11Q48 4 58 5H66Q71 6 71 12', edge, 1.3) +
    path('M35 13H80Q91 13 93 30V76Q93 86 82 86H34Q25 86 25 72V30Q25 17 35 13Z', fabric, ink, 2.2) +
    pair(
      path('M30 24 21 26 20 67 32 76Z', dark, ink, 2) +
        wrap('rotate(-4 23 60)', pouch(m, 14, 45, 18, 34)) +
        (tier > 0 ? path('M29 41 20 42 19 26 25 23 31 25Z', foil, ink) : '') +
        line('M23 38 24 28', '#d3e9ef99', 1.6),
    ) +
    path('M37 18Q60 12 83 18L88 37V77Q88 84 80 86H40Q32 85 32 77V37Z', dark, ink, 2) +
    rect(35, 37, 50, 45, fabric, 6) +
    rect(41, 49, 38, 29, dark, 5) +
    rect(43, 51, 34, 25, fabric, 4) +
    line('M46 55H74M46 67H74M47 72H73', '#16232a', 2.5) +
    line('M46 53H74M46 65H74M47 70H73', '#94a6b3') +
    line('M48 57v4', hi, 2.5) +
    path('M31 22Q31 14 41 13H80Q89 14 89 22L85 39 74 45H46L35 39Z', fabric, ink, 2) +
    path('M34 23Q35 15 42 15H78L86 19 83 28 38 30Z', gloss) +
    path('M38 33 47 41H73L83 33 80 39 73 43H47L37 38Z', foil) +
    rect(47, 19, 26, 20, glass, 5) +
    rect(49, 21, 22, 16, ink, 2) +
    rect(51, 23, 18, 12, fabric, 1) +
    line('M53 26H67M53 29H67M53 32H61', rim, 1.3) +
    pair(
      rect(36, 16, 8, 60, dark) +
        rect(37, 17, 5, 24, foil) +
        rect(35, 37, 10, 9, alloy) +
        rect(37, 39, 6, 5, ink) +
        line('M38 18V32M38 50V71', rim, 0.9) +
        line('M42 52V75', cloth, 1.3),
    ) +
    (tier > 1
      ? rect(24, 72, 72, 15, dark, 6) +
        rect(26, 73, 68, 12, fabric, 5) +
        line('M30 75H90', edge) +
        pair(rect(34, 72, 9, 15, ink) + rect(36, 73, 5, 10, foil))
      : '') +
    (tier === 3 ? path('M50 56 60 59 70 56 60 64Z', mid, hi) : '')
  )
}

// Inventory glyphs. Small cards show a capacity counter, wave or support mark.
function meter(m) {
  const { tier: t, alloy, cloth, hi, dark, fabric, foil } = m
  const zero = t === 0
  const count = ['—', 35, 40, 50][t]
  const active = [0, 3, 4, 6][t]
  return wrap(
    'rotate(-8 60 46)',
    path('M28 17 35 10 83 10 92 17 92 76 85 82 34 82 28 76Z', alloy, ink, 2) +
      rect(32, 15, 56, 63, dark, 4) +
      rect(35, 19, 50, 44, fabric, 2) +
      rect(37, 21, 46, 39, ink, 1) +
      times(6, (i) => rect(37 + i * 8, 66, 6, 7, i < active ? hi : cloth, 1)) +
      line('M34 14H84M37 76H83', cloth, 1) +
      `<text x="60" y="50" font-family="Arial,sans-serif" font-weight="800" text-anchor="middle" fill="${zero ? '#c6ced0' : hi}" font-size="32">${count}</text>`,
  )
}
function signal(m) {
  const { tier: t, hi, dark, fabric, alloy, foil } = m
  const data = t === 2 ? [4, 12, 22, 9, 4, 8, 5, 2, 1] : [5, 13, 6, 16, 21, 12, 4, 7, 3]
  return wrap(
    'rotate(-8 60 46)',
    path('M11 29 18 19 98 19 109 26 109 61 101 71 21 71 11 65Z', alloy, ink, 2.4) +
      rect(14, 23, 92, 44, dark, 6) +
      rect(19, 27, 82, 36, fabric, 3) +
      rect(22, 29, 76, 32, ink, 2) +
      line('M24 45H97', '#34424d', 1) +
      times(data.length, (i) => line(`M${28 + 8 * i} ${45 - data[i] * 0.67}v${data[i] * 1.34}`, hi, 3.4)) +
      rect(34, 65, 52, 3, foil) +
      times(2, (i) => dot(17 + i * 86, 45, 1.7, hi)),
  )
}
function support(m) {
  const { hi, dark, alloy, fabric } = m
  return wrap(
    'rotate(-8 60 46)',
    path('M15 25 30 12H90L105 25 105 66 94 80H25L15 65Z', alloy, ink, 2.3) +
      rect(20, 17, 80, 58, dark, 8) +
      rect(25, 22, 70, 48, fabric, 4) +
      rect(28, 25, 64, 42, ink, 2) +
      line('M35 58H85M40 58V49L52 33H68L80 49V58', hi, 3.8) +
      line('M52 33H68 M54 49H66', hi, 3.3) +
      times(2, (i) => rect(36 + i * 36, 57, 12, 3, alloy)),
  )
}
const shapes = { mag: meter, muzzle: signal, support, helmet, vest, rig, pack }
const grade = { rig: [0, 1, 3, 5], pack: [0, 1, 3, 5], mag: [0, 2, 3, 4], muzzle: [0, 3, 4], support: [0, 3] }
const svg = (size, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" class="kit-art" viewBox="0 0 ${size}" width="100%" height="100%" style="width:100%;height:100%;pointer-events:none" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`
export function kitArt(slot, tier = 0, catalog = equipment) {
  if (!Number.isInteger(tier) || tier < 0) return ''
  if (slot === 'weapon' || slot === 'sidearm') {
    const item = catalog.bySlot[slot][tier - 1]
    if (!item) return svg('120 92', line('M34 46H86', '#b5c5cd77', 3))
    const render = renders[item.designId]
    if (!render) {
      // An unpublished preview must never use artwork from a neighbouring item.
      const code = catalog.library[item.designId].code
      return svg('120 92', `<text x="60" y="51" font-size="15" fill="#d6e4ef" text-anchor="middle">${code}</text>`)
    }
    const [w, h] = slot === 'weapon' ? [200, 92] : [136, 108]
    return svg(w + ' ' + h, `<image width="${w}" height="${h}" href="data:image/webp;base64,${render}"/>`)
  }
  const entry=catalog.bySlot[slot]?.[tier-1]
  if(entry?.category==='accessory'){
    const m=materials(tier,4)
    return svg('120 92',`<defs>${m.defs}</defs>${attachmentIcon(slot,tier,m)}`)
  }
  if (!Object.hasOwn(shapes, slot)) return ''
  const quality = grade[slot] ? grade[slot][tier] : tier
  if (!pigments[quality]) return ''
  const m = materials(tier, quality)
  return svg('120 92', `<defs>${m.defs}</defs>${shapes[slot](m)}`)
}
