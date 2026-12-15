import * as T from 'three'
import { group,randomSequence } from './render.js'
import { vapour } from './pond.js'

// The coals sit in the ring of stones in the campsite frame. All three
// effects share its transform, with only the nearest fire borrowing a light.
function fireGeometry(rng){
  const points=[],faces=[],data=[]
  for(let i=0;i<19;i++){
    const a=i*2.39996,dist=.355*Math.sqrt(i/19)
    const w=.075+.037*rng(),h=(.53+(.648*rng()))*(1.107-1.89*dist)
    const u=dist*Math.cos(a),v=dist*Math.sin(a),offset=rng()*6.28
    for(let j=0;j<=13;j++){
      const t=j/13
      const width=w*(1.-t)*(.83+Math.sin(t*3.14)*.779)
      for(let k=0;k<=10;k++){
        const s=k*6.283185/10
        const n=points.length/3
        points.push(u+width*Math.sin(s),t*h,v+width*Math.cos(s))
        data.push(t,offset,k/10)
        if(j&&k)faces.push(n-12,n-11,n,n-12,n,n-1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('phase',new T.Float32BufferAttribute(data,3))
  geo.setIndex(faces)
  return geo
}

export function campfires(root,flow,noise){
  const fires=[]
  const rng=randomSequence(8292),g=fireGeometry(rng)
  const m=new T.ShaderMaterial({
    uniforms:{flow,noise:{value:noise}},
    depthWrite:false,transparent:true,
    vertexShader:`
      uniform float flow;
      attribute vec3 phase;
      varying vec3 st;
      varying vec2 curl;
      void main(){
        vec3 v=position;
        float t=phase.x,w=flow*6.+phase.y;
        v.x+=t*t*(.159+.121*sin(w-t*6.))+.084*t*cos(1.76*w-t*11.);
        v.z+=t*(.064*sin(w*.69-t*4.)+.034*cos(w*1.761-8.*t));
        v.y*=.741+.248*cos(w*1.7)+.141*cos(w*2.62+t*3.);
        st=phase;
        curl=v.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }
    `,
    fragmentShader:`
      varying vec3 st;
      varying vec2 curl;
      uniform float flow;
      uniform sampler2D noise;
      void main(){
        float r=texture2D(noise,vec2(cos(st.z*6.283)*.025+st.y,st.x*.258-.77*flow)).r;
        float swirl=texture2D(noise,curl*.889+vec2(-.19*flow,st.x*.517-.85*flow)).r;
        float t=st.x+.84*(r-.45)+.432*(swirl-.5);
        float glow=1.-smoothstep(.11,.92,t);
        vec3 c=mix(vec3(4.3,.294,.017),vec3(5.49,1.96,.261),glow*glow);
        gl_FragColor=vec4(c,glow*.47*(.31+r)*smoothstep(.289,.626,swirl));
      }
    `
  })
  const dots=new T.BufferGeometry()
  dots.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:36*3},()=>rng()),3))
  const sparks=new T.ShaderMaterial({
    uniforms:{flow},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float flow;
      varying float power;
      void main(){
        float a=position.x*6.28318;
        float t=fract(flow*(.51+.53*position.y)+position.z);
        vec3 p=vec3(.23*sin(a)+.67*t*t,.227+t*(.763+1.57*position.y),.24*cos(a));
        p.xz+=.119*t*vec2(sin(a+4.*t),cos(9.*t+a));
        vec4 view=modelViewMatrix*vec4(p,1.);
        power=min(1.,2.2-2.2*t);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((7.+position.x*8.)/max(.1,-view.z),1.,7.);
      }
    `,
    fragmentShader:`
      varying float power;
      void main(){
        gl_FragColor=vec4(4.,1.42,.218,power*(1.-smoothstep(.078,.49,length(gl_PointCoord-.5))));
      }
    `
  })
  function hearth(x,z){
    const local=group(root,x,.506,z)
    const flame=new T.Mesh(g,m),embers=new T.Points(dots,sparks)
    flame.layers.set(1)
    embers.layers.set(1)
    local.add(flame,embers)
    const sources=[]
    for(let j=0;j<19;j++)
      sources.push([rng()*.232,.35,rng()*.246-.13,rng(),.71+rng()*.89,2.42+rng()*2.14,.26+rng()*.28,.121+rng()*.073])
    vapour(local,flow,noise,sources,0x83827b)
    fires.push(local)
  }
  const flicker=new T.Vector3()
  function update(p,light){
    for(const o of fires){
      const {x,z}=o.position,d=(x-p.x)**2+(z-p.z)**2
      o.visible=d<71*71
      if(d>12*12||p.y<-.5)continue
      const t=flow.value
      const fade=1-T.MathUtils.smoothstep(d,36,144)
      light.position.lerp(flicker.set(x,1.261,z),fade)
      light.intensity+=fade*(5.13+1.061*Math.sin(t*12.081)+1.801*Math.cos(t*17.62))
    }
  }
  return {hearth,update}
}
