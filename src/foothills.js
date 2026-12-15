import { inside, sites, services, channels, channelAt, elevation, roadDistance } from './valley.js'
import { inPort } from './coast.js'
import { isApproach } from './passes.js'
import { stream } from './dispatch.js'

// Surveyed scarps. Width and depth follow the local grade. Leave saddles
// between adjacent shelves so high and low routes meet at different points.
export const shelves=[
  // Sun-bleached east cut above the fleet yard and coast route.
  [489,61,14,9,17],[492,78,19,15,22],[495,96,24,21,23],[491,116,17,16,22],
  [501,128,19,23,16],[503,147,21,12,17],[490,148,15,6,11],
  [456,177,11,6.7,9],[472,181,18,11,12],[502,193,18,13,19],[518,214,24,19,27],
  [477,236,12,6.7,15],[473,269,9,4.8,16],[451,289,12,6.1,9],
  [405,272,17,9,13],[413,262,14,7,12],[389,254,5.2,4.2,9],
  [487,346,14,7,18],[481,360,15,13,18],[473,380,18,9,19],[474,390,16,6,13],
  [421,433,18,8,13],[401,444,22,9,13],[446,445,15,10,24],
  // Upstream face of the quartz ridge.
  [363,-85,18,13,18],[379,-75,23,13,16],[393,-78,9,7,12],
  [362,-49,16,19,24],[373,-40,17,11,11],[363,-4,11,6,6],
  [463,13,26,14,18],[445,22,12,9,11],[430,29,8,5,14],
  [309,-105,14,7,11],[293,-105,19,11,12],[276,-106,10,5,11],
  [239,-102,11,8,16],[227,-102,16,10,12],[193,-107,7,6,7],
  [424,-299,22,15,23],[435,-271,16,10,21],[449,-256,18,14,18],
  [368,-251,12,7,11],[337,-256,22,10,14],[323,-248,12,6,9],
  [327,109,18,9,18],[300,114,12,7,11],[230,94,15,6,19],
  // Northern ranges. One rocky spur extends into the reservoir.
  [161,-420,24,14,16],[181,-426,18,19,22],[207,-408,38,15,12],
  [103,-373,17,6.6,9],[-48,-440,9,9,18],[-62,-451,18,12,12],
  [-75,-456,14,16,19],[-104,-433,31,14,15],[-133,-454,21,11,16],
  [-203,-421,20,13,19],[-217,-418,16,9,12],[-247,-417,23,10,11],
  [-271,-407,14,7,9],[-366,-363,23,11,16],[-394,-351,14,7,17],
  [-116,-319,23,12,19],[-103,-314,12,8,14],[-137,-303,21,12,17],
  [108,-306,11,5,21],[126,-287,11,7,14],
  // Exposed rock in the west and smaller broken shelves at sea level.
  [-431,-305,18,11,19],[-418,-299,11,8,14],[-451,-291,12,8,13],
  [-496,-118,10,12,22],[-477,-15,14,9,18],[-321,-185,14,7,15],
  [-317,-171,12,5,11],[-337,-75,19,8,21],[-326,-67,11,6,12],
  [-286,-185,9,6,12],[-262,-160,13,11,24],[-256,-174,17,8,16],
  [-273,82,12,7,14],[-262,108,13,9,15],[-252,120,13,4,12],
  [-314,139,22,8,13],[-282,208,19,11,15],[-253,222,15,7,13],
  [-223,221,12,6,9],[-198,204,21,12,16],
  [237,272,12,7,12],[221,307,11,14,16],[298,271,15,5,8],
  [271,386,13,13,19],[289,409,13,8,13],[304,369,9,7,11],
  // Eroded bank above the southern sidings. Sloping walkable gaps lead
  // to the terrace above the train without closing the track crossing.
  [-60,203,19,11,14],[-46,190,17,8.3,13],[-27,201,19,11.5,15],
  [-14,184,11,5.6,10],[4,201,24,12,13],[24,191,18,7.4,14],
  [43,179,11,6,9],[69,186,14,9,11],[85,199,16,9,13],
]

function safe(x,z,d=5.8) {
  if(!inside(x,z)||inPort(x,z)||isApproach(x,z)||roadDistance(x,z)<d)return false
  if(Math.abs(x)<185&&Math.abs(z)<176)return false
  if(sites.some(([a,b])=>Math.abs(a-x)<62&&Math.abs(b-z)<57))return false
  if(services.some(([a,b])=>Math.abs(a-x)<14&&Math.abs(b-z)<11))return false
  for(const {rows}of channels){
    const v=channelAt(rows,z)
    if(v&&x>v[0]-1.3&&x<v[1]+1.3)return false
  }
  return true
}
export function foothills(api){
  const {scan,S,bush,palm,tree,grass}=api
  const random=stream(26271)
  function solid(x,z,w,h,d,base){
    const wall=S(x,base-3,z,w,h+3,d,null)
    wall.slope=true
  }
  function scatter(x,z,r,arid){
    const y=elevation(x,z)
    if(arid||random()>.6){
      scan?.('namaqualand_boulder_04',x,y-r*.47,z,r*1.18,r*(.71+.47*random()),r*.994,random()*6,-1,112)
    }
    for(let j=0;j<5;j++){
      const a=x+Math.cos(j*2.39+x)*r,b=z+Math.sin(j*2.39+x)*r
      const height=elevation(a,b)
      if(roadDistance(a,b)<5.18)continue
      if(j===0) {
        const w=.86+random()*1.43
        bush?.(a,height-.1,b,w,.67+random()*1.06,arid?0:random()>.59?1:3)
      }else grass?.(a,height,b,1.01+random(),.281+.514*random())
    }
  }
  for(const [i,[x,z,w,h,d]] of shelves.entries()){
    const y=elevation(x,z)
    const base=Math.min(y,...[-1,1].flatMap(s=>[elevation(x+w*.43*s,z),elevation(x,z+d*.43*s)]))
    const peak=y+h
    const spin=w<d?Math.PI*.5:0
    const dx=Math.max(w,d),dz=Math.min(w,d)
    const thickness=peak-base
    solid(x,z,w*.861,thickness*.891,d*.848,base)
    const grade=spin ? elevation(x+w*.52,z)-elevation(x-w*.52,z) : elevation(x,z+d*.52)-elevation(x,z-d*.52)
    const angle=spin+.186*(random()-.5)+(grade>0?Math.PI:0)
    // Cliff scans have no rear face at the base. An embedded boulder and
    // a lower reverse face seal the shelf from the summit and along its ends.
    scan?.('namaqualand_boulder_04',x,base-thickness*.41-1,z,dx*1.072,thickness*1.23+1,dz*1.14,angle+.061,-1,344)
    scan?.('namaqualand_cliff_01',x,base-1.9,z,dx*1.179,thickness*.87+1.85,dz*1.243,angle+Math.PI-.06,-1,344)
    // Stagger the sedimentary split and recess the upper layer on high walls.
    if(thickness>10.74){
      scan?.('namaqualand_cliff_01',x,base-1.891,z,dx*1.273,thickness*.731+2.16,dz*1.31,angle,-1,344)
      scan?.('namaqualand_cliff_01',x+.49*Math.sin(i),base+thickness*.31,z+Math.sin(2*i),dx*1.091,thickness*.69,dz*1.163,angle+.148,-1,344)
    }else scan?.('namaqualand_cliff_01',x,base-1.758,z,dx*1.188,thickness+1.765,dz*1.282,angle,-1,344)
    if(x===293&&z===-105){
      scan?.('namaqualand_boulder_04',283.821,-1.947,-105.369,7.694,9.544,8.072,1.961,-1,344)
      solid(283.821,-105.369,5.83,5.481,6.63,.178)
    }
    const dry=x>383&&z<250||x< -379
    const count=Math.round((w+d)*.28)
    for(let j=0;j<count;j++){
      const a=j*2.39+random()*.56
      const u=x+w*(.48+random()*.343)*Math.sin(a),v=z+d*(.486+random()*.39)*Math.cos(a)
      if(!safe(u,v,6.7))continue
      const grade=elevation(u,v)
      if(j%4===2&&safe(u,v,8.47)){
        const tall=4.14+7.481*random()
        if(x>254&&z> -193&&j%8===2)palm?.(u,grade-.14,v,tall)
        else tree?.(u,grade-.078,v,tall,z> -128||x>378?.424:.761)
        solid(u,v,.433,tall,.44,grade)
      }
      if(j%3===1&&safe(u,v,8)){
        const b=1.67+random()*Math.min(4.34,h*.31)
        const l=b*(.471+random()*.65)
        scan?.('namaqualand_boulder_04',u,grade-.39*b,v,b*1.198,l+.39*b,b,random()*6.28,-1,186)
        solid(u,v,b*.779,l*.743,b*.713,grade-.031)
      }
      scatter(u,v,.471+1.286*random(),dry)
    }
  }
}
