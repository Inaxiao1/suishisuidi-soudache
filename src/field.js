import * as T from 'three'
import { channels, channelAt, onBranchDeck, inside, elevation, sites, services, roadDistance } from './valley.js'
import { inPort } from './coast.js'
import { inDrive } from './approaches.js'
import { isApproach } from './passes.js'
import { randomSequence } from './render.js'

// A patch is one shared indexed tuft. Its height, tilt, exposure and seed
// are packed into two attributes per placement, without a per-grass Object3D.
function tuft(rand) {
  let compactCount, middleCount, minimalCount
  const verts=[],hue=[],normals=[],indices=[]
  function pt(x,y,z,color){
    verts.push(x,y,z)
    hue.push(...color)
    normals.push(.21*Math.sin(x*7),.95,.24*Math.cos(z*6))
    return verts.length/3-1
  }
  for(let j=0;j<31;j++) {
    if(j===4)minimalCount=indices.length
    if(j===10)compactCount=indices.length
    if(j===20)middleCount=indices.length
    const a=rand()*Math.PI*2,u=Math.cos(a),v=Math.sin(a)
    const r=.57*Math.sqrt(rand())
    const x=u*r,z=v*r
    const h=.41+rand()*.62
    const w=.012+rand()*.018,s=.085+rand()*.19
    const k=.74+.52*rand()
    const t=[.057*k,.073*k,.031*k],m=[.241*k,.273*k,.117*k],b=[.56*k,.55*k,.26*k]
    const i=pt(x+w*v,0,z-w*u,t)
    pt(x-w*v,0,z+w*u,t)
    pt(x+s*u*.27+w*v*.62,h*.64,z+s*v*.27-w*u*.62,m)
    pt(x+s*u*.27-w*v*.62,h*.64,z+s*v*.27+w*u*.62,m)
    pt(x+s*u,h,z+s*v,b)
    indices.push(i,i+1,i+2,i+2,i+1,i+3,i+2,i+3,i+4)
    if(j%10===0){
      const q=pt(x+s*u,h-.084,z+s*v,b)
      pt(x+s*u-.041*v,h+.083,z+s*v+.041*u,[.66,.48,.22])
      pt(x+s*u+.04*v,h+.091,z+s*v-.04*u,b)
      pt(x+s*u+.063*u,h+.246,z+s*v+.063*v,[.81,.69,.37])
      indices.push(q,q+1,q+2,q+1,q+2,q+3)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('color',new T.Float32BufferAttribute(hue,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setIndex(indices)
  g.userData.compactCount=compactCount
  g.userData.minimalCount=minimalCount
  g.userData.middleCount=middleCount
  return g
}
export function groundcover(root,time,greens=[]){
  const rand=randomSequence(86513)
  const blade=tuft(rand),plots=new Map(),size=37
  function plant(x,z,h,tone) {
    if(Math.abs(x+254.275)<1.486&&z>-56.31&&z<-25.96) return
    const i=Math.floor(x/size),j=Math.floor(z/size),id=i+128*j
    if(!plots.has(id))plots.set(id,{i,j,place:[],slope:[]})
    const q=plots.get(id),y=elevation(x,z)
    const dx=(elevation(x+.55,z)-elevation(x-.55,z))/1.1
    const dz=(elevation(x,z+.55)-elevation(x,z-.55))/1.1
    if(dx*dx+dz*dz>.57)return
    const angle = rand() * 6.28
    if (onBranchDeck(x, z, 0.95)) return
    q.place.push(x,y-.096,z,h)
    q.slope.push(dx,dz,angle,tone)
  }
  function clump(x,z) {
    if(!inside(x,z)||(Math.abs(x)<190&&Math.abs(z)<166))return
    const width=roadDistance(x,z)
    if(width<5.2)return
    const yard=sites.some(([a,b])=>Math.abs(x-a)<62&&Math.abs(z-b)<57)
    if(yard||inPort(x,z)||isApproach(x,z)||services.some(([a,b])=>Math.abs(x-a)<12&&Math.abs(z-b)<9))return
    if(inDrive(x,z,3.388))return
    for(const channel of channels){
      const edge=channelAt(channel.rows,z)
      if(edge&&x>edge[0]-.31&&x<edge[1]+.31)return
    }
    const patch=.41+.24*Math.sin(x*.206+z*.084)+.28*Math.sin(z*.22+x*.105)+.17*Math.cos(z*.068-x*.36)
    if(width>10 && patch<rand()*.71)return
    const thin=width<6.4
    const tone=.31+.21*Math.sin(x*.045)+.24*Math.cos(x*.074+z*.048)+.19*rand()
    const count=thin?2:width<11?6:4
    const length=(thin?.26:.4)*(.71+rand()*.64)
    for(let i=0;i<count;i++){
      const a=x+rand()*1.82-.91,b=z+rand()*1.82-.91
      if(width<7&&roadDistance(a,b)<5)continue
      plant(a,b,length*(.63+rand()*.7),tone)
    }
  }
  for(let i=0;i<309000;i++)clump(rand()*1100-550,rand()*1100-550)
  for(const row of greens)plant(...row)
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x171a11})
  m.onBeforeCompile=shader=>{
    shader.uniforms.flow=time
    shader.vertexShader='attribute vec4 patchOrigin,lean; uniform float flow;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        #include <color_vertex>
        vColor*=mix(vec3(.55,.83,.57),vec3(1.17,1.00,.89),clamp(lean.w,0.,1.));
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float d=length(cameraPosition.xz-patchOrigin.xz);
        float f=1.-smoothstep(35.,62.,d);
        float s=sin(lean.z),c=cos(lean.z);
        vec2 q=mat2(c,-s,s,c)*position.xz*(.74+.71*patchOrigin.w);
        float wave=sin(flow*1.86+dot(patchOrigin.xz,vec2(.52,.23))+position.x);
        transformed.xz=patchOrigin.xz+q+vec2(.082,.031)*position.y*position.y*wave;
        transformed.y=patchOrigin.y+dot(q,lean.xy)+position.y*patchOrigin.w*f;
      `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal*=faceDirection;
    `)
  }
  const cells=[]
  for(const {i,j,place,slope} of plots.values()){
    if(!place.length)continue
    const g=new T.InstancedBufferGeometry()
    for(const [name,attribute] of Object.entries(blade.attributes))g.setAttribute(name,attribute)
    g.setIndex(blade.index)
    g.instanceCount=place.length/4
    g.setAttribute('patchOrigin',new T.InstancedBufferAttribute(new Float32Array(place),4))
    g.setAttribute('lean',new T.InstancedBufferAttribute(new Float32Array(slope),4))
    const x=(i+.5)*size,z=(j+.5)*size
    g.boundingSphere=new T.Sphere(new T.Vector3(x,elevation(x,z),z),size*1.06)
    const mesh=new T.Mesh(g,m)
    mesh.layers.set(1)
    mesh.receiveShadow=true
    mesh.visible=false
    root.add(mesh)
    cells.push({x,z,mesh})
  }
  plots.clear()
  let lastX=Infinity,lastZ=Infinity,previousQuality
  return (p,compact,minimal)=>{
    const quality = minimal ? 2 : compact ? 1 : 0
    if(quality===previousQuality && Math.abs(lastX-p.x)+Math.abs(lastZ-p.z)<3)return
    previousQuality=quality
    lastX=p.x;lastZ=p.z
    // Only the outer, already fading cells need fewer blades per tuft.
    // The nearest edge of a 37 m cell is up to 26.2 m closer than its centre.
    for(const {x,z,mesh} of cells){
      const d=(x-p.x)**2+(z-p.z)**2
      mesh.visible=d<(minimal ? 55 : 92)**2
      if (!mesh.visible) continue
      mesh.geometry.setDrawRange(0,minimal?blade.userData.minimalCount:compact||d>72**2?blade.userData.compactCount:d>56**2?blade.userData.middleCount:Infinity)
    }
  }
}
