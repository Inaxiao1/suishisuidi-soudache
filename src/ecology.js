import { randomSequence } from './render.js'
import { elevation,roadDistance } from './valley.js'

// A shared seed determines vegetation variation only. Gameplay keeps its
// own seed for the solid trunk, rock footprint and cache distribution.
export function ecology(plants,firs){
  const scans=[],tufts=[]
  const rand=randomSequence(439918)
  const scan=(...v)=>scans.push(v)
  function grass(x,y,z,w,h){
    if(roadDistance(x,z)>5.54)tufts.push([x,z,0,h,w])
  }
  function skirt(x,z,radius,small){
    if(Math.abs(z)>541||Math.abs(x)>537)return
    for(let i=0;i<(small?3:7);i++){
      const a=i*2.399+x+z,d=radius*(.87+rand()*.87)
      const u=x+d*Math.cos(a),v=z+d*Math.sin(a)
      if(roadDistance(u,v)<5.92) continue
      const y=elevation(u,v)
      if(i%4===0) {
        const w=.54+rand()*.93
        plants.bush(u,y-.089,v,w,.55+w*.32,i===0&&rand()>.67?3:0)
      }else if(i===1||rand()>.87) {
        const w=.38+rand()*.99
        scan('namaqualand_boulder_04',u,y-.31*w,v,w,w*(.42+rand()*.37),w*(.81+.22*rand()),rand()*6.28,-1,54)
      }else tufts.push([u,v,i%5?0:2,.4+rand()*.48,.54+rand()*.73])
    }
  }
  function tree(x,y,z,h,k) {
    if(k<=.36) {
      plants.bush(x,y,z,1.67,1.27,Math.round(x+z)%4===0?2:0)
      plants.bush(x+.6,y,z-.72,1.41,.97)
    }else if(k<(z>20?.676:z>-182?.573:.476))
      scan('island_tree_02',x,y-.32,z,h*.85,h,h*.8,k*79,-1,207)
    else firs.tree(x,y,z,h)
    if(Math.abs(y-elevation(x,z))<.5)skirt(x,z,1.34,k<.44||rand()>.57)
  }
  function stone(x,y,z,w,h){
    const bank=y<-.15
    const below=(bank?.32:.38)*w
    scan('namaqualand_boulder_04',x,y-below,z,w*1.19,h+below,w*1.13,rand()*6.28,-1,bank?148:186)
    if(!bank)skirt(x,z,w*.61,false)
  }
  return {scan,stone,tree,grass,scans,tufts}
}
