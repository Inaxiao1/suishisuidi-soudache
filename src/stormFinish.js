import { CanvasTexture, Mesh, MeshBasicMaterial, BufferAttribute, BufferGeometry, AdditiveBlending, DoubleSide } from 'three'

// Three independent discharges packed into RGB. Blend on the GPU so no
// per-frame texture uploads are needed on mobile.
let atlas
export function stormMask() {
  if (atlas) return atlas
  const sheet = document.createElement('canvas')
  sheet.width = 2048
  sheet.height = 648
  const c = sheet.getContext('2d')
  c.fillStyle = 'black'
  c.fillRect(0, 0, sheet.width, sheet.height)
  c.globalCompositeOperation = 'lighter'
  c.lineJoin = c.lineCap = 'round'
  let seed = 34919
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  function discharge(x, y, u, v, depth) {
    const d = Math.hypot(u-x, v-y)
    const points = [[x,y]]
    function split(a,b,e,f,r) {
      if (r < 2) return points.push([e,f])
      const bend = (random()-.5)*.54
      const i = (a+e)/2 + (b-f)*bend, j = (b+f)/2 + (e-a)*bend
      split(a,b,i,j,r*.5)
      split(i,j,e,f,r*.5)
    }
    split(x,y,u,v,d)
    c.beginPath()
    for (const [a,b] of points) c.lineTo(a,b)
    for (const [width,alpha] of [[15,.09],[5,.24],[1,1]]) {
      c.lineWidth = width * (.65+depth*.68)
      c.globalAlpha = alpha
      c.stroke()
    }
    if (!depth) return
    for (let i=0;i<depth*3;i++) {
      const [a,b] = points[Math.floor(random()*points.length*.85)]
      const angle = Math.atan2(v-y,u-x)+(i%2?1:-1)*(.38+random()*1.1)
      const length = d*(.12+.35*random())
      discharge(a,b,a+Math.cos(angle)*length,b+Math.sin(angle)*length,depth-1)
    }
  }
  for (const ink of ['red','#0f0','blue']) {
    c.strokeStyle = ink
    for (const [x,y,u,v] of [[1050,180,770,125],[770,125,393,159],[393,159,40,93],
      [1050,180,1400,122],[1400,122,1648,99],[1648,99,1985,155],
      [1070,183,1102,353],[1102,353,1150,587],[942,202,805,433]]) {
      discharge(x,y+random()*38-19,u,v+random()*45-22,2)
    }
  }
  atlas = new CanvasTexture(sheet)
  atlas.anisotropy = 4
  return atlas
}

export const stormCoat = `
  {
    float seconds = skinFx.x;
    float charge = max(skinFx.y, max(skinFx.w, 1.-smoothstep(.03,.24,abs(plane.x-skinFx.z))));
    vec2 p = (plane-vec2(.512,.716))*vec2(3.16,1.);
    float r = length(p);
    float angle = atan(p.y,p.x+.00001);
    float flank = smoothstep(.25,.84,abs(vArtSide));
    float bevel = clamp(.55*edgeDist+.7*cut+.23*rim,0.,1.);
    float side = 1.-smoothstep(.9,.94,plane.y);
    float seam = abs(abs(p.y+.085*p.x+.022*sin(p.x*10.))-.112);
    float curl = length(fract(p*vec2(4.,3.)+.12*sin(24.*p.yx))-.5)*76.;
    float etch = .5+.5*cos(curl+2.*sin(11.*p.x));
    float bronze = flank*(1.-smoothstep(.028,.034,seam))*(1.-smoothstep(.47,.61,abs(p.x)));
    vec3 titanium = mix(vec3(.009,.005,.027),vec3(.067,.064,.135),clamp(stain+.44*bevel,0.,1.));
    vec3 gold = mix(vec3(.09,.024,.007),vec3(.83,.41,.158),etch);
    vec3 shell = mix(titanium,gold,bronze);
    shell += vec3(.2,.17,.28)*bevel;
    diffuseColor.rgb = mix(diffuseColor.rgb,shell*shortAO*(.55+.45*contact),side);
    metalnessFactor = mix(metalnessFactor,.77,side);
    roughnessFactor = mix(roughnessFactor,.24+.17*stain+.08*etch,side);
    float phase = seconds*2.75;
    vec3 arcs = texture2D(skinPlate,plane+vec2(.003*sin(phase),.012*sin(phase*2.1+plane.x*17.))).rgb;
    vec3 weights = smoothstep(vec3(.02),vec3(.94),cos(phase*2.35+vec3(0.,2.094,4.189)));
    float bolt = dot(arcs,.035+.8*weights);
    float twist = angle*4.+r*66.-phase*1.8+sin(angle*3.-phase+r*30.);
    float gas = .5+.5*sin(twist);
    float portal = flank*(1.-smoothstep(.083,.109,r))*(.18+.64*gas*gas+.38*cos(r*190.-phase+gas));
    float ring = flank*(1.-smoothstep(.002,.012,abs(r-.087-.006*sin(twist))));
    float core = flank*(1.-smoothstep(.003,.033,r));
    float rail = (1.-smoothstep(.003,.017,abs(seam-.037)))*flank*(1.-smoothstep(.33,.57,abs(p.x)));
    float field = max(0.,portal)+.86*ring+2.*core+.68*rail;
    float pulse = .86+.14*sin(seconds*14.+plane.x*12.);
    vec3 plasma = vec3(.36,.035,1.)*(field+bolt*1.54)
      + vec3(1.,.67,1.)*(pow(min(1.,bolt),2.)*2.6+field*field*.56);
    totalEmissiveRadiance += side*(plasma*pulse*(.79+charge*.52)
      + vec3(.07,.005,.26)*exp(-r*8.));
  }
`

// Thin, depth-tested ribbons arch off the receiver on both faces.
// Derive the registration from the same UV plane as the material, so
// first person and the turntable can use different scales.
export function stormArcs(root) {
  const body = root.getObjectByName('GalleryProp-0')
  if (!body) return
  let x = 0, lo = Infinity, hi = -Infinity, base, top
  for (const mesh of body.children) {
    const a = mesh.geometry?.attributes
    if (!a?.artLayout) continue
    for (let i=0; i<a.position.count; i++) {
      const u = a.artLayout.getX(i)
      if (u < lo) { lo=u; base=a.position.getZ(i) }
      if (u > hi) { hi=u; top=a.position.getZ(i) }
      if (u>.45 && u<.6) x=Math.max(x,Math.abs(a.position.getX(i)))
    }
  }
  if (!(hi>lo)) return
  const width = (base-top)/(hi-lo)
  const geo = new BufferGeometry()
  const data = new BufferAttribute(new Float32Array(2*4*32*6*3),3)
  geo.setAttribute('position',data)
  const material = new MeshBasicMaterial({ color:0xc596ff, transparent:true, blending:AdditiveBlending,
    depthWrite:false, side:DoubleSide, toneMapped:false })
  material.forceSinglePass = true
  const arc = new Mesh(geo,material)
  arc.frustumCulled = false
  arc.name = 'StormDischarge'
  body.add(arc)
  let last
  return (enabled, time, pose) => {
    arc.visible = enabled && !(pose?.aim>.28 || pose?.sprint>.6)
    if (!arc.visible) return
    const inspect = pose?.inspectWeight || 0
    const frame = Math.floor(time*12)
    material.opacity = .52+.23*Math.cos(time*21)+.23*inspect
    if (last===frame) return
    last=frame
    let seed = frame+117
    const rnd = () => ((seed = (Math.imul(seed, 1664525)+1013904223) >>> 0) / 4294967296)-.5
    let k=0
    for (const sign of [-1,1]) for (const end of [.29,.43,.66,.75]) {
      const direction = end>.51 ? 1 : -1
      const peak = (end===.43 || end===.66 ? -1 : 1)*(.052+.035*inspect+.025*rnd())
      const point = t => {
        const h = Math.sin(t*Math.PI)
        return [sign*(x*(1-t*.6)+width*h*(.024+.012*rnd())),
          width*(-.012+h*(peak+.023*rnd())),
          base+width*(lo-.51-t*(end-.51)+h*.013*rnd()*direction)]
      }
      let a=point(0)
      for (let j=1;j<=32;j++) {
        const b=point(j/32)
        const d=width*.00072
        for (const v of [a,b,a,a,b,b]) {
          const n=k%6
          data.setXYZ(k++,v[0],v[1]+(n===2 || n===3 || n===5 ? d : -d),v[2])
        }
        a=b
      }
    }
    data.needsUpdate=true
  }
}
