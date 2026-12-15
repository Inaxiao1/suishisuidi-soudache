import * as T from 'three'
import { batch, group, mesh, box, mat, cyl, bar, canvasTex, project, randomSequence } from './render.js'
import { beacon, shoals } from './cape.js'
const tau=2*Math.PI

function skerries(root,palette) {
  const rng=randomSequence(88371)
  const islands=group(root)
  const rocks=palette.stone.clone()
  rocks.color.multiplyScalar(.87)
  const {x,z,level:h}=beacon
  // Convex eroded foundations under the projecting rock scans. Rings expand
  // unevenly toward the waterline, including on the sides facing the channel.
  for(const [a,b,w,height,d] of shoals) {
    const rim=new T.SphereGeometry(1,39,13,0,tau,0,Math.PI*.56)
    const p=rim.attributes.position
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),r=p.getZ(i)
      const k=1.09+Math.sin(7*u+11*r)*.086+Math.cos(v*12)*.036
      p.setXYZ(i,a+u*(w*.66+3)*k,-2+v*height*.918+rng()*.25,b+r*(d*.72+3)*k)
    }
    rim.computeVertexNormals()
    mesh(islands,project(rim,7.21),rocks).castShadow=false
  }
  const tower=group(islands,x,h,z)
  const red=palette.red.clone(),ivory=palette.slab.clone()
  ivory.color.setHex(0xfffded)
  red.color.setHex(0xff4520).multiplyScalar(2.86)
  const dark=palette.steel,
    glass=mat(0x364a4f,.41,.21)
  const R=(y,r,d,m,top=r)=>cyl(tower,0,y,0,r,d,m,'y',32,top)
  R(-3.12,6.21,7,ivory,4.91)
  R(.65,4.02,.61,dark)
  for(let i=0;i<5;i++){
    R(2.86+i*3.88,3.21-.255*i,3.89,i%2===0?ivory:red,2.956-.255*i)
    const a=i*2.41,p=2.98-.253*i
    const win=box(tower,p*Math.sin(a),3.15+i*3.88,p*Math.cos(a),.62,1.32,.36,dark)
    win.rotation.y=a
  }
  R(20.5,2.1,.44,red,2.98)
  R(20.87,3.19,.36,dark)
  R(21.35,1.99,.88,ivory)
  R(22.34,1.36,1.97,glass)
  R(23.61,2.12,.43,red)
  R(24.27,1.95,1.21,red,.61)
  R(25.12,.19,1.72,dark)
  R(26.02,.2,.38,palette.light)
  for(let i=0;i<24;i++){
    const angle=tau*i/24
    const loc=(r,h,a)=>[Math.sin(a)*r,h,Math.cos(a)*r]
    bar(tower,loc(3,20.98,angle),loc(3,22.08,angle),.037,dark)
    for(const v of [21.63,22.06])bar(tower,loc(3,v,angle),loc(3,v,angle+tau/24),.045,dark)
    if(i%3===0)bar(tower,loc(1.91,21.46,angle),loc(1.89,23.64,angle),.072,dark)
  }
  batch(islands)
  const optic=group(root,x,h+22.52,z)
  const lamp=new T.MeshBasicMaterial({color:new T.Color(3.7,2.91,1.44)})
  for(const s of [-1,1])cyl(optic,0,0,1.46*s,.39,.49,lamp,'z',17,.54).castShadow=false
  const spot=canvasTex(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#ffeebe')
    g.addColorStop(.16,'#ffde90a8')
    g.addColorStop(.51,'#ffcc6628')
    g.addColorStop(1,'#ffeca900')
    c.fillStyle=g
    c.fillRect(0,0,128,128)
  })
  const glint=new T.Sprite(new T.SpriteMaterial({map:spot,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
  glint.position.set(0,0,1.98)
  glint.scale.set(8.1,6.1,1)
  optic.add(glint)
  return (p,t)=>{
    optic.rotation.y=t*.982
    const da=Math.atan2(p.x-x,p.z-z)-optic.rotation.y
    glint.material.opacity=Math.pow(Math.max(0,Math.cos(da)),59)
  }
}

// Each bird is a jointed pair of arched wings. The flock circles the lamp
// and alternates a few wing beats with longer gliding intervals.
function seabirds(root){
  const g=new T.BufferGeometry()
  const pts=[0,0,-.17, 0,0,.11, .33,.12,-.12, .31,.1,.098, .72,.019,.127, .69,.004,.178, .85,-.10,.26]
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6])
  g.computeVertexNormals()
  const m=mat(0xc4cdc8,0,.9,{side:T.DoubleSide})
  const wing=new T.InstancedMesh(g,m,22)
  const core=new T.InstancedMesh(new T.SphereGeometry(1,7,5),m,11)
  const basis=new T.Object3D(),joint=new T.Object3D()
  basis.add(joint)
  root.add(wing,core)
  for(const b of [wing,core]) b.frustumCulled=false
  return t=>{
    for(let i=0;i<11;i++){
      const a=.176*t+i*2.34+.019*i*t
      const r=11+i*1.91
      basis.position.set(350+r*Math.cos(a)+12*Math.sin(.086*t),16+1.27*i+Math.sin(i+a*3)*1.52,541+r*Math.sin(a))
      basis.rotation.set(.031*Math.sin(a*6),Math.PI-a,.23+.182*Math.sin(a),'YXZ')
      basis.updateMatrixWorld(true)
      core.setMatrixAt(i,new T.Matrix4().copy(basis.matrixWorld).scale(new T.Vector3(.068,.069,.263)))
      const flap=Math.max(0,Math.sin(a*4))*.52*Math.sin(12.4*t+i)
      for(let j=0;j<2;j++){
        joint.scale.x=j?1:-1
        joint.rotation.z=(j?1:-1)*flap
        joint.updateMatrixWorld()
        wing.setMatrixAt(2*i+j,joint.matrixWorld)
      }
    }
    wing.instanceMatrix.needsUpdate=core.instanceMatrix.needsUpdate=true
  }
}
export function headland(root,palette){
  const beacon=skerries(root,palette)
  const flight=seabirds(root)
  return (p,t)=>{beacon(p,t);flight(t)}
}
