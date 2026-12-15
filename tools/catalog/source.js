import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Display the unchanged digital source. Only its world transform differs
// from the GLB's authoring frame. The child geometry keeps its materials,
// scale ratios, normals and vertex positions.
const reader = new GLTFLoader()
export async function rawExhibit(content) {
  const bytes = Uint8Array.from(atob(content), (v) => v.charCodeAt(0))
  const { scene: object } = await reader.parseAsync(bytes.buffer, '')
  const root = new T.Group()
  const frame = new T.Group()
  frame.rotation.y = Math.PI / 2
  frame.add(object)
  root.add(frame)
  const box = new T.Box3().setFromObject(root)
  const extent = box.getSize(new T.Vector3())
  frame.position.sub(box.getCenter(new T.Vector3()))
  object.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  return { root, extent }
}

export function exhibitionLights(scene, studioLight) {
  scene.environment = studioLight()
  scene.environmentIntensity = 0.49
  scene.environmentRotation.set(-0.08, -0.25, -0.056)
  scene.add(new T.HemisphereLight(0xe2f6ff, 0x79889b, 0.75))
  const key = (color, power, x, y, z) => {
    const k = new T.DirectionalLight(color, power)
    k.position.set(x, y, z)
    scene.add(k)
    return k
  }
  const sun = key(0xffefe0, 2.85, -2.36, 3, 2.3)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 10 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00008
  sun.shadow.normalBias = 0.0008
  key(0xc5e2ff, 4.82, 1.2, 2, -2.6)
  key(0xd2dae0, 1.2, 3.8, 0.69, 1.65)
  key(0xfbe0bb, 1.26, -1, -2, 0.35)
}
