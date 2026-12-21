import * as T from 'three'
import { graphicsProfile } from './device.js'
import { bar,batch,box,cyl,group,mat,mesh } from './render.js'

const tau=2*Math.PI

// Only the moving subassemblies are kept out of the district instance batches.
export function machinery(root) {
  const white=mat(0xe2e1d9,.24,.587,{side:T.DoubleSide})
  const orange=mat(0xd77227,.29,.44),steel=mat(0x465462,.45,.41),rail=mat(0xe8a933,.41,.57)
  const updates=[]
  function dish(x,y,z,r,heading){
    const pivot=group(root,x,y,z)
    const cradle=group(pivot)
    const ringCount = graphicsProfile.tier === 'low' ? 10 : graphicsProfile.tier === 'medium' ? 14 : 20
    const rings=Array.from({length:ringCount + 1},(_,i)=>new T.Vector2(i*r/ringCount,(i/ringCount)**2*r*.412))
    const bowl=new T.LatheGeometry(rings,graphicsProfile.tier === 'low' ? 24 : graphicsProfile.tier === 'medium' ? 32 : 80)
    mesh(cradle,bowl,white)
    function rim(a,t=1){return [Math.cos(a)*t*r,r*.412*t*t,Math.sin(a)*t*r]}
    const spokes = graphicsProfile.tier === 'low' ? 12 : graphicsProfile.tier === 'medium' ? 16 : 24
    for(let j=0;j<spokes;j++){
      const a=j*tau/spokes,b=(j+1)*tau/spokes
      const start=rim(a),end=rim(b)
      bar(cradle,start,end,r*.012,steel)
      bar(cradle,rim(a,.627),rim(b,.627),r*.009,orange)
      let last=[0,-r*.103,0]
      for(let k=1;k<=5;k++) {
        const q=rim(a,k*.2)
        q[1]-=r*(.103-.091*k*.2)
        bar(cradle,last,q,r*.017,steel)
        last=q
      }
      if(j % Math.max(1, Math.round(spokes / 3)) === 0) bar(cradle,rim(a,.849),[0,.79*r,0],r*.017,orange)
      if(j % Math.max(1, Math.round(spokes / 8)) === 0) bar(cradle,rim(a,.89),[0,-r*.146,0],r*.028,steel)
    }
    cyl(cradle,0,.792*r,0,r*.084,r*.158,steel)
    cyl(cradle,0,.897*r,0,r*.043,r*.065,orange)
    cyl(cradle,0,-r*.122,0,r*.22,r*.213,steel,'y',24)
    cyl(cradle,0,-r*.166,0,r*.178,r*.801,white,'x',20)
    batch(cradle)
    // The support carries the dish on the same vertical axis as the pedestal.
    const link=group(pivot)
    for(const s of [-1,1]){
      bar(link,[0,-r*.567,0],[s*r*.37,-r*.115,-.11*r],r*.059,steel)
      cyl(link,s*r*.389,-r*.111,-r*.112,r*.124,r*.069,orange,'x')
    }
    batch(link)
    updates.push((p,t)=>{
      pivot.visible=(p.x-x)**2+(p.z-z)**2<354**2
      pivot.rotation.y=heading+Math.sin(t*.113+heading)*.661
      cradle.rotation.x=.768+.058*Math.sin(t*.257+z)
    })
  }
  function rake(x,y,z,r){
    const axle=group(root,x,y,z)
    const len=r-.12
    cyl(axle,0,.486,0,.496,1.04,orange)
    cyl(axle,0,1.06,0,.589,.15,steel)
    for(const s of [-1,1]){
      box(axle,len*.5,.238,.49*s,len,.344,.121,steel)
      box(axle,len*.5,1.123,.415*s,len,.052,.06,rail)
      box(axle,len*.5,.748,.415*s,len,.042,.048,rail)
      for(let i=0;i<=6;i++){
        const a=i*len/6
        box(axle,a,.712,.412*s,.051,.841,.05,rail)
        box(axle,a,-.162,.391*s,.183,.76,.11,steel)
      }
    }
    box(axle,len*.5,.273,0,len,.154,1.043,white)
    box(axle,len-.47,.552,0,.692,.526,.67,orange)
    batch(axle)
    updates.push((p,t)=>{
      axle.visible=(p.x-x)**2+(p.z-z)**2<169**2
      axle.rotation.y=t*.093+x
    })
  }
  function anemometer(x,y,z){
    const axis=group(root,x,y,z)
    cyl(axis,0,0,0,.127,.313,steel)
    const cup=new T.SphereGeometry(.193,12,8,0,Math.PI)
    for(let i=0;i<3;i++){
      const a=i*tau/3,u=.547*Math.cos(a),v=.547*Math.sin(a)
      bar(axis,[0,0,0],[u,0,v],.046,white)
      mesh(axis,cup,orange,u,0,v).rotation.y=-a
    }
    batch(axis)
    updates.push((p,t)=>{
      axis.visible=(p.x-x)**2+(p.z-z)**2<137**2
      axis.rotation.y=t*3.57+.36*Math.sin(1.49*t+x)
    })
  }
  function boom(x,z,u,v){
    const n=Math.round(Math.hypot(x-u,z-v)/3.41)
    const floats=group(root,(x+u)/2,0,(z+v)/2)
    const p=i=>{
      const t=i/n-.5
      return [(u-x)*t,.321,(v-z)*t+6.07*(1-t*t*4)]
    }
    for(let i=0;i<=n;i++){
      const [a,y,b]=p(i)
      const high=i%6===0||i===n
      const radius=high?.772:.431
      if(i)bar(floats,p(i-1),p(i),.073,steel)
      cyl(floats,a,y-.19,b,radius,high?1.366:.589,i%2||high?orange:white,'y',12)
      if(high){
        cyl(floats,a,y+.486,b,radius+.017,.106,white)
        cyl(floats,a,y+.979,b,.373,1.018,orange)
        cyl(floats,a,y+1.632,b,.22,.441,white)
      }
    }
    batch(floats)
    updates.push((p,t)=>{
      const d=floats.position
      floats.visible=(p.x-d.x)**2+(p.z-d.z)**2<267**2
      d.y=.089*Math.sin(t*1.827+x)
      floats.rotation.z=.0017*Math.cos(t*1.481+z)
    })
  }
  // Reclaimed turbine runner in the public water court. The twisted cast
  // surfaces have a rolled lip and share a single slow axle with the hub.
  function runner(x,y,z){
    const housing=group(root,x,y,z)
    housing.rotation.y=-.33
    const copper=mat(0xb96730,.81,.294,{side:T.DoubleSide})
    const brass=mat(0xebc776,.74,.224)
    const enamel=mat(0x225057,.68,.341)
    const torusSegments = graphicsProfile.tier === 'low' ? 24 : graphicsProfile.tier === 'medium' ? 40 : 90
    mesh(housing,new T.TorusGeometry(3.011,.236,8,torusSegments),enamel)
    for(const s of [-1,1]){
      mesh(housing,new T.TorusGeometry(3.077,.065,6,torusSegments),brass,0,0,.214*s)
      const pins = graphicsProfile.tier === 'low' ? 16 : graphicsProfile.tier === 'medium' ? 24 : 32
      for(let j=0;j<pins;j++){
        const a=tau*j/pins
        cyl(housing,2.95*Math.sin(a),2.95*Math.cos(a),s*.236,.058,.104,brass,'z',6)
      }
    }
    batch(housing)
    const axle=group(housing)
    const axleSegments = graphicsProfile.tier === 'low' ? 12 : graphicsProfile.tier === 'medium' ? 20 : 44
    cyl(axle,0,0,0,.804,1.154,enamel,'z',axleSegments)
    for(const s of [-1,1]){
      cyl(axle,0,0,.581*s,.829,.167,brass,'z',axleSegments)
      cyl(axle,0,0,.739*s,.602,.227,copper,'z',axleSegments)
      cyl(axle,0,0,.86*s,.349,.073,enamel,'z',axleSegments)
    }
    const bladeCount = graphicsProfile.tier === 'low' ? 5 : graphicsProfile.tier === 'medium' ? 6 : 7
    const bladeRows = graphicsProfile.tier === 'low' ? 8 : graphicsProfile.tier === 'medium' ? 11 : 14
    const bladeCols = graphicsProfile.tier === 'low' ? 6 : graphicsProfile.tier === 'medium' ? 8 : 10
    for(let n=0;n<bladeCount;n++){
      const vertices=[],index=[],uv=[],edge=[]
      for(let j=0;j<=bladeRows;j++){
        const u=j/bladeRows
        for(let i=0;i<=bladeCols;i++){
          const v=i/bladeCols,r=.619+u*(2.024+.068*Math.sin(v*Math.PI))
          const a=tau*n/7+.57*u*u-.418*(1-u)+(.873-.327*u)*(v-.5)
          const p=[Math.sin(a)*r,Math.cos(a)*r,(v-.5)*(.61+.82*u)+.325*Math.sin(v*Math.PI)+.11*Math.cos(u*4)]
          const k=vertices.length/3
          if(i===bladeCols)edge.push(new T.Vector3(...p))
          vertices.push(...p)
          uv.push(u,v)
          if(i&&j)index.push(k-(bladeCols+2),k-(bladeCols+1),k,k-(bladeCols+2),k,k-1)
        }
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setIndex(index)
      g.computeVertexNormals()
      mesh(axle,g,copper)
      mesh(axle,new T.TubeGeometry(new T.CatmullRomCurve3(edge),graphicsProfile.tier === 'low' ? 8 : 12,.048,graphicsProfile.tier === 'low' ? 4 : 7),brass)
    }
    batch(axle)
    updates.push((p,t)=>{
      housing.visible=(p.x-x)**2+(p.z-z)**2<258**2
      axle.rotation.z=-t*.156
    })
  }
  return {dish,rake,anemometer,boom,runner,update(p,t){for(const fn of updates)fn(p,t)}}
}
