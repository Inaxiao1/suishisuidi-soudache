import * as T from 'three'
import { citrus, vegetables } from './orchard.js'
import { randomSequence, V } from './render.js'

const tau=Math.PI*2
// A compact indexed mesh for each plant. Leaves have a folded vein, a
// warmer tip and darker attachment point. Only their free ends catch wind.
export function sprout(){
  const coordinates=[],colors=[],bend=[],faces=[]
  const veins=[], blades = new Map()
  function vertex(p,col,b=0,u=0,v=-1){
    veins.push(u,v)
    coordinates.push(p.x,p.y,p.z)
    colors.push(col.r,col.g,col.b)
    bend.push(b)
    return bend.length-1
  }
  function rod(a,b,ra,rb,m,n=5) {
    const t=b.clone().sub(a).normalize()
    const u=new V().crossVectors(t,Math.abs(t.y)>.96?new V(1,0,0):new V(0,1,0)).normalize()
    const v=new V().crossVectors(t,u)
    const f=bend.length
    for(let i=0;i<n;i++){
      const d=u.clone().multiplyScalar(Math.cos(tau*i/n)).addScaledVector(v,Math.sin(tau*i/n))
      vertex(a.clone().addScaledVector(d,ra),m)
      vertex(b.clone().addScaledVector(d,rb),m)
      const q=f+i*2,j=f+((i+1)%n)*2
      faces.push(q,j,q+1,q+1,j,j+1)
    }
  }
  function leaflet(base,tip,perp,w,col,arc,wind=1) {
    const start=vertex(base,col.clone().multiplyScalar(.54),0,0,0)
    const sections=[]
    for(const t of [.224,.51,.793]){
      const u=base.clone().lerp(tip,t)
      const curve=Math.sin(t*Math.PI)
      u.y+=arc*curve
      const tint=col.clone().multiplyScalar(.704+.532*t)
      const span=w*(.887*curve+.109)
      const mid=u.clone()
      mid.y+=span*.388
      const a=vertex(u.clone().addScaledVector(perp,span),tint,wind*t,-1,t)
      const b=vertex(mid,tint.clone().multiplyScalar(1.146),wind*t,0,t)
      const c=vertex(u.clone().addScaledVector(perp,-span),tint,wind*t,1,t)
      sections.push([a,b,c])
    }
    const end=vertex(tip,col.clone().multiplyScalar(1.244),wind,0,1)
    const [a,b,c]=sections[1]
    blades.set(faces.length,sections)
    faces.push(start,a,b,start,b,c,b,a,end,c,b,end)
  }
  function geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(coordinates,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('wind',new T.Float32BufferAttribute(bend,1))
    g.setAttribute('blade',new T.Float32BufferAttribute(veins,2))
    const detailed=[], distant=[], simple=[]
    let bladeNumber=0
    for(let i=0;i<faces.length;){
      const arc=blades.get(i)
      if(!arc){simple.push(faces[i]);distant.push(faces[i]);detailed.push(faces[i++]);continue}
      const [a,b,c]=arc[0],[d,e,f]=arc[2],start=faces[i],tip=faces[i+8]
      // At distance keep every leaf and its wind animation, only removing
      // the centre fold once it projects to a sliver.
      const [left,,right]=arc[1]
      distant.push(start,left,right,right,left,tip)
      // Keep every stem, trunk and branch, thinning only the individual leaflets.
      if (bladeNumber++ % 3 === 0) simple.push(start,left,right,right,left,tip)
      detailed.push(start,a,b,start,b,c,e,d,tip,f,e,tip)
      for(let k=0;k<2;k++){
        const [l,m,r]=arc[k],[u,v,w]=arc[k+1]
        detailed.push(l,u,v,l,v,m,m,v,w,m,w,r)
      }
      i+=12
    }
    g.setIndex(detailed)
    g.computeVertexNormals()
    if(blades.size){
      // Share all vertex attributes. Only the triangle list changes with distance.
      for (const [name,index] of [['coarse',faces],['distant',distant],['simple',simple]]) {
        const geo=new T.BufferGeometry()
        for(const [key,attr] of Object.entries(g.attributes))geo.setAttribute(key,attr)
        geo.setIndex(index)
        geo.computeBoundingSphere()
        g.userData[name]=geo
      }
    }
    g.computeBoundingSphere()
    return g
  }
  return {vertex,faces,rod,leaflet,geometry}
}
function palmTree(rand) {
  const {vertex,faces,rod,leaflet,geometry}=sprout()
  const lean=.12+rand()*.58
  const at=t=>new V(lean*t*t-.12*Math.sin(t*Math.PI),8*t,.186*Math.sin(t*4))
  const n=10,layers=36
  let id=0
  const shades=[0x715b49,0x927961,0x927456,0x6d513c]
  const spacing=Array.from({length:layers+1},()=>.58+rand()*.76)
  let offset=0
  const total=spacing.slice(0,layers).reduce((a,b)=>a+b,0)
  for(let j=0;j<=layers*3;j++) {
    if(j>0)offset+=spacing[Math.floor((j-1)/3)]/3
    const t=offset/total,crown=t**21
    const p=at(t),w=.174+.084*(1-t)+.085*Math.exp(-17*t)+.161*crown
    for(let k=0;k<n;k++){
      const a=k*tau/n+.17*Math.sin(9*t)
      const r=(w+.019*(j%3===1))*(.96+rand()*.072)
      const q=p.clone().add(new V(Math.sin(a)*r,.018*Math.sin(4*a+j*.18)+.026*Math.cos(a+j*.08)+.011*(rand()-.5),r*Math.cos(a)))
      const m=new T.Color(shades[j%3]).multiplyScalar((.49+.79*rand())*(1-crown*.51))
      vertex(q,m)
      if(j>0){
        const next=id+(k===n-1?1-n:1)
        faces.push(id-n,next-n,id,id,next-n,next)
      }
      id++
    }
  }
  for(let j=0;j<120;j++){
    const a=2.3999*j,t=.012+j*.008,crown=t**21
    const p=at(t),r=.178+.084*(1-t)+.085*Math.exp(-17*t)+.161*crown
    const width=.034+.049*rand(),length=.055+.101*rand()
    const col=new T.Color(shades[j%4]).multiplyScalar(.7+.47*rand())
    const pt=(b,off,extra)=>new V(p.x+Math.sin(a+b)*(r+extra),p.y+off,p.z+Math.cos(a+b)*(r+extra))
    const base=vertex(pt(0,-length,-.01),col)
    vertex(pt(-width/r,0,.017),col)
    vertex(pt(0,.019,.024+rand()*.029),col.clone().multiplyScalar(1.41))
    vertex(pt(width/r,0,.013),col)
    faces.push(base,base+1,base+2,base,base+2,base+3)
  }
  for(let i=0;i<24;i++){
    const a=i*2.4,col=new T.Color(i%2?0x906438:0x6d4c28)
    const t=.845+.14*rand(),base=at(t),end=base.clone().add(new V(Math.sin(a)*.42,.46*rand()-.22,Math.cos(a)*.42))
    rod(base,end,.18,.094,col)
  }
  const greens=[0x677a36,0x49642b,0x485f2e,0x576f2d,0x88924f,0x456836]
  for(let j=0;j<24;j++){
    const alpha=j*2.399+rand()*.34,c=Math.cos(alpha),s=Math.sin(alpha)
    const dir=new V(c,0,s),side=new V(-s,0,c)
    const leafTint=new T.Color(j<20?greens[j%6]:j%2?0x997c41:0x877444).multiplyScalar(.84+rand()*.61)
    const drop=1.82+j*.19+.47*rand()
    const reach=(2.82+rand()*1.15)*(j<5?.54+j*.062:j>18?.89:1)
    const start=at(1.009-.0049*j)
    const tip=t=>start.clone().addScaledVector(dir,t*reach).add(new V(0,4.05*t-drop*t*t,0))
    for(let i=0;i<7;i++){
      const r=.045-.0055*i
      rod(tip(i/7),tip((i+1)/7),r,r-.0051,leafTint,4)
    }
    const leaves=20+Math.floor(rand()*6)
    for(const d of [-1,1])for(let i=0;i<leaves;i++){
      const t=.1+.86*(i+rand()*.42)/leaves
      const root=tip(t)
      const width=(.2+.59*Math.sin(t*Math.PI))*(.74+rand()*.3)
      const end=tip(t+.08+.071*rand()).addScaledVector(side,d*width)
      end.y-=width*(.36+rand()*.73)
      const tangent=tip(t+.05).sub(root).normalize()
      leaflet(root,end,tangent,.051+.022*rand(),leafTint.clone().multiplyScalar(.7+rand()*.47),.16,.23+.58*t)
    }
  }
  return geometry()
}

function vine(rand) {
  const {rod,leaflet,geometry}=sprout()
  const stem=new T.Color(0x454524)
  for(let i=0;i<18;i++) {
    const x=rand()*2-1,k=.23+rand()*.9
    const path=t=>new V(x+.107*Math.sin(t*6+i),.14*Math.sin(t*8+i*.07)-k*t,.27*Math.sin(1.8*t)+.11*Math.sin(t*5+i))
    for(let j=0;j<6;j++)rod(path(j/6),path((j+1)/6),.009,.005,stem,3)
    for(let j=0;j<27;j++){
      const t=j/27,a=j*2.4+i,base=path(t)
      const tip=base.clone().add(new V(.154*Math.cos(a),rand()*.21-.125,.17*(.42+Math.sin(a))))
      const flower=t<.65&&rand()>.9
      const tint=new T.Color(flower?0xe64358:j%3?0x4f722c:0x69833e).multiplyScalar(.53+rand()*.7)
      leaflet(base,tip,new V(-Math.sin(a),-.22,Math.cos(a)),.054+rand()*.04,tint,.056,.22+t*.6)
    }
  }
  return geometry()
}
function oleander(rand,flower) {
  const {rod,leaflet,vertex,faces,geometry}=sprout()
  const shoot=new T.Color(0x594b2f)
  const foliage=[0x314c21,0x41682d,0x497235,0x617d2f,0x5c7835,0x3c6431]
  const petal=flower===1?0xf7636c:flower===2?0xffbcd6:0xfffae0
  for(let j=0;j<22;j++){
    const a=tau*rand(),h=.39+.72*rand(), r=.1+.62*rand()
    const axis=new V(Math.cos(a),0,Math.sin(a))
    const branch=t=>new V(0,t*(h+.17*Math.sin(t*2.4)),0).addScaledVector(axis,r*t)
    for(let k=0;k<3;k++)rod(branch(k/3),branch((k+1)/3),.018-.006*k,.012-.005*k,shoot,3)
    for(let k=0;k<23;k++) {
      const theta=2.403*k+j
      const t=.21+k/28
      const length=.18+rand()*.132
      const base=branch(t),tip=base.clone().add(new V(Math.sin(theta)*length,.22*rand()-.041,Math.cos(theta)*length))
      const side=new V(Math.cos(theta),0,-Math.sin(theta))
      const m=new T.Color(foliage[(k+j)%6]).multiplyScalar(t*.92+.36)
      leaflet(base,tip,side,.034+.031*rand(),m,.065,.43*t)
    }
    if(!flower||rand()>.57)continue
    const stem=branch(1)
    for(let i=0;i<8;i++){
      const a=i*2.3999+j,r=rand()*.142
      const bud=stem.clone().add(new V(r*Math.cos(a),rand()*.125,r*Math.sin(a)))
      const dir=bud.clone().sub(stem).normalize()
      const u=axis.clone().cross(dir).normalize(),v=dir.clone().cross(u)
      const core=vertex(bud,new T.Color(0xffb838),.36)
      const color=new T.Color(petal).multiplyScalar(.71+rand()*.57)
      for(let k=0;k<5;k++) {
        const theta=k*1.257+j
        const edge=t=>bud.clone().addScaledVector(u,.052*Math.cos(t)).addScaledVector(v,.052*Math.sin(t)).addScaledVector(dir,.028)
        const l=vertex(edge(theta-.61),color,.41),b=vertex(edge(theta+.61),color,.42)
        faces.push(core,l,b)
      }
    }
  }
  return geometry()
}

export function planting(root, time) {
  const rand=randomSequence(624251)
  const palm=palmTree(rand)
  const hedge=[0,1,2,3].map(t=>oleander(rand,t))
  const creeper=vine(rand)
  const crops=randomSequence(43109)
  const fruitTree=citrus(sprout,crops)
  const vegetable=vegetables(sprout,crops)
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x1a1c12})
  const still=material.clone()
  material.onBeforeCompile=shader=>{
    shader.uniforms.windTime=time
    shader.vertexShader='uniform float windTime; attribute float wind; attribute vec2 blade; varying vec2 pinna;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 site=(instanceMatrix*vec4(position,1.)).xyz;
      pinna=blade;
      float phase=windTime*1.92+dot(site.xz,vec2(.81,.54));
      float breeze=sin(phase)*.056+.018*sin(phase*2.39+site.y*.17);
      transformed.z+=wind*breeze;
      transformed.y+=wind*breeze*.33;
    `)
    shader.fragmentShader='varying vec2 pinna;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(pinna.y>=0.){
        float w=fwidth(pinna.x);
        float central=1.-smoothstep(.013,.039+w,abs(pinna.x));
        float v=pinna.y*9.-abs(pinna.x)*.617;
        float secondary=1.-smoothstep(.016,.056+fwidth(v),abs(fract(v)-.5));
        float fade=1.-smoothstep(.043,.353,w);
        float edge=smoothstep(.92,1.021,abs(pinna.x));
        diffuseColor.rgb*=1.+(.32*central+.143*secondary)*fade-.119*edge;
        diffuseColor.g*=1.031;
      }
    `).replace('#include <opaque_fragment>',`
      if(pinna.y>=0.){
        float sunlit=pow(clamp(dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(.599,-.72,-.375)),0.,1.),3.);
        outgoingLight+=diffuseColor.rgb*(.061+.447*sunlit)*smoothstep(.04,.76,pinna.y);
      }
      #include <opaque_fragment>
    `)
  }
  const cells=new Map(),cursor=new T.Object3D()
  function add(g,x,y,z,w,h,d,angle) {
    const span=g===palm||g===fruitTree?42:23
    const id=[g.id,Math.floor(x/span),Math.floor(z/span)].join('/')
    if(!cells.has(id))cells.set(id,{g,matrices:[]})
    cursor.position.set(x,y,z)
    cursor.rotation.y=angle??rand()*tau
    cursor.scale.set(w,h,d)
    cursor.updateMatrix()
    cells.get(id).matrices.push(cursor.matrix.clone())
  }
  function bush(x,y,z,w,h,t=0) {
    add(hedge[t],x,y-.026,z,w,h,w)
  }
  function plant(x,y,z,h) {
    const w=.27+.73*h/8
    add(palm,x,y-.074,z,w,h/8,w)
    if(y>.45)for(let i=0;i<6;i++){
      const a=i*tau/6+rand()*.3
      bush(x+.61*Math.cos(a),y+.03,z+.61*Math.sin(a),.61,.32+rand()*.39,i%3===0?1:0)
    }
  }
  function finish(){
    const groups=[]
    for(const {g,matrices} of cells.values()) {
      const tree=new T.InstancedMesh(g,material,matrices.length)
      matrices.forEach((m,i)=>{
        tree.setMatrixAt(i,m)
        const k=.86+.27*rand()
        tree.setColorAt(i,new T.Color(k,k*(.93+.17*rand()),k))
      })
      tree.receiveShadow=true
      const tall=g===palm||g===fruitTree
      tree.castShadow=tall
      if(!tall)tree.layers.set(1)
      tree.computeBoundingSphere()
      const {center,radius}=tree.boundingSphere
      groups.push({tree,g,x:center.x,z:center.z,r:(tall?200:80)+radius,rc:(tall?140:58)+radius,near:(radius+9)**2,mid:(radius+(tall?42:24))**2})
      root.add(tree)
    }
    cells.clear()
    let prevX=NaN,prevZ=NaN,prevQuality
    return (p,compact,minimal)=>{
      const quality=minimal?2:compact?1:0
      if(quality===prevQuality&&Number.isFinite(prevX)&&(p.x-prevX)**2+(p.z-prevZ)**2<9)return
      prevQuality=quality
      prevX=p.x;prevZ=p.z
      for(const {tree,g,x,z,r,rc,near,mid} of groups){
        const d=(x-p.x)**2+(z-p.z)**2
        const limit=compact?rc:r
        tree.visible=d<limit*limit
        if (!tree.visible) continue
        tree.material=minimal?still:material
        if (minimal) tree.geometry=(d>near?g.userData.simple:g.userData.distant)||g
        else tree.geometry=d>mid?(g.userData.distant||g):compact||d>near?(g.userData.coarse||g):g
      }
    }
  }
  return {palm:plant,bush,finish,vine:(x,y,z,w,h,angle=0)=>add(creeper,x,y,z,w*.5,h,1,angle),
    crop(x,y,z,k,isTree=false){add(isTree?fruitTree:vegetable,x,y,z,k,k,k)}
  }
}
