import * as T from 'three'
import { studioLight } from './catalogLighting.js'
import { canvasTex, randomSequence } from './render.js'

let paper
export function studioPaper() {
  return canvasTex(2048, 1152, (c, w, h) => {
    const glow = c.createRadialGradient(w * 0.53, h * 0.38, 5, w * 0.59, h * 0.39, w * 0.64)
    glow.addColorStop(0, '#535e62')
    glow.addColorStop(0.36, '#354045')
    glow.addColorStop(0.79, '#181f24')
    glow.addColorStop(1, '#070d13')
    c.fillStyle = glow
    c.fillRect(0, 0, w, h)
    const haze = c.createLinearGradient(0, h * 0.35, 0, h)
    haze.addColorStop(0, '#00000000')
    haze.addColorStop(0.49, '#070e159c')
    haze.addColorStop(1, '#03090ff0')
    c.fillStyle = haze
    c.fillRect(0, 0, w, h)
    // Broad ceiling shadows and a soft pool of light below the subject.
    c.save()
    c.translate(0.57 * w, 0.4 * h)
    c.scale(1, 0.12)
    const pool = c.createRadialGradient(0, 1.68 * h, 0, 0, 1.68 * h, 0.37 * w)
    pool.addColorStop(0, '#05080bac')
    pool.addColorStop(0.5, '#060a0d4c')
    pool.addColorStop(1, '#080c1300')
    c.fillStyle = pool
    c.fillRect(-w, 0, 2 * w, 4 * h)
    c.restore()
    const r = randomSequence(951)
    for (let i = 0; i < 1800; i++) {
      const x = w * r(),
        y = h * r(),
        a = Math.pow(r(), 3) * 0.101
      c.fillStyle = 'rgba(181,222,234,' + a + ')'
      c.fillRect(x, y, 1 + 3 * a, 1 + 3 * a)
    }
    for (let i = 0; i < w; i += 48) {
      c.fillStyle = 'rgba(155,208,223,0.019)'
      c.fillRect(i, 0, 1, h)
      c.fillRect(0, i, w, 1)
    }
    for (let i = 0; i < w; i += 24) {
      c.fillStyle = '#bce6ee40'
      c.fillRect(i, 92, 1, i % 120 === 0 ? 10 : 4)
    }
  })
}

// The catalog and the workshop light the very same material and paint.
export function lightStudio(scene) {
  paper ??= studioPaper()
  scene.userData.studio = true
  scene.background = paper
  scene.environment = studioLight()
  scene.environmentIntensity = 0.67
  scene.environmentRotation.set(-0.08, -0.25, -0.056)
  function key(color, strength, x, y, z) {
    const lamp = new T.DirectionalLight(color, strength)
    lamp.position.set(x, y, z)
    scene.add(lamp)
    return lamp
  }
  const soft = key(0xfff1e1, 3.65, -2.56, 3, 2.02)
  soft.castShadow = true
  soft.shadow.mapSize.set(2048, 2048)
  Object.assign(soft.shadow.camera, { left: -2.55, right: 2.55, bottom: -2.3, top: 2.3, near: 0.1, far: 9 })
  soft.shadow.camera.updateProjectionMatrix()
  soft.shadow.bias = -0.00008
  soft.shadow.normalBias = 0.0008
  key(0xd9ecff, 6.16, 1.2, 2, -2.6)
  key(0xd6e6f4, 1.34, 3.8, 0.69, 1.3)
  key(0xfbe0bb, 1.26, -1, -2, 0.35)
  scene.add(new T.HemisphereLight(0xe2f6ff, 0x79889b, 0.75))
}
