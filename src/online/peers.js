import * as T from 'three'
import { characterOf } from '../content/characters.js'
import { modelSource } from '../render.js'
import { peerDetail } from './peerDetail.js'
import { createGait, createTimeline } from './peerMotion.js'
import { createPeerRig } from './peerRig.js'
import { lookKey } from '../collectionArt.js'
import { clearLine } from '../simulation/geometry.js'
const patrolAppearance = Object.freeze({ weapon: 1 })
const camPos = new T.Vector3()
const occPoint = { x: 0, y: 0, z: 0 }

function hasLineOfSight(origin, p, boxes) {
  const dx = p.x - origin.x
  const dz = p.z - origin.z
  const h = Math.hypot(dx, dz) || 1
  const rx = (-dz / h) * 0.6
  const rz = (dx / h) * 0.6
  occPoint.x = p.x
  occPoint.y = p.y + 1.85
  occPoint.z = p.z
  if (clearLine(origin, occPoint, boxes, true)) return true
  occPoint.y = p.y + 1.0
  if (clearLine(origin, occPoint, boxes, true)) return true
  occPoint.x = p.x + rx
  occPoint.y = p.y + 1.15
  occPoint.z = p.z + rz
  if (clearLine(origin, occPoint, boxes, true)) return true
  occPoint.x = p.x - rx
  occPoint.z = p.z - rz
  if (clearLine(origin, occPoint, boxes, true)) return true
  occPoint.x = p.x
  occPoint.y = p.y + 0.25
  occPoint.z = p.z
  return clearLine(origin, occPoint, boxes, true)
}

// Pose budgets are independent of network delivery. Every frame interpolates
// the root transform; distant or offscreen avatars spend less on bone updates.
export function createPeers(scene, camera, solids) {
  const timeline = createTimeline()
  const actors = new Map(),
    drivers = new Map()
  const frustum = new T.Frustum(),
    projection = new T.Matrix4()
  const sphere = new T.Sphere(new T.Vector3(), 1.55)
  // Start both tiny index downloads during room preparation. A first view
  // into a crowded area should not have to draw every original skin.
  for (const key of [characterOf().model, 'escort-rig']) {
    modelSource(key)?.traverse((o) => {
      if (o.isSkinnedMesh && o.geometry.attributes._rest) peerDetail(o.geometry, key)
    })
  }
  // Pre-build the default distant patrol and operator drivers once in browsers
  // so first sight of a bot does not trigger a synchronous compile/clone hitch.
  if (typeof window !== 'undefined') {
    const baseCharacter = characterOf()
    if (modelSource('escort-rig')) {
      const patrolKey = 'patrol:' + baseCharacter.id
      const driver = createPeerRig(baseCharacter, true, solids)
      driver.make(patrolAppearance, false, false).dispose()
      drivers.set(patrolKey, driver)
    }
    if (modelSource(baseCharacter.model)) {
      const driver = createPeerRig(baseCharacter, false, solids)
      driver.make(patrolAppearance, false, false).dispose()
      drivers.set(baseCharacter.id, driver)
    }
  }
  let observer
  function reset() {
    for (const actor of actors.values()) actor.view?.dispose()
    actors.clear()
    timeline.clear()
    observer = undefined
  }
  function clear() {
    reset()
    for (const rig of drivers.values()) rig.dispose()
    drivers.clear()
  }
  function push(snapshot, nowMs = performance.now()) {
    if (!snapshot || snapshot.finished) return clear()
    if (observer && (observer.actor !== snapshot.actor || observer.room !== snapshot.room)) reset()
    if (observer && snapshot.tick < observer.tick) return
    observer = snapshot
    timeline.push(snapshot, nowMs)
    const visible = new Set(snapshot.players.map((p) => p.id))
    for (const [id, actor] of actors) {
      if (!visible.has(id)) {
        actor.view?.dispose()
        actors.delete(id)
      }
    }
  }
  function frame(nowMs = performance.now()) {
    if (!observer) return
    if (camera) {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      camera.getWorldPosition(camPos)
    }
    const self = observer.self
    const rows = timeline.sample(nowMs)
    for (const p of rows) {
      let actor = actors.get(p.id)
      if (!actor) {
        // Stagger breathing and blinking even for identical character models.
        const phase = Array.from(p.id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 101, 0) * 1.71
        actor = { motion: createGait(), posed: -Infinity, phase, hideAt: Infinity }
        actors.set(p.id, actor)
      }
      p.motion = actor.motion(p, nowMs)
      p.distance = Math.hypot(p.x - self.x, p.y - self.y, p.z - self.z)
      sphere.center.set(p.x, p.y + 0.9, p.z)
      let vis = p.distance > 0.44 && (!camera || frustum.intersectsSphere(sphere))
      if (vis && camera && solids && p.distance > 12 && p.action !== 'fire') {
        if (
          actor.occAt === undefined ||
          nowMs - actor.occAt >= 55 ||
          Math.hypot(camPos.x - actor.occX, camPos.y - actor.occY, camPos.z - actor.occZ) > 0.3 ||
          Math.hypot(p.x - actor.occPx, p.y - actor.occPy, p.z - actor.occPz) > 0.35
        ) {
          const los = hasLineOfSight(camPos, p, solids)
          actor.occAt = nowMs
          actor.occX = camPos.x
          actor.occY = camPos.y
          actor.occZ = camPos.z
          actor.occPx = p.x
          actor.occPy = p.y
          actor.occPz = p.z
          if (los) {
            actor.occluded = false
            actor.hideAt = Infinity
          } else if (!actor.view) {
            actor.occluded = true
          } else if (!actor.occluded) {
            actor.hideAt = actor.hideAt === Infinity ? nowMs + 160 : actor.hideAt
            if (nowMs >= actor.hideAt) actor.occluded = true
          }
        }
        if (actor.occluded) vis = false
      } else if (vis) {
        actor.occluded = false
        actor.hideAt = Infinity
      }
      p.visible = vis
      if (!p.visible && actor.view) actor.view.root.visible = false
      p.priority = p.distance - (actor.near ? 2.5 : 0)
    }
    rows.sort((a, b) => a.priority - b.priority)
    // Body detail follows apparent size, so magnification can bring back
    // facial detail without rebuilding outfits on every scope transition.
    const projectionScale = Math.min(4, Math.max(1, (camera?.projectionMatrix.elements[5] || 1) / 1.85))
    let rank = 0
    for (const p of rows) {
      if (!p.visible) continue
      const actor = actors.get(p.id)
      const character = characterOf(p)
      const key = p.bot ? 'patrol:' + character.id : character.id
      const gear = p.bot && !p.appearance?.weapon ? patrolAppearance : (p.appearance ?? patrolAppearance)
      const near = rank < 2 && p.priority < 6.5
      const distance = p.distance / projectionScale
      const lod = rank < 2 && distance < 4.5 ? 0 : distance < (rank < 4 ? 24 : 11) ? 1 : 2
      rank++
      const outfit = [key, near, p.slot === 2, gear.weapon, near && gear.skin, gear.sidearm, gear.melee, gear.helmet, gear.vest, gear.rig, gear.pack, near && gear.mods ? lookKey(gear.mods) : ''].join(
        '/',
      )
      if (outfit !== actor.outfit) {
        actor.view?.dispose()
        if (!drivers.has(key)) drivers.set(key, createPeerRig(character, !!p.bot, solids))
        actor.view = drivers.get(key).make(gear, near, p.slot === 2)
        actor.view.root.name = 'peer-' + p.id
        scene.add(actor.view.root)
        actor.near = near
        actor.outfit = outfit
        actor.posed = -Infinity
      }
      const { root, update } = actor.view
      root.position.set(p.x, p.y + 0.006, p.z)
      root.rotation.y = p.yaw + Math.PI
      const period = near ? 0 : lod === 1 ? 1000 / 30 : 1000 / 15
      if (
        !root.visible ||
        nowMs - actor.posed >= period ||
        actor.action !== p.action ||
        actor.actionTick !== p.actionTick
      ) {
        update(p, p.motion, nowMs * 0.001 + actor.phase, lod)
        actor.posed = nowMs
        actor.action = p.action
        actor.actionTick = p.actionTick
      }
      root.visible = true
    }
    return rows
  }
  return { push, frame, reset, clear }
}
