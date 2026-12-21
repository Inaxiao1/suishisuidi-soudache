import { CanvasTexture } from 'three'

// A single shared engraving for the M4's original artLayout. R is gold leaf,
// G is silver foam and B is cobalt enamel. The magazine keeps its own UVs.
let mask
export function tideMask() {
  if (mask) return mask
  const sheet = document.createElement('canvas')
  sheet.width = 2048
  sheet.height = 648
  const c = sheet.getContext('2d')
  c.fillStyle = '#000'
  c.fillRect(0, 0, 2048, 648)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  let seed = 831
  const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
  const gold = '#f00', foam = '#0f0'
  function line(path, ink, width, fill = false) {
    const shape = new Path2D(path)
    if (fill) {
      c.fillStyle = ink
      c.fill(shape)
    } else {
      c.strokeStyle = ink
      c.lineWidth = width
      c.stroke(shape)
    }
  }
  function dot(x, y, r, ink) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = ink
    c.fill()
  }
  // Staggered scallops engraved beneath the breakers.
  for (let y = 0; y < 740; y += 28) {
    for (let x = (y % 56) - 28; x < 2050; x += 56) {
      for (let i = 0; i < 6; i++) {
        const r = 28 - i * 4.6
        c.beginPath()
        c.arc(x, y, r, Math.PI, 2 * Math.PI)
        c.strokeStyle = i === 0 ? '#003' : '#002'
        c.lineWidth = 1.5
        c.stroke()
      }
    }
  }
  function breaker(x, y, k) {
    c.save()
    c.translate(x, y)
    c.scale(k, Math.abs(k))
    line('M-310 127 C-129 129 -98 86 -49 17 C7 -63 110 -51 126 17 C90 -19 40 15 67 54 C112 112 282 99 364 92 L375 209 L-315 211 Z','#00001e',0,true)
    for (let i = 0; i < 34; i++) {
      const a = i / 34
      const h = 103 + 48 * a
      line(`M-308 ${h + 15} C-82 ${h + 21} ${-109 + a * 94} ${73 - a * 13} ${-42 + a * 86} ${18 + 30*a} Q${26 + a * 8} ${-68 + 77*a} ${109 - a * 47} ${1 + a * 12}`,
        i === 2 || i === 31 ? gold : i % 6 === 0 ? '#076' : i % 3 === 0 ? '#00d' : '#007', i === 2 ? 4 : 2.1)
      line(`M${58 - a * 32} ${21 + a*31} Q${49 - a*28} ${111 + a*40} 355 ${96 + a*39}`,
        i === 3 ? gold : i % 4 === 0 ? '#088' : '#00a', 2.4)
    }
    line('M-165 110 Q-105 102 -43 16 C-6 -40 84 -62 119 3 C82 -23 23 -20 -17 25 Q-89 111 -165 110',foam,0,true)
    for(let i=0;i<23;i++) {
      const t = i / 22, x = -96 + t * 205, y = -29 + (x-46)**2 * .0052
      const d = 8 + rnd()*21
      line(`M${x} ${y} q${d} -15 ${d+2} ${4+9*rnd()} q-4 -9 ${-d} 2`,foam,0,true)
      for(let n=0;n<9;n++) dot(x+rnd()*38-19,y-rnd()*31,rnd()*3+.6, rnd()>.88 ? gold : foam)
    }
    line('M-252 112 Q-138 131 -34 12 C16 -45 80 -22 108 -4',foam,3.5)
    line('M62 19 C74 -4 103 5 93 24 Q85 34 83 21',foam,5)
    c.restore()
  }
  breaker(233, 123, 1.18)
  breaker(667, 123, .78)
  breaker(920, 133, -.93)
  breaker(1220, 138, .82)
  breaker(1504, 104, -.66)
  breaker(1124, 359, -.96)
  breaker(1024, 487, 1.07)
  for(const x of [63, 356, 1360, 1552, 1846]) {
    line(`M${x} 33 l-74 264`,gold,7)
    line(`M${x+13} 33 l-74 264`,gold,2)
  }
  // Eight-point compass rose on the curved lower magazine.
  c.save()
  c.translate(1115, 400)
  for(let j=0;j<32;j++) {
    c.rotate(Math.PI/16)
    line('M0 -56 L0 -63',gold,j%4 ? 1.5 : 4)
    if(j%4 === 0) line('M0 -54 L11 -12 L0 0 Z',gold,0,true)
  }
  dot(0,0,9,foam)
  c.restore()
  mask = new CanvasTexture(sheet)
  mask.anisotropy = 4
  return mask
}

// Use the existing PBR pass. The effect never spawns a world light or changes sights.
export const tideCoat = `
  {
    vec3 filigree = texture2D(skinPlate, plane).rgb;
    vec2 pos = (plane-vec2(.513,.708+.052*skinFx.y))*vec2(1.,.3168);
    float radius = length(pos);
    float aa = max(.0004, fwidth(radius));
    float sun = 1.-smoothstep(.026-aa,.026+aa,radius);
    float ring = 1.-smoothstep(.00065,.00095+aa,abs(radius-.031));
    float planeSide = smoothstep(.21,.78,abs(vArtSide));
    float foilMask = max(filigree.r, max(sun,ring)*planeSide);
    float side = .42+.58*planeSide;
    float solid = (1.-smoothstep(.79,.815,plane.x)) * (1.-smoothstep(.89,.91,plane.y));
    float fleck = clamp(.58*edgeDist+.7*cut+.24*rim,0.,1.);
    float grain = .6+.57*stain+.16*coat.g;
    vec3 blue = mix(vec3(.006,.021,.062),vec3(.012,.20,.60),filigree.b);
    vec3 silver = vec3(.76,.914,1.);
    vec3 metal = mix(blue, silver, filigree.g*side);
    metal = mix(metal,vec3(.93,.48,.074),foilMask);
    metal = mix(metal,vec3(.49,.55,.60),fleck*.63);
    float enamel = solid*(coated==2. ? .77 : .95);
    diffuseColor.rgb = mix(diffuseColor.rgb,metal*grain*shortAO*mix(.34,1.,contact),enamel);
    metalnessFactor = mix(metalnessFactor,.38+.45*foilMask,enamel);
    roughnessFactor = mix(roughnessFactor,.32+.16*stain-.15*foilMask,enamel);
    float crest = plane.x + .035*sin(11.*plane.y + skinFx.x*2.);
    float tide = 1.-smoothstep(.0,.095,abs(crest-skinFx.z));
    float glint = pow(max(.0,cos(35.*crest-2.7*skinFx.x)),6.);
    float ripple = (.07+.27*skinFx.y)*glint+.92*tide+.42*skinFx.w;
    totalEmissiveRadiance += enamel*(vec3(.19,.72,1.)*filigree.g*ripple
      + vec3(1.,.44,.079)*foilMask*(.05+.42*skinFx.y+.16*tide));
  }
`
