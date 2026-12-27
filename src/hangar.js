import { compactGraphics } from './device.js'
import { freezeSubtree } from './staticScene.js'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {
  V,
  PI,
  plane,
  mat,
  box,
  pbr,
  group,
  batch,
  canvasTex,
  cyl,
  label,
  model,
  bar,
  randomSequence,
} from './render.js'

function screens() {
  const rng = randomSequence(2417)
  const texture = canvasTex(2048, 672, (c, w, h) => {
    c.fillStyle = '#064456'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 34; i++) {
      c.fillStyle = i % 3 === 1 ? '#256573' : '#165361'
      c.beginPath()
      const x = rng() * w,
        y = rng() * h,
        r = 50 + rng() * 192
      for (let k = 0; k <= 55; k++) {
        const q = r * (0.61 + 0.41 * rng()),
          theta = (k / 55) * 2 * PI
        c.lineTo(x + q * Math.cos(theta), y + 0.54 * q * Math.sin(theta))
      }
      c.fill()
    }
    c.lineWidth = 1
    c.strokeStyle = '#83e7ef44'
    for (let i = 0; i < 48; i++) {
      c.beginPath()
      c.moveTo(44 * i, 0)
      c.lineTo(44 * i, h)
      c.moveTo(0, i * 44)
      c.lineTo(w, 44 * i)
      c.stroke()
    }
    c.lineWidth = 2
    for (let i = 0; i < 19; i++) {
      const x = 56 + rng() * (w - 114),
        y = 90 + rng() * (h - 138)
      c.strokeStyle = i % 4 ? '#7cfef58c' : '#ffcf96'
      c.strokeRect(x - 6, y - 6, 12, 12)
      c.fillStyle = c.strokeStyle
      c.font = '17px monospace'
      c.fillRect(x + 16, y + 2, 17, 3)
      c.beginPath()
      c.arc(x, y, 12 + rng() * 36, 0, PI * 2)
      c.stroke()
    }
    c.fillStyle = '#0b2738'
    c.fillRect(0, 0, w, 57)
    c.fillStyle = '#94ffff'
    for (let i = 0; i < 22; i++) c.fillRect(38 + i * 24, 26, 16, 5)
    c.fillStyle = '#062a34ac'
    c.fillRect(1498, 80, 511, 555)
    for (let j = 0; j < 12; j++) {
      c.fillStyle = j === 8 ? '#ffb368' : '#8ffbf5'
      c.fillRect(1536, 112 + 42 * j, 32 + rng() * 352, 7)
      c.fillStyle = '#508c97'
      c.fillRect(1536, 126 + 42 * j, 44 + rng() * 226, 2)
    }
  })
  return new T.MeshBasicMaterial({ map: texture, color: 0x9fcfd3 })
}
function haloTexture() {
  return canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [stop, a] of [
      [0, 1],
      [0.18, 0.75],
      [0.46, 0.38],
      [0.74, 0.12],
      [1, 0],
    ])
      g.addColorStop(stop, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  })
}
function makeRoom(scene) {
  const rng = randomSequence(7813)
  const shell = group(scene),
    fittings = group(scene)
  const metal = pbr('metal_plate', 0x30404c, 2.8, 0.47, 0.51, 0.5),
    pale = mat(0x77959a, 0.55, 0.45)
  const dark = mat(0x192636, 0.48, 0.48),
    edge = mat(0x253443, 0.75, 0.41),
    line = mat(0xc1ae75, 0.12, 0.68)
  const blue = mat(0x0a6871, 0.42, 0.51)
  const strip = new T.MeshBasicMaterial({ color: new T.Color(1.34, 2.06, 2.24) })
  const aqua = new T.MeshBasicMaterial({ color: new T.Color(0.18, 2.6, 2.05) })
  const amber = new T.MeshBasicMaterial({ color: new T.Color(4, 1.35, 0.32) })
  const b = (...args) => box(shell, ...args)
  const glow = haloTexture()
  function radiance(x, y, z, w, h, opacity = 0.28, tint = 0x7be8ff) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
        color: tint,
        opacity,
      }),
    )
    sprite.scale.set(w, h, 1)
    sprite.position.set(x, y, z)
    shell.add(sprite)
    return sprite
  }
  // Back wall: instrumentation, segmented gantry and main roll-up door.
  b(0, 2.45, -6.24, 14, 5, 0.25, metal)
  b(0.16, 1.32, -5.92, 9.55, 2.78, 0.29, edge)
  plane(shell, 0.16, 1.52, -5.76, 9.36, 2.26, screens())
  for (let i = -4; i <= 4; i++) b(0.16 + i * 1.04, 1.52, -5.736, 0.014, 2.28, 0.021, dark)
  for (const h of [0.38, 1.54, 2.65]) b(0.16, h, -5.74, 9.46, 0.019, 0.045, dark)
  for (let k = -4; k <= 4; k++) {
    const x = k * 1.28
    b(x, 3.44, -4.46, 1.218, 1.15, 0.36, metal)
    for (let j = 0; j < 6; j++) b(x, 3.2 + j * 0.11, -4.23, 1.1, 0.055, 0.117, edge)
    if (k !== 0) b(x, 2.852, -4.18, 0.86, 0.018, 0.069, strip)
  }
  b(0, 3.99, -2.2, 14, 0.23, 9, metal)
  for (let z = -4; z <= 2; z += 1.35) {
    b(0, 3.67, z, 12, 0.18, 0.14, edge)
    for (let i = -4; i <= 4; i++) {
      b(i * 1.34, 3.8, z, 1.29, 0.031, 0.178, strip)
      b(i * 1.34, 3.65, z - 0.34, 0.094, 0.52, 1.3, dark)
    }
  }
  for (const s of [-1, 1]) {
    b(s * 5.45, 1.97, -2.45, 0.19, 4.3, 9, metal)
    for (let i = 0; i < 6; i++) {
      const z = -5.45 + 1.4 * i,
        x = 5.26 * s
      b(x, 1.99, z, 0.35, 4, 0.15, edge)
      b(x - 0.208 * s, 1.82, z, 0.04, 2.86, 0.056, aqua)
      b(x - 0.08 * s, 0.55, z + 0.57, 0.33, 0.97, 0.84, dark)
    }
    for (let i = 0; i < 3; i++) {
      const x = s * (1.26 + i * 1.7),
        z = -2.64 - i * 0.12
      b(x, 2.59, z, 0.9, 0.136, 0.42, edge)
      b(x, 2.523, z + 0.016, 0.75, 0.027, 0.214, strip)
      b(x, 2.55, z + 0.217, 0.8, 0.023, 0.015, pale)
      for (const t of [-1, 1]) cyl(shell, x + t * 0.37, 3.13, z, 0.022, 1.1, dark)
      radiance(x, 2.49, z + 0.26, 1.96, 0.52, 0.16)
    }
    for (let j = 0; j < 2; j++) {
      const x = s * (2.82 + 1.02 * j),
        z = -2.64 - 0.67 * j
      b(x, 1.612, z, 0.44, 3.3, 0.49, dark)
      b(x - 0.116 * s, 1.525, z + 0.26, 0.104, 2.99, 0.088, blue)
      b(x - 0.117 * s, 1.63, z + 0.315, 0.042, 1.45, 0.036, strip)
      b(x, 2.87, z + 0.29, 0.39, 0.215, 0.12, edge)
      b(x, 2.852, z + 0.36, 0.27, 0.042, 0.05, amber)
      for (const t of [-1, 1]) cyl(shell, x + t * 0.183, 1.64, z + 0.266, 0.028, 3.28, pale)
      for (let i = 0; i < 8; i++) b(x, 1.42 + i * 0.09, z + 0.29, 0.116, 0.023, 0.063, edge)
      b(x, 0.29, z, 0.66, 0.59, 0.67, edge)
      b(x, 0.58, z, 0.66, 0.058, 0.67, line)
      bar(shell, [x - 0.42 * s, 2.73, z], [x, 2.23, z], 0.093, edge)
      radiance(x - 0.11 * s, 1.64, z + 0.4, 0.68, 3, 0.137)
    }
    // Equipment bays with recessed floor lights and rugged cases.
    for (let i = 0; i < 5; i++) {
      const x = s * (1.55 + i * 0.48),
        z = -3.67 + rng() * 0.49
      b(x, 0.41, z, 0.435, 0.815, 0.55, dark, 0.025)
      b(x, 0.42, z + 0.28, 0.394, 0.72, 0.031, metal)
      for (let j = 0; j < 6; j++) {
        b(x, 0.166 + 0.09 * j, z + 0.3, 0.34, 0.066, 0.018, edge)
        b(x + 0.129, 0.166 + 0.09 * j, z + 0.312, 0.023, 0.009, 0.004, j === 2 ? amber : aqua)
      }
      b(x, 0.854, z, 0.455, 0.046, 0.48, edge)
    }
    for (let j = 0; j < 3; j++) {
      const x = s * (1.61 + j * 0.86),
        z = -0.69 + 0.33 * j
      model(fittings, 'wooden_military_crate', x, 0.001, z, 0.753, -s * 0.16)
      if (j > 0) model(fittings, 'wooden_military_crate', x - 0.036, 0.373, z, 0.69, -s * 0.25)
    }
    for (let j = 0; j < 4; j++) {
      const x = s * (1.32 + j * 0.88)
      b(x, 0.03, -2.19, 0.66, 0.065, 0.17, edge)
      b(x, 0.062, -2.17, 0.505, 0.014, 0.063, strip)
      radiance(x, 0.1, -2.15, 1.22, 0.29, 0.065)
    }
  }
  const arch = group(scene)
  for (const i of shell.children.slice()) if (i.isSprite) scene.add(i)
  batch(shell)
  batch(fittings, true)
  for (const k of [-1, 1]) {
    for (let i = -3; i <= 1; i++) {
      box(arch, k * 1.285, 0.001, i * 1.3, 0.033, 0.001, 1.144, line)
      box(arch, k * 1.338, 0.001, i * 1.3, 0.01, 0.001, 1.144, pale)
      box(arch, k * 1.245, 0.001, i * 1.3, 0.018, 0.002, 0.087, line)
    }
    for (let j = 0; j < 13; j++) {
      box(arch, k * (1.63 + j * 0.118), 0.003, -0.152, 0.037, 0.003, 0.185, line).rotation.y = -k * 0.52
    }
  }
  for (let j = -4; j < 4; j++) {
    box(arch, 0, -0.001, j * 1.418, 11, 0.004, 0.009, edge)
    box(arch, j * 1.45, -0.001, 0, 0.009, 0.004, 9, edge)
  }
  batch(arch)
  for (const part of [shell, fittings, arch]) {
    part.traverse((o) => {
      o.castShadow = false
    })
    freezeSubtree(part)
  }
  const specks = []
  for (let i = 0; i < 285; i++) specks.push(rng() * 6 - 3, rng() * 3, rng() * 3.3 - 2.68)
  const dustGeometry = new T.BufferGeometry()
  dustGeometry.setAttribute('position', new T.Float32BufferAttribute(specks, 3))
  const dust = new T.Points(
    dustGeometry,
    new T.PointsMaterial({
      map: glow,
      blending: T.AdditiveBlending,
      color: 0xa6ccee,
      transparent: true,
      opacity: 0.32,
      size: 0.023,
      depthWrite: false,
    }),
  )
  scene.add(dust)
  return { glow, dust }
}
// A separate, shallow dressing bay for the portrait, loadout and stash.
// The lights still illuminate the same skinned character and its attachments.
function dressingBay(scene, glow) {
  const bay = group(scene)
  const u = { clock: { value: 0 }, workshop: { value: false } }
  const panel = new T.Mesh(
    new T.PlaneGeometry(18, 6),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
    varying vec2 p;
    uniform float clock;
    uniform bool workshop;
    float hash(vec2 q){return fract(sin(dot(q,vec2(41.,289.)))*4191.17);}
    float noise(vec2 q){
      vec2 j=floor(q),f=fract(q);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(j),hash(j+vec2(1,0)),f.x),mix(hash(j+vec2(0,1)),hash(j+1.),f.x),f.y);
    }
    void main(){
      vec2 q=p*vec2(1.47,2.95)+vec2(clock*.08,-clock*.08);
      float mist=noise(q)*.53+noise(q*1.89)*.29+noise(q*3.97)*.18;
      if(workshop){
        vec3 slate=vec3(.0038,.004,.0043)+vec3(.0038,.007,.0084)*exp(-1.92*dot(p,p))*(.72+.28*mist);
        vec2 lamp=(p-vec2(1.08,.32))*vec2(13.,48.);
        vec2 glow=(p-vec2(1.08,.26))*vec2(9.,10.);
        vec2 strip=(p-vec2(.49,-.46))*vec2(5.4,54.);
        float slats=.53+.47*smoothstep(.1,.7,sin(143.*p.x));
        float lamps=exp(-dot(lamp,lamp))+.18*exp(-dot(glow,glow))+.65*slats*exp(-dot(strip,strip));
        gl_FragColor=vec4(slate+vec3(.16,.45,.49)*lamps,1.);
        return;
      }
      vec3 steel=vec3(.002,.008,.014);
      float overhead=exp(-.51*dot(p,p));
      vec3 skyline=vec3(.006,.036,.05)*overhead*(.38+.62*mist);
      vec2 pool=(p+vec2(-.23,.87))*vec2(.6,1.95);
      vec3 light=vec3(.157,.027,.016)*exp(-dot(pool,pool))*(.12+.75*mist);
      gl_FragColor=vec4(mix(vec3(.003,.009,.015),steel+skyline+light,smoothstep(-1.35,-.95,p.y)),1.);
    }`,
    }),
  )
  panel.position.set(0, 1.35, -1.49)
  bay.add(panel)
  const rng = randomSequence(48082)
  const embers = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: glow,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: T.AdditiveBlending,
    }),
    125,
  )
  embers.frustumCulled = false
  const sparks = Array.from({ length: embers.count }, (_, i) => {
    embers.setColorAt(i, new T.Color(3.4, 0.32 + rng() * 0.6, 0.07))
    return {
      x: (rng() - 0.36) * 5.1,
      y: rng() * 1.57,
      z: -1.43 + rng() * 1.8,
      vy: 0.073 + rng() * 0.18,
      s: 0.0014 + rng() ** 2 * 0.005,
    }
  })
  const obj = new T.Object3D()
  bay.add(embers)
  return (t, visible, inspection) => {
    bay.visible = visible
    if (!visible) return
    u.workshop.value = inspection
    embers.visible = !inspection
    if (inspection) return
    u.clock.value = t
    sparks.forEach(({ x, y, z, vy, s }, i) => {
      const h = (y + vy * t) % 1.57
      const a = s * Math.sin((Math.PI * h) / 1.57) * (0.78 + 0.22 * Math.cos(i + t * 6.7))
      obj.position.set(x + Math.sin(t * 0.64 + i) * 0.126, h, z)
      obj.rotation.z = Math.sin(t * 0.64 + i) * 0.63
      obj.scale.set(a * 1.84, a * (2.1 + vy * 22), 1)
      obj.updateMatrix()
      embers.setMatrixAt(i, obj.matrix)
    })
    embers.instanceMatrix.needsUpdate = true
  }
}
export function hangar(scene, lightsOnly = false) {
  const fill = new T.HemisphereLight(0xe4f7ff, 0xf8d9cb, 1.18)
  scene.add(fill)
  const sun = new T.DirectionalLight(0xffe4ce, 2.6)
  sun.position.set(-2.7, 4.6, 3.47)
  sun.target.position.set(0, 0.91, 0)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  Object.assign(sun.shadow.camera, { left: -1.98, right: 1.98, bottom: -1.9, top: 1.9, near: 0.36, far: 10 })
  sun.shadow.bias = -0.00017
  sun.shadow.normalBias = 0.0024
  sun.shadow.radius = 2
  scene.add(sun, sun.target)
  const rim = new T.DirectionalLight(0x97e6ff, 4.25)
  rim.position.set(2, 2.2, -2.9)
  scene.add(rim)
  if (lightsOnly) {
    sun.castShadow = false
    return () => {}
  }
  const side = new T.DirectionalLight(0xffad73, 1.91)
  side.position.set(-3, 1.7, -2)
  scene.add(side)
  const kick = new T.PointLight(0x90deff, 2.7, 3.8, 1.9)
  kick.position.set(0.37, 2.12, -0.79)
  scene.add(kick)
  const bounce = new T.PointLight(0xb8dcff, 2.6, 3.2, 1.9)
  bounce.position.set(-1.4, 0.8, 1.3)
  scene.add(bounce)
  const backdrop = group(scene)
  const { glow, dust } = makeRoom(backdrop)
  const bay = dressingBay(scene, glow)
  const floor = box(
    scene,
    0,
    -0.047,
    0,
    14,
    0.09,
    16,
    pbr('concrete_floor_worn_02', 0x576879, 3, 0.5, 0.35, 0.39),
  )
  floor.castShadow = false
  freezeSubtree(floor)
  const fade = { value: 0 }
  floor.material.onBeforeCompile = (shader) => {
    shader.uniforms.fade = fade
    shader.vertexShader =
      'varying float floorZ;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
       #include <worldpos_vertex>
       floorZ=(modelMatrix*vec4(transformed,1.)).z;
    `,
      )
    shader.fragmentShader =
      'uniform float fade; varying float floorZ;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
       #include <fog_fragment>
       float shadow=fade*(1.-smoothstep(-1.47,.35,floorZ));
       gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.003,.009,.015),shadow);
    `,
      )
  }
  const glass = new Reflector(new T.PlaneGeometry(12, 12), {
    color: 0x7899ab,
    textureWidth: 384,
    textureHeight: 216,
    multisample: 0,
    clipBias: 0.001,
  })
  glass.rotation.x = -PI / 2
  glass.position.y = -0.001
  glass.material.transparent = true
  glass.material.depthWrite = false
  glass.material.fragmentShader = glass.material.fragmentShader
    .replace(
      'vec4 base = texture2DProj( tDiffuse, vUv );',
      `
   vec2 pos=vUv.xy/vUv.w;
   vec3 tint=vec3(0.);
   vec2 axis=vec2(.57,.72);
   for(int i=0;i<8;i++){
     tint+=texture2D(tDiffuse,pos+axis*vec2(.0046,.011)*sqrt(float(i)+.35)).rgb;
     axis=mat2(-.737,.676,-.676,-.737)*axis;
   }
   vec4 base=vec4(tint/8.,1.);`,
    )
    .replace('blendOverlay( base.rgb, color ), 1.0', 'blendOverlay( base.rgb, color ), .19')
  const drawGlass = glass.onBeforeRender
  let glassFrame = 0
  const lastCamQ = new T.Quaternion()
  const lastCamP = new T.Vector3(1e5, 1e5, 1e5)
  glass.onBeforeRender = function (renderer, targetScene, camera, ...rest) {
    if (compactGraphics || targetScene.userData.lowQuality) return
    const moved =
      lastCamP.distanceToSquared(camera.position) > 0.0025 ||
      lastCamQ.angleTo(camera.quaternion) > 0.015
    if (!moved && glassFrame++ % 2 !== 0) return
    lastCamP.copy(camera.position)
    lastCamQ.copy(camera.quaternion)
    drawGlass.call(this, renderer, targetScene, camera, ...rest)
  }
  scene.add(glass)
  const contacts = []
  for (const [x, z, r] of [
    [0, 0, 0.154],
    [-0.79, -0.83, 0.17],
    [0.84, -1.13, 0.17],
  ]) {
    const contact = group(scene, x, 0.007, z)
    for (const [side, w, d] of [
      [0, 1.38, 0.92],
      [-1, 0.28, 0.445],
      [1, 0.28, 0.445],
    ]) {
      const mat = new T.MeshBasicMaterial({
        color: 0x000204,
        map: glow,
        opacity: side ? 0.96 : 0.72,
        transparent: true,
        depthWrite: false,
      })
      const o = plane(contact, r * side, side ? 0.001 : 0, 0, w, d, mat, 0, true)
      o.renderOrder = 3
    }
    contacts.push(contact)
  }
  const defaultEnvironment = scene.environmentIntensity
  let shadowFrame = 0
  let lastMode = ''
  return (t, zoom, yaw, { hall = false, fitting = false, inspecting = false, teammates = 0 }) => {
    const mode = `${hall}|${fitting}|${inspecting}|${teammates}`
    if (mode !== lastMode || !sun.shadow.map || shadowFrame++ % 2 === 0) {
      sun.shadow.needsUpdate = true
      lastMode = mode
    }
    scene.environmentIntensity = inspecting ? 0.95 : defaultEnvironment
    fade.value = hall ? 0 : 1
    backdrop.visible = hall
    floor.visible = !fitting
    contacts[0].visible = !fitting
    bay(t, !hall && !fitting, inspecting)
    dust.visible = !inspecting
    fill.intensity = fitting ? 2.08 : 1.18
    sun.color.setHex(fitting ? 0xffeee8 : 0xffe4ce)
    bounce.intensity = fitting ? 3.1 : 2.6
    kick.color.setHex(hall ? 0x90deff : 0xff7750)
    kick.position.set(hall ? 0.37 : 0.83, hall ? 2.12 : 1.51, hall ? -0.79 : -0.6)
    kick.intensity = hall ? 2.7 : 4.16
    rim.intensity = hall ? 4.25 : 1.13
    side.color.setHex(hall ? 0xffad73 : 0x8dd7ff)
    side.intensity = hall ? 1.91 : 2.67
    sun.intensity = hall ? 2.64 : 2.41
    if (fitting) {
      sun.intensity = 4.06
      side.color.setHex(0xff1f39)
      side.intensity = 8.9
      rim.intensity = 3.05
      kick.color.setHex(0xfff4f4)
      kick.intensity = 1.28
    }
    if (inspecting) {
      sun.color.setHex(0xfff1e2)
      sun.intensity = 4.55
      fill.intensity = 2.35
      rim.intensity = 4.2
      side.color.setHex(0xd6ebff)
      side.intensity = 3.25
      bounce.intensity = 4.2
      kick.color.setHex(0xc0dfef)
      kick.intensity = 2.4
    }
    contacts[0].rotation.y = yaw - 0.105
    contacts[1].rotation.y = 0.36
    contacts[2].rotation.y = -0.41
    contacts[1].visible = teammates >= 1
    contacts[2].visible = teammates >= 2
    glass.visible = hall && zoom < 0.31 && !compactGraphics && !scene.userData.lowQuality
    dust.position.set(
      0.156 * Math.sin(0.42 * t),
      0.123 * Math.sin(0.65 * t),
      -0.36 + 0.09 * Math.sin(0.53 * t),
    )
  }
}
