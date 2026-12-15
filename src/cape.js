import {channelAt,elevation,inside} from './valley.js'
import {inlet} from './coast.js'

export const beacon={x:334,z:562,level:5.68}
export const shoals=[
  [334,562,34,9,26,.49],
  [346,555,16,5.15,18,-.3],
  [327,576,21,7.1,16,1.28],
  [419,556,12,4.9,11,.24],
  [453,597,39,17,37,1.34],
  [467,609,57,27,36,.28],
  [441,617,26,10,18,1.1],
  [312,688,83,38,61,1.24],
  [283,698,69,32,51,.7],
  [351,687,58,29,42,-.64],
  [391,694,42,12,31,-.75],
  [490,737,110,27,47,2.57],
]

// The terraces, boulders and shore trees have physical trunks and toes
// inside the survey. Off-shore stacks and islands stay beyond the sea edge.
export function cape({S,scan,bush,palm}){
  let seed=8490823
  const rnd=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const ledge=(x,y,z,w,h,d,a,solid=false)=>{
    scan?.('namaqualand_cliff_01',x,y,z,w,h,d,a,-1,348)
    if(solid&&inside(x,z)) {
      const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
      S(x,y,z,(c*w+s*d)*.79,h*.82,(c*d+s*w)*.73,null).slope=true
    }
  }
  for(const [x,z,w,h,d,a] of shoals) {
    ledge(x,-2.4,z,w,h,d,a)
    for(let j=0;j<5;j++){
      const angle=j*2.4
      ledge(x+w*.427*Math.cos(angle),-2.95,z+d*.412*Math.sin(angle),w*.54,2.74+h*(.084+rnd()*.39),d*.54,a+rnd()*.48)
    }
  }
  for(const [x,z,w,h,d,a] of [
    [329,494,16,8.6,14,1.32],[323,500,14,12,19,1.39],[314,505,16,9.4,13,1.26],
    [311,522,15,13,18,2.22],[301,538,27,16,19,.48],
    [416,485,19,10,12,1.57],[417,496,18,14,14,1.36],[428,507,23,11,14,2.46],
    [428.4,516,24,14,12,2.7],[446,528,26,20,15,2.27],
  ]){
    ledge(x,-2,z,w,h,d,a,true)
    ledge(x+(x>372?3:-4),h*.58-2,z-1,w*.94,h*.75,d*.83,a-.11)
  }
  for(const side of [-1,1]) {
    for(let i=0;i<73;i++){
      const z=489+rnd()*46
      const x=channelAt(inlet.rows,z)[side>0?1:0]+side*(rnd()*6-2.8)
      const w=.33+rnd()**2*3.73,h=w*(.54+rnd()*.39)
      if(Math.abs(x-350)<5.5&&z<504) continue
      const y=-.62-w*.21
      scan?.('namaqualand_boulder_04',x,y,z,w,h,w*.91,Math.PI*2*rnd(),-1,115)
      if(y+h>.54&&inside(x,z))S(x,y,z,w*.74,h*.93,w*.7,null).slope=true
    }
  }
  for(const [x,z,h] of [
    [336,481,7.7],[330,477,9.35],[339.5,492,8.65],[323,484,10],
    [408,479,9.1],[406.9,497,7.7],[410,471,10.6],[403,467,6.58],
    [388,464,8.38],[353,461,8.14],[341,465,7.38],
  ]) {
    const y=elevation(x,z)
    S(x,y-1,z,.51,h+1,.51,null).slope=true
    if(rnd()<.31)palm?.(x,y,z,h)
    else scan?.('island_tree_02',x,y-.27,z,h*.86,h,h*.82,rnd()*6.28,-1,185)
    for(let j=0;j<6;j++){
      const a=x+rnd()*4-2,b=z+rnd()*4-2
      if(a>341&&a<403&&b>471) continue
      bush?.(a,elevation(a,b)-.05,b,.73+.63*rnd(),.65+1.19*rnd(),j%4===2?2:0)
    }
  }
  for (let i=0;i<16;i++){
    const x=334+Math.sin(2.4*i)*(.28+rnd())*11,z=562+Math.cos(2.4*i)*10
    if(Math.hypot(x-334,z-562)>5.8) {
      scan?.('namaqualand_boulder_04',x,-1.62,z,5+rnd()*5,4.1+rnd()*3.9,6+rnd()*4,rnd()*6,-1,188)
    }
  }
}
