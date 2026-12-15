import * as T from 'three'
import { group, mesh, randomSequence, V } from './render.js'
import { sprout } from './planting.js'

const tau = 2 * Math.PI

// Leave a wedge open between the lobes. Each spoke has its own camber
// and an extra ridge along the vein to pick up grazing highlights.
function pad(g, x, z, r, angle, y, rng) {
  const main = new T.Color(rng() < .53 ? 0x537533 : 0x75953b)
  const slit = .16 + rng() * .2
  const core = g.vertex(new V(x,y+.011,z), main.clone().multiplyScalar(.42))
  const phase = rng()*tau
  for (let i=0;i<=48;i++) {
    const a = angle + slit + (tau - 2*slit)*i/48
    const lobe = Math.pow(Math.max(0,Math.cos(a-angle)),6)
    const size = r*(.947 + .04*Math.cos(3*a+phase) - lobe*.09)
    const vein = i%4===0
    for (let j=0;j<4;j++) {
      const u = [.105,.64,.965,1][j]
      const curl = lobe*.092 + .024*Math.cos(6*a+phase) + .025*Math.sin(a*11-phase)
      const p = new V(x+u*size*Math.cos(a), y+size*(.014+u*u*curl+(j===3?.051:0)+(vein?.008:0)), z+size*u*Math.sin(a))
      const shade=main.clone().multiplyScalar((.7+.38*u)*(vein?1.21:1)*(j===3?1.22:1))
      const n=g.vertex(p,shade)
      if (i===0) continue
      if (j===0) g.faces.push(core,n,n-4)
      else g.faces.push(n-5,n-1,n,n-5,n,n-4)
    }
  }
}

function bloom(g,x,z,r,rng) {
  const base = new V(x,.044,z)
  const stalkColor=new T.Color(0x617333)
  g.rod(new V(x-.017,-.041,z+.015),base,r*.13,r*.086,stalkColor)
  const lipstick=new T.Color(rng()<.38?0xf4a0b9:0xd34f7c)
  const tip=new T.Color(0xfff1e4)
  for(let i=0;i<20;i++){
    const a=2.39996*i, spread=r*(1-i*.027), h=r*(.29+.034*i)
    const c=Math.cos(a),s=Math.sin(a)
    for(let j=0;j<=5;j++){
      const u=j/5
      const w=r*(.015+.197*Math.sin(Math.PI*u))
      const dt=spread*(1-Math.cos(1.56*u))*.56+spread*.44*u
      const y=h*u+.08*r*Math.sin(Math.PI*u*2)
      for(let k=-1;k<=1;k++){
        const p=new V(x+c*dt-s*k*w,base.y+y+Math.abs(k)*w*.49,z+s*dt+c*k*w)
        const m=lipstick.clone().lerp(tip,Math.min(1,.11+i*.02+.55*u+.11*Math.abs(k)))
        const n=g.vertex(p,m)
        if(j && k>-1)g.faces.push(n-4,n-3,n-1,n-3,n,n-1)
      }
    }
  }
  for(let j=0;j<18;j++){
    const a=j*2.4, t=r*(.048+.138*rng())
    const p=new V(x+Math.cos(a)*t,.043+r*(.62+rng()*.27),z+Math.sin(a)*t)
    g.rod(base,p,r*.047,r*.023,new T.Color(0xffab31),4)
  }
}

function lilies(root,flow,rng){
  const g=sprout(),taken=[]
  for(let j=0;j<13;j++){
    const arc=.137+j*2.3999
    const d=2.948+.339*Math.sin(3.2*j)
    for(let i=0;i<12;i++){
      const a=arc+rng()*.462
      const dist=d+(rng()-.46)*1.332
      const x=dist*Math.cos(a),z=dist*Math.sin(a)
      const r=.125+rng()*.211
      if (dist+r>3.944||taken.some(v=>Math.hypot(v.x-x,v.z-z)<(r+v.r)*.889)) continue
      taken.push({x,z,r})
      pad(g,x,z,r,rng()*tau,.009+.014*rng(),rng)
      if(i===0||rng()<.106)bloom(g,x+.456*r,z-.73*r,r*.671,rng)
    }
  }
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.533,metalness:.046})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.flow=flow
    shader.vertexShader='uniform float flow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.y+=.006*sin(flow*1.71+position.x*1.63+position.z*1.11);
      transformed.x+=.034*position.y*sin(flow*2.7+position.x*2.);
    `)
  }
  mesh(root,g.geometry(),mat)
}

// Camera-facing water vapour rises from the pool, breaks into wisps and
// fades above the coping. Particle phases wrap at zero opacity.
export function vapour(parent,flow,noise,centers,color=0xe2ede6){
  const g=new T.InstancedBufferGeometry()
  const square=new T.PlaneGeometry(1,1)
  g.setIndex(square.index)
  for(const att of ['position','uv'])g.setAttribute(att,square.attributes[att])
  g.setAttribute('source',new T.InstancedBufferAttribute(new Float32Array(centers.flatMap(v=>v.slice(0,4))),4))
  g.setAttribute('shape',new T.InstancedBufferAttribute(new Float32Array(centers.flatMap(v=>v.slice(4))),4))
  g.instanceCount=centers.length
  const m = new T.ShaderMaterial({
    uniforms:{flow,noise:{value:noise},tint:{value:new T.Color(color)}},
    transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
    attribute vec4 source, shape;
    uniform float flow;
    varying vec2 st;
    varying vec3 phase;
    void main(){
      float t=fract(flow*shape.z+source.w);
      vec3 p=source.xyz+vec3(t*shape.x*.38,shape.y*t,.183*sin(t*2.+source.w*31.));
      vec4 eye=modelViewMatrix*vec4(p,1.);
      eye.xy += position.xy*vec2(shape.x,.63*shape.y)*(.8+.74*t);
      st=uv;
      phase=vec3(t,source.w,sin(t*3.14159)*shape.w);
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`
    varying vec2 st;
    varying vec3 phase;
    uniform sampler2D noise;
    uniform vec3 tint;
    uniform float flow;
    void main(){
      vec2 drift=st*vec2(.153,.203)+phase.y+vec2(-.039,-.029)*flow;
      float curl=texture2D(noise,drift).r;
      float d=length(st-.5+vec2(.115,.219)*(curl-.5));
      float fade=1.-smoothstep(.103,.49,d);
      float alpha=phase.z*fade*smoothstep(.229,.72,curl);
      gl_FragColor=vec4(tint,alpha);
      #include <colorspace_fragment>
    }`
  })
  const fog=new T.Mesh(g,m)
  fog.frustumCulled=false
  fog.renderOrder=4
  fog.layers.set(1)
  parent.add(fog)
}

export function thermalBath(root,flow,noise,x,z,y){
  const near=group(root,x,y,z),rng=randomSequence(937)
  lilies(near,flow,rng)
  const sources=[]
  for(let i=0;i<69;i++){
    const d=1.68+rng()*1.938,a=i*2.39996
    sources.push([d*Math.cos(a),-.107,d*Math.sin(a),rng(),1.08+rng()*1.853,.782+.842*rng(),.172+rng()*.192,.119+rng()*.091])
  }
  vapour(near,flow,noise,sources)
  return p=>{near.visible=(p.x-x)**2+(p.z-z)**2<58**2}
}
