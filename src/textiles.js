import * as T from 'three'
import { randomSequence, V } from './render.js'

// Fabric fronts, tensioned cables and hanging market flags share one
// vertex-color buffer per district. Their attachments remain fixed.
export function textiles(root,clock){
  const random=randomSequence(1675)
  const colors={cream:0xf0dfb7,rust:0xb94326,teal:0x13635f,gold:0xf4a229,mint:0x578264,blue:0x306092,red:0xe24032,black:0x362f29,earth:0x99755a,stone:0x837866}
  const sheets=new Map()
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.localWind=clock
    shader.vertexShader='attribute float tip; uniform float localWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float phase=localWind*2.14+position.z*.83+position.x*1.66;
    float wave=sin(phase)*.076+.057*sin(phase*2.14+position.y*6.);
    transformed+=tip*vec3(.032*cos(phase),wave*.68,.12+wave*1.84);
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    diffuseColor.rgb*=.966+.047*fract(sin(dot(vViewPosition,vec3(14.,17.,42.)))*2763.);
    `)
  }
  function sheet(x,z){
    const id=Math.floor(x/81)+Math.floor(z/81)*64
    if(!sheets.has(id)){
      const position=[],color=[],bend=[],faces=[]
      function point(p,tint,k=0){
        position.push(p.x,p.y,p.z)
        color.push(tint.r,tint.g,tint.b)
        bend.push(k)
        return bend.length-1
      }
      function quad(a,b,c,d){faces.push(a,b,c,a,c,d)}
      function cord(a,b,r=.027,tint=new T.Color(0x292927)){
        const axis=b.clone().sub(a).normalize()
        const side=axis.clone().cross(Math.abs(axis.y)>.94?new V(1,0,0):new V(0,1,0)).normalize()
        const up=side.clone().cross(axis)
        const start=bend.length
        for(let j=0;j<5;j++){
          const angle=j*1.256637
          const offset=side.clone().multiplyScalar(Math.cos(angle)*r).addScaledVector(up,Math.sin(angle)*r)
          point(a.clone().add(offset),tint);point(b.clone().add(offset),tint)
          const i=start+2*j,l=start+2*((j+1)%5)
          quad(i,l,l+1,i+1)
        }
      }
      sheets.set(id,{position,color,bend,faces,point,quad,cord})
    }
    return sheets.get(id)
  }
  // The outer valance can flex while the secured canvas runs between rails.
  function awning(x,y,z,w,depth,angle=0,hue='rust',fall=.65,stripe='cream',flap=.31){
    const {point,quad,cord}=sheet(x,z)
    const c=Math.cos(angle),s=Math.sin(angle)
    const at=(u,v,h)=>new V(x+u*c+v*s,y+h,z-u*s+v*c)
    const half=w*.5,panels=Math.max(4,2*Math.round(w/.907))
    for(let i=0;i<panels;i++){
      const tint=new T.Color(colors[i%2?hue:stripe]).multiplyScalar(.8+.27*random())
      for(let j=0;j<=4;j++){
        const t=j/4,u=(i+t)*w/panels-half
        for(let k=0;k<=6;k++){
          const v=Math.min(k,5)/5
          const h=-v*fall-Math.sin(v*Math.PI)*(.082+Math.sin(t*Math.PI)*.06)
          const drop=k===6?flap*(.66+.34*Math.sin(t*Math.PI)):0
          const q=point(at(u,v*depth,h-drop),tint,k===6?.44:0)
          if(j&&k)quad(q-8,q-7,q,q-1)
        }
      }
    }
    for(const k of [-1,1])cord(at(half*k,0,-fall-1),at(half*k,depth,-fall),.039)
    cord(at(-half,depth,-fall),at(half,depth,-fall),.042)
  }
  function wire(a,b,dip=.73,width=.028,pennants=false){
    const left=new V(...a),right=new V(...b)
    const {point,quad,cord}=sheet(a[0],a[2])
    const p=t=>left.clone().lerp(right,t).add(new V(0,-4*dip*t*(1-t),0))
    const n=Math.ceil(left.distanceTo(right)/(pennants?1.02:2.9))
    for(let i=0;i<n;i++){
      const u=p(i/n),v=p((i+1)/n)
      cord(u,v,width)
      if(!pennants||i===0||i===n-1)continue
      const shade=new T.Color([0xffb244,0xbc3a27,0xece4d1,0x42767b][(i*7+Math.round(a[0])**2)%4]).multiplyScalar(.71+random()*.56)
      const h=.471+random()*.34
      for(let j=0;j<6;j++){
        const t=j*.2
        for(const k of [-1,1]){
          const r=u.clone().lerp(v,.5+k*.416*(1-t*.91))
          r.y-=h*t
          const q=point(r,shade,t)
          if(j&&k===1)quad(q-3,q-1,q,q-2)
        }
      }
    }
  }
  function sock(x,y,z,len=2.62) {
    const {point,quad,cord}=sheet(x,z)
    const center=new V(x,y,z)
    const at=(t,k)=>{
      const a=k*2*Math.PI/16,r=len*(.146-.084*t)
      return new V(x+.51+t*len,y+r*Math.cos(a)-(.11+.13*t)*t*len,z+r*Math.sin(a)+.217*t)
    }
    for(let k=0;k<16;k+=4)cord(center,at(0,k),.024)
    for(let j=0;j<7;j++){
      const tint=new T.Color(j%2?0xf5dfb0:0xdb4818)
      for(let k=0;k<=16;k++){
        const t=j/7
        const q=point(at(t,k),tint,t*3.05)
        point(at(t+1/7,k),tint,(t+1/7)*3.05)
        if(k)quad(q-2,q-1,q+1,q)
      }
    }
  }
  function finish(){
    const cells=[]
    for(const {position,color,bend,faces} of sheets.values()){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(position,3))
      g.setAttribute('color',new T.Float32BufferAttribute(color,3))
      g.setAttribute('tip',new T.Float32BufferAttribute(bend,1))
      g.setIndex(faces)
      g.computeVertexNormals()
      g.computeBoundingSphere()
      const mesh=new T.Mesh(g,material)
      mesh.castShadow=mesh.receiveShadow=true
      const {center:c,radius:r}=g.boundingSphere
      cells.push({mesh,c,reach:(134+r)**2})
      root.add(mesh)
    }
    sheets.clear()
    let prevX=NaN,prevZ=NaN
    return p=>{
      if(Number.isFinite(prevX)&&(p.x-prevX)**2+(p.z-prevZ)**2<9)return
      prevX=p.x;prevZ=p.z
      for(const {mesh,c,reach} of cells)mesh.visible=(c.x-p.x)**2+(c.z-p.z)**2<reach
    }
  }
  return {awning,wire,finish,sock}
}
