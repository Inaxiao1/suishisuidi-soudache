import * as T from 'three'
import { randomSequence } from './render.js'

// Each slot is a water contact (x, z, birth time, impulse). The same
// samples disturb the reflection normal, the shallow bed and the spray.
const capacity=10
export const rippleHeader=`
  uniform vec4 contacts[${capacity}];
  uniform float recentStep;
`
export const rippleBody=`
  float spindrift=0.;
  if(recentStep>0. && p.y>6. && p.y<26. && p.x> -247. && p.x< -205.){
    vec2 fizz=texture2D(normalSampler,p*.419+vec2(.053,-.168)*time).rg-.5;
    for(int j=0;j<${capacity};j++){
      vec4 foot=contacts[j];
      float dt=time-foot.z;
      if(dt<0.||dt>=1.26) continue;
      vec2 v=p-foot.xy;
      v.y-=dt*.24;
      float dist=length(v)+.0001;
      float phase=dist-.081-dt*(1.66+.24*foot.w)+.069*fizz.x+.052*n.y;
      float fade=(1.-smoothstep(.03,1.26,dt))*foot.w;
      float band=(1.-smoothstep(.032,.461,abs(phase+.134)))*fade;
      wave+=v/dist*band*.248*sin(phase*37.);
      float edgeGlow=1.-smoothstep(.005,.041,abs(phase));
      float bubbles=(1.-smoothstep(.014,.281,abs(phase+.12)))*(1.-smoothstep(.18,.61,dt));
      spindrift+=fade*(edgeGlow*.25+bubbles*.76)*clamp(.31+3.4*fizz.x+1.9*fizz.y+1.7*n.y,.0,1.);
    }
  }
`

export function splashes(root,time){
  const contacts={value:Array.from({length:capacity},()=>new T.Vector4(0,0,-4,0))}
  const recentStep={value:0}
  const g=new T.BufferGeometry(),vertices=[],traits=[]
  const rand=randomSequence(777)
  for(let i=0;i<capacity;i++)for(let j=0;j<39;j++){
    const angle=rand()*6.283,rad=.21+Math.pow(rand(),.7)*1.41
    vertices.push(Math.cos(angle)*rad,.52+Math.sqrt(rand())*1.86,Math.sin(angle)*rad)
    traits.push(i,rand()*.087,rand()*.74+.46)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('trait',new T.Float32BufferAttribute(traits,3))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{contacts,time},
    vertexShader:`
      attribute vec3 trait;
      uniform float time;
      uniform vec4 contacts[${capacity}];
      varying vec2 flash;
      void main(){
        vec4 foot=contacts[int(trait.x)];
        float t=time-foot.z-trait.y;
        float y=.073+position.y*foot.w*t-4.905*t*t;
        vec2 p=foot.xy+position.xz*(.094+t*foot.w);
        vec4 view=viewMatrix*vec4(p.x,y,p.y,1.);
        gl_Position=projectionMatrix*view;
        float d=max(.01,-view.z);
        gl_PointSize=clamp(trait.z*14.*foot.w*projectionMatrix[1][1]/d,1.,29.);
        float size=smoothstep(.051,.121,y)*(1.-smoothstep(11.,37.,d));
        flash=vec2(t<0.?0.:size,trait.z);
      }
    `,
    fragmentShader:`
      varying vec2 flash;
      void main(){
        vec2 p=(gl_PointCoord-.5)*vec2(2.73,2.);
        float d=dot(p,p);
        float light=1.-smoothstep(.045,.52,length(p+vec2(.21,.23)));
        float alpha=(1.-smoothstep(.49,1.,d))*flash.x;
        gl_FragColor=vec4(vec3(.38,.65,.61)+vec3(1.72)*light*flash.y,alpha*(.53+.34*light));
      }
    `
  })
  const spray=new T.Points(g,material)
  spray.frustumCulled=false
  root.add(spray)
  let next=0,last=-5
  function reset(){
    next=0
    last=-5
    recentStep.value=0
    spray.visible=false
    for(const v of contacts.value)v.set(0,0,-5,0)
  }
  function emit(p,t,gain){
    const yaw=p.yaw??(p.facing+Math.PI)
    const side=Math.floor(p.phase/Math.PI)%2?.162:-.162
    const strength=p.yaw==null?.79:.54+.52*gain
    contacts.value[next].set(p.x+Math.cos(yaw)*side,p.z-Math.sin(yaw)*side,t,strength)
    next=(next+1)%capacity
    last=t
  }
  function update(){
    const age=time.value-last
    spray.visible=age>=0&&age<.76
    recentStep.value=age>=0&&age<1.26?1:0
  }
  return {emit,reset,update,contacts,recentStep}
}
