import * as T from 'three'
import { randomSequence } from './render.js'
import { falls } from './gorge.js'

// The tributary, main drop and spray use the same time value as the river.
// Each profile has a near-horizontal feeder and then a ballistic section.
// Extra strips subdivide the lip around a protruding rock and flare to foam.
function curtains(root, uniforms, random) {
  const pos = [],
    tex = [],
    phase = [],
    index = []
  function ribbon(x, y, z, bed, width, run, slope, offset, weight, feeder = 1.85, squeeze = 0.921) {
    const j0 = pos.length / 3
    const height = y - bed,
      flight = Math.sqrt((2 * height) / 9.81)
    const steps = 34,
      n = Math.max(3, Math.floor(width * 5.61))
    const seed = random() * 8.5
    const r = height > 9 ? 0.178 : 0.118
    for (let j = -6; j <= steps; j++)
      for (let i = 0; i <= n; i++) {
        const t = Math.max(0, j / steps),
          u = i / n,
          f = Math.max(0, -j / 6),
          v = f > 0.001 ? (-f * feeder) / run : t
        const w = (u - 0.5) * width
        const side = 1 + (1 - squeeze) * f + t * t * 0.793
        const curve = 0.146 * Math.sin(u * 6.8 + seed) + 0.069 * Math.cos(u * 12.791 - seed)
        const lateral = Math.sin(4.172 * t + seed + u * 1.264)
        const a = x + run * t - feeder * f + curve + 0.066 * lateral + 0.104 * Math.sin(t * 3.82) + 0.139 * w
        const b =
          y +
          0.109 * f +
          0.046 * Math.sin(w * 1.799 + seed) +
          w * slope -
          height * t * t +
          (random() - 0.5) * 0.031
        const c = z + w * side + t * offset + lateral * r * t + 0.103 * Math.sin(t * 1.91 - seed)
        const k = pos.length / 3
        pos.push(a, b, c)
        tex.push(u, v)
        phase.push(seed, flight, width, weight)
        if (i && j > -6) index.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1)
      }
  }
  // Little upper fall out of a fissure and a shallow basin at the crest.
  for (let i = 0; i < 9; i++) {
    const s = i - 4
    ribbon(
      -268.893,
      18.304 + s * 0.061,
      -43.188 + s * 0.349,
      13.117,
      0.487 + 0.175 * random(),
      5.403 + 0.53 * random(),
      0.13,
      s * 0.09,
      0.961,
      1.633,
    )
  }
  // Below the crest, strands divide around the oxidised middle shelf.
  const streams = [
    [-5.861, 0.86, 2.72, 0.39],
    [-5.013, 1.155, 3.61, 0.87],
    [-4.078, 1.319, 4.93, 0.983],
    [-3.223, 1.251, 5.412, 0.987],
    [-2.313, 1.098, 5.146, 0.926],
    [-1.491, 0.758, 4.365, 0.735],
    [-0.787, 0.512, 3.548, 0.41],
    [0.509, 0.498, 3.127, 0.297],
    [1.491, 0.983, 4.48, 0.791],
    [2.098, 0.886, 4.893, 0.946],
    [2.705, 1.242, 4.945, 0.993],
    [3.556, 1.461, 4.417, 0.879],
    [4.837, 0.726, 2.938, 0.572],
    [5.47, 0.37, 3.624, 0.366],
  ]
  for (const [side, w, run, weight] of streams) {
    const x = -250.15 + 0.312 * Math.sin(side * 1.429) + 0.093 * Math.cos(side * 3.44)
    const y = 13.746 + 0.116 * Math.sin(side * 1.24) - 0.012 * side
    ribbon(x, y, -42 + side, -0.41, w, run, -0.036, 0.12 * side, weight, 5.684)
    for (let i = 0; i < 2; i++) {
      const width = w * (0.147 + 0.5 * random())
      ribbon(
        x + 0.147,
        y + 0.071,
        -42 + side + (random() - 0.5) * w,
        -0.181,
        width,
        run * (1.009 + 0.23 * random()),
        0.061,
        side * 0.109 + (random() - 0.5) * 1.62,
        weight * 0.618,
        2.04,
      )
    }
  }
  // Fine mineral seeps separate from the main drop below the overhang.
  for (let k = 0; k < 22; k++) {
    const s = k % 2 ? 1 : -1
    ribbon(
      -249.31 + random() * 0.64,
      6.38 + 2.779 * random(),
      -42 + s * (5.641 + 2.642 * random()),
      -0.14,
      0.098 + random() * 0.143,
      1.28 + 1.69 * random(),
      0,
      s * 0.608,
      0.433,
      1.343,
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  geo.setAttribute('phase', new T.Float32BufferAttribute(phase, 4))
  geo.setIndex(index)
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    uniforms,
    vertexShader: `
      uniform float time;
      attribute vec4 phase;
      varying vec2 flowUV;
      varying vec4 ribbon;
      varying float height;
      void main(){
        ribbon=phase;
        flowUV=uv;
        float t=clamp(uv.y,0.,1.);
        float phaseT=uv.y*phase.y-time;
        vec3 p=position;
        p.z+=.128*t*sin(phaseT*8.63+phase.x+uv.x*.71);
        p.x+=t*(.086*cos(phaseT*16.8+phase.x)+.174*sin(phaseT*6.34+uv.x*2.713));
        p.y+=.019*cos(phaseT*21.+phase.z*uv.x*9.1);
        height=p.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      uniform float time;
      varying vec2 flowUV;
      varying vec4 ribbon;
      varying float height;
      void main(){
        float t=clamp(flowUV.y,0.,1.);
        float epoch=flowUV.y*ribbon.y-time;
        vec2 uv=vec2(ribbon.x+flowUV.x*ribbon.z*.193,epoch*.196+ribbon.x*.611);
        uv.x+=.005*sin(epoch*5.831+3.*ribbon.x);
        float threads=texture2D(noiseMap,uv*vec2(2.86,.307)).r;
        float streak=texture2D(noiseMap,uv*vec2(.79,.42)).r;
        float froth=texture2D(noiseMap,uv*vec2(2.091,2.78)).r;
        float edge=min(flowUV.x,1.-flowUV.x);
        float band=smoothstep(.013,.238,edge+.47*(threads-.5)+.576*(streak-.51));
        float air=smoothstep(.031,.706,t);
        float aeration=smoothstep(.336,.739,.42*threads+.43*streak+.15*froth+.1*air);
        float glitter=smoothstep(.598,.79,threads*.33+froth*.67);
        float feeder=smoothstep(-.665,.065,flowUV.y);
        vec3 deep=mix(vec3(.022,.19,.219),vec3(.401,.592,.657),feeder);
        vec3 c=mix(deep,vec3(.944,1.104,1.219),clamp(.059+aeration*feeder+.21*glitter,.021,1.));
        float back=smoothstep(-251.81,-248.11,cameraPosition.x);
        float coverage=clamp(.599+.284*aeration+.667*(streak-.5)+.87*(threads-.5)-air*.208,.023,.963);
        float broken=smoothstep(.042,.487,threads*.71+streak*.29+.062-air*.12);
        float alpha=band*ribbon.w*coverage*broken*(.34+.66*back)*smoothstep(-.34,.34,height);
        gl_FragColor=vec4(c*(.751+.249*back),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const flow = new T.Mesh(geo, mat)
  flow.renderOrder = 1
  root.add(flow)
}

function headwater(root, uniforms) {
  const bed = [],
    uv = [],
    idx = []
  const rows = 23,
    cols = 18
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = j / rows,
        v = i / cols
      const r = 2.677 + u * 3.327
      const x = -268.6 + u * 18.576 + 0.29 * Math.sin(4.099 + v * 17)
      const z = -43.037 + u + 0.129 * Math.sin(u * 9.18) + r * (2 * v - 1)
      const y = 13.962 - 0.233 * u + 0.03 * Math.cos(z * 1.244) + 0.027 * Math.sin(x * 1.344 + z)
      const k = bed.length / 3
      bed.push(x, y, z)
      uv.push(u, v)
      if (i && j) idx.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(bed, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
      varying vec2 coord;
      void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float time;
      uniform sampler2D noiseMap;
      varying vec2 coord;
      void main(){
        vec2 uv=coord*vec2(1.64,1.9);
        float r=texture2D(noiseMap,uv-vec2(time*.17,0.)).r;
        float w=texture2D(noiseMap,uv*vec2(.327,.83)-vec2(time*.123,.003)).r;
        float impact=length((coord-vec2(.29,.499))*vec2(1.45,1.14));
        float froth=1.-smoothstep(.056,.317,impact+.37*(w-.5));
        float line=smoothstep(.878,1.,coord.x+.21*(r-.51));
        vec3 c=mix(vec3(.016,.133,.146),vec3(.095,.412,.413),smoothstep(.231,.664,r));
        c=mix(c,vec3(.736,.906,.956),clamp(froth*(.41+w)+line*.69,.0,.99));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  root.add(new T.Mesh(g, m))
}

function spray(root, uniforms, random) {
  const positions = [],
    kick = [],
    flight = []
  for (let j = 0; j < 2179; j++) {
    const upper = j < 298,
      side = upper ? 0.0 : j % 2 === 0 ? -1 : 1
    const x = upper ? -263.84 : -245.862 + random() * 0.964
    const y = upper ? 13.911 : 0.123
    const z = upper ? -43 + random() * 3 - 1.5 : -42 + side * (1.29 + random() * 4.567)
    const a = random() * 6.283
    positions.push(x, y, z)
    const strength = upper ? 0.64 : 1
    kick.push(
      (1 + Math.cos(a) * 3.84) * strength,
      1.5 + random() ** 1.7 * 6.592 * strength,
      Math.sin(a) * random() * 3.41,
    )
    flight.push(random(), 0.026 + 0.035 * random())
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('kick', new T.Float32BufferAttribute(kick, 3))
  g.setAttribute('epoch', new T.Float32BufferAttribute(flight, 2))
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec3 kick;attribute vec2 epoch;
      varying float light;
      void main(){
        float period=kick.y*.20387;
        float life=fract(time/period+epoch.x);
        float t=life*period;
        vec3 q=position+t*kick;
        q.y-=4.905*t*t;
        vec4 v=modelViewMatrix*vec4(q,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(581.*epoch.y/max(.1,-v.z),1.,5.4);
        light=(1.-life*life)*.793;
      }`,
    fragmentShader: `
      varying float light;
      void main(){
        gl_FragColor=vec4(.84,.964,1.046,(1.-smoothstep(.136,.52,length(gl_PointCoord-.5)))*light);
        #include <colorspace_fragment>
      }`,
  })
  const droplets = new T.Points(g, mat)
  droplets.renderOrder = 3
  droplets.layers.set(1)
  root.add(droplets)
  return droplets
}

// All soft clouds share one draw. Varying opacity and shape prevents a
// permanent opaque bank at eye height when viewed from behind the falls.
function mist(root, uniforms, random) {
  const pos = [],
    uv = [],
    ids = [],
    attributes = []
  for (let i = 0; i < 73; i++) {
    const top = i < 16
    const phase = random(),
      size = (top ? 0.572 : 1) * (0.64 + random() * 0.743)
    const z = top ? -42.88 + (random() - 0.5) * 3.84 : -42 + (random() - 0.5) * 12.581
    const x = top ? -264.01 : -246.108 + random() * 1.317,
      y = top ? 13.771 : 0.021
    const n = pos.length / 3,
      k = random()
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      pos.push(x, y, z)
      uv.push(a, b)
      attributes.push(phase, size, k, randomSeed(i))
    }
    ids.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
  }
  function randomSeed(i) {
    return Math.sin(13.9 * i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('params', new T.Float32BufferAttribute(attributes, 4))
  g.setIndex(ids)
  const m = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    vertexShader: `
      attribute vec4 params;
      uniform float time;
      varying vec2 tex;varying vec3 info;
      void main(){
        tex=uv;
        float f=fract(params.x+time*(.225+.28*params.z));
        float w=sin(3.14159*f);
        float rise=f*(3.283-1.389*f)*params.y;
        vec3 p=position+vec3(f*(1.44+3.78*params.z)*params.y,rise,f*1.77*params.w);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=(tex-.5)*vec2(5.383,4.348)*params.y*(.599+.683*f);
        info=vec3(.209*w*w,params.x,params.w);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;uniform float time;
      varying vec2 tex;varying vec3 info;
      void main(){
        float v=texture2D(noiseMap,tex*.278+info.yz+time*vec2(-.027,-.076)).r;
        float r=length(tex-.5)+.082*(v-.5);
        float a=info.x*(1.-smoothstep(.02,.507,r))*clamp(.841+(v-.5)*1.722,.19,1.236);
        gl_FragColor=vec4(.691,.818,.853,a*(.59+.41*smoothstep(-252.,-247.,cameraPosition.x)));
        #include <colorspace_fragment>
      }`,
  })
  const vapor = new T.Mesh(g, m)
  vapor.renderOrder = 2
  root.add(vapor)
}

export function cascade(root, noise, time) {
  const rand = randomSequence(86364),
    uniforms = { time, noiseMap: { value: noise } }
  const system = new T.Group()
  root.add(system)
  headwater(system, uniforms)
  curtains(system, uniforms, rand)
  mist(system, uniforms, rand)
  const drops = spray(system, uniforms, rand)
  return (p) => {
    const d = (p.x - falls.x) ** 2 + (p.z - falls.z) ** 2
    system.visible = d < 308 ** 2
    drops.visible = d < 92 ** 2
  }
}
