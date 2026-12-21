import * as T from 'three'
import { V, PI, cyl, mesh, canvasTex, randomSequence, batch } from './render.js'

// Bounded particle pools. Puffs and fragments are released into the frame of
// the world at emission time, so turning away doesn't drag them across the view.
function halo(smoke) {
  const rand = randomSequence(smoke ? 530 : 652)
  return canvasTex(256, 256, (c) => {
    if (!smoke) {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
      g.addColorStop(0, '#fffffe')
      g.addColorStop(0.069, '#fff5ce')
      g.addColorStop(0.15, '#ffc475dd')
      g.addColorStop(0.37, '#ffdf9d66')
      g.addColorStop(0.65, '#eee0bf11')
      g.addColorStop(1, '#f1591200')
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 14; i++) {
        const a = rand() * 2 * PI,
          r = 35 + rand() * 85
        c.beginPath()
        c.moveTo(100, 113)
        c.quadraticCurveTo(140, 144, 128 + r * Math.cos(a), 128 + r * Math.sin(a))
        c.lineTo(149, 142)
        c.closePath()
        c.fillStyle = 'rgba(255,208,101,' + rand() * 0.22 + ')'
        c.fill()
      }
    } else {
      for (let i = 0; i < 290; i++) {
        const a = rand() * PI * 2,
          d = rand() ** 0.68 * 82
        const x = 128 + Math.sin(a) * d,
          y = 128 + Math.cos(a) * d,
          r = rand() * 36 + 5
        const g = c.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, 'rgba(255,255,255,' + (0.065 + 0.26 * rand()) + ')')
        g.addColorStop(0.53, '#e5e5e50e')
        g.addColorStop(1, '#b1b1b100')
        c.fillStyle = g
        c.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
    }
  })
}
function card(parent, map, light = false) {
  const o = mesh(
    parent,
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map,
      color: light ? new T.Color(3.3, 2.6, 1.35) : new T.Color(0.58, 0.61, 0.64),
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  o.visible = false
  o.renderOrder = light ? 8 : 7
  o.frustumCulled = false
  return o
}
export function frontEffects(rig, root, m) {
  const seed = randomSequence(462)
  const flare = card(rig, halo(false), true)
  const mist = halo(true)
  const lamp = new T.PointLight(0xffac62, 0, 0.8, 1.7)
  rig.add(lamp)
  const cloud = [],
    cases = []
  const brass = new T.Group()
  cyl(brass, 0, 0, 0, 0.0056, 0.037, m.brass, 'y', 14, 0.0052)
  cyl(brass, 0, -0.019, 0, 0.0065, 0.0021, m.bronze, 'y', 14)
  cyl(brass, 0, -0.0203, 0, 0.0059, 0.001, m.brass, 'y', 14)
  cyl(brass, 0, 0.019, 0, 0.0045, 0.001, m.inner, 'y', 14)
  batch(brass)
  const particle = (node) => ({ node, origin: new V(), v: new V(), time: -20, spin: 0 })
  for (let i = 0; i < 24; i++) cloud.push(particle(card(rig, mist)))
  for (let i = 0; i < 8; i++) {
    const o = brass.clone()
    o.visible = false
    rig.add(o)
    cases.push(particle(o))
  }
  const camera = new T.Quaternion(),
    inverse = new T.Quaternion(),
    mouth = new V(),
    temp = new V(),
    eye = new V()
  // The gallery, barrel and muzzle attachments are already in the
  // player's scaled view coordinates. Locate the tip once per change.
  const outlet = new V(0,.002,-.59)
  let flashGain=1
  function register(model,gear) {
    model.updateWorldMatrix(true,true)
    const inverse=model.matrixWorld.clone().invert()
    const transform=new T.Matrix4()
    const bounds=new T.Box3()
    const v=new V()
    model.traverseVisible((node)=>{
      if (!node.isMesh || node.material.transparent) return
      transform.multiplyMatrices(inverse,node.matrixWorld)
      const pos=node.geometry.attributes.position
      for(let j=0;j<pos.count;j++) {
        v.fromBufferAttribute(pos,j).applyMatrix4(transform)
        if (v.z < bounds.min.z-.003) bounds.makeEmpty()
        if (v.z <= bounds.min.z+.003) bounds.expandByPoint(v)
      }
    })
    if (!bounds.isEmpty()) bounds.getCenter(outlet).z=bounds.min.z-.012
    flashGain=gear?.muzzle===1 ? .12 : gear?.muzzle===2 ? .33 : 1
    return -outlet.z
  }
  let index = 0,
    last = -100
  function spawn(o, x, y, z, velocity, now) {
    o.time = now
    o.origin.set(x, y, z).applyMatrix4(root.matrixWorld).applyQuaternion(camera).add(eye)
    o.v.copy(velocity).applyQuaternion(camera)
    o.spin = seed() * PI * 2
    o.node.visible = true
  }
  function track(o, t, gravity) {
    o.node.position.copy(o.origin).addScaledVector(o.v, t).sub(eye)
    o.node.position.y -= gravity * t * t
    o.node.position.applyQuaternion(inverse)
  }
  function reset() {
    for (const o of [...cases, ...cloud]) o.node.visible = false
    flare.visible = false
    lamp.intensity = 0
    last = -100
  }
  function update(p, t, cam) {
    if (p.slot === 1) {
      reset()
      return
    }
    root.updateWorldMatrix(true, false)
    camera.copy(cam.quaternion)
    inverse.copy(camera).invert()
    eye.copy(cam.position)
    mouth.copy(outlet).applyMatrix4(root.matrixWorld)
    if (p.lastShot > 0 && p.lastShot !== last && p.flash > 0) {
      last = p.lastShot
      index++
      const thrown = cases[index % cases.length]
      spawn(
        thrown,
        0.056,
        0.018,
        -0.057,
        temp.set(2.9 + seed() * 1.15, 1.15 + seed() * 0.84, -0.25 + seed() * 0.36),
        last,
      )
      for (let j = 0; j < 3; j++) {
        const o = cloud[(index * 3 + j) % cloud.length]
        spawn(
          o,
          outlet.x,
          outlet.y,
          outlet.z-.024,
          temp.set((seed() - 0.54) * 0.86, 0.18 + seed() * 0.63, -0.68 - seed() * 0.49),
          last,
        )
        o.size = 0.66 + seed() * 0.8
      }
      flare.rotation.z = seed() * 6
      flare.scale.setScalar(0.15 + seed() * 0.1)
    }
    flare.visible = p.flash > 0.005
    flare.position.copy(mouth)
    flare.material.opacity = flashGain * Math.min(0.87, p.flash * 33) * (1 - p.aim * 0.69)
    lamp.position.copy(mouth)
    lamp.position.z += 0.084
    lamp.position.y += 0.076
    lamp.intensity = flashGain * p.flash * 8.9
    for (const o of cases) {
      if (!o.node.visible) continue
      const age = t - o.time
      if (age > 0.45) {
        o.node.visible = false
        continue
      }
      track(o, age, 4.8)
      o.node.rotation.set(22 * age + o.spin, age * 41, age * 34)
    }
    for (const o of cloud) {
      if (!o.node.visible) continue
      const age = t - o.time
      if (age > 0.38) {
        o.node.visible = false
        continue
      }
      track(o, age, 0.23)
      o.node.rotation.z = o.spin + age * 0.72
      o.node.material.opacity = 0.125 * (1 - age / 0.38) ** 1.52 * (1 - p.aim * 0.64)
      o.node.scale.setScalar((0.105 + age * 1.06) * o.size)
    }
  }
  return { reset, update, register }
}
