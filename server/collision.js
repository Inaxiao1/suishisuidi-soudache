import { createHash } from 'node:crypto'
import { validateGeometry } from '../src/content/maps/geometry.js'

// Pin the uncompressed export, not the gzip header. A wall can move without
// changing any counts. Publish the digest with the content version clients use.
export function verifyBake(snapshot, map) {
  validateGeometry(snapshot, map)
  const data = JSON.stringify(snapshot)
  const hash = createHash('sha256').update(data).digest('hex')
  if (hash !== map.geometry.sha256)
    throw Error('地图碰撞摘要不符，请核对地图版本和本次导出的 geometry.sha256 ' + hash)
  return data
}
