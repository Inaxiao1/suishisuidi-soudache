// Persistent character IDs are independent of a player account, a room member,
// a translated display name and any particular 3D instance.
export const defaultCharacter = 'falcon'
export const characterSource = Object.freeze([
  Object.freeze({
    id: defaultCharacter,
    name: '游隼',
    callSign: 'FALCON',
    model: 'falcon-rig',
    maxHp: 100,
    maxStamina: 100,
    height: 1.69,
    walk: 4.12,
    sprint: 6.85,
    crouch: 2.04,
  }),
])
export function buildCharacters(rows) {
  const byId = Object.create(null)
  for (const row of rows) {
    const { id, name, callSign, model } = row
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id) || byId[id])
      throw Error('无效或重复的角色 ID ' + id)
    for (const text of [name, callSign, model]) {
      if (typeof text !== 'string' || !text.trim() || /[<>&]/.test(text))
        throw Error('角色展示字段错误 ' + id)
    }
    for (const k of ['maxHp', 'maxStamina', 'height', 'walk', 'sprint', 'crouch']) {
      if (!Number.isFinite(row[k]) || row[k] <= 0) throw Error('角色 ' + id + ' 的 ' + k + ' 必须是正数')
    }
    if (row.sprint < row.walk || row.crouch > row.walk) throw Error('角色移动速度范围错误 ' + id)
    byId[id] = Object.freeze({ ...row })
  }
  if (!byId[defaultCharacter]) throw Error('缺少默认角色')
  return Object.freeze(byId)
}
export const characters = buildCharacters(characterSource)
export const characterOf = (owner) => characters[owner?.characterId] ?? characters[defaultCharacter]
