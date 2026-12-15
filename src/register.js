import { removeStop } from './paths.js'

// The icon is centred on the relief. Navigation ends at a walkable point
// on its south side. The player can consult it from any of its four sides.
export const register = { x: 0, z: -119, y: -6 }
export const registerStop = { x: 0, z: -116, y: -6, name: '北岸物资台账', register: true }
export const syncDuration = 4
export function atRegister(p) {
  return (
    Math.abs(p.y + 6) < 0.64 &&
    Math.hypot(Math.max(0, Math.abs(p.x) - 2.89), Math.max(0, Math.abs(p.z + 119) - 1.73)) < 1.87
  )
}
export function syncRegister(raid, dt) {
  const p = raid.p
  if (p.synced || !(p.sync > 0)) return
  if (!atRegister(p)) {
    p.sync = 0
    raid.emit('info', '离开沙盘，台账同步中断')
    return
  }
  p.sync = Math.max(0, p.sync - dt)
  if (p.sync > 0) return
  let stocked = 0,
    empty = 0
  // The archive lists locations, never the contents or value of an item.
  // Reuse observation flags so no loot gets re-rolled, opened or identified.
  for (const box of raid.crates) {
    if (box.base < 0 || box.z >= -73 || box.chance === 1 || box.observed) continue
    box.observed = true
    if (box.contents.length) stocked++
    else {
      empty++
      raid.clearBoxTarget(box, true)
    }
  }
  p.synced = { stocked, empty }
  for (const stop of [raid.via, raid.waypoint]) if (stop?.register) removeStop(raid, stop)
  raid.sound.effect('pickup')
  raid.emit('info', '北岸已同步　·　新增 ' + stocked + ' 处有货，排除 ' + empty + ' 处空箱　 M 查看')
}
