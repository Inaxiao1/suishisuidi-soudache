import { compactGraphics } from './device.js'
import * as T from 'three'
import { administration, blocks, level } from './content/maps/spillway.js'

// Static irradiance for each occupied floor. The index redirects world-space
// fragments to a local atlas cell, independent of the camera or mesh batching.
const buildings = [...blocks, administration]
const width = 40,
  length = 32,
  scale = compactGraphics ? 2 : 4,
  columns = 10
const span = 1100
const rows = Math.ceil((buildings.length * 3) / columns)

export function roomLight() {
  const uniforms = { roomIndex: { value: null }, roomLightMap: { value: null } }
  const fixtures = []
  const tones = {
    light: [158, 174, 181],
    downlight: [189, 208, 224],
    tungsten: [243, 166, 98],
    coldStrip: [30, 78, 219],
    daylightPane: [114, 153, 177],
    nightGlow: [215, 47, 26],
  }
  function register(type, x, y, z, w, d) {
    if (y < 0 || y > 12.5 || !Object.hasOwn(tones, type)) return
    fixtures.push({ x, y, z, w, d, type })
  }
  function bake() {
    const grid = new Uint8Array(span * span * 4)
    const canvas = document.createElement('canvas')
    canvas.width = width * scale * columns
    canvas.height = length * scale * rows * 2
    const c = canvas.getContext('2d')
    c.fillStyle = '#000'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.scale(scale, scale)
    for (const [idx, [x, z, w, d, id, , n]] of buildings.entries()) {
      for (let v = Math.ceil(z - d / 2); v < z + d / 2; v++)
        for (let u = Math.ceil(x - w / 2); u < x + w / 2; u++) {
          const i = 4 * ((v + span / 2) * span + u + span / 2)
          grid[i] = 64 + 2 * (u - x)
          grid[i + 1] = 64 + 2 * (v - z)
          grid[i + 2] = n
          grid[i + 3] = idx + 1
        }
      for (let f = 0; f < n; f++) {
        const slot = idx * 3 + f
        const mx = ((slot % columns) + 0.5) * width,
          mz = (Math.floor(slot / columns) + 0.5) * length
        const executive = (id === '02A' && f === 2) || id === '01'
        const server = id === '03' && f === 1
        c.save()
        c.translate(mx, mz)
        // A second copy holds luminous panels for rough floor highlights.
        c.beginPath()
        for (const off of [0, rows * length]) c.rect(-w / 2, off - d / 2, w, d)
        c.clip()
        c.fillStyle = executive ? '#2d211b' : id === '02A' || server ? '#202932' : '#505356'
        c.fillRect(-w / 2, -d / 2, w, d)
        c.globalCompositeOperation = 'lighter'
        for (const lamp of fixtures) {
          const a = lamp.x - x,
            b = lamp.z - z
          if (Math.abs(a) > w / 2 + 0.04 || Math.abs(b) > d / 2 + 0.04 || Math.floor(lamp.y / level) !== f)
            continue
          const pane = lamp.type === 'daylightPane'
          const tint = executive && lamp.type === 'light' ? tones.tungsten : tones[lamp.type]
          const reach = pane ? 4.3 : lamp.type === 'coldStrip' ? 3.43 : lamp.y - f * level < 2.7 ? 3.21 : 4.74
          const gain =
            lamp.type === 'coldStrip'
              ? 0.092
              : pane
                ? 0.46
                : lamp.type === 'light'
                  ? 0.84
                  : lamp.type === 'downlight'
                    ? 0.71
                    : 0.82
          c.save()
          c.translate(a, b)
          c.scale(reach + lamp.w * 0.76, reach + lamp.d * 0.76)
          const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
          for (const [t, k] of [
            [0, 1],
            [0.22, 0.67],
            [0.5, 0.23],
            [1, 0],
          ])
            g.addColorStop(t, 'rgba(' + tint.join(',') + ',' + gain * k + ')')
          c.fillStyle = g
          c.fillRect(-1, -1, 2, 2)
          c.restore()
          if (lamp.y - f * level > 2.66 && !pane) {
            c.fillStyle = 'rgb(' + tint.join(',') + ')'
            const dx = Math.max(0.26, lamp.w),
              dz = Math.max(0.26, lamp.d)
            c.fillRect(a - dx / 2, b + rows * length - dz / 2, dx, dz)
          }
        }
        if (server) {
          c.globalCompositeOperation = 'source-over'
          c.fillStyle = '#00081990'
          c.fillRect(-3.12, -4.59, 6.24, 9.18)
        }
        c.restore()
      }
    }
    const index = new T.DataTexture(grid, span, span, T.RGBAFormat)
    index.needsUpdate = true
    const field = new T.CanvasTexture(canvas)
    field.flipY = false
    uniforms.roomIndex.value = index
    uniforms.roomLightMap.value = field
    fixtures.length = 0
  }
  return { uniforms, register, bake }
}

export const indoorShader = `
uniform sampler2D roomIndex,roomLightMap;
// Short screen-space rays pick up local furniture on polished floors.
// Exclude the viewmodel, sky and samples outside the current depth buffer.
vec4 floorReflection(vec3 ray,float grain) {
  vec3 origin=ray*eyeToWorld;
  vec3 dir=normalize(vec3(ray.x,-ray.y,ray.z))*eyeToWorld;
  float last=.02;
  for(int i=0;i<8;i++){
    float dist=.085*pow(1.68,float(i));
    vec3 hit=origin+dir*dist;
    if(hit.z>-.05)break;
    vec2 uv=.5-.5*hit.xy/(hit.z*projectionScale);
    if(any(greaterThan(abs(uv-.5),vec2(.495))))break;
    float sampleDepth=z(uv);
    float delta=-hit.z-sampleDepth;
    if(sampleDepth>0.&&delta>=0.&&delta<.18+.37*dist){
      for(int j=0;j<2;j++) {
        float mid=(last+dist)*.5;
        hit=origin+dir*mid;
        uv=.5-.5*hit.xy/(hit.z*projectionScale);
        float test=z(uv);
        if(test<0.||test>-hit.z)last=mid;
        else dist=mid;
      }
      float spread=clamp(.33+dist*1.36,.3,5.);
      vec2 offset=spread*pixel*vec2(.49,1.);
      uv+=offset*(grain-.5);
      vec3 reflected=texture2D(img,uv).rgb*.5+.25*(texture2D(img,uv+offset).rgb+texture2D(img,uv-offset).rgb);
      float coverage=smoothstep(.06,.24,dist)*(1.-smoothstep(2.1,5.1,dist));
      return vec4(min(reflected,vec3(1.21)),coverage);
    }
    last=dist;
  }
  return vec4(0.);
}
vec3 roomResponse(vec3 c,vec3 ray) {
  vec3 p=eyePosition+ray;
  if(p.y<-.04||p.y>12.56||max(abs(p.x),abs(p.z))>540.)return c;
  vec4 address=floor(texture2D(roomIndex,p.xz/${span}.+.5)*255.+.5);
  float floorId=floor((p.y+.04)/4.2);
  if(address.w<.5||floorId>=address.z)return c;
  vec2 q=(address.xy-64.)*.5+fract(p.xz);
  float slot=3.*(address.w-1.)+floorId;
  vec2 size=vec2(${width}.,${length}.);
  vec2 span=size*vec2(${columns}.,${2 * rows}.);
  vec2 cell=(vec2(mod(slot,${columns}.),floor(slot/${columns}.))+.5)*size;
  float h=p.y-4.2*floorId;
  vec3 bounce=texture2D(roomLightMap,(cell+q)/span).rgb;
  float l=max(c.r,max(c.g,c.b));
  vec3 response=vec3(.029)+bounce*bounce*1.18+bounce*.27;
  response*=.65+.35*smoothstep(.02,.75,h);
  // Preserve light emitters. A darkened polished surface picks up the
  // rectangular ceiling luminaires at the reflected view angle.
  vec3 color=c*mix(response,vec3(1.),smoothstep(.68,2.7,l));
  #ifndef LOW_QUALITY
  // Tile tops lie within 15 mm of the slab. Raised rugs and mats are matte.
  if(abs(h)<.022&&ray.y<-.16) {
    float v=abs(ray.y)/length(ray);
    float grain=fract(sin(dot(floor(p.xz*88.),vec2(13.1,53.71)))*883.1);
    if(ao>.5&&length(ray)<15.&&v>.12){
      vec4 hit=floorReflection(ray,grain);
      float polish=mix(.068,.176,pow(1.-v,2.));
      color=mix(color,hit.rgb*min(response+.18,vec3(1.)),hit.a*polish);
    }
    vec2 proj=q+ray.xz*(3.63/-ray.y);
    vec2 bound=abs(proj)/(size*.5);
    if(max(bound.x,bound.y)<.98){
      float blur=clamp(1.1+1.15*(1.-v)+.45*grain,0.,3.);
      vec2 reflected=(cell+proj+.21*(grain-.5))/span+vec2(0.,.5);
      vec3 reflection=textureLod(roomLightMap,reflected,blur).rgb;
      color+=reflection*reflection*(.143+.321*pow(1.-v,3.))*smoothstep(.01,.14,l);
    }
  }
  #endif
  return color;
}
`
