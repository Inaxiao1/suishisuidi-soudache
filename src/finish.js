import { stormArcs } from './stormFinish.js'
// Surface treatment for the close-range meshes. Detail is stable in object space.
import * as T from 'three'
import { cuffFabric } from './gloveFabric.js'
import { coatLens, coatPart } from './attachments/coating.js'
import { coatGallery } from './galleryFinish.js'
import { canvasTex, randomSequence, mat } from './render.js'

function tile(size, paint) {
  const map = canvasTex(size, size, paint)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}

export function finishes() {
  const random = randomSequence(967)
  const grain = tile(1024, (c, w, h) => {
    const data = c.createImageData(w, h)
    for (let i = 0; i < data.data.length; i += 4) {
      const v = 213 + random() * 33 + random() * 9
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v
      data.data[i + 3] = 255
    }
    c.putImageData(data, 0, 0)
    for (let i = 0; i < 1500; i++) {
      const x = random() * w,
        y = random() * h
      c.fillStyle = random() > 0.5 ? '#3635320f' : '#fff2'
      c.fillRect(x, y, random() * 28, 0.6)
      if (i % 8) continue
      const a = random() * 6,
        d = random() ** 3 * 53
      c.lineWidth = random() * 1.5
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + d * Math.sin(a), y + d * Math.cos(a))
      c.strokeStyle = '#10100d61'
      c.stroke()
      c.translate(0.65, 0.9)
      c.strokeStyle = '#fff6'
      c.stroke()
      c.translate(-0.65, -0.9)
    }
  })
  const patina = tile(512, (c, w, h) => {
    c.fillStyle = '#aaa'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 9000; i++) {
      const x = random() * w,
        y = random() * h,
        r = 0.6 + random() ** 6 * 42
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, random() < 0.5 ? '#15141143' : '#ffffff7c')
      g.addColorStop(1, '#80808000')
      c.fillStyle = g
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  patina.colorSpace = T.NoColorSpace
  const weave = tile(512, (c, w, h) => {
    c.fillStyle = '#989895'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 128; i++)
      for (let j = 0; j < 128; j++) {
        c.fillStyle = random() < 0.62 ? '#eeece4' : '#d0d1ca'
        if ((i + j) % 2) c.fillRect(i * 4, j * 4, 3, 6)
        else c.fillRect(i * 4, j * 4, 6, 3)
      }
  })
  function metal(c, f = 0.58, r = 0.46) {
    const m = mat(c, f, r, { map: grain, roughnessMap: patina, bumpMap: grain, bumpScale: 0.000042 })
    m.userData.tile = 0.22
    m.color.multiplyScalar(1.25)
    return m
  }
  function textile(c, scale = 0.12) {
    const m = mat(c, 0, 0.89, { map: weave, bumpMap: weave, bumpScale: 0.00012 })
    m.userData.tile = scale
    m.color.multiplyScalar(1.54)
    return m
  }
  const skinMap = tile(512, (c, w, h) => {
    c.fillStyle = '#ebe9e8'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 1280; i++) {
      const x = random() * w,
        y = random() * h,
        r = random() ** 5 * 36 + 1
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, i % 3 ? '#af614717' : '#ffffff25')
      g.addColorStop(1, '#fffcf800')
      c.fillStyle = g
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    for (let i = 0; i < 5700; i++) {
      const x = random() * w,
        y = random() * h
      const r = 0.38 + random() ** 10 * 1.85
      c.fillStyle = i % 3 ? '#87472a28' : '#fffcf85b'
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
      if (i % 16 === 0) {
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo(x + random() * 5 - 2, y + 6, x + random() * 11 - 5, y + random() * 14 + 6)
        c.lineWidth = 0.45 + random() * 0.8
        c.strokeStyle = '#50302054'
        c.stroke()
      }
    }
  })
  const skin = mat(0xc58366, 0, 0.73, {
    map: skinMap,
    bumpMap: grain,
    bumpScale: 0.000048,
    vertexColors: true,
  })
  return {
    dark: metal(0x242629, 0.58, 0.58),
    slate: metal(0x484b4d, 0.6, 0.54),
    chrome: metal(0xa4a29c, 0.82, 0.45),
    inner: metal(0x111215, 0.38, 0.8),
    steel: metal(0x777670, 0.65, 0.47),
    oxide: metal(0x56524a, 0.54, 0.6),
    black: metal(0x1c1e1e, 0.18, 0.79),
    bronze: metal(0x856d4f, 0.44, 0.66),
    brass: metal(0xdca152, 0.78, 0.38),
    sand: metal(0xac936f, 0.19, 0.75),
    tan: metal(0x796750, 0.21, 0.85),
    ochre: metal(0xd59030, 0.27, 0.55),
    canvas: textile(0x595949, 0.21),
    band: textile(0x242425),
    cuff: cuffFabric(true),
    glove: textile(0x14171a),
    pad: textile(0x202326),
    stitch: mat(0xb4a27c),
    skin,
    rubber: metal(0x262522, 0.02, 0.88),
    seam: metal(0x39352d, 0.05, 0.91),
    enamel: mat(0xa8afa9, 0.26, 0.6),
    glow: new T.MeshBasicMaterial({ color: new T.Color(0.15, 1.6, 1.05) }),
  }
}

// The same object-space pattern runs on the turntable, operator and close-up
// meshes. Filter line widths in screen pixels so the paint remains legible at
// different preview scales without shimmering in the distance.
const liveryShader = `
  varying vec3 vShell;
  uniform float prism, foil;
  uniform vec2 livery;
  float inkLine(float d, float width, float aa) {
    return 1. - smoothstep(width-aa, width+aa, abs(d));
  }
  vec2 shardSeed(vec2 s) {
    vec3 h = fract(s.xyx * vec3(.1031, .1030, .0973));
    h += dot(h, h.yzx+33.33);
    return fract((h.xx+h.yz)*h.zy);
  }
  vec3 paintPattern(vec3 base, vec3 grain, inout float rough, inout float metal) {
    float motif = livery.x, accent = livery.y;
    vec3 ink = accent > 2.5 ? vec3(1., .56, .115) :
               accent > 1.5 ? vec3(.035, .89, .84) :
               accent > .5 ? vec3(1., .185, .023) :
               prism > .5 ? vec3(.056, .017, .154) : vec3(.70, .80, .84);
    vec3 dark = prism > .5 ? vec3(.037, .024, .094) : vec3(.012, .028, .046);
    vec2 uv = vec2(-vShell.z + .37*vShell.x, vShell.y + .84*vShell.x);
    // Restrained secondary-tone enamel on trim, even without a motif.
    float trim = foil > 1.5 && foil < 2.5 ? .88 : foil > 2.5 ? .045 : .15;
    float glaze = accent > .5 ? trim : 0.;
    float lines = 0.;
    if (motif > .5 && motif < 1.5) {
      // A flowing altitude field with every fourth contour emphasised.
      vec2 t = uv * 38.;
      float h = t.y*2.45 + 1.17*sin(t.x*1.34 + sin(t.y)) + .56*cos(t.y*2.22+t.x)
                + .18*sin(t.x*3.7-t.y*.54) + .16*cos(t.y*3.7+t.x);
      float aa = max(.008, .52*fwidth(h));
      float thin = inkLine(fract(h+.5)-.5,.074,aa);
      float major = inkLine(4.*fract(h*.25+.5)-2.,.138,aa);
      lines = max(.82*thin,major) * (1.-smoothstep(.24,.8,aa));
      if (accent > .5) base = mix(base,dark*grain,.32);
    } else if (motif > 1.5 && motif < 2.5) {
      // Cellular facets with a bright enamel edge and a darker inset bevel.
      vec2 st = vec2(uv.x-.35*uv.y,uv.y+.14*uv.x)*vec2(22.,27.);
      vec2 cell = floor(st);
      float first = 9., second = 9., shade = 0.;
      for(int y=-1; y<=1; ++y) for(int x=-1; x<=1; ++x) {
        vec2 off = vec2(float(x),float(y));
        vec2 seed = shardSeed(cell+off+7.);
        vec2 d = off+.11+.78*seed-fract(st);
        float d2 = dot(d,d);
        if(d2 < first) { second = first; first = d2; shade = seed.x; }
        else second = min(second,d2);
      }
      float seam = sqrt(second)-sqrt(first);
      float aa = max(.003,.55*length(fwidth(st)));
      float fade = 1.-smoothstep(.11,.42,aa);
      float bevel = inkLine(seam,.096,aa)*fade;
      lines = max(inkLine(seam,.046,aa)*fade, .68*step(.79,shade));
      base = mix(base,dark*grain,max(bevel,.74*shade));
    } else if(motif > 2.5) {
      // Unequal speed stripes separated by a narrow pinstripe.
      float phase = (uv.x-.61*uv.y)*6.75;
      float x = fract(phase+.5)-.5, aa = max(.001,.51*fwidth(phase));
      float field = inkLine(x,.297,aa);
      base = mix(base,dark*grain,field*.92);
      lines = max(inkLine(x+.087,.158,aa),max(inkLine(x-.137,.026,aa),inkLine(x-.21,.011,aa)));
    }
    glaze = max(glaze, lines * (foil>2.5 ? .52 : .97));
    rough = mix(rough, accent>2.5 ? .27 : .38, glaze);
    metal = mix(metal, accent>2.5 ? .73 : .27, glaze);
    return mix(base, ink*grain, glaze);
  }
`

// The near rig and the landscape share a depth attachment, with disjoint depth ranges.
// Bevel highlights get a thin scuffed metal edge, weighted by curvature and roughness.
export function finishRig(root, prism, near = true) {
  const copy = new Map()
  const skinFx = { value: new T.Vector4(0, 0, -1, 0) }
  const panels = []
  let active = null, arcs
  const livery = { value: new T.Vector2() }
  root.traverse((o) => {
    if (!o.isMesh) return
    if (!copy.has(o.material)) {
      const m = o.material.clone()
      const foil = m.userData.foil
      const skinPanel = m.userData.studioId === 0 && m.userData.surface && m.userData.surface !== 'glass'
      if (skinPanel) panels.push(m)
      m.customProgramCacheKey = () =>
        (skinPanel && active ? active : '') +
        (near ? 'near' : 'stage') +
        (foil ? 'pearl' : 'standard') +
        (m.userData.surface ? '/gallery' : m.userData.machined ? '/part' : m.userData.optical ? '/lens' : '')
      m.onBeforeCompile = (shader) => {
        if (foil) {
          shader.uniforms.prism = prism
          shader.uniforms.livery = livery
          shader.uniforms.foil = { value: foil }
          shader.vertexShader =
            'varying vec3 vShell;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n vShell=position;',
            )
          shader.fragmentShader =
            liveryShader +
            shader.fragmentShader.replace(
              '#include <normal_fragment_maps>',
              `
          #include <normal_fragment_maps>
          if(prism>.5){
            float edge=1.-abs(dot(normalize(vViewPosition),normal));
            float side=vShell.z*14.2+(vShell.x+vShell.y)*38.0;
            float line=side+0.5*sin(4.*side+7.*vShell.x);
            float angle=line+2.35*edge+2.0*vShell.y+foil;
            vec3 pearl=mix(vec3(.46,.25,.78),vec3(.96,.55,.76),.5+.5*cos(angle));
            pearl=mix(pearl,vec3(.38,.88,.92),smoothstep(.12,1.,sin(angle*.76)));
            float seam=abs(fract(line*.6)-.5);
            float fine=1.-smoothstep(.006,.022+fwidth(seam),seam);
            vec3 panel=mix(pearl,vec3(1.,.86,.77),.82*fine);
            if(foil>2.5)panel=mix(panel,vec3(.10,.06,.22),.74);
            else if(foil>1.5)panel=mix(panel,vec3(.85,.91,1.),.46);
            diffuseColor.rgb=panel*texture2D(map,vMapUv).rgb;
            roughnessFactor=.30+.19*roughnessFactor;
            metalnessFactor=.40;
          }
          if(livery.x>.5 || livery.y>.5) {
            diffuseColor.rgb = paintPattern(diffuseColor.rgb,texture2D(map,vMapUv).rgb,roughnessFactor,metalnessFactor);
          }`,
            )
        }
        if (near)
          shader.vertexShader = shader.vertexShader.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\ngl_Position.z=.032*gl_Position.z-.968*gl_Position.w;',
          )
        if (!m.userData.surface)
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <normal_fragment_maps>',
            `
          #include <normal_fragment_maps>
          #ifdef USE_ROUGHNESSMAP
            float edge=length(fwidth(normal));
            float chip=smoothstep(.11,.48,edge)*smoothstep(.3,.6,metalnessFactor);
            float mark=texture2D(roughnessMap,vRoughnessMapUv).g;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.413,.374),chip*(.08+.52*smoothstep(.55,.85,mark)));
            roughnessFactor=clamp(roughnessFactor,.27,.86);
          #endif`,
          )
        if (m.userData.surface) coatGallery(shader, m, skinPanel && active, skinFx)
        else if (m.userData.machined) coatPart(shader)
        else if (m.userData.optical) coatLens(shader)
      }
      copy.set(o.material, m)
    }
    o.material = copy.get(o.material)
    o.receiveShadow = !o.material.transparent
    o.castShadow = !o.material.transparent && !o.material.isMeshBasicMaterial
  })
  return (style, skin, time = 0, pose) => {
    const enabled = panels.length && (skin === 'm4-tide' || skin === 'm4-storm') ? skin : null
    if (active !== enabled) {
      active = enabled
      for (const m of panels) m.needsUpdate = true
    }
    if (active === 'm4-storm' && (pose || time)) arcs ??= stormArcs(root)
    arcs?.(active === 'm4-storm', time, pose)
    if (active) {
      const reload = pose?.reload
      const shot = pose?.lastShot > 0 ? Math.max(0, 1 - Math.abs(time - pose.lastShot) * 6) : 0
      skinFx.value.set(time, pose?.inspectWeight ?? 0, reload ? (1 - reload) * 1.2 - .16 : -1, shot * (1 - (pose?.aim ?? 0)))
    }
    livery.value.set(style?.pattern ?? 0, style?.accent ?? 0)
  }
}
