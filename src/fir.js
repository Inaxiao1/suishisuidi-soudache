import { compactGraphics } from './device.js'
import * as T from 'three'
import { V, randomSequence, texture } from './render.js'

// Two branch habits, grown on an approximately ten-metre trunk. The
// photographed needles occupy individual forked twigs, not a tree billboard.
const tau=Math.PI*2
const twigUV=[[309,405,656,804],[654,28,970,389],[174,30,444,324]]
function makeTree(variant,lod,minimal=false){
  const wood={vertices:[],uv:[],shade:[],index:[]}
  const leaves={vertices:[],uv:[],shade:[],index:[]}
  function ring(t,point,u,v,r,n,col) {
    const a=wood.vertices.length/3
    for(let k=0;k<=n;k++){
      const theta=tau*k/n
      const radius=r*(1+.065*Math.cos(theta*4+point.y)+.041*Math.sin(theta*7+t*.44))
      wood.vertices.push(...point.clone().addScaledVector(u,radius*Math.cos(theta)).addScaledVector(v,radius*Math.sin(theta)).toArray())
      wood.uv.push(k/n,t)
      wood.shade.push(col,col,col)
      if(k&&t!==0){
        const j=a+k
        wood.index.push(j-n-2,j-1,j,j-n-2,j,j-n-1)
      }
    }
  }
  function branch(a,b,bottom,top){
    const t=b.clone().sub(a).normalize()
    const u=new V().crossVectors(t,new V(0,1,0)).normalize()
    const v=new V().crossVectors(u,t)
    ring(0,a,u,v,bottom,lod?3:5,.48)
    ring(.63,b,u,v,top,lod?3:5,.78)
  }
  function sprig(a,b,side,w,light,tex=0){
    const [l,t,r,d]=twigUV[tex]
    const i=leaves.vertices.length/3
    for(const v of [0,1]){
      const base=v?b:a
      for(const s of [-1,1]){
        const p=base.clone().addScaledVector(side,s*w*.5)
        leaves.vertices.push(p.x,p.y,p.z)
        leaves.uv.push((s<0?l:r)/1024,1-(v?t:d)/1024)
        const k=(v?1.19:.66)*light
        leaves.shade.push(k*.82,k*1.09,k)
      }
    }
    leaves.index.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  const rand=randomSequence(9022+variant*79)
  const lean=(variant?.48:.17)*(rand()>.5?-1:1)
  const spine=t=>new V(.092*Math.sin(t*7)+t*t*lean,10*t,-.13*Math.sin(t*5)+.09*t)
  const n=minimal?5:lod?7:13,m=minimal?6:lod?10:24
  const u=new V(1,0,0),v=new V(0,0,1)
  for(let i=0;i<=m;i++){
    const t=-.077+i/m*1.083
    const w=.011+.211*Math.max(0,1-t)**.74+.105*Math.exp(-17*Math.max(0,t))
    ring(i/m*3.5,spine(t),u,v,w,n,.72+.29*Math.sin(t*4))
  }
  const tiers=variant?10:14,first=variant?.32:.244
  for(let i=0;i<tiers;i++){
    const f=i/(tiers-1)
    const count=variant?8:7
    for(let j=0;j<count;j++){
      // Keep the growth skeleton deterministic at both detail distances.
      const r=randomSequence(3691+79*i+191*j+551*variant)
      const t=first+(1-first)*(.952*f+.028*r())
      const a=tau*(j+r()*.7)/count+i*1.732
      const side=new V(-Math.sin(a),0,Math.cos(a))
      const dir=new V(Math.cos(a),0,Math.sin(a))
      const length=(variant?3.72:2.87)*(.63+r()*.57)*(.16+.84*(1-f)**.57)
      const slope=.49*r()+.82*f-(variant?.22:.41)
      const origin=spine(t)
      const end=origin.clone().addScaledVector(dir,length)
      end.y+=length*slope
      const joint=origin.clone().lerp(end,.56)
      joint.y-=length*(.05+r()*.13)
      const radius=.016+.037*(1-f)
      if(!lod){
        branch(origin,joint,radius,radius*.55)
        branch(joint,end,radius*.57,.012)
      }else if (!minimal || i%2===0) branch(origin,end,radius,.021)
      const l=length*.49+.21
      const tip=end.clone().addScaledVector(dir,l*.53)
      tip.y+=l*(.25+.27*f)
      // Retain all crown tiers and their outer tips. Two broader twig cards
      // replace six small ones per branch at the lowest detail level.
      sprig(joint,tip,side,l*(minimal?1.42:1.066),.93+.48*r())
      const forks=minimal?1:lod?3:6
      for(let k=1;k<=forks;k++){
        const q=k/(forks+1)
        const p=q<.5?origin.clone().lerp(joint,q*2):joint.clone().lerp(end,q*2-1)
        for (const s of [-1,1]){
          const w=l*(.31+r()*.42)*(lod?1.51:1)
          const b=p.clone().addScaledVector(side,s*w).addScaledVector(dir,.39*l)
          b.y+=l*(.11+r()*.53+slope*.22)
          const span=dir.clone().addScaledVector(side,-.31*s).normalize()
          span.y=(r()-.46)*1.45
          const shade=(.78+r()*.68)*(.67+.53*f+.13*q)
          sprig(p,b,span,w*(minimal?2.1:lod?1.52:1.23),shade,(k+j)%3)
          if(!lod&&k%2===1){
            const t=p.clone().lerp(b,.47)
            const extra=t.clone().addScaledVector(dir,l*.43)
            extra.y+=w*(.47+r()*.54)
            sprig(t,extra,side,w*.83,shade,1)
          }
        }
      }
    }
  }
  for(let j=0;j<13;j++){
    const f=j/13,a=j*2.4
    const p=spine(.076+f*first)
    const d=p.clone().add(new V(.36*Math.cos(a),.1+Math.sin(a)*.18,.36*Math.sin(a)))
    branch(p,d,.061,.012)
  }
  return [wood,leaves].map(part=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(part.vertices,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(part.uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(part.shade,3))
    g.setIndex(part.index)
    g.computeVertexNormals()
    if(part===leaves){
      const normal=g.attributes.normal
      for(let i=0;i<normal.count;i+=4){
        for(let j=i;j<i+4;j++)normal.setXYZ(j,normal.getX(j)*.42,.87,normal.getZ(j)*.42)
      }
    }
    return g
  })
}
export function firForest(root,flow) {
  const bark=new T.MeshLambertMaterial({map:texture('fir_tree_01_bark_diff'),vertexColors:true,side:T.DoubleSide})
  const leaves=new T.MeshLambertMaterial({
    map:texture('fir_tree_01_twig_diff'),alphaMap:texture('fir_tree_01_twig_alpha'),
    alphaTest:.207,side:T.DoubleSide,vertexColors:true,color:0xebddc9,emissive:0x202018
  })
  leaves.onBeforeCompile=shader=>{
    shader.uniforms.breeze=flow
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
      float flex=length(position.xz)*.032;
      transformed.z+=flex*sin(breeze*1.61+p.x*.33+p.z*.23);
      transformed.y+=flex*.6*cos(breeze*1.44+p.z*.52+position.y);
    `)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <alphatest_fragment>',`
        diffuseColor.a+=.072*smoothstep(19.,94.,length(vViewPosition));
        #include <alphatest_fragment>
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal*=faceDirection;
      `)
  }
  const shapes=[0,1].map(v=>[makeTree(v,false),makeTree(v,true),makeTree(v,true,true)])
  const rand=randomSequence(17161),obj=new T.Object3D(),clusters=new Map()
  function tree(x,y,z,h){
    const variant=rand()>.59?1:0
    const k=variant+'/'+Math.floor(x/78)+'/'+Math.floor(z/78)
    if(!clusters.has(k))clusters.set(k,{variant,items:[]})
    obj.position.set(x,y-.12,z)
    obj.rotation.y=rand()*tau
    const width=(.4+.56*h/10)*(.78+.48*rand())
    obj.scale.set(width,h/10,width)
    obj.updateMatrix()
    clusters.get(k).items.push(obj.matrix.clone())
  }
  function finish(){
    const list=[]
    for(const {variant,items} of clusters.values()){
      const shape=shapes[variant]
      const meshes=shape[0].map((geo,i)=>{
        const tree=new T.InstancedMesh(geo,i===0?bark:leaves,items.length)
        items.forEach((m,j)=>{
          tree.setMatrixAt(j,m)
          const l=.71+.58*rand()
          tree.setColorAt(j,new T.Color(l*(.89+rand()*.36),l,l))
        })
        tree.receiveShadow=true
        tree.castShadow=!(compactGraphics&&i===1)
        tree.computeBoundingSphere()
        root.add(tree)
        return tree
      })
      const {center,radius}=meshes[1].boundingSphere
      list.push({meshes,shape,center,radius})
    }
    clusters.clear()
    let prevX=NaN,prevZ=NaN,prevLod
    return (p,compact,minimal)=>{
      const lodPad=minimal?0:compact?12:42
      if(lodPad===prevLod&&Number.isFinite(prevX)&&(p.x-prevX)**2+(p.z-prevZ)**2<9)return
      prevLod=lodPad
      prevX=p.x;prevZ=p.z
      const farPad=compact?220:300
      for(const {meshes,shape,center,radius} of list) {
        const d=(center.x-p.x)**2+(center.z-p.z)**2
        const vis=d<(farPad+radius)**2
        const level=minimal?2:d<(radius+lodPad)**2?0:1
        for(let i=0;i<2;i++){
          const tree=meshes[i]
          tree.visible=vis
          if(vis)tree.geometry=shape[level][i]
        }
      }
    }
  }
  return {tree,finish}
}
