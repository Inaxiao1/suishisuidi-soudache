import { compactGraphics, graphicsProfile, memoryPressure } from './device.js'
import { roomLight, indoorShader } from './roomLight.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { installGallery } from './galleryArchive.js'
import { atmosphere, cloudField } from './atmosphere.js'
import { daylight } from './daylight.js'
import { gestureShutter } from './gestureShutter.js'
import { readLevels } from './lod.js'
import { HIGH_QUALITY, LOW_QUALITY, MINIMAL_QUALITY, adaptiveResolution, renderBudget } from './graphics.js'
import { characterSource } from './content/characters.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const PI = Math.PI,
  V = T.Vector3,
  clamp = T.MathUtils.clamp
export const damp = (v, to, s, dt) => T.MathUtils.lerp(v, to, 1 - Math.exp(-s * dt))
export function randomSequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const maps = {},
  models = {},
  paints = new Map()
let galleryReady = false
export async function loadAssets(progress, includeSurvey = true, { lobbyOnly = false, interiorOnly = false } = {}) {
  let done = 0
  const url = (path) => globalThis.spillwayAssets?.[path] ?? 'assets/' + path
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    textures = new T.TextureLoader(),
    jobs = []
  const compact = compactGraphics
  const job = (load, cb) =>
    jobs.push(
      () => load().then((result) => {
        cb(result)
        progress(++done / jobs.length)
      }),
    )
  if (!galleryReady)
    job(() => new T.FileLoader().setResponseType('arraybuffer').loadAsync(url('gallery.bin')), (buffer) => {
      installGallery(buffer)
      galleryReady = true
    })
  // The dedicated network lobby only renders the hangar. Its match opens
  // a separate document and reuses these textures and models from HTTP cache.
  const characters = [...new Set(characterSource.map((c) => c.model))]
  for (const name of interiorOnly
    ? ['concrete_wall_004', 'concrete_slab_wall_02', 'green_metal_rust', 'plywood']
    : lobbyOnly
    ? ['metal_plate', 'concrete_floor_worn_02', 'fabric_leather_02']
    : [
        'asphalt_02',
        'withered_grass',
        'dry_ground_01',
        'rocky_terrain_02',
        'sandstone_blocks_04',
        'cobblestone_square',
        'concrete_wall_004',
        'concrete_slab_wall_02',
        'concrete_floor_worn_02',
        'rock_face_03',
        'sandy_gravel',
        'rusty_painted_metal',
        'green_metal_rust',
        'fabric_leather_02',
        'plywood',
        'metal_plate',
      ]) {
    for (const suffix of ['', '_n'])
      if (!maps[name + suffix])
        job(() => textures.loadAsync(url(name + suffix + '.jpg')), (map) => {
          map.wrapS = map.wrapT = T.RepeatWrapping
          map.anisotropy = graphicsProfile.anisotropy
          if (!suffix) map.colorSpace = T.SRGBColorSpace
          maps[name + suffix] = map
        })
  }
  for (const name of interiorOnly ? [] : lobbyOnly
    ? [...characters, 'escort-rig', 'wooden_military_crate']
    : [
        ...characters,
        'escort-rig',
        'wooden_military_crate',
        'wooden_crate_01',
        'concrete_road_barrier',
        'namaqualand_rocks_01',
        'island_tree_01',
        'island_tree_02',
        'namaqualand_boulder_04',
        'namaqualand_cliff_01',
        'shrub_02',
        'grass_medium_02',
        'shrub_03',
        'portable_generator',
        'power_box_01',
      ]) {
    if (models[name]) continue
    job(() => gltf.loadAsync(url(name + '.glb')), (g) => {
      models[name] = g.scene
      const dropShadow = /^(?:grass|shrub)/.test(name)
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = !dropShadow
          o.receiveShadow = true
          if (o.material.map) o.material.map.anisotropy = graphicsProfile.anisotropy
        }
      })
    })
  }
  for (const name of lobbyOnly || interiorOnly
    ? []
    : ['fir_tree_01_twig_diff', 'fir_tree_01_twig_alpha', 'fir_tree_01_bark_diff']) {
    job(() => textures.loadAsync(url(name + '.jpg')), (map) => {
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = graphicsProfile.anisotropy
      if (!name.endsWith('alpha')) map.colorSpace = T.SRGBColorSpace
      maps[name] = map
    })
  }
  if (!maps.sky)
    job(() => new HDRLoader().loadAsync(url('sky.hdr')), (sky) => {
      // Reduce the environment atlas before GPU upload.
      if (compact && sky.image.width === 2048 && sky.image.height === 1024) {
        const { data, width, height } = sky.image
        const small = new data.constructor(data.length / 4)
        for (let y = 0, i = 0; y < height; y += 2)
          for (let x = 0; x < width; x += 2) {
            const offset = (y * width + x) * 4
            for (let c = 0; c < 4; c++) small[i++] = data[offset + c]
          }
        sky.image = { data: small, width: width / 2, height: height / 2 }
        sky.needsUpdate = true
      }
      sky.mapping = T.EquirectangularReflectionMapping
      maps.sky = sky
    })
  if (!lobbyOnly && !interiorOnly)
    job(() => new T.FileLoader().setResponseType('arraybuffer').loadAsync(url('valley-lod.bin')), readLevels)
  if (includeSurvey && !lobbyOnly && !interiorOnly)
    job(() => new T.ImageLoader().loadAsync(url('watershed.jpg')), (image) => {
      maps.aerial = image
    })
  // Limit simultaneous mesh and texture decodes in mobile WebViews.
  let cursor = 0
  async function worker() {
    while (cursor < jobs.length) await jobs[cursor++]()
  }
  await Promise.all(Array.from({ length: Math.min(graphicsProfile.loadConcurrency, jobs.length) }, worker))
}
export const mat = (color, metalness = 0, roughness = 0.82, more = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, ...more })
export function paint(color) {
  if (typeof color === 'object') return color
  if (!paints.has(color)) paints.set(color, mat(color))
  return paints.get(color)
}
export function pbr(name, tint = 0xffffff, scale = 3, relief = 0.7, metal = 0.05, rough = 0.78) {
  const base = maps[name],
    n = maps[name + '_n']
  const material = mat(tint, metal, rough, {
    map: base,
    normalMap: n,
    normalScale: new T.Vector2(relief, relief),
  })
  material.userData.tile = scale
  return material
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = graphicsProfile.anisotropy
  return t
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
export function modelSource(name) {
  return models[name]
}
export function texture(name) {
  return maps[name]
}
export function model(parent, name, x, y, z, scale = 1, angle = 0, index) {
  const o = (index === undefined ? models[name] : models[name].children[index]).clone()
  o.position.set(x, y, z)
  o.rotation.y = angle
  o.scale.setScalar(scale)
  parent.add(o)
  return o
}
export function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, paint(material))
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = true
  parent.add(o)
  return o
}
export function box(parent, x, y, z, w, h, d, m, r = 0) {
  const material = paint(m),
    tile = material.userData.tile
  const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
  if (tile) project(g, tile, x, y, z)
  return mesh(parent, g, material, x, y, z)
}
// World-scale texture coordinates keep painted trim and large walls at the same texel density.
export function project(geo, tile, ox = 0, oy = 0, oz = 0) {
  const { position: p, normal: n, uv } = geo.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox,
      y = p.getY(i) + oy,
      z = p.getZ(i) + oz
    if (Math.abs(n.getY(i)) > 0.65) uv.setXY(i, x / tile, -z / tile)
    else if (Math.abs(n.getX(i)) > 0.65) uv.setXY(i, -z / tile, y / tile)
    else uv.setXY(i, x / tile, y / tile)
  }
  return geo
}
export function cyl(parent, x, y, z, r, h, m, axis = 'y', segments = 16, top = r) {
  const reducedSegments = graphicsProfile.tier === 'low'
    ? Math.min(segments, 8)
    : graphicsProfile.tier === 'medium'
      ? Math.min(segments, 12)
      : segments
  const g = new T.CylinderGeometry(top, r, h, reducedSegments)
  if (m?.userData?.tile) {
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * PI * 2 * r) / m.userData.tile, (uv.getY(i) * h) / m.userData.tile)
  }
  const o = mesh(parent, g, m, x, y, z)
  if (axis === 'z') o.rotation.x = PI / 2
  if (axis === 'x') o.rotation.z = PI / 2
  return o
}
export function bar(parent, a, b, r, m, seg = 8) {
  const v = new V(...a),
    w = new V(...b),
    t = v.clone().lerp(w, 0.5)
  const o = cyl(parent, t.x, t.y, t.z, r, v.distanceTo(w), m, 'y', seg)
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), w.sub(v).normalize())
  return o
}
export function plane(parent, x, y, z, w, h, m, angle = 0, floor = false) {
  let o = mesh(parent, new T.PlaneGeometry(w, h), m, x, y, z)
  o.castShadow = false
  o.rotation.y = angle
  if (floor) o.rotation.x = -PI / 2
  return o
}
export function label(parent, x, y, z, w, h, text, color = '#faf2df', bg = null, angle = 0, floor = false) {
  let key = [text, color, bg, w / h].join('|')
  if (!paints.has(key)) {
    const tex = canvasTex(768, Math.min(1024, Math.round((768 * h) / w)), (c, W, H) => {
      if (bg) {
        c.fillStyle = bg
        c.fillRect(0, 0, W, H)
      }
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '900 ' + Math.floor(H * 0.92) + 'px "Arial Black","PingFang SC",sans-serif'
      c.fillText(text, W / 2, H * 0.54, W * 0.95)
      let rand = randomSequence(87)
      c.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 4000; i++) {
        c.fillStyle = 'rgba(0,0,0,' + rand() * 0.6 + ')'
        c.fillRect(rand() * W, rand() * H, rand() * 5, rand() * 3)
      }
    })
    paints.set(
      key,
      mat(0xffffff, 0, 0.8, {
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    )
  }
  return plane(parent, x, y, z, w, h, paints.get(key), angle, floor)
}
// Combine static geometry by material, instance repeated glTF meshes, keep articulated parts separate.
export function batch(root, instance = false, cell = 0) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert(),
    byMat = new Map(),
    repeated = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    const dict = instance ? repeated : byMat
    const location = o.matrixWorld.elements
    const key =
      (cell ? Math.floor(location[12] / cell) + '/' + Math.floor(location[14] / cell) + '/' : '') +
      (instance ? o.geometry.uuid : '') +
      o.material.uuid +
      o.castShadow +
      Object.keys(o.geometry.attributes).sort().join()
    if (!dict.has(key)) dict.set(key, [])
    dict.get(key).push(o)
  })
  root.clear()
  for (const set of byMat.values()) {
    const first = set[0],
      parts = []
    // Preserve shared vertices when all parts use indices. Mixed batches
    // still need a common representation for Three's geometry merger.
    const indexed = set.every(o => o.geometry.index)
    for (const o of set) {
      const geo = !indexed && o.geometry.index ? o.geometry.toNonIndexed() : new T.BufferGeometry().copy(o.geometry)
      geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
      parts.push(geo)
    }
    const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts)
    const joined = mesh(root, geo, first.material)
    joined.castShadow = first.castShadow
    if (first.material.transparent) joined.frustumCulled = false
  }
  for (const set of repeated.values()) {
    const first = set[0],
      obj = new T.InstancedMesh(first.geometry, first.material, set.length)
    set.forEach((o, i) => obj.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld)))
    obj.castShadow = first.castShadow
    obj.receiveShadow = true
    if (cell) {
      obj.computeBoundingSphere()
      const heavy = obj.geometry.index?.count > 10000
      // Fog hides distant props on the phone before their geometry can be
      // noticed. Keep a smaller active ring there while retaining desktop
      // silhouettes and shadows. Non-shadow small foliage uses a tighter ring.
      const propRange = obj.castShadow
        ? heavy
          ? graphicsProfile.propDistance + 16
          : graphicsProfile.propDistance
        : Math.min(34, graphicsProfile.propDistance)
      obj.userData.range = obj.boundingSphere.radius + propRange
      obj.layers.set(1)
    }
    root.add(obj)
  }
}
export function engine(canvas, initialQuality = HIGH_QUALITY) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(68, 1, 0.055, compactGraphics ? 520 : 830)
  const arms = new T.Scene(),
    eye = new T.PerspectiveCamera(57, 1, 0.009, 3)
  // Microdetail contributes to the full-resolution camera. The smaller
  // planar reflection only needs the silhouette layer (0).
  cam.layers.enable(1)
  for (const s of [scene, arms]) {
    s.environment = maps.sky
    s.environmentIntensity = 0.27
    s.add(new T.HemisphereLight(0xcfe4ff, 0xf6d8b8, 1.04))
  }
  const ambient = scene.children.find((o) => o.isHemisphereLight)
  scene.fog = new T.FogExp2(0xb4c5d9, 0.00395)
  scene.userData.skyClock = atmosphere(scene, maps.sky)
  scene.environmentRotation.y = 1.82
  const sun = new T.DirectionalLight(0xffedcd, 3.65)
  sun.position.set(-69, 84, 43.5)
  scene.add(sun, sun.target)
  const fill = new T.DirectionalLight(0xffefd3, 3.25)
  // A tight secondary shadow frustum follows the local rig, independently
  // of the static sun atlas. It resolves the fingers and the narrow bevels.
  fill.position.set(-2, 2.9, 0.88)
  fill.castShadow = true
  fill.shadow.mapSize.set(512, 512)
  Object.assign(fill.shadow.camera, {
    left: -0.84,
    right: 0.84,
    bottom: -0.84,
    top: 0.84,
    near: 1.2,
    far: 5.6,
  })
  fill.target.position.set(0, -0.09, -0.51)
  arms.add(fill.target)
  fill.shadow.bias = -0.000082
  fill.shadow.normalBias = 0.00062
  fill.shadow.radius = 1.15
  arms.environmentIntensity = 0.44
  arms.add(fill)
  const rim = new T.DirectionalLight(0xcde5ff, 1.4)
  rim.position.set(3, 1, 2)
  arms.add(rim)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -79, right: 79, top: 77, bottom: -77, near: 0.5, far: 237 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.023
  sun.shadow.bias = -0.000105
  sun.shadow.radius = 1.6
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  renderer.autoClear = false
  const rt = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const post = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const lightSpill = daylight(renderer, rt)
  const handMotion = gestureShutter(eye)
  const rooms = roomLight()
  scene.userData.rooms = rooms
  const uniforms = {
    ...rooms.uniforms,
    ...lightSpill.uniforms,
    ...handMotion.uniforms,
    outdoor: { value: 1 },
    cloudMap: { value: cloudField() },
    skyClock: scene.userData.skyClock,
    eyeToWorld: { value: new T.Matrix3() },
    eyePosition: { value: cam.position },
    projectionScale: { value: new T.Vector2() },
    img: { value: rt.texture },
    depth: { value: rt.depthTexture },
    planes: { value: new T.Vector2() },
    pixel: { value: new T.Vector2() },
    exposure: { value: 1 },
    ao: { value: 1 },
    focus: { value: 0 },
    studio: { value: 0 },
    smear: { value: new T.Vector2() },
  }
  post.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 t; void main(){t=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `
    varying vec2 t;
    uniform sampler2D img,depth,halo,haze;
    uniform vec2 pixel,smear,planes,projectionScale;
    uniform vec2 armLens;
    uniform vec3 palmCenter;
    uniform mat4 armHistory,palmHistory;
    uniform float shutter;
    uniform sampler2D cloudMap;
    uniform float skyClock;
    uniform mat3 eyeToWorld;
    uniform vec3 eyePosition;
    uniform float exposure,ao,focus,outdoor,studio;
    float z(vec2 p){
      float d=texture2D(depth,p).x;
      if(d<.032001) return -.009/(1.-d*(.997/.032));
      return planes.x/(1.-d*(1.-planes.x/planes.y));
    }
    ${indoorShader}
    vec3 airLight(float distanceZ,float outdoorAmount){
      vec3 local=vec3((2.*t-1.)*projectionScale,-1.)*distanceZ;
      vec3 world=eyePosition+eyeToWorld*local;
      vec2 projected=world.xz-world.y*vec2(-.82143,.51786);
      vec2 uv=projected*.00215-skyClock*vec2(.00278,.000834);
      float mass=texture2D(cloudMap,uv+vec2(.827,.337)).r;
      float curl=texture2D(cloudMap,mat2(.815,-.579,.579,.815)*uv*2.65).r;
      float shadow=smoothstep(.495,.716,mass+.341*(curl-.49));
      float weight=outdoorAmount*(1.-smoothstep(119.,351.,distanceZ));
      return mix(vec3(1.),mix(vec3(1.081,1.048,1.022),vec3(.593,.694,.808),shadow),weight);
    }
    void main(){
      vec3 c=texture2D(img,t).rgb;
      float d=z(t);
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float shade=0.;
      #ifndef LOW_QUALITY
      if(d<0.){
        if(ao>.5){
          float bend=noise*3.14159;
          vec2 w=vec2(cos(bend),sin(bend));
          for(int i=0;i<5;i++){
            float r=(.65+float(i)*1.65)*clamp(.72/-d,.5,2.8);
            vec2 q=pixel*w*r;
            vec2 dz=vec2(z(t+q),z(t-q))-d;
            float bias=.00055-d*.0015;
            vec2 side=smoothstep(vec2(.00025),vec2(bias),dz)*(1.-smoothstep(vec2(.006),vec2(.043),abs(dz)));
            shade+=clamp(side.x+side.y-smoothstep(.00025,bias,-min(dz.x,dz.y)),0.,1.)*1.22;
            w=mat2(-.737,.676,-.676,-.737)*w;
          }
        }
        // Reproject only foreground pixels. A wrist may move against the
        // direction of the larger arm gesture. Never smear the horizon.
        vec2 path=smear*smoothstep(.015,.17,length(t-.5));
        if(shutter>0.){
          vec4 point=vec4((2.*t-1.)*armLens*(-d),d,1.);
          float palm=1.-smoothstep(.063,.152,length(point.xyz-palmCenter));
          vec3 past=mix((armHistory*point).xyz,(palmHistory*point).xyz,palm);
          vec2 travel=(t-.5+.5*past.xy/(armLens*min(-.07,past.z)))/pixel;
          vec2 trail=travel*shutter;
          float limit=clamp(.017/pixel.y,6.,19.);
          path+=trail*(limit/max(limit,length(trail)));
        }
        if(dot(path,path)>.2){
          vec3 sum=c*2.;
          float total=2.;
          for(int i=-3;i<=3;i++){
            vec2 uv=t+(float(i)+noise-.5)*path*pixel/6.;
            // Reject background samples at the silhouette edge.
            float weight=1.-step(.032001,texture2D(depth,uv).x);
            sum+=texture2D(img,uv).rgb*weight;
            total+=weight;
          }
          c=sum/total;
        }
      } else if(d<48. && ao>.5){
        float angle=noise*3.14159;
        vec2 v=vec2(cos(angle),sin(angle));
        for(int i=0;i<5;i++){
          float s=1.147+min(58.,201./(d+.67))*(.075+.202*float(i));
          vec2 q=pixel*v*s;
          vec2 delta=d-vec2(z(t+q),z(t-q));
          float bias=.002*d+.004;
          vec2 w=smoothstep(vec2(bias),vec2(bias*4.),delta)*(1.-smoothstep(vec2(.05),vec2(.8),abs(delta)));
          shade+=clamp(w.x+w.y-smoothstep(bias,4.*bias,-min(delta.x,delta.y)),0.,1.)*2.;
          v=mat2(-.737,.676,-.676,-.737)*v;
        }
      }
      #endif
      if(focus>0.&&studio<.5){
        #ifndef LOW_QUALITY
        // Keep the current operator in focus. Resolve only background pixels to avoid edge halos.
        float coc=smoothstep(.32,3.8,d-focus);
        if(coc>.01){
          vec3 soft=c;
          vec2 w=vec2(cos(noise*6.28),sin(noise*6.28));
          float weight=1.;
          for(int i=0;i<8;i++){
            vec2 uv=t+pixel*w*sqrt(float(i)+.3)*coc*1.44;
            float includeSample=smoothstep(.5,1.,z(uv)-focus);
            soft+=texture2D(img,uv).rgb*includeSample;
            weight+=includeSample;
            w=mat2(-.737,.676,-.676,-.737)*w;
          }
          c=soft/weight;
        }
        #endif
        c*=vec3(.98,1.025,1.055);
      }
      if(studio>.5){
        // The inspection booth has its own neutral white point. Retain the
        // cool paper backdrop, and resolve even the far side of a turn.
        bool paper=d>planes.y*.99;
        if(!paper){
          // Clamp the local contrast pass in linear space so a bright
          // reflection never leaves a white fringe on a dark neighbour.
          #ifndef LOW_QUALITY
          vec3 mean=.25*(texture2D(img,t+vec2(pixel.x,0.)).rgb+
                         texture2D(img,t-vec2(pixel.x,0.)).rgb+
                         texture2D(img,t+vec2(0.,pixel.y)).rgb+
                         texture2D(img,t-vec2(0.,pixel.y)).rgb);
          vec3 limit=.16*c+.002;
          c+=clamp((c-mean)*.46,-limit,limit);
          #endif
          c=max(vec3(0.),c*vec3(1.13,1.18,1.205)*(1.-.069*shade));
          c=(c*(2.27*c+.078))/(c*(2.258*c+.509)+.184);
          c*=.86+.16*smoothstep(.018,.21,c.g);
          c+=vec3(.00024,.00065,.0012)*(1.-smoothstep(.02,.36,c.g));
        }else{
          c*=vec3(.85,1.05,1.1);
          c=(c*(2.16*c+.085))/(c*(2.20*c+.52)+.183);
          c+=vec3(.0008,.004,.008)*(1.-smoothstep(.02,.36,c.g));
        }
        c*=1.-.42*dot(t-.5,t-.5);
      }else if(focus>0.||d<0.){
        c*=(focus>0.?1.:exposure)*(1.-.078*shade);
        c=(c*(2.10*c+.09))/(c*(2.18*c+.52)+.18);
        c=mix(vec3(dot(c,vec3(.25,.65,.1))),c,1.01);
        c*=vec3(1.015,1.0,.97);
        // Preserve the low red channel of dark metal. Clipping it to
        // zero hid finish and bevel detail on the near end of the receiver.
        vec3 tint=focus>0.?vec3(-.014,.004,.016):vec3(.003,.004,.007);
        c+=tint*(1.-smoothstep(0.,.38,c.g));
        c*=1.-.55*dot(t-.5,t-.5);
      }else{
        vec3 mist=vec3(0.);
        #ifndef LOW_QUALITY
        if(ao>.5)mist=texture2D(halo,t).rgb*.082+texture2D(haze,t).rgb*.063;
        #endif
        float k=clamp(outdoor,0.,1.);
        #ifndef MINIMAL_QUALITY
        if(d<min(351.,planes.y*.99)&&k>.01)c*=airLight(d,k);
        #endif
        if(d<min(118.,planes.y*.99))c=roomResponse(c,eyeToWorld*(vec3((2.*t-1.)*projectionScale,-1.)*d));
        c*=exposure*(1.+.128*k)*(1.-.055*shade);
        c+=mist*(.62+.38*k);
        c= (c*(2.171*c+.091))/(c*(2.21*c+.529)+.183);
        float luma=dot(c,vec3(.238,.675,.087));
        float dark=1.-smoothstep(.03,.494,luma);
        c=mix(vec3(luma),c,1.013-.037*k);
        c=clamp((c-.261)*(1.+.059*k)+.261,0.,1.1);
        c*=mix(vec3(1.032,1.003,.993),vec3(.962,1.01,1.071),dark);
        c+=vec3(.004,.008,.017)*dark;
        c+=k*vec3(.022,.015,.014)*smoothstep(.37,.974,luma);
        c*=1.-.343*dot(t-.5,t-.5);
      }
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(noise-.5)*.009;
    }`,
      }),
    ),
  )
  const size = new T.Vector2()
  const composite = post.children[0].material
  const stageLights = new WeakMap()
  let currentQuality, low, minimal, scale = 1
  const resolution = adaptiveResolution()
  function trackFrame(dt) {
    const next = resolution.sample(dt, memoryPressure())
    if (next && next !== scale) resize(next)
  }
  function dynamicShadow(light, enabled) {
    if (light.castShadow === enabled) return
    light.castShadow = enabled
    if (!enabled) {
      light.shadow.map?.dispose()
      light.shadow.map = null
    }
  }
  function resize(level = scale) {
    scale = level
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight)
    const { maxSamples, maxTextureSize } = renderer.capabilities
    const budget = renderBudget(
      currentQuality,
      w,
      h,
      devicePixelRatio,
      maxSamples,
      maxTextureSize,
      graphicsProfile,
    )
    const floor = minimal ? Math.min(budget.ratio, 270 / Math.min(w, h)) : 0
    renderer.setDrawingBufferSize(w, h, Math.max(1 / Math.min(w, h), floor, budget.ratio * scale))
    renderer.getDrawingBufferSize(size)
    // Sample count can change even at identical pixel dimensions, e.g. on
    // a small phone. Three only reallocates on setSize if dimensions differ.
    const targetSamples = low || level <= 0.76 ? 0 : level <= 0.82 ? Math.min(2, budget.samples) : budget.samples
    if (rt.samples !== targetSamples) {
      rt.dispose()
      rt.samples = targetSamples
    }
    rt.setSize(size.x, size.y)
    const fxOff = low || level <= 0.82
    lightSpill.resize(fxOff ? 1 : size.x, fxOff ? 1 : size.y)
    if (budget.shadowSize && sun.shadow.mapSize.x !== budget.shadowSize) {
      sun.shadow.mapSize.setScalar(budget.shadowSize)
      sun.shadow.map?.setSize(budget.shadowSize, budget.shadowSize)
      sun.shadow.needsUpdate = true
    }
    uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    uniforms.ao.value = fxOff ? 0 : 1
    dynamicShadow(fill, !low && level > 0.76)
    cam.aspect = eye.aspect = w / h
    cam.updateProjectionMatrix()
    eye.fov = w / h < 1.25 ? 70 : 57
    eye.updateProjectionMatrix()
  }
  function setQuality(quality) {
    if (currentQuality === quality) return
    currentQuality = quality
    minimal = scene.userData.minimalQuality = quality === MINIMAL_QUALITY
    low = scene.userData.lowQuality = minimal || quality === LOW_QUALITY
    composite.defines = low ? { LOW_QUALITY: 1 } : {}
    if (minimal) composite.defines.MINIMAL_QUALITY = 1
    composite.needsUpdate = true
    // Preserve cached building and terrain shadows on capable devices. Low and
    // medium tiers use baked contact shading and skip the expensive sun atlas.
    sun.shadow.radius = low ? 0.6 : 1.6
    const constrainedLighting = graphicsProfile.tier === 'low' || graphicsProfile.tier === 'medium'
    dynamicShadow(sun, !low && !constrainedLighting)
    renderer.shadowMap.enabled = !minimal && (!low || !constrainedLighting)
    sun.shadow.needsUpdate = true
    dynamicShadow(fill, !low)
    handMotion.reset()
    resolution.reset()
    resize(1)
  }
  setQuality(initialQuality)
  window.addEventListener('resize', () => resize())
  async function warmLandscape() {
    // Let the first visible draw upload its own textures on memory-limited devices.
    if (compactGraphics || minimal) return
    // Compile for the linear target actually used in a raid.
    // The default spawn cannot see the waterfall, pier or valley vegetation.
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(rt)
    try {
      const compiling = renderer.compileAsync(scene, cam)
      const seen = new Set()
      for (const model of Object.values(models)) {
        model.traverse((o) => {
          if (!o.isMesh) return
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap']) {
            const t = o.material[k]
            if (!t || seen.has(t)) continue
            seen.add(t)
            renderer.initTexture(t)
          }
        })
      }
      await compiling
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  function draw(stage) {
    const eyeCamera = stage ? stage.camera : cam
    uniforms.planes.value.set(eyeCamera.near, eyeCamera.far)
    renderer.setRenderTarget(rt)
    renderer.clear()
    uniforms.focus.value = stage ? stage.focus : 0
    uniforms.studio.value = Number(!!stage?.scene?.userData?.studio)
    if (stage) {
      handMotion.reset()
      stage.scene.userData.lowQuality = low
      if (!stageLights.has(stage.scene))
        stageLights.set(stage.scene, stage.scene.children.filter((o) => o.isLight && o.castShadow))
      for (const light of stageLights.get(stage.scene)) dynamicShadow(light, !low)
      renderer.render(stage.scene, stage.camera)
    } else {
      renderer.render(scene, cam)
      uniforms.eyeToWorld.value.setFromMatrix4(cam.matrixWorld)
      const inverse = cam.projectionMatrixInverse.elements
      uniforms.projectionScale.value.set(inverse[0], inverse[5])
      renderer.render(arms, eye)
      if (!low) handMotion.present()
      if (uniforms.ao.value > 0.5) lightSpill.render()
    }
    renderer.setRenderTarget(null)
    renderer.render(post, ortho)
  }
  return {
    renderer,
    scene,
    cam,
    arms,
    eye,
    fill,
    draw,
    trackFrame,
    resize,
    setQuality,
    get lowQuality() { return low },
    uniforms,
    handMotion,
    sun,
    ambient,
    warmLandscape,
  }
}
