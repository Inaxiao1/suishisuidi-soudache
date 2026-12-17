import { caseBounds } from './furnishing.js'

const dimensions = ['x', 'z', 'y', 'w', 'd', 'h', 'left', 'right', 'top', 'bottom', 'kind']
const flags = new Set(['water', 'basin', 'pane', 'ground', 'deck', 'stairs', 'slope', 'boundary'])
const stairFields = ['x', 'z', 'y', 'dir', 'length', 'width', 'rise']
function check(ok, message) {
  if (!ok) throw new Error(message)
}

// Keep only the exported collision schema. Reject unexpected payloads rather than
// shipping unrelated scene or player state to the server with the map.
export function validateGeometry(snapshot, map) {
  const { mapId, version, boxes, steps } = snapshot
  check(mapId === map.id && version === map.version, `地图版本不符，需要 ${map.id} v${map.version}`)
  check(Object.keys(snapshot).length === 4, '碰撞快照存在额外字段')
  check(Array.isArray(boxes) && boxes.length === map.geometry.boxes, `应有 ${map.geometry.boxes} 个碰撞盒`)
  check(Array.isArray(steps) && steps.length === map.geometry.steps, `应有 ${map.geometry.steps} 段楼梯`)
  const sockets = new Map(map.containers.map((c) => [c.id, caseBounds(c)]))
  for (const [i, b] of boxes.entries()) {
    const valid =
      dimensions.every((k) => Number.isFinite(b[k])) &&
      b.w > 0 &&
      b.d > 0 &&
      b.h > 0 &&
      Number.isInteger(b.kind) &&
      Math.abs(b.x) <= map.bounds.x &&
      Math.abs(b.z) <= map.bounds.z &&
      Math.abs(b.left - b.x + b.w / 2) < 1e-7 &&
      Math.abs(b.right - b.x - b.w / 2) < 1e-7 &&
      Math.abs(b.top - b.z + b.d / 2) < 1e-7 &&
      Math.abs(b.bottom - b.z - b.d / 2) < 1e-7
    check(valid, `碰撞盒 ${i} 的位置或范围无效`)
    for (const key of Object.keys(b)) {
      if (dimensions.includes(key) || key === 'socket') continue
      const allowed = flags.has(key)
        ? typeof b[key] === 'boolean'
        : key === 'verge' && ['sign', 'rail', 'wire'].includes(b[key])
      check(allowed, `碰撞盒 ${i} 的字段 ${key} 无效`)
    }
    if (Object.hasOwn(b, 'socket')) {
      const expected = sockets.get(b.socket)
      const actual = [b.x, b.z, b.w, b.d, b.h, b.y, b.kind]
      check(expected && actual.every((v, j) => v === expected[j]), `碰撞盒 ${i} 对应的物资箱位置或尺寸错误`)
      sockets.delete(b.socket)
    }
  }
  check(sockets.size === 0, `缺少 ${sockets.size} 个物资箱碰撞体`)
  for (const [i, s] of steps.entries()) {
    const valid =
      Object.keys(s).length === stairFields.length &&
      stairFields.every((k) => Number.isFinite(s[k])) &&
      Math.abs(s.dir) === 1 &&
      s.length > 0 &&
      s.width > 0 &&
      s.rise > 0
    check(valid, `楼梯 ${i} 的坐标或尺寸无效`)
  }
}
