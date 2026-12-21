// Stable item keys, independent of instance UIDs, loadout slots and the rotating dye pool.
export const weaponSkins = Object.freeze({
  'm4-storm': Object.freeze({
    weapon: 'modweapon1',
    name: 'M4A1 · 雷渊',
    grade: 4,
    effect: '检视时雷核蓄能，换弹时电流掠过枪身，开火时电弧增强。',
  }),
  'm4-tide': Object.freeze({
    weapon: 'modweapon1',
    name: 'M4A1 · 潮生',
    grade: 3,
    effect: '检视时金日升起，换弹时浪涌沿护木推进，开火时浪尖闪亮。',
  }),
})
export const skinById = id =>
  typeof id === 'string' && Object.hasOwn(weaponSkins, id) ? weaponSkins[id] : null

export function selectedSkin(q, weapon) {
  const id = (q?.wornSkins ?? q?.career?.wornSkins)?.[weapon]
  return skinById(id)?.weapon === weapon ? id : null
}

// Expose only equipped styles. Never publish another player's inventory or claim history.
export function skinSelection(q) {
  const worn = q?.wornSkins ?? q?.career?.wornSkins
  return worn && Object.keys(worn).length ? { wornSkins: { ...worn } } : {}
}

export function copySkin(q, weapon, uid) {
  const copies = q?.career?.copySkins ?? q?.copySkins
  if (uid && copies && Object.hasOwn(copies, uid)) {
    const id = copies[uid]
    if (id === null || skinById(id)?.weapon === weapon) return id
  }
  return selectedSkin(q, weapon)
}

// The room resolves copy overrides before publishing. Never send item UIDs with the mesh.
export function slotSkin(q, weapon, slot) {
  if (q?.slotSkins && Object.hasOwn(q.slotSkins, slot)) {
    const id = q.slotSkins[slot]
    if (id === null || skinById(id)?.weapon === weapon) return id
  }
  return copySkin(q, weapon, q?.gearUids?.[slot])
}

export function visibleSkins(q) {
  const copies = q?.career?.copySkins ?? q?.copySkins
  const result = skinSelection(q)
  if (copies) for (const slot of ['weapon', 'secondary']) {
    const uid = q.gearUids?.[slot]
    if (uid && Object.hasOwn(copies, uid)) (result.slotSkins ??= {})[slot] = copies[uid]
  }
  return result
}
