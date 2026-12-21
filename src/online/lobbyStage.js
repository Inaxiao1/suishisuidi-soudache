import { Group, MathUtils } from 'three'
import { characterOf } from '../content/characters.js'
import { displayScale } from '../grasp.js'
import { designOf, asWeapon } from '../kitCatalog.js'
import { centerModel, exhibition, releaseModel } from '../modelArt.js'
import { operator } from '../operator.js'
import { lookKey } from '../collectionArt.js'
import { displayProp } from '../wardrobe.js'

// Each rear slot owns a full player rig, including its own cloth dyes and
// hand anchors. Reuse the rig when the roster or readiness changes.
function teammate(scene, materials, model, side) {
  const root = new Group()
  root.scale.setScalar(displayScale)
  const actor = operator(scene, 0, materials, { root }, model)
  const { pivot, prop } = actor
  pivot.position.set(side < 0 ? -0.79 : 0.84, 0.006, side < 0 ? -0.83 : -1.13)
  const settings = { levels: [0], hasAid: false, hasPlate: false, carry: null }
  let primary, pistol, secondary, visual, secondaryLook
  function dress(gear, member) {
    actor.dressGear(gear)
    const held = designOf('weapon', gear?.weapon)
    if ((primary?.style ?? null) !== held || visual !== lookKey(gear)) {
      visual = lookKey(gear)
      if (primary) releaseModel(primary.root)
      prop.clear()
      primary = held ? displayProp(held, gear) : null
      if (primary) for (const child of primary.root.children) prop.add(child.clone())
    }
    primary?.paint(member)
    prop.visible = !!held
    const sidearm = designOf('sidearm', gear?.sidearm)
    if ((pistol?.style ?? null) !== sidearm) {
      if (pistol) releaseModel(pistol.root)
      pistol = sidearm ? centerModel(exhibition(sidearm)) : null
    }
    const carried = designOf('secondary', gear?.secondary)
    const assembly = carried && asWeapon(gear, 'secondary')
    const key = assembly && lookKey(assembly)
    if ((secondary?.style ?? null) !== carried || secondaryLook !== key) {
      if (secondary) releaseModel(secondary.root)
      secondaryLook = key
      secondary = carried ? centerModel(exhibition(carried, false, assembly)) : null
    }
    secondary?.paint(member, 0, true, 'secondary')
    settings.carry = { sidearm: pistol?.root, secondary: secondary?.root }
  }
  function update(time, yaw) {
    pivot.visible = true
    actor.update(time + (side < 0 ? 3.7 : 7.4), yaw + (side < 0 ? 0.46 : -0.31), settings)
  }
  return { pivot, dress, update }
}

export function lobbyStage(scene, materials, state) {
  const cache = new Map()
  let roster, active, viewport, plates
  function sync() {
    for (const actor of cache.values()) actor.pivot.visible = false
    roster = state.squad
    if (!roster) return
    viewport = document.querySelector('#ops .sw-viewport')
    plates = document.querySelectorAll('#ops [data-stand]')
    active = roster.map((member, i) => {
      const { model } = characterOf(member)
      const key = i + '/' + model
      if (!cache.has(key)) cache.set(key, teammate(scene, materials, model, i ? 1 : -1))
      const actor = cache.get(key)
      actor.dress(member.gear, member)
      return actor
    })
  }
  return (camera, time, zoom, yaw, angle) => {
    if (state.squad !== roster) sync()
    if (!roster || !viewport) return
    for (const actor of active) actor.update(time, yaw)

    // The roster panel is beside the scene on desktop and below it on phones.
    // Frame the actual viewport, keeping each name under its standing position.
    const { left, top, width, height } = viewport.getBoundingClientRect()
    if (!width || !height) return
    const fov = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2))
    const span = [1.14, 1.97, 2.87][active.length]
    const fit = Math.max(3.71, (span * height) / (width * fov) - (active.length ? 0.64 : 0))
    const offset = ({ pivot }) => (pivot.position.x * height) / (fov * (fit - pivot.position.z))
    const shift = active.length === 1 ? -offset(active[0]) / 2 : 0
    const spacing = Math.min(width * 0.32, ...active.map((actor) => Math.abs(offset(actor)) - 7))
    const limit = Math.max(0, Math.floor(spacing)) + 'px'
    plates.forEach((label, i) => {
      const x = width / 2 + shift + (i ? offset(active[i - 1]) : 0)
      const value = Math.round(x) + 'px'
      if (label.style.left !== value) label.style.left = value
      if (label.style.maxWidth !== limit) label.style.maxWidth = limit
    })
    const distance = MathUtils.lerp(fit, 1.12, zoom)
    const y = 0.85 + zoom * 0.645
    const pitch = Math.max(angle - 0.054 * (1 - zoom), Math.asin(Math.max(-1, (0.12 - y) / distance)))
    camera.position.set(0, y + distance * Math.sin(pitch), distance * Math.cos(pitch))
    camera.lookAt(0, y, 0)
    camera.setViewOffset(width, height, -left - shift * (1 - zoom), -top, innerWidth, innerHeight)
    return distance
  }
}
