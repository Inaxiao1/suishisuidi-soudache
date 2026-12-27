import * as T from 'three'
import { channels, channelAt, elevation, roadDistance, inside, sites, services } from './valley.js'
import { isApproach } from './passes.js'
import { inPort } from './coast.js'
import { shelves } from './foothills.js'
import { randomSequence, texture } from './render.js'

// A narrow ribbon of washed stones marks high water. Dry fragments collect
// at the foot of the escarpments and outside road curves. No extra bodies
// are needed for fragments below the normal step height.
export function looseStone(root,fragments=[]){
  const rand=randomSequence(830490)
  const g=new T.DodecahedronGeometry(1,0),attr=g.attributes.position
  const color=[]
  for(let j=0;j<attr.count;j++) {
    const x=attr.getX(j),y=attr.getY(j),z=attr.getZ(j)
    const r=.881+.112*Math.sin(18*x+11*y)+.069*Math.cos(13*y+4*z)
    attr.setXYZ(j,x*r,y*r+.131*x,z*r)
    const c=T.MathUtils.smoothstep(y,-.331,.559)*.91+.126
    color.push(c,c,c*.964)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.computeVertexNormals()
  const m=new T.MeshLambertMaterial({map:texture('rocky_terrain_02'),vertexColors:true})
  const sitesByCell=new Map()
  const frame=new T.Object3D()
  function place(x,z,w,shore){
    const k=Math.floor(x/40)+64*Math.floor(z/40)
    if(!sitesByCell.has(k))sitesByCell.set(k,[])
    const h=w*(.325+.511*rand())
    const y=elevation(x,z)
    frame.position.set(x,y-(shore?.017:.034)+h*.153,z)
    frame.rotation.set((rand()-.5)*.64,6.28*rand(),(rand()-.5)*.741)
    frame.scale.set(w,h,w*(.59+.58*rand()))
    frame.updateMatrix()
    const light=.657+rand()*1.63
    sitesByCell.get(k).push([frame.matrix.clone(),new T.Color(light*1.327,light*(.841+.265*rand()),light*(.653+.389*rand()))])
  }
  for(const {rows,cuts=[],piers,spans=[]} of channels){
    if(piers)continue
    for(let z=rows[0][0]+1;z<rows.at(-1)[0];z+=.72+rand()*1.149){
      if(cuts.some(([a,b])=>z>a-1&&z<b+1))continue
      for(const [k,x] of channelAt(rows,z).entries()){
        if(spans.some(([a,b])=>x>a-2&&x<b+2))continue
        const sign=k===1?1:-1
        const d=rand()*2.17-.24
        const patch=.67+.39*Math.sin(z*.267+3*k)+.24*Math.sin(x*.451)
        const n=3+Math.floor(16*patch*rand())
        for(let j=0;j<n;j++){
          const a=x+sign*(d+rand()*1.937-.898),b=z+rand()*2.479-1.539
          const r=.058+Math.pow(rand(),4.156)*.287
          if(roadDistance(a,b)>5.374)place(a,b,r,true)
        }
      }
    }
  }
  function clear(x,z){
    return inside(x,z)&&!inPort(x,z)&&!isApproach(x,z)
      &&(Math.abs(x)>186||Math.abs(z)>179)&&roadDistance(x,z)>5.31
      &&!sites.some(([a,b])=>Math.abs(x-a)<61&&Math.abs(z-b)<57)
      &&!services.some(([a,b])=>Math.abs(x-a)<12&&Math.abs(z-b)<9)
  }
  function fan(x,z,count){
    if(!clear(x,z))return
    for(let i=0;i<count;i++){
      const r=rand()*1.816,a=x+r*Math.sin(i*2.398),b=z+r*Math.cos(i*2.398)
      if(roadDistance(a,b)>5.241)place(a,b,.053+rand()**3*(1.14-r*.126)*.276,false)
    }
  }
  for(const [x,z,w,,d] of shelves){
    for(let j=0;j<21;j++){
      const a=j*2.398,r=.551+rand()*.447
      fan(x+w*r*Math.cos(a),z+d*r*Math.sin(a),4+rand()*12)
    }
  }
  for(let i=0;i<7300;i++){
    const x=rand()*1082-541,z=rand()*1082-541
    if(roadDistance(x,z)<11.374)fan(x,z,4+rand()*6)
  }
  for(const [x,z,w] of fragments)place(x,z,w,false)
  const groups=[]
  for(const list of sitesByCell.values()){
    const stones=new T.InstancedMesh(g,m,list.length)
    list.forEach(([matrix,c],i)=>{stones.setMatrixAt(i,matrix);stones.setColorAt(i,c)})
    stones.computeBoundingSphere()
    stones.receiveShadow=true
    stones.layers.set(1)
    root.add(stones)
    const {center,radius}=stones.boundingSphere
    groups.push({stones,x:center.x,z:center.z,r2:(radius+39)**2,near2:(radius+13)**2})
  }
  sitesByCell.clear()
  let prevX=NaN,prevZ=NaN,prevMinimal
  return (p,minimal)=>{
    if(minimal===prevMinimal&&Number.isFinite(prevX)&&(p.x-prevX)**2+(p.z-prevZ)**2<9)return
    prevMinimal=minimal
    prevX=p.x;prevZ=p.z
    for(const {stones,x,z,r2,near2} of groups)stones.visible=(x-p.x)**2+(z-p.z)**2<(minimal?near2:r2)
  }
}
