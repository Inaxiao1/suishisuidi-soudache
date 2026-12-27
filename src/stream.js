import { reedBeds } from './reeds.js'
import { cascade } from './cascade.js'
import { strata } from './karst.js'
import { rippleHeader, rippleBody } from './wake.js'
import { looseStone } from './shingle.js'
import { meadow } from './meadow.js'
import { detailLevels } from './lod.js'
import { roundOutcrop, scarpBack, scarpMaterial } from './scarp.js'
import { groundcover } from './field.js'
import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { inlet, ferryAt } from './coast.js'
import { channels, channelAt, elevation, roadDistance, inside, sites, services } from './valley.js'
import { canopy, benches, outcrops } from './gorge.js'
import { modelSource, group, randomSequence, texture } from './render.js'

// A single water plane follows the banks of the reservoir and the river.
// Reflect the scene only from nearby banks, where the image is resolvable.
function waterSheet(root, noise, time, reaches, tide = 0.059, footprints) {
  const positions = [],
    uv = [],
    index = []
  // Clip at the walkable decks. Two nearly coplanar sheets otherwise
  // flicker through one another near the far bank at oblique angles.
  for (const { rows, cuts = [], spans = [] } of reaches) {
    const overlap = tide > 0 ? 0.12 : 0
    for (let z = rows[0][0]; z < rows.at(-1)[0]; z++) {
      if (cuts.some(([a, b]) => z >= a && z < b)) continue
      const banks = [channelAt(rows, z), channelAt(rows, z + 1)]
      for (let j = 0; j <= spans.length; j++) {
        const a = j ? spans[j - 1][1] : -Infinity,
          b = j < spans.length ? spans[j][0] : Infinity
        if (banks.every(([l, r]) => l - overlap >= b || r + overlap <= a)) continue
        const i = positions.length / 3
        for (const [k, [l, r]] of banks.entries()) {
          const left = Math.min(b, Math.max(a, l - overlap)),
            right = Math.max(a, Math.min(b, r + overlap))
          positions.push(left, -z - k, 0, right, -z - k, 0)
          uv.push(left - l, r - left, right - l, r - right)
        }
        index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const river = new Water(g, {
    textureWidth: 512,
    textureHeight: 288,
    waterNormals: noise,
    sunDirection: new T.Vector3(-0.59, 0.72, 0.37).normalize(),
    waterColor: 0x2d7364,
    sunColor: 0xffeed7,
    distortionScale: 0.82,
    fog: true,
  })
  river.rotation.x = -Math.PI / 2
  river.position.y = tide
  root.add(river)
  const mat = river.material
  mat.uniforms.time = time
  mat.uniforms.shingle = { value: texture('sandy_gravel') }
  mat.uniforms.nearBank = { value: 0 }
  if (footprints) {
    mat.uniforms.contacts = footprints.contacts
    mat.uniforms.recentStep = footprints.recentStep
  }
  mat.uniforms.wake = { value: new T.Vector4() }
  mat.vertexShader =
    'varying vec2 banks;\n' + mat.vertexShader.replace('void main() {', 'void main() {banks=uv;')
  mat.fragmentShader =
    (footprints ? rippleHeader : '') +
    'varying vec2 banks; uniform sampler2D shingle; uniform float nearBank; uniform vec4 wake;\n' +
    mat.fragmentShader
  mat.fragmentShader = mat.fragmentShader
    .replace(
      /vec4 noise = getNoise[\s\S]*?vec3 diffuseLight/,
      `
      vec2 p=worldPosition.xz;
      vec2 drift=p*vec2(.067,.25)+vec2(time*.018,-time*.112);
      vec2 n=vec2(texture2D(normalSampler,drift).r,texture2D(normalSampler,drift.yx*.47+time*.035).r)-.5;
      vec2 crest=vec2(texture2D(normalSampler,p*.034-time*.036).r,texture2D(normalSampler,.016*p.yx+time*.027).r)-.5;
      float impact=length((p-vec2(-246.,-42.))*vec2(1.,.49));
      vec2 dir=normalize(p-vec2(-246.,-42.)+.0001);
      vec2 wave=n*vec2(.32,.53)+crest*.34+dir*.053*sin(impact*3.1-time*5.8)*(1.-smoothstep(3.,15.,impact));
      float tide=step(470.,p.y);
      float margin=min(banks.x,banks.y);
      float ripple=sin(time*1.714+p.y*1.518+p.x*.71+crest.x*6.13);
      float silt=.536*(texture2D(normalSampler,p*.051).r-.5)+.079*sin(p.y*.94+3.*crest.x);
      float edge=margin+.137+.109*ripple+clamp(silt*1.4+.116*sin(.96*p.x+.64*p.y),-.323,.302);
      if(tide<.5&&edge<0.)discard;
      wave+=.043*vec2(ripple,crest.y)*exp(-abs(edge));
      wave+=tide*(vec2(.034,.082)*sin(vec2(.69,.75)*p.y+time*1.76+crest*3.)+crest*.123);
      ${footprints ? rippleBody : 'float spindrift=0.;'}
      vec3 surfaceNormal=normalize(vec3(wave.x,1.,wave.y));
      vec3 diffuseLight`,
    )
    .replace(
      'vec3 outgoingLight = albedo;',
      `
      float lightMask=.41+.59*getShadowMask();
      float shallow=1.-smoothstep(5.,10.,abs(p.y-16.));
      float scum=1.-smoothstep(1.,6.5,impact+n.y*7.+crest.x*4.);
      vec3 tint=mix(vec3(.021,.132,.126),vec3(.053,.253,.19),clamp(.5+crest.x*3.+n.x,0.,1.));
      if(tide>.5) {
        vec2 w=p-wake.xy;
        float si=sin(wake.z),cs=cos(wake.z);
        vec2 stern=mat2(cs,si,-si,cs)*w;
        float offset=abs(stern.x)-2.59;
        lightMask*=.34+.66*smoothstep(-.48,1.4,max(offset,abs(stern.y)-8.9));
        float trail=abs(offset-max(0.,stern.y-1.)*.272+1.5*n.x);
        float white=(1.-smoothstep(.13,1.47,trail))*smoothstep(-6.,1.,stern.y)*(1.-smoothstep(3.,36.,stern.y));
        float motor=(1.-smoothstep(.5,3.,abs(stern.x+.82*n.x)))*smoothstep(7.,9.,stern.y)*(1.-smoothstep(8.,24.,stern.y));
        float surf=(1.-smoothstep(.4,2.1,p.y-488.+sin(p.x*.59+time*.97)*.31-1.8*n.y))*.71;
        scum=max(surf,wake.w*(white+motor));
        tint=mix(vec3(.018,.195,.181),vec3(.012,.067,.123),smoothstep(487.,577.,p.y+crest.x*119.));
        tint+=vec3(.041,.124,.128)*smoothstep(.04,.28,n.y+crest.x);
      }
      tint=mix(tint,vec3(.17,.237,.131),shallow*.66);
      float pool=(1.-smoothstep(12.,58.,length((p-vec2(-235.,-41.))*vec2(1.1,.87))));
      tint=mix(tint,vec3(.011,.136,.167)+vec3(.014,.088,.086)*smoothstep(-.27,.31,crest.y+1.1*n.x),pool);
      float fresnel=.047+.598*pow(clamp(1.-theta,0.,1.),3.04);
      if(tide>.5)fresnel=.136+.52*pow(clamp(1.-theta,0.,1.),3.);
      vec3 reflected=mix(vec3(.14,.30,.39),reflectionSample*mix(vec3(.69,.873,.967),vec3(1.),tide),nearBank);
      vec3 outgoingLight=mix(tint*lightMask,reflected,fresnel)+specularLight*.49;
      if(tide<.5) {
        float beach=1.-smoothstep(.046,3.89,edge+2.24*(silt+n.y));
        float splash=1.-smoothstep(.009,.093,abs(edge-.141-.116*n.y));
        float depth=clamp(.131*edge+.168*crest.y+.042*ripple,.046,1.);
        float refraction=depth*(.82-.542*shallow);
        vec2 bedPos=p+refraction*(wave*1.459+.305*eyeDirection.xz);
        vec2 bottomUV=bedPos*.428;
        vec3 gravel=texture2D(shingle,bottomUV).rgb;
        float stone=texture2D(shingle,bedPos*.154).r;
        vec2 lattice=bedPos*5.57;
        lattice+=.94*sin(lattice.yx*1.19+time*vec2(1.21,.994)+n*2.86);
        vec2 rays=cos(lattice*.81+vec2(.76,1.16)*time)+cos(lattice.yx*1.513-1.17*time);
        float caustic=1.-smoothstep(.008,.162,min(abs(rays.x),abs(rays.y)));
        vec3 bed=gravel*vec3(.556,.598,.387)*lightMask*(.633+.87*stone);
        bed=mix(bed+vec3(.007,.047,.029),bed*vec3(.312,.648,.563)+vec3(.013,.096,.09),depth);
        bed+=caustic*vec3(.065,.081,.036)*lightMask*(1.-smoothstep(7.,19.,distance));
        float transmission=clamp(.88*beach+(.72-.371*depth)*shallow+.07*(1.-depth),0.,.91);
        outgoingLight=mix(outgoingLight,bed,transmission*(1.-fresnel)*(.32+.68*smoothstep(.036,.72,theta)));
        outgoingLight+=vec3(.12,.172,.174)*splash*lightMask*smoothstep(-.21,.16,silt+n.x);
        outgoingLight+=vec3(.016,.062,.044)*(1.-smoothstep(.1,4.,abs(edge-3.7)))*lightMask;
      }
      outgoingLight=mix(outgoingLight,vec3(.74,.96,1.07)*lightMask,clamp(spindrift,0.,.88));
      outgoingLight=mix(outgoingLight,vec3(.88,.94,1.)*lightMask,scum*clamp(.76+2.6*n.x,.11,1.));
  `,
    )
  const draw = river.onBeforeRender
  const lastEye = new T.Vector3(1e5, 1e5, 1e5)
  const lastRotation = new T.Quaternion()
  let last = -100
  river.onBeforeRender = function (renderer, scene, cam) {
    if (scene.userData.reflecting) return
    const { x, z, y } = cam.position
    mat.uniforms.eye.value.copy(cam.position)
    if (scene.userData.lowQuality) {
      // Keep waves, water depth and wake with the existing distant sky tint.
      // Avoid rendering the whole landscape a second time near the shore.
      mat.uniforms.nearBank.value = 0
      last = -100
      return
    }
    const bankDistance = Math.min(
      ...reaches.map(({ rows }) => {
        const pair = channelAt(rows, Math.max(rows[0][0], Math.min(z, rows.at(-1)[0])))
        return Math.hypot(
          Math.max(0, pair[0] - x, x - pair[1]),
          Math.max(0, rows[0][0] - z, z - rows.at(-1)[0]),
          y,
        )
      }),
    )
    mat.uniforms.nearBank.value = T.MathUtils.smoothstep(100 - bankDistance, 0, 36)
    if (
      mat.uniforms.nearBank.value > 0 &&
      y > tide + 0.04 &&
      // Preserve live reflections close to the shore. Re-use the planar
      // capture while stationary; normal maps and wakes still animate.
      (Math.abs(time.value - last) > 0.32 ||
        (Math.abs(time.value - last) >= (bankDistance < 30 ? 0.064 : 0.115) &&
        (lastEye.distanceToSquared(cam.position) > 0.0225 ||
         lastRotation.angleTo(cam.quaternion) > 0.021)))
    ) {
      scene.userData.reflecting = true
      try {
        draw.call(this, renderer, scene, cam)
      } finally {
        scene.userData.reflecting = false
      }
      last = time.value
      lastEye.copy(cam.position)
      lastRotation.copy(cam.quaternion)
    }
  }
  // Keep the shoreline mesh and fog. The simple water material needs no
  // reflection capture, depth lookup, wake simulation or ripple sampling.
  const still = new T.MeshBasicMaterial({ color: tide > 0 ? 0x397675 : 0x427986 })
  return (p, minimal) => {
    river.material = minimal ? still : mat
    if (tide > 0) {
      river.visible = p.z < 566 && p.x < 547
      return
    }
    river.visible = p.z > 90 && p.x > -64
    if (!river.visible) return
    const boat = ferryAt(p.clock)
    mat.uniforms.wake.value.set(boat.x, boat.z, boat.yaw, boat.speed)
  }
}
export function riverbank(root, noise, time, additions = [], tufts = [], footprints, yards, api) {
  const rand = randomSequence(4541)
  const fresh = waterSheet(
    root,
    noise,
    time,
    channels.filter((c) => c !== inlet),
    0.059,
    footprints,
  )
  const ocean = waterSheet(root, noise, time, [inlet], inlet.tide)
  const updateReeds = reedBeds(root, time)
  const updateGrass = meadow(root, time, tufts)
  const updateField = groundcover(root, time, yards.greens)
  const updateStone = looseStone(root, yards.stone)
  const updateRock = strata(root, noise, api)
  const updateFoam = cascade(root, noise, time)
  const regions = new Map(),
    base = new T.Object3D()
  const scans = new Map()
  const rockBack = scarpMaterial(texture('rock_face_03'), texture('rock_face_03_n'))
  function add(name, x, y, z, w, h, d, angle = 0, variant = -1, range = 95) {
    const core = range === 344 && name === 'namaqualand_boulder_04'
    const seal = name === 'namaqualand_cliff_01'
    const key = name + '/' + variant + (core ? '/granite' : seal ? '/scarp' : '')
    if (!scans.has(key)) {
      const source = modelSource(name),
        model = variant < 0 ? source : source.children[variant]
      const obj = model.clone()
      if (variant >= 0) obj.position.set(0, 0, 0)
      obj.updateMatrixWorld(true)
      const b = new T.Box3().setFromObject(obj, true)
      const size = b.getSize(new T.Vector3()),
        center = b.getCenter(new T.Vector3())
      const verts = []
      obj.traverse((o) => {
        if (!o.isMesh) return
        const g = o.geometry.clone()
        // Expand KHR_mesh_quantization before baking the world transform.
        // Writing metres into a normalised int16 position clamps the mesh.
        for (const name of ['position', 'normal']) {
          const a = g.getAttribute(name)
          if (!a || !a.normalized) continue
          const xyz = new Float32Array(a.count * 3)
          for (let i = 0; i < a.count; i++) {
            xyz[i * 3] = a.getX(i)
            xyz[i * 3 + 1] = a.getY(i)
            xyz[i * 3 + 2] = a.getZ(i)
          }
          g.setAttribute(name, new T.BufferAttribute(xyz, 3))
        }
        g.applyMatrix4(o.matrixWorld)
        g.translate(-center.x, -b.min.y, -center.z)
        g.scale(1 / size.x, 1 / size.y, 1 / size.z)
        const m = o.material.clone()
        if (name.includes('tree')) {
          if (m.name.includes('leaves')) {
            m.side = T.DoubleSide
            m.color.setRGB(0.91, 1.23, 0.83)
            m.emissive.setRGB(0.039, 0.064, 0.016)
          }
        } else if (name.startsWith('nama')) {
          m.color.setRGB(1.27, 1.09, 0.97)
          if (!core && !seal && name === 'namaqualand_boulder_04') {
            m.customProgramCacheKey = () => 'stream-bank'
            m.onBeforeCompile = (shader) => {
              shader.uniforms.dapple = { value: noise }
              shader.vertexShader =
                'varying vec3 place;\n' +
                shader.vertexShader.replace(
                  '#include <begin_vertex>',
                  `
                #include <begin_vertex>
                place=(instanceMatrix*vec4(position,1.)).xyz;
              `,
                )
              shader.fragmentShader =
                'uniform sampler2D dapple; varying vec3 place;\n' +
                shader.fragmentShader
                  .replace(
                    '#include <map_fragment>',
                    `
                #include <map_fragment>
                float nearStream=1.-smoothstep(23.,46.,abs(place.x+236.));
                float band=texture2D(dapple,place.xz*.196+place.y*.136).r;
                float wet=nearStream*(1.-smoothstep(.055,.347,place.y+.226*(band-.518)));
                vec3 deposit=vec3(dot(diffuseColor.rgb,vec3(.21,.67,.12)))*vec3(1.044,1.02,.941);
                diffuseColor.rgb=mix(diffuseColor.rgb,deposit,.171+.29*nearStream);
                diffuseColor.rgb*=mix(vec3(1.),vec3(.217,.268,.209),wet);
              `,
                  )
                  .replace(
                    '#include <roughnessmap_fragment>',
                    `
                #include <roughnessmap_fragment>
                roughnessFactor=mix(roughnessFactor,.176,wet);
              `,
                  )
            }
          }
          if (core) {
            m.color.setRGB(0.76, 0.75, 0.776)
            m.customProgramCacheKey = () => 'weathered-rock'
            m.onBeforeCompile = (shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_fragment>',
                `
                #include <map_fragment>
                float luma=dot(diffuseColor.rgb,vec3(.29,.52,.19));
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.029,.023)+luma*vec3(1.131,.91,.643),.69);
              `,
              )
            }
          }
          m.emissive.setRGB(0.028, 0.016, 0.008)
          if (m.normalScale) m.normalScale.multiplyScalar(1.28)
        } else m.side = T.DoubleSide
        if (seal) roundOutcrop(g)
        const levels = detailLevels(g, m.name)
        verts.push({ g, m, levels })
        if (seal) {
          const backing = levels.map(scarpBack)
          verts.push({ g: backing[0], m: rockBack, levels: backing })
        }
      })
      scans.set(key, verts)
    }
    const cell = range > 250 ? 82 : 33
    const code = [key, Math.floor(x / cell), Math.floor(z / cell), range].join('/')
    if (!regions.has(code)) regions.set(code, { data: scans.get(key), range, records: [] })
    base.position.set(x, y, z)
    base.scale.set(w, h, d)
    base.rotation.set(0, angle, 0)
    base.updateMatrix()
    regions.get(code).records.push(base.matrix.clone())
  }
  const cliff = (x, y, z, w, h, d, a) => add('namaqualand_cliff_01', x, y, z, w, h, d, a, -1, 480)
  for (const [x, z, w, h, d, top] of benches) {
    for (let i = 0; i < 2; i++) {
      const edge = top - h
      cliff(
        x,
        edge - 1.3 + i * (h * 0.39),
        z,
        d * (1.12 + 0.11 * rand()),
        h * 0.73 + 1.5,
        w * (1.09 - 0.065 * i),
        Math.PI / 2 + rand() * 0.16 - 0.08,
      )
    }
  }
  const rock = (x, y, z, w, h, d, range = 112) =>
    add('namaqualand_boulder_04', x, y, z, w, h, d, rand() * 6.28, -1, range)
  rock(-254.073, 12.814, -43.239, 2.491, 1.881, 2.991, 290)
  rock(-251.692, 12.083, -48.653, 3.634, 3.482, 5.177, 290)
  rock(-253.694, 11.925, -34.244, 4.979, 3.42, 5.112, 290)
  for (const [x, z, w, h] of outcrops) rock(x, elevation(x, z) - 0.53, z, w, h + 0.62, w * 0.96, 280)
  function oak(x, y, z, h, range = 154) {
    add('island_tree_01', x, y - 0.23, z, h * (0.78 + 0.25 * rand()), h, h * 0.86, rand() * 6.28, -1, range)
  }
  for (const [x, z, h] of canopy) oak(x, elevation(x, z), z, h, 189)

  const reed = (x, z, w) => {
    if (x < -252 && z > -56.4 && z < -26) x = -251.143 - 0.183 * Math.sin(z * 3.21)
    add(
      'shrub_02',
      x,
      elevation(x, z) - 0.09,
      z,
      w,
      w * (0.91 + rand() * 0.37),
      w,
      rand() * 6.28,
      Math.floor(rand() * 3),
      64,
    )
  }
  const rows = channels[1].rows
  for (let i = 0; i < 620; i++) {
    const z = -133 + rand() * 247
    if (channels[1].cuts.some(([a, b]) => z > a - 1.9 && z < b + 1.9)) continue
    const s = i % 2 ? 1 : -1,
      bank = channelAt(rows, z)[i % 2]
    const w = 0.12 + rand() ** 3 * 1.02,
      x = bank + s * (rand() * 2.9 - 0.8)
    if (i % 4 === 0 && z < 102) reed(x + s * (1.6 + rand() * 5), z, 0.48 + rand() * 0.81)
    if (i % 2 === 1 || w > 0.72) rock(x, -w * 0.25, z, w, w * (0.42 + rand() * 0.23), w * 0.89, 51)
  }
  for (let i = 0; i < 146; i++) {
    const x = -229 + rand() * 37,
      z = -96 + rand() * 133
    const bank = channelAt(rows, z)
    if (
      x < bank[1] + 3 ||
      roadDistance(x, z) < 6 ||
      Math.hypot(x + 201, z - 11) < 11 ||
      Math.hypot(x + 215, z + 19) < 3
    )
      continue
    reed(x, z, 0.81 + rand() * 1.1)
  }
  // The valley floor uses the same species as the river. Instances are
  // grouped by terrain cell to keep distant fine geometry out of the scene.
  for (let i = 0; i < 300; i++) {
    const x = rand() * 1010 - 505,
      z = rand() * 1010 - 505
    if (!inside(x, z) || (Math.abs(x) < 188 && Math.abs(z) < 164) || roadDistance(x, z) < 9) continue
    if (
      sites.some(([a, b]) => Math.abs(x - a) < 62 && Math.abs(z - b) < 58) ||
      services.some(([a, b]) => Math.hypot(a - x, b - z) < 17)
    )
      continue
    if (
      channels.some(({ rows }) => {
        const v = channelAt(rows, z)
        return v && x > v[0] - 10 && x < v[1] + 10
      })
    )
      continue
    if (z > -110 && z < 55 && x > -278 && x < -188) continue
    reed(x, z, 1.3 + rand() * 1.44)
  }
  for (const item of additions) add(...item)
  const groups = []
  for (const { data, records, range } of regions.values()) {
    const unit = group(root)
    const bound = new T.Sphere()
    for (const { g, m } of data) {
      const o = new T.InstancedMesh(g, m, records.length)
      records.forEach((matrix, i) => {
        o.setMatrixAt(i, matrix)
        const l = m.name === 'scarp-fill' ? 0.951 : 0.86 + 0.25 * rand()
        o.setColorAt(i, new T.Color(l, l, l))
      })
      o.receiveShadow = true
      o.castShadow = range >= 105
      if (range < 105) o.layers.set(1)
      o.computeBoundingSphere()
      bound.union(o.boundingSphere)
      unit.add(o)
    }
    const { center: pt, radius } = bound
    const material = data[0].m.name
    const cliff = material === 'drone_rock_01'
    const stone = material === 'boulder_04'
    const near = cliff ? 42 : stone ? (range < 100 ? 14 : 24) : 28
    const middle = cliff ? 111 : stone ? 63 : 71
    groups.push({
      unit,
      pt,
      data,
      far: (range + radius) ** 2,
      r1: (near + radius) ** 2,
      r2: (middle + radius) ** 2,
      reducedNear: (8 + radius) ** 2,
      reducedMid: (middle * 0.46 + radius) ** 2,
      level: 0,
    })
  }
  let prevX = NaN, prevZ = NaN, prevCompact, prevMinimal
  return (p, compact, minimal) => {
    fresh(p, minimal)
    ocean(p, minimal)
    updateReeds(p)
    updateGrass(p, compact, minimal)
    updateField(p, compact, minimal)
    updateStone(p, minimal)
    updateRock(p)
    updateFoam(p)
    if (compact === prevCompact && minimal === prevMinimal && Number.isFinite(prevX) && (p.x - prevX) ** 2 + (p.z - prevZ) ** 2 < 9) return
    prevCompact = compact
    prevMinimal = minimal
    prevX = p.x
    prevZ = p.z
    for (const row of groups) {
      const { unit, pt, far, data } = row
      const d = (pt.x - p.x) ** 2 + (pt.z - p.z) ** 2
      unit.visible = d < far
      if (!unit.visible) continue
      const k = minimal ? (d < row.reducedNear ? 1 : 2)
        : d < (compact ? row.reducedNear : row.r1) ? 0 : d < (compact ? row.reducedMid : row.r2) ? 1 : 2
      if (k === row.level) continue
      for (let j = 0; j < data.length; j++) unit.children[j].geometry = data[j].levels[k]
      row.level = k
    }
  }
}
