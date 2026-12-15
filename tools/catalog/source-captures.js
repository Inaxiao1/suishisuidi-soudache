// Use the very same game stage and renderer for the source image. This is
// a neutral preview of the licensed GLB, never a photograph of a real object.
import * as T from 'three'
import { rawExhibit, exhibitionLights } from './source.js'
import { studioLight } from '../../src/catalogLighting.js'
import { studioPaper } from '../../src/galleryStage.js'
import { engine } from '../../src/render.js'

const render = engine(document.getElementById('scene'))
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(22, innerWidth / innerHeight, 0.01, 50)
camera.position.z = 7
const stage = { scene, camera, focus: 7 }
const frame = new T.Group()
scene.add(frame)
scene.background = studioPaper()
exhibitionLights(scene, studioLight)
let previous
window.showAsset = async (content) => {
  if (previous) {
    previous.traverse((n) => {
      if (n.isMesh) {
        n.geometry.dispose()
        n.material.dispose()
      }
    })
    frame.clear()
  }
  const { root, extent: e } = await rawExhibit(content)
  previous = root
  frame.add(root)
  const units = (2 * stage.focus * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5))) / innerHeight
  const size = Math.min(
    (innerWidth * 0.88) / e.z,
    (innerHeight * 0.85) / (e.y + e.z * 0.047),
    (innerWidth * 0.89) / Math.max(e.x, e.y),
  )
  frame.scale.setScalar(units * size)
  frame.rotation.set(-0.145, 0.186 - Math.PI / 2, -0.054, 'ZXY')
  render.draw(stage)
  return [e.x, e.y, e.z]
}
