import sharp from 'sharp'

// Layout of the transparent gear sheet. Keep the live model render for
// the safe, which has no corresponding item on the sheet.
export async function fieldGear(data) {
  const rows = [
    ['helmet', 0, 239, [0, 260, 516, 775, 1037, 1286, 1536], [0, 1, 2, 3, 4, 5]],
    ['vest', 240, 510, [0, 256, 494, 745, 1000, 1285, 1536], [0, 1, 2, 3, 4, 5]],
    ['rig', 510, 747, [0, 251, 503, 754, 1006, 1277, 1536], [0, 2, 4]],
    ['pack', 747, 1024, [0, 248, 504, 754, 1007, 1271, 1536], [0, 3, 5]],
  ]
  for (const [slot, top, bottom, edges, picks] of rows) {
    if (data[slot].length !== picks.length) throw Error('Missing gear icons: ' + slot)
    data[slot] = await Promise.all(picks.map(async i => {
      const left = edges[i]
      const tile = await sharp('art-source/field-gear.png')
        .extract({ left, top, width: edges[i + 1] - left, height: bottom - top }).png().toBuffer()
      const bytes = await sharp(tile).resize(192, 192, { fit: 'contain', background: '#0000' })
        .webp({ quality: 88 }).toBuffer()
      return bytes.toString('base64')
    }))
  }
}
