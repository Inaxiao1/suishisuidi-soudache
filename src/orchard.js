import * as T from 'three'
import { V } from './render.js'

const tau=2*Math.PI
// Fruit and leaves share the same vertex weights as their branch tips.
function orange(mesh,center,r,shade,wind=.2) {
  const {vertex,faces}=mesh
  const cols=11, rows=7
  let j
  for(let k=0;k<=rows;k++){
    const t=k/rows,h=-Math.cos(t*Math.PI),d=Math.sin(t*Math.PI)
    for(let i=0;i<cols;i++) {
      const a=i*tau/cols
      const p=center.clone().add(new V(r*d*Math.cos(a),r*h*.921,r*d*Math.sin(a)))
      const v=vertex(p,shade.clone().multiplyScalar(.58+.71*t),wind)
      if(k===0&&i===0)j=v
      if(k===0)continue
      const b=j+cols*k+(i+1)%cols
      if(k>1)faces.push(v-cols,v,b-cols)
      if(k<rows)faces.push(b-cols,v,b)
    }
  }
}
export function citrus(sprout,rand) {
  const mesh=sprout()
  const wood=new T.Color(0x71563e),bark=new T.Color(0x4e3a25)
  const trunk=[new V(0,-.27,0),new V(.059,.71,.012),new V(-.075,1.31,.105),new V(-.1,2.151,.071)]
  for(let j=0;j<3;j++)mesh.rod(trunk[j],trunk[j+1],.172-j*.041,.146-j*.04,j?wood:bark,9)
  for(let j=0;j<11;j++){
    const theta=j*2.398,d=1.61-.081*j+.433*rand()
    const yaw=a=>new V(Math.sin(a),0,Math.cos(a))
    const dir=yaw(theta)
    const fork=trunk[1].clone().lerp(trunk[2],rand()*.92)
    if(j>8)fork.lerp(trunk[3],.22+rand()*.45)
    const elbow=fork.clone().addScaledVector(dir,d*.449)
    elbow.y+=.514+j*.044+rand()*.642
    const shoulder=elbow.clone().addScaledVector(dir,d*.487)
    shoulder.y+=rand()*.654+.124
    const knee=fork.clone().lerp(elbow,.34)
    knee.y+=.113+rand()*.188
    knee.addScaledVector(yaw(theta+tau*.25),.226*(rand()-.5))
    mesh.rod(fork,knee,.09,.076,bark,7)
    mesh.rod(knee,elbow,.078,.062,wood)
    mesh.rod(elbow,shoulder,.071,.037,wood)
    for(let k=0;k<6;k++){
      const side=yaw(theta+k*2.391)
      const end=shoulder.clone().addScaledVector(side,rand()*.641+.261)
      end.y+=rand()*.924-.209
      mesh.rod(shoulder,end,.028,.013,wood,4)
      const color=new T.Color([0xf6a328,0xd37e15,0xe48312,0xc5ad29][Math.floor(rand()*4)])
      for(let n=0;n<31;n++){
        const angle=theta+n*2.399+k*.421
        const t=.31+rand()*.89
        const base=shoulder.clone().lerp(end,t).addScaledVector(yaw(angle),rand()*.212)
        base.y+=.284*rand()
        const tip=base.clone().addScaledVector(yaw(angle),.19+rand()*.249)
        tip.y+=rand()*.345-.137
        const leaf=new T.Color([0x2f5226,0x496d21,0x51762c,0x385829,0x61822d][n%5])
        leaf.multiplyScalar(.61+.52*rand()+Math.max(0,tip.y-2)*.162)
        mesh.leaflet(base,tip,yaw(angle+tau*.25),.044+rand()*.046,leaf,.061,.52)
        if(n===13&&rand()<.811) {
          const fruit=base.clone().add(new V(0,-.17,0))
          mesh.rod(base,fruit,.008,.008,wood,3)
          orange(mesh,fruit,.058+rand()*.022,color,.157)
        }
      }
    }
  }
  return mesh.geometry()
}
export function vegetables(sprout,rand){
  const mesh=sprout()
  for(let i=0;i<5;i++) {
    const phase=i*2.4
    const r=i===0?0:.217
    const root=new V(r*Math.cos(phase),0,r*Math.sin(phase))
    const tip=root.clone().add(new V(rand()*.225-.086,.51+rand()*.612,rand()*.281-.154))
    const stalk=new T.Color(0x547335)
    mesh.rod(root,tip,.027,.012,stalk,4)
    for(let j=0;j<12;j++){
      const t=(j+2)/13
      const theta=j*2.4+i*1.351
      const base=root.clone().lerp(tip,t)
      const dir=new V(Math.cos(theta),0,Math.sin(theta))
      const side=new V(-dir.z,0,dir.x)
      const end=base.clone().addScaledVector(dir,rand()*.221+.191)
      end.y+=.147*rand()-.068
      const branch=base.clone().lerp(end,.43)
      branch.y+=.152
      mesh.rod(base,branch,.012,.008,stalk,3)
      for(const s of [-1,0,1]){
        const p=end.clone().addScaledVector(side,s*.16)
        p.y+=rand()*.076
        const hue=new T.Color((j+i)%4===0?0x7c912c:0x438132)
        hue.multiplyScalar(.45+.68*t)
        mesh.leaflet(branch,p,side,.089+rand()*.04,hue,.073,t*.552)
      }
      if(j===5||j===9) {
        const shade=new T.Color(rand()>.37?0xc84514:0xe78818)
        orange(mesh,branch.clone().add(new V(0,-.123,0)),.083,shade)
      }
    }
  }
  return mesh.geometry()
}
