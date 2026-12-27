import { graphicsProfile } from './device.js'
import { batchCells, fixTransform, freezeSubtree, spatialSectors, visibilityRanges } from './staticScene.js'
import { RAID_SECONDS } from './simulation/timing.js'
import { officeDetail } from './officeDetail.js'
import { reliefTable } from './reliefTable.js'
import { galleryLight } from './galleryLight.js'
import { yardFinish, yardMarks } from './yard.js'
import { waterCourt } from './canalDistrict.js'
import { towerFaces } from './northWorks.js'
import { groundSurvey } from './grounds.js'
import { officeSurfaces, leafMesh } from './officeSurfaces.js'
import { lining, slabGeometry } from './lining.js'
import { catchMesh } from './fishery.js'
import { campfires } from './hearth.js'
import { splashes } from './wake.js'
import { signs } from './signage.js'
import { thermalBath } from './pond.js'
import { civicSurfaces } from './civicSurfaces.js'
import { enamel } from './enamel.js'
import { machinery } from './machinery.js'
import { ecology } from './ecology.js'
import { arcadeTools, mosaic, springWater } from './arcade.js'
import { textiles } from './textiles.js'
import { riverbank } from './stream.js'
import { sailing } from './sailing.js'
import { planting } from './planting.js'
import { firForest } from './fir.js'
import { crossingBoards } from './crossing.js'
import { relief } from './relief.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { canvasTex, group, model, mat } from './render.js'
import { landscape } from './terrain.js'
import { blocks, shafts } from './basin.js'

export function expand(scene, arch, props, add, solids, palette) {
  const sky = group(scene),
    below = group(scene),
    // Static range and instance submission do not need to be rebuilt on every
    // display frame. A small cadence reduces CPU work on phones and integrated GPUs.
    ranges = visibilityRanges(12, graphicsProfile.staticCadence)
  const unit = new T.BoxGeometry(),
    rod = new T.CylinderGeometry(0.5, 0.5, 1, 16)
  const drum = new T.CylinderGeometry(0.5, 0.5, 1, 40)
  const coping = new T.CylinderGeometry(0.5, 0.5, 1, 96)
  const tube = new T.TorusGeometry(1, 0.218, 9, 48)
  const cone = new T.CylinderGeometry(0.5, 0.119, 1, 32)
  const profileEnd = new T.Shape()
  profileEnd.moveTo(-0.5, -0.5).lineTo(0.5, -0.5).lineTo(0, 0.5).closePath()
  const endGeo = new T.ExtrudeGeometry(profileEnd, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)
  const batches = new Map(),
    cursor = new T.Object3D()
  let survey = groundSurvey()
  const gallery = galleryLight()
  const finishSlabs = lining(palette.noise)
  const civic = civicSurfaces(palette)
  const paints = {
    ...civic,
    ...palette,
    ...officeSurfaces(),
    interior: finishSlabs.material,
    mosaic: mosaic(),
    scales: mat(0xffffff, 0.48, 0.312, { vertexColors: true, side: T.DoubleSide }),
    gold: palette.ochre,
    rust: palette.red,
    mint: palette.sage,
    teak: palette.wood.clone(),
    drift: palette.wood.clone(),
    coral: palette.red.clone(),
    glass: mat(0x284553, 0.72, 0.18, { envMapIntensity: 1.51 }),
    rubber: mat(0x202124, 0.055, 0.82),
    pearl: mat(0xe6e1d7, 0.25, 0.414),
    paint: mat(0x186481, 0.33, 0.346),
    sunset: mat(0xbd432c, 0.29, 0.423),
    aluminum: mat(0xbcc1bd, 0.717, 0.363),
    forest: mat(0x43645e, 0.328, 0.375),
    canvas: mat(0x646747, 0.06, 0.927),
    orchard: mat(0x9eae95, 0.094, 0.71, {
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0.358,
    }),
    citrus: mat(0xee8e13, 0.037, 0.563),
    redfruit: mat(0xbb3a21, 0.045, 0.36),
    linen: mat(0xd6dfdf, 0.027, 0.85),
    aqua: new T.MeshBasicMaterial({ color: new T.Color(0.19, 1.8, 1.52) }),
    screen: new T.MeshStandardMaterial({ color: 0x133749, emissive: 0x175c72, roughness: 0.35 }),
    beacon: new T.MeshBasicMaterial({ color: new T.Color(3.5, 0.11, 0.044) }),
    lantern: new T.MeshStandardMaterial({
      color: 0xffd5a1,
      emissive: 0xff9f3e,
      emissiveIntensity: 0.52,
      roughness: 0.788,
    }),
    water: new T.MeshStandardMaterial({
      color: 0x276b74,
      roughness: 0.19,
      metalness: 0.42,
      envMapIntensity: 1.35,
    }),
  }
  const flow = { value: 0 }
  paints.teak.color.setHex(0xc6aa86)
  paints.drift.color.setHex(0xac9b82)
  paints.coral.color.setHex(0xff6737).multiplyScalar(2.2)
  const groundFog = scene.fog.color.clone(),
    deepFog = new T.Color(0x10222a)
  paints.water.onBeforeCompile = (shader) => {
    shader.uniforms.flow = flow
    shader.uniforms.eddy = { value: palette.noise }
    shader.vertexShader =
      'varying vec3 wp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      wp=(instanceMatrix*vec4(position,1.)).xyz;
    `,
      )
    shader.fragmentShader =
      'varying vec3 wp; uniform float flow; uniform sampler2D eddy;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec2 uv=wp.xz;
      vec2 a=uv*vec2(.05,.28)-vec2(flow*.083,flow*.019);
      vec2 b=uv*vec2(.15,.61)-vec2(flow*.11,-flow*.036);
      vec2 ripple=vec2(texture2D(eddy,a).r,texture2D(eddy,b).r)-.5;
      vec3 wave=vec3(ripple.x*.6,1.,ripple.y*.83);
      normal=normalize(mat3(viewMatrix)*wave);
      float foam=(1.-step(181.,abs(uv.x)))*step(-90.,uv.y)*smoothstep(8.3,9.85,abs(uv.y+63.)+ripple.x*5.+ripple.y);
      float glint=smoothstep(.125,.29,ripple.y+ripple.x);
      diffuseColor.rgb=mix(vec3(.013,.104,.129),vec3(.09,.31,.33),clamp(.5+2.7*ripple.x,0.,1.));
      diffuseColor.rgb+=vec3(.5,.77,.71)*(foam+.26*glint);
    `,
      )
  }
  // A world-aligned occlusion texture anchors buildings, containers and vegetation
  // on the ground, including outside the moving directional shadow frustum.
  const contact = { value: null }
  function bake() {
    scene.userData.rooms?.bake()
    gallery.bake(solids)
    finishSlabs.bake(solids)
    const dim = graphicsProfile.contactMap
    const field = canvasTex(dim, dim, (c) => {
      c.fillStyle = 'white'
      c.fillRect(0, 0, dim, dim)
      c.translate(dim / 2, dim / 2)
      c.scale(dim / 1104, dim / 1104)
      for (const [x, z, w, d] of blocks) {
        c.fillStyle = '#949494'
        c.fillRect(x - w / 2, z - d / 2, w, d)
      }
      c.fillStyle = '#252525'
      for (const b of solids) {
        if (b.slope) {
          const r = b.w < 1 ? Math.max(1, b.h * 0.31) : Math.max(b.w, b.d) * 0.78
          const x = b.x + r * 0.18,
            z = b.z - r * 0.13
          const patch = c.createRadialGradient(x, z, 0, x, z, r)
          patch.addColorStop(0, '#212520f9')
          patch.addColorStop(0.48, '#28282890')
          patch.addColorStop(1, '#30303000')
          c.fillStyle = patch
          c.fillRect(x - r, z - r, 2 * r, 2 * r)
          c.fillStyle = '#252525'
          continue
        }
        if (b.deck || b.ground || b.y > 0.19 || b.y + b.h < 0.28 || b.water || b.stairs) continue
        c.fillRect(b.left - 0.13, b.top - 0.13, b.w + 0.26, b.d + 0.26)
      }
      c.resetTransform()
      const cp = document.createElement('canvas')
      cp.width = cp.height = dim
      cp.getContext('2d').drawImage(c.canvas, 0, 0)
      for (const [blur, alpha] of [
        [3, 0.88],
        [11, 0.52],
        [32, 0.27],
      ]) {
        c.globalAlpha = alpha
        c.filter = 'blur(' + blur + 'px)'
        c.drawImage(cp, 0, 0)
      }
    })
    field.colorSpace = T.NoColorSpace
    field.flipY = false
    field.anisotropy = 1
    contact.value = field
  }
  const marks = yardMarks()
  const cubeMats = enamel(paints, palette.noise)
  for (const material of Object.values(civic)) cubeMats.set(material, material)
  function finish(m) {
    if (cubeMats.has(m)) return cubeMats.get(m)
    if (!m.map || m.isMeshBasicMaterial) return m
    const p = m.clone(),
      tile = m.userData.tile || 3
    const ground = m === palette.gravel || m === palette.road || m === palette.floor || m === palette.pavers
    const sand = m === palette.gravel
    p.customProgramCacheKey = () => 'concourse-' + tile + '-' + ground + '-' + sand
    p.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 vSite;\n' +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
      #include <uv_vertex>
      vSite=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 N=abs(normalize(mat3(instanceMatrix)*normal));
      vec2 sampleUV=N.y>.65?vSite.xz:N.x>.65?vSite.zy:vSite.xy;
      vMapUv=sampleUV/${tile.toFixed(3)};
      #ifdef USE_NORMALMAP
      vNormalMapUv=vMapUv;
      #endif
    `,
        )
      shader.fragmentShader =
        'varying vec3 vSite; uniform sampler2D siteNoise,contact;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      vec2 a=vec2(vSite.x+vSite.z*.88,vSite.y*.63+vSite.z*.7);
      float grime=texture2D(siteNoise,a*.14).r;
      float grain=texture2D(siteNoise,a*vec2(.71,.095)).r;
      float wall=mod(vSite.y+.02,4.2);
      diffuseColor.rgb*=clamp(1.+(grime-.53)*1.58+(grain-.48)*.86,.46,1.4);
      diffuseColor.rgb*=1.-.34*(1.-smoothstep(.02,.79,wall))*smoothstep(.22,.69,grain);
    `,
        )
      if (ground) {
        shader.uniforms.contact = contact
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float nearGround=1.-smoothstep(.06,.32,abs(vSite.y));
        float ao=texture2D(contact,vSite.xz/1104.+.5).r;
        float dirt=texture2D(siteNoise,vSite.xz*.024).r;
        diffuseColor.rgb*=mix(1.,.18+.82*ao,nearGround);
        diffuseColor.rgb*=clamp(.95+1.69*(dirt-.5),.67,1.15);
        ${
          sand
            ? `
        float stone=texture2D(siteNoise,vSite.xz*.17).r;
        float seam=smoothstep(.36,.7,.46*stone+.54*dirt);
        diffuseColor.rgb*=mix(vec3(.65,.69,.73),vec3(.9,.94,.96),seam);
        `
            : ''
        }
      `,
        )
      }
      if (sand || m === palette.road) yardFinish(shader, marks, sand)
      shader.uniforms.siteNoise = { value: palette.noise }
    }
    cubeMats.set(m, p)
    return p
  }
  function primitive(geo, x, y, z, w, h, d, t, rot = 0, rx = 0, rz = 0) {
    scene.userData.rooms?.register(t, x, y, z, w, d)
    const m = paints[t]
    if (!m) throw new Error('Unknown surface ' + t)
    if (
      geo === unit &&
      t !== 'gravel' &&
      y + h * 0.5 >= -0.053 &&
      y - h * 0.5 < 0.092 &&
      Math.max(w, d) > 0.82 &&
      Math.min(w, d) > 0.075
    )
      survey.paving(x, z, w, d, rot)
    if (y < 0 && (t === 'light' || t === 'aqua')) gallery.add(t, x, y, z, w, d)
    const underground = y < -0.42 && y + h / 2 < 0.1 && t !== 'water' && z < 465
    const cap = y === -0.214 && t === 'gravel'
    const small = m === paints.scales || (Math.max(w, h, d) < 3.6 && Math.min(w, h, d) < 0.19)
    const cell = small ? 42 : 78
    const key = [Math.floor(x / cell), Math.floor(z / cell), small, underground, cap, geo.id, m.id].join('/')
    if (!batches.has(key)) batches.set(key, { geo, m, list: [], small, underground, cap })
    cursor.position.set(x, y, z)
    cursor.scale.set(w, h, d)
    cursor.rotation.set(rx, rot, rz, 'YXZ')
    cursor.updateMatrix()
    batches.get(key).list.push(cursor.matrix.clone())
  }
  const blade = leafMesh()
  const B = (...v) => primitive(unit, ...v)
  const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.079)
  const funnel = (x, y, z, r, h, m) => primitive(cone, x, y, z, 2 * r, h, 2 * r, m)
  const panel = (...v) => primitive(rounded, ...v)
  const gable = (...v) => primitive(endGeo, ...v)
  const profile = [
    [0.23, -0.42],
    [0.38, -0.5],
    [0.456, -0.48],
    [0.496, -0.368],
    [0.5, -0.188],
    [0.496, 0.356],
    [0.464, 0.471],
    [0.38, 0.5],
    [0.23, 0.43],
    [0.23, -0.42],
  ]
  const tireGeo = new T.LatheGeometry(
    profile.map((q) => new T.Vector2(...q)),
    graphicsProfile.tier === 'low' ? 10 : graphicsProfile.tier === 'medium' ? 14 : 24,
  )
  function tire(x, y, z, r, w, yaw = 0) {
    primitive(tireGeo, x, y, z, r * 2, w, r * 2, 'rubber', yaw, 0, Math.PI / 2)
  }
  function C(x, y, z, r, h, m, axis = 'y', yaw = 0) {
    primitive(
      r > 3.68 && h < 0.74 ? coping : r > 1.33 ? drum : rod,
      x,
      y,
      z,
      r * 2,
      h,
      r * 2,
      m,
      yaw,
      axis === 'z' ? Math.PI / 2 : 0,
      axis === 'x' ? Math.PI / 2 : 0,
    )
  }
  const fishGeo = catchMesh()
  const boards = signs()
  const { L } = boards
  const range = relief(scene, palette, contact)
  const updateFerry = sailing(range.root, palette)
  const machines = machinery(range.root)
  const coals = campfires(range.root, flow, palette.noise)
  const plants = planting(range.root, flow)
  const sails = textiles(range.root, flow)
  const firs = firForest(range.root, flow)
  const updateBoards = crossingBoards(range.root)
  const hands = []
  const charcoal = mat(0x15323a, 0.21, 0.47),
    vermilion = mat(0xb33a13, 0.14, 0.55)
  for (const { x, y, z, s } of towerFaces) {
    const dial = group(sky, x, y, z)
    if (s < 0) dial.rotation.y = Math.PI
    for (const [r, width, period, off, m] of [
      [0.779, 0.109, 43200, 0.079, charcoal],
      [1.109, 0.079, 3600, 0.121, charcoal],
      [1.275, 0.034, 60, 0.179, vermilion],
    ]) {
      const hand = group(dial)
      const needle = new T.Mesh(unit, m)
      needle.scale.set(width, r + 0.129, 0.032)
      needle.position.set(0, (r - 0.129) * 0.5, off)
      hand.add(needle)
      hands.push({ hand, period })
    }
  }
  const fans = []
  function rotor(x, y, z, k) {
    const fan = group(sky, x, y, z)
    const parts = new Map()
    for (let i = 0; i < 3; i++) {
      const arm = group(fan)
      arm.rotation.z = (i * Math.PI * 2) / 3
      for (const [h, w, l, top, m] of [
        [1, 0.34, 2.2, 0.74, 'steel'],
        [3.2, 0.74, 2.1, 1.05, 'cream'],
        [5.3, 1.05, 6.7, 0.38, 'cream'],
        [12, 0.38, 1.2, 0.13, 'rust'],
      ]) {
        const key = m + h
        if (!parts.has(key)) {
          const g = new T.CylinderGeometry(top * 0.5, w * 0.5, l, 8)
          g.scale(1, 1, 0.38)
          parts.set(key, g)
        }
        const blade = new T.Mesh(parts.get(key), paints[m])
        blade.position.set(0, h + l / 2, 0)
        blade.castShadow = true
        arm.add(blade)
      }
    }
    fans.push({ fan, offset: k * 0.73, speed: 0.55 + k * 0.035 })
  }
  const { scan, tree, grass, stone, scans, tufts } = ecology(plants, firs)
  let updateBath
  const furniture = officeDetail(scene, paints)
  const api = {
    furniture,
    table: () => reliefTable(below, api),
    hearth: coals.hearth,
    fish: (x, y, z, len, angle) => primitive(fishGeo, x, y, z, len, len, len, 'scales', angle),
    pool: (x, z, y) => {
      updateBath = thermalBath(range.root, flow, palette.noise, x, z, y)
    },
    runner: machines.runner,
    panel,
    leaf: (...v) => primitive(blade, ...v),
    tire,
    funnel,
    gable,
    dish: machines.dish,
    rake: machines.rake,
    anemometer: machines.anemometer,
    ring: (x, y, z, r, m, rot = 0, rx = 0) => primitive(tube, x, y, z, r, r, r, m, rot, rx),
    sock: sails.sock,
    boom: machines.boom,
    awning: sails.awning,
    wire: sails.wire,
    ...arcadeTools(primitive),
    scan,
    tree,
    grass,
    stone,
    palm: plants.palm,
    crop: plants.crop,
    bush: plants.bush,
    vine: plants.vine,
    B,
    C,
    L,
    rotor,
    asset: (name, x, y, z, s, a, i) => model(props, name, x, y, z, s, a, i),
  }
  const data = landscape(api, add)
  const updateFountains = springWater(range.root, flow)
  const updateCourt = springWater(range.root, flow, waterCourt)
  range.skyline({ scan, tree: firs.tree })
  const footprints = splashes(range.root, flow)
  const banks = riverbank(range.root, palette.noise, flow, scans, tufts, footprints, survey.finish(solids), api)
  survey = null
  const updateGarden = plants.finish()
  const updateSails = sails.finish()
  const updateFirs = firs.finish()
  // The reverse faces of the surface slab form the ceiling of B1.
  const ceiling = group(scene)
  // Swap only the profile of repeated round parts. Keep every instance,
  // its transform, and its original conservative bound in both modes.
  const simpler = new Map([
    [rod, new T.CylinderGeometry(0.5, 0.5, 1, 8)],
    [drum, new T.CylinderGeometry(0.5, 0.5, 1, 12)],
    [coping, new T.CylinderGeometry(0.5, 0.5, 1, 24)],
    [tube, new T.TorusGeometry(1, 0.218, 5, 16)],
    [cone, new T.CylinderGeometry(0.5, 0.119, 1, 10)],
    [rounded, unit],
  ])
  const basic = new Map([
    [rod, new T.CylinderGeometry(0.5, 0.5, 1, 5)],
    [drum, new T.CylinderGeometry(0.5, 0.5, 1, 7)],
    [coping, new T.CylinderGeometry(0.5, 0.5, 1, 12)],
    [tube, new T.TorusGeometry(1, 0.218, 3, 9)],
    [cone, new T.CylinderGeometry(0.5, 0.119, 1, 6)],
    [tireGeo, new T.LatheGeometry([0, 1, 3, 5, 7, 8, 9].map(i => new T.Vector2(...profile[i])), 8)],
    [rounded, unit],
  ])
  const profiles = []
  const city = group(sky)
  const packed = group(sky)
  packed.visible = false
  for (const { geo, m, list, small, underground, cap } of batches.values()) {
    const obj = new T.InstancedMesh(
      m === paints.interior ? slabGeometry(geo, list) : geo,
      underground ? gallery.lit(finish(m)) : finish(m),
      list.length,
    )
    for (let i = 0; i < list.length; i++) obj.setMatrixAt(i, list[i])
    obj.castShadow = !small && !underground && !m.transparent && !m.isMeshBasicMaterial
    obj.receiveShadow = true
    obj.computeBoundingSphere()
    if (basic.has(obj.geometry)) {
      profiles.push({ obj, full: obj.geometry, light: simpler.get(obj.geometry) ?? obj.geometry, basic: basic.get(obj.geometry) })
    }
    ;(cap ? ceiling : underground ? below : obj.material.transparent ? sky : city).add(obj)
    fixTransform(obj)
    if (small) obj.layers.set(1)
    if (small || (!underground && !cap)) {
      const activeDistance = graphicsProfile.activeDistance
      ranges.add(obj, obj.boundingSphere.radius + (small ? Math.max(44, graphicsProfile.propDistance - 4) : activeDistance))
    }
  }
  // Only the instance buffers are used after baking. Discard the temporary Matrix4 lists.
  batches.clear()
  for (const root of [sky, city, packed, below, ceiling, range.root]) fixTransform(root)
  // Terrain instances change detail levels but have fixed local transforms.
  // Group static world-anchored nodes into spatial sectors and freeze them.
  // Keep articulated props and the water surface on their normal update path.
  const nearSectors = spatialSectors(range.root, 160)
  const farSectors = spatialSectors(range.root, 180)
  const isIdentity = (o) =>
    o.position.x === 0 &&
    o.position.y === 0 &&
    o.position.z === 0 &&
    o.rotation.x === 0 &&
    o.rotation.y === 0 &&
    o.rotation.z === 0 &&
    o.scale.x === 1 &&
    o.scale.y === 1 &&
    o.scale.z === 1
  const scratchSphere = new T.Sphere()
  for (const part of range.root.children.slice()) {
    if (!isIdentity(part)) continue
    let sphere = null
    let layer1 = false
    if (part.isInstancedMesh) {
      if (!part.boundingSphere) part.computeBoundingSphere()
      sphere = part.boundingSphere
      layer1 = part.layers.mask === 2
    } else if (part.isMesh && part.geometry?.isInstancedBufferGeometry) {
      if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere()
      sphere = part.geometry.boundingSphere
      layer1 = part.layers.mask === 2
    } else if (
      part.isGroup &&
      part.children.length &&
      part.children.every((o) => o.isInstancedMesh && isIdentity(o))
    ) {
      layer1 = part.children.every((o) => o.layers.mask === 2)
      part.children.forEach((o, i) => {
        if (!o.boundingSphere) o.computeBoundingSphere()
        if (i === 0) scratchSphere.copy(o.boundingSphere)
        else scratchSphere.union(o.boundingSphere)
      })
      sphere = scratchSphere
    } else {
      continue
    }
    if (!sphere || !Number.isFinite(sphere.radius) || sphere.radius <= 0 || sphere.radius > 350) {
      fixTransform(part)
      if (part.isGroup) part.traverse(fixTransform)
      continue
    }
    if (layer1) nearSectors.add(part, sphere.center.x, sphere.center.z, sphere.radius + 130)
    else farSectors.add(part, sphere.center.x, sphere.center.z, sphere.radius + 640)
  }
  nearSectors.finish()
  farSectors.finish()
  furniture.finish()
  boards.finish(scene)
  // Reuse two local lights; the number of shader lights stays constant.
  const strip = new T.PointLight(0x91e7ff, 0, 12, 1.9),
    edge = new T.PointLight(0xffb875, 0, 10, 1.8)
  scene.add(strip, edge)
  const sun = scene.children.find((o) => o.isDirectionalLight)
  const submitCells = batchCells(city.children, packed, Math.max(2, graphicsProfile.cellCadence))
  city.removeFromParent()
  freezeSubtree(packed)
  freezeSubtree(below)
  freezeSubtree(ceiling)
  packed.visible = true
  // The camera and sun matrices are current here, before Three builds its
  // render list. On shadow refresh include casters behind the player too.
  scene.onBeforeRender = (renderer, scene, camera) => {
    // The nested water pass draws layer zero of the same visible batches.
    // Never replace the main camera's pending instance buffers mid-draw.
    if (!sky.visible || scene.userData.reflecting) return
    // A disabled atlas never consumes needsUpdate. Do not submit off-camera
    // casters or rebuild all city batches every frame while it is disabled.
    const shadow = sun?.castShadow && sun.shadow.needsUpdate ? sun.shadow : null
    shadow?.updateMatrices(sun)
    submitCells(camera, shadow?.getFrustum())
  }
  let previousQuality
  let propCullFrame = 0
  let propCullX = NaN
  let propCullZ = NaN
  let previousTunnel = false
  function update(p, time = 0) {
    const { lowQuality: compact, minimalQuality: minimal } = scene.userData
    const quality = minimal ? 'basic' : compact ? 'light' : 'full'
    if (quality !== previousQuality) {
      for (const profile of profiles) profile.obj.geometry = profile[quality]
      previousQuality = quality
    }
    furniture.update(p)
    flow.value = time
    scene.userData.skyClock.value = time
    range.updateForest(p, compact, minimal)
    footprints.update()
    banks(p, compact, minimal)
    nearSectors.update(p)
    farSectors.update(p)
    updateFerry(p, time)
    machines.update(p, time)
    for (const { hand, period } of hands)
      hand.rotation.z = (-Math.PI * 2 * (9 * 3600 - (p.clock ?? RAID_SECONDS))) / period
    updateGarden(p, compact, minimal)
    updateSails(p)
    updateFirs(p, compact, minimal)
    updateFountains(p)
    updateCourt(p)
    updateBath?.(p)
    updateBoards(p)
    for (const { fan, offset, speed } of fans) fan.rotation.z = time * speed + offset
    const low = p.y < -0.25
    const mix = Math.max(0, Math.min(1, (-p.y - 0.44) / 4.7))
    const bySteps = shafts.some((h) => Math.abs(h.x - p.x) < 10 && Math.abs((h.top + h.foot) * 0.5 - p.z) < 21)
    const tunnel = p.y < -4.8 && !bySteps
    arch.visible = sky.visible = range.root.visible = !tunnel
    props.visible = !tunnel
    const propMoved = !Number.isFinite(propCullX) || (p.x - propCullX) ** 2 + (p.z - propCullZ) ** 2 >= 16
    const propCullDue = propMoved || propCullFrame++ % graphicsProfile.staticCadence === 0 || tunnel !== previousTunnel
    if (!tunnel && propCullDue) {
      for (const obj of props.children) {
        const c = obj.boundingSphere.center
        obj.visible = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < obj.userData.range ** 2
      }
      propCullX = p.x
      propCullZ = p.z
    }
    previousTunnel = tunnel
    scene.fog.color.copy(groundFog).lerp(deepFog, mix)
    scene.fog.density = 0.00395 + 0.023 * mix
    scene.environmentIntensity = 0.39 - 0.35 * mix
    if (sky.visible !== data.surfaceVisible) {
      data.surfaceVisible = sky.visible
      if (sun) sun.shadow.needsUpdate = true
    }
    strip.position.set(p.x, p.y + 2.75, p.z)
    strip.intensity = low ? 9 : 1.9
    edge.position.set(p.x - 4 * Math.sin(p.yaw), p.y + 2.7, p.z - 4 * Math.cos(p.yaw))
    edge.intensity = low ? 6.3 : 1.6
    coals.update(p, edge)
    ranges.update(p)
    below.visible = low || bySteps || Math.abs(Math.abs(p.x) - 65) < 58 || Math.abs(p.z + 63) < 60
  }
  return { ...data, update, bake, splash: footprints.emit, clearSplashes: footprints.reset }
}
