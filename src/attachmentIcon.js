// Original inventory illustrations. The rarity stripe belongs to the card.
// The same small artwork is used in the pack, catalogue and both editors.
export function attachmentIcon(slot, t, m) {
  const { alloy, dark, glass, gloss } = m
  const ink = '#10171b',
    graphite = '#3f484a',
    edge = '#a3afb1',
    sand = '#a38d69'
  const rect = (x, y, w, h, c, r = 2) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}" stroke="#11191c" stroke-width="1.1"/>`
  const path = (d, c) =>
    `<path d="${d}" fill="${c}" stroke="#13191c" stroke-width="1.5" stroke-linejoin="round"/>`
  const line = (d, c = edge, w = 1) =>
    `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`
  const oval = (x, y, rx, ry, c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`
  const ring = (x, y, r, c) => oval(x, y, r, r, c)
  const bolt = (x, y) =>
    ring(x, y, 3.4, ink) + ring(x, y, 2.25, alloy) + line(`M${x - 1} ${y + 1}l2 -2`, ink, 1)
  const ribs = (n, x, y, w, h, dx, dy = 0, c = dark) =>
    Array.from({ length: n }, (_, i) => rect(x + dx * i, y + dy * i, w, h, c, 1)).join('')
  const face = (x, y, w, h) =>
    oval(x, y, w + 2, h + 2, ink) +
    oval(x, y, w, h, alloy) +
    oval(x, y, w - 2, h - 2, dark) +
    oval(x, y, w - 4, h - 4, glass) +
    oval(x - 1, y - h * 0.31, w * 0.36, h * 0.31, gloss)
  const base =
    rect(25, 61, 69, 12, dark) +
    path('M21 61L29 55H88L96 61V64H21Z', alloy) +
    bolt(33, 65) +
    bolt(84, 65) +
    line('M40 68H76', '#838c8b')
  const red = (x, y, r) =>
    ring(x, y, r + 2, '#e85b3345') + ring(x, y, r, '#ff654a') + ring(x - 0.4, y - 0.5, r * 0.38, '#ffeaca')
  let a = '',
    angle = -14
  const side = slot === 'sideSight'
  if (side || slot === 'optic') {
    const n = side ? [0, 1, 2, 5][t] : t
    if (n === 1 || n === 5) {
      const top = n === 5 ? 14 : 22
      a =
        base +
        path(`M30 58 L35 ${top + 9} Q39 ${top - 5} 65 ${top} L77 ${top + 8} L86 57Z`, dark) +
        path(`M43 55 L45 ${top + 11} Q46 ${top + 3} 65 ${top + 6} L72 ${top + 12} L77 55Z`, glass) +
        path(`M46 ${top + 14} L54 ${top + 8} L65 ${top + 10} L46 44Z`, gloss) +
        line(`M35 47L39 ${top + 10}Q44 ${top - 1} 64 ${top + 2}`) +
        rect(31, 51, 55, 8, graphite) +
        red(59, 39, 2.5) +
        bolt(38, 55)
      if (n === 5) a += rect(21, 46, 13, 12, alloy) + bolt(28, 51)
    } else if (n === 2) {
      a =
        base +
        path('M15 55V44H27V23L36 13H77L91 24V54L84 59H19Z', alloy) +
        path('M28 26L36 15H52L43 25V52L34 55H23Z', dark) +
        rect(44, 18, 44, 39, ink, 7) +
        rect(48, 22, 36, 30, glass, 5) +
        path('M51 32L55 24H75L51 42Z', gloss) +
        line('M69 36a7 7 0 1 0 0 .1 M62 26V30 M62 42V46 M52 36H56 M68 36H72', '#ff7655', 1.5) +
        red(62, 36, 1.4) +
        rect(13, 41, 24, 14, dark) +
        bolt(24, 47) +
        line('M38 15H76')
    } else {
      const wide = n === 6,
        x = wide ? 101 : n === 4 ? 94 : 83
      a =
        base +
        rect(36, 46, 41, 12, graphite) +
        rect(13, 30, x - 10, 20, alloy) +
        rect(9, 26, 23, 28, dark, 4) +
        ribs(3, 11, 26, 3, 28, 5, 0, graphite) +
        rect(39, 25, 24, 30, dark) +
        rect(43, 16, 17, 11, alloy) +
        rect(42, 16, 19, 5, graphite) +
        ring(51, 40, 10, ink) +
        ring(51, 40, 8, alloy) +
        ring(51, 40, 6, dark) +
        line('M48 40H54') +
        path(`M65 30L${x - 11} ${wide ? 17 : 21}H${x}V${wide ? 63 : 59}H${x - 11}L65 50Z`, dark) +
        face(x, 40, wide ? 13 : 12, wide ? 23 : 19) +
        line('M33 31H38 M65 31H67')
      if (n === 4) a += path('M31 46V13H35L42 28V46Z', alloy) + bolt(36, 35)
      if (n === 3) a += rect(28, 20, 12, 9, alloy) + bolt(34, 24)
    }
    if (side) a += path('M40 72H60L47 85H24Z', alloy) + bolt(37, 80)
    angle = side ? -22 : -10
  } else if (slot === 'muzzle') {
    const long = t < 3
    const x = long ? 102 : 87,
      y = long ? 42 : 47
    a =
      rect(long ? 11 : 26, y - 12, 32, 24, alloy) +
      ribs(3, long ? 17 : 29, y - 13, 4, 26, 6) +
      rect(long ? 33 : 44, y - 17, x - (long ? 33 : 44), 34, dark, 5) +
      face(x, y, 10, 17) +
      oval(x, y, 6, 12, ink) +
      line(long ? 'M38 27H98' : 'M51 32H83', edge)
    if (t === 1) a += ribs(4, 35, y - 17, 3, 34, 4) + rect(75, y - 13, 13, 2, '#d2d3c7', 0)
    if (t === 2) a += ribs(6, 41, y - 17, 5, 34, 8, 0, alloy) + rect(37, 40, 55, 8, dark)
    if (t === 3) a += ribs(3, 49, y - 10, 9, 19, 12, 0, ink)
    if (t === 4) a += ribs(3, 49, y - 11, 31, 5, 0, 8, ink)
  } else if (slot === 'mag') {
    if (t === 3)
      a =
        rect(44, 7, 34, 21, dark) +
        ring(59, 51, 34, ink) +
        ring(59, 51, 32, alloy) +
        ring(59, 51, 28, dark) +
        ring(59, 51, 18, graphite) +
        ring(59, 51, 13, ink) +
        bolt(59, 27) +
        bolt(59, 75) +
        bolt(34, 52) +
        bolt(84, 52)
    else
      a =
        path(
          t === 1 ? 'M37 8H75Q71 48 92 73L52 83Q35 52 37 8Z' : 'M37 5H75Q65 42 97 70L53 86Q30 56 37 5Z',
          alloy,
        ) +
        path('M40 14H69Q65 49 86 70L56 78Q38 50 40 14Z', dark) +
        line('M50 23Q47 48 62 69M60 23Q58 45 72 67', '#697575', 4) +
        rect(34, 9, 42, 9, graphite)
    a +=
      rect(45, 39, 31, 20, ink, 3) +
      `<text x="60.5" y="54" text-anchor="middle" fill="#f0e9d8" font-size="16" font-weight="700">${[0, 35, 40, 50][t]}</text>`
  } else if (slot === 'stock') {
    a =
      rect(11, 25, 72, 16, alloy) +
      path('M28 22H91L100 33V74H85L43 45H25Z', dark) +
      rect(89, 23, 14, 53, graphite, 4) +
      ribs(6, 92, 29, 10, 3, 0, 7) +
      path(
        t === 1 ? 'M49 33H83V59Z' : t === 2 ? 'M29 37L41 47H81V54L85 59V32H29Z' : 'M36 39H79V48H53Z',
        t === 2 ? alloy : ink,
      ) +
      rect(34, 18, 51, 12, t === 3 ? sand : alloy) +
      bolt(43, 24) +
      bolt(80, 37)
  } else if (slot === 'support') {
    a =
      path('M50 32L60 37L27 80H13Z M69 32L58 37L91 80H105Z', alloy) +
      rect(46, 11, 29, 27, dark) +
      ring(60, 32, 13, ink) +
      ring(60, 32, 10, alloy) +
      bolt(60, 32) +
      rect(39, 9, 42, 10, dark) +
      rect(10, 76, 19, 7, dark) +
      rect(90, 76, 19, 7, dark)
    if (t === 2) a += rect(30, 50, 16, 7, graphite) + rect(73, 50, 16, 7, graphite)
    if (t === 3) a += rect(49, 41, 22, 33, dark) + ribs(5, 48, 41, 24, 4, 0, 6)
    angle = -6
  } else if (slot === 'frontGrip' || slot === 'rearGrip') {
    const front = slot === 'frontGrip'
    a = rect(29, 11, 59, 14, alloy) + bolt(37, 18) + bolt(78, 18)
    if (front && t === 2)
      a += path('M18 24H99V37H87L48 68L17 42Z', dark) + path('M43 32H77L48 57L29 36Z', graphite)
    else {
      a +=
        path(front ? 'M37 24H74L65 78H33Z' : 'M38 24H73L89 74L57 82L39 39Z', dark) +
        rect(37, 24, 36, 9, graphite)
      a += ribs(5, 42, 37, 23, 4, front ? -1 : 2.7, 7, t === 1 ? graphite : t === 2 ? alloy : sand)
      if (t === 3) a += ring(55, 25, 12, alloy) + bolt(55, 25)
    }
  } else if (slot === 'device' || (slot.endsWith('Rail') && slot !== 'topRail')) {
    if (slot === 'device' || (slot === 'rightRail' && t === 2)) {
      const color = ['', '#f65742', '#81ea86', '#53b0ff'][t]
      a =
        rect(14, 25, 80, 41, dark, 6) +
        rect(21, 21, 46, 10, graphite) +
        rect(21, 32, 43, 24, alloy) +
        ribs(3, 25, 37, 3, 14, 8) +
        rect(64, 29, 38, 38, graphite, 7) +
        ring(78, 42, 11, ink) +
        ring(78, 42, 7, glass) +
        ring(94, 55, 8, ink) +
        ring(94, 55, 4, color) +
        bolt(22, 60)
    } else
      a =
        rect(12, 35, 84, 22, alloy) +
        rect(35, 24, 41, 40, dark) +
        ribs(3, 40, 28, 5, 31, 9) +
        rect(75, 26, 25, 37, graphite) +
        face(99, 44, 12, 19) +
        bolt(45, 41)
    if (slot !== 'device') a += rect(16, 29, 10 + t * 5, 8, t === 1 ? graphite : t === 2 ? alloy : sand)
  } else if (slot === 'mount') {
    a =
      path('M15 24H103V39H87V57H98V68H17V57H30V39H15Z', alloy) +
      rect(36, 40, 45, 14, dark) +
      bolt(25, 62) +
      bolt(88, 62) +
      ribs(t + 3, 21, 19, 8, 10, 12)
  } else if (slot === 'magwell') {
    a =
      path('M25 22H94L101 49L88 54H79L74 78H44L38 54H21L16 48Z', ['', '#303537', '#bfa578', '#626f51'][t]) +
      rect(28, 30, 61, 14, dark) +
      rect(48, 51, 22, 20, ink) +
      line('M30 26H90')
  } else if (slot === 'barrel') {
    const start = [0, 17, 5, 29][t]
    a =
      rect(start, 37, 104 - start, 17, alloy) +
      rect(start + 8, 31, 23, 29, dark) +
      ribs(3, start + 9, 31, 4, 29, 7, 0, graphite) +
      rect(86, 32, 11, 26, graphite) +
      oval(104, 45, 5, 9, ink)
  } else {
    const guard = slot === 'guard',
      n = guard ? 43 : 32
    a = rect(8, 45 - n / 2, 102, n, alloy, 8) + rect(13, 49 - n / 2, 91, n - 8, dark, 5)
    a += ribs(
      t + 4,
      23,
      53 - n / 2,
      7,
      n - 16,
      11,
      0,
      slot === 'topRail' ? graphite : slot === 'leftPanel' ? sand : ink,
    )
    if (guard) a += ribs(9, 19, 19, 7, 7, 9) + rect(19, 65, 80, 5, ink)
    a += bolt(17, 44) + bolt(102, 44)
  }
  if (slot.startsWith('right')) a = `<g transform="translate(120 0) scale(-1 1)">${a}</g>`
  return `<g transform="rotate(${angle} 60 46)">${a}</g>`
}
