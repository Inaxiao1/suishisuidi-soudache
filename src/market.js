import { arcade, localFrame, lantern, parapet, spring } from './oasis.js'
import { annex, sites } from './valley.js'

const pi=Math.PI
export function barrow(f,shade,type=0){
  const {B,S,turned}=f
  S(0,0,0,3.88,.96,1.61,'teak')
  for(const z of [-1,1]) {
    for(let i=0;i<4;i++)B(0,.191+i*.21,z*.812,3.78,.169,.057,'drift')
    for(const x of [-1.92,0,1.92])B(x,.478,z*.816,.127,.972,.103,'bronze')
  }
  B(0,.983,0,4.15,.153,1.84,'ivory')
  B(0,1.068,-.63,3.86,.054,.59,'mosaic')
  for(let j=-3;j<=3;j++){
    const h=.32+.21*Math.sin(4*j+type)+.18
    if(type===0||j===-3||j===3) {
      turned('urn',j*.537,1.062,.292*Math.cos(j*9),.18+.06*Math.abs(Math.sin(j*13)),h,j%3===0?'mosaic':j%2?shade:'ivory')
    } else if(j%2===0){
      for(let k=0;k<3;k++)B(j*.53,1.154+k*.178,0,.49,.17,1.231,k===1?'plaster':shade)
    }else{
      B(j*.53,1.261,0,.44,.411,1.26,'wood')
      for(const z of [-.39,.39])B(j*.53,1.262,z,.46,.416,.044,'cream')
    }
  }
}
function shutters(f,x,z,width,h=2.94){
  const {B,S,awning}=f
  S(x,0,z,width,h,.3,'sandstone')
  B(x,h*.516,z,width*.841,h*.864,.391,'teak')
  for(let i=-4;i<=4;i++)B(x+.076*i*width,h*.496,z,width*.062,h*.783,.449,'drift')
  for(const sign of [-1,1]) {
    B(x,h*.503+sign*.858,z,.821*width,.105,.482,'bronze')
    B(x+sign*width*.407,h*.51,z,.148,h*.952,.52,'ivory')
  }
  B(x,h*.965,z,width*.946,.21,.61,'ivory')
  awning(x,h+.138,z+.213,width*.931,1.69,0,'rust',.422,'earth')
}
// The dry goods exchange shares the street with the restored spa. It keeps
// four through-aisles and the original cache coordinates under a raised roof.
export function exchange(api,side){
  const {x,z,angle}=annex(8,side)
  const f=localFrame(api,x,z,angle)
  const {B,C,S,L,frame,turned,bush,vine,wire}=f
  const a=side?15:16,b=side?11:13
  const shade=side?'rust':'teal'
  const rise=side?2.16:2.67,h=side?2.68:3.23,roof=h+1.21*rise+.68
  B(0,-.067,0,2*a+5,.188,2*b+5,'pavers')
  for(const sign of [-1,1]){
    const front=frame(0,sign*b,sign>0?0:pi)
    arcade(front,5,2*a/5,h,rise,.86,side?'sandstone':'plaster')
    const flank=frame(sign*a,0,sign*pi/2)
    arcade(flank,5,2*b/5,h,side?2.06:2.55,.79,'sandstone')
    parapet(flank,2*b,roof-.11,.55)
    if(!side)parapet(front,2*a,roof-.15,.54)
    for(const k of [-1,1]){
      const u=a*k*.4
      const row=frame(u,sign*(b-2.1),sign>0?0:pi)
      const outer=frame(k*a*.796,sign*b,sign>0?0:pi)
      shutters(outer,0,0,a*.31,h+.122)
      // The market only projects into the outer bays of the aisle.
      if(side)barrow(frame(k*a*.784,sign*(b-4.38)),shade,1)
      else if(k===sign)barrow(frame(k*a*.72,sign*(b-5.17)),shade)
      row.awning(0,h+.189,2.41,4.85,2.39,0,shade,.58,'cream')
      row.B(0,h+.206,2.34,4.948,.135,.211,'teak')
      row.B(0,h+.232,.64,.175,.167,3.86,'teak')
      row.B(0,h+.232,1.196,4.15,.142,.19,'teak')
      outer.vine(k*1.13,roof,.704,2.832,1.251+sign*.416)
      outer.B(0,roof+.113,.264,4.85,.371,.943,'sandstone')
      for(let j=-2;j<=2;j++)outer.bush(j*.92,roof+.29,.41,1.28,1.11+.45*Math.cos(j+k),j===k?1:0)
      const pillar=frame(k*6.315,sign*4.41)
      pillar.S(0,0,0,.692,roof,.692,'sandstone')
      pillar.B(0,.65,0,.852,1.29,.852,'ivory')
      pillar.B(0,1.063,0,.884,.217,.885,'mosaic')
      pillar.B(0,roof-.812,0,1.14,1.414,1.14,'teak')
      if(!side) {
        const stand=frame(k*a*.779,sign*2.98,k*pi/2)
        stand.S(0,0,0,3.684,.63,1.224,'plaster')
        stand.B(0,.68,0,3.872,.165,1.33,'ivory')
        for(let j=-1;j<=1;j++)stand.bush(j*1.127,.71,0,1.054,.796,j===1?2:0)
      }
      for(const j of [-1,1])turned('urn',k*5.4+.341*j,0,sign*4.41,.337,.962+.35*j,j>0?'plaster':'mosaic')
      if(!side) {
        const tower=frame(k*(a-1.08),sign*(b-1.035))
        tower.B(0,roof+1.153,0,3.39,2.61,3.392,'plaster')
        tower.B(0,roof+2.264,0,3.46,.53,3.46,'mosaic')
        tower.B(0,roof+2.55,0,3.702,.18,3.702,'ivory')
        tower.turned('cap',0,roof+2.625,0,1.651,1.836,'bronze')
        tower.C(0,roof+4.6,0,.071,.849,'safety')
        for(const s of [-1,1]){
          tower.B(0,roof+1.33,s*1.702,1.454,1.606,.075,'teak')
          for(let i=-3;i<=3;i++)tower.B(i*.188,roof+1.35,s*1.752,.059,1.65,.092,'drift')
        }
      }
    }
    const height=roof-.594
    L(0,height,sign*(b+.694),5.66,.856,side?'枫溪   /   茶舍':'枫溪   /   古市集',side?'rust':'teal',sign===1?0:pi)
    B(0,height,sign*(b+.491),5.881,.953,.33,'bronze')
    B(sign*6.355,roof-.441,0,.443,.577,b*2,'teak')
    B(sign*5.314,.049,0,.513,.031,b*2,'mosaic')
    for(let j=-1;j<=1;j++){
      const u=sign*10.81
      if(j!==0)lantern(f,u,roof-1.271,j*7,.27)
      if(j!==0||side)continue
      const stand=frame(sign*10.523,0,pi*.5)
      barrow(stand,shade,1)
    }
    if(!side){
      for(const u of [-10.13,10.13]) {
        const zz=sign*3.541
        B(u,roof-.143,zz,12.93,.333,b*2-7.118,'teak')
      }
    }
  }
  for(let j=-3;j<=3;j++){
    const v=b*j/3
    B(0,roof-.552,v,2*a,.29,.24,'drift')
    if(j%2===0)lantern(f,0,roof-1.776,v,.288)
    if(Math.abs(j)%2===1)wire([-a,4.717,v],[a,4.496,v],1.02,.017,true)
  }
  if(side) {
    for(let i=-1;i<=1;i+=2) {
      B(i*(a+4.8)/2,roof-.08,0,a-4.8,.28,b*2+.54,'teak')
      B(0,roof-.08,i*(b+4.6)/2,9.64,.28,b-4.6,'teak')
      for(let j=-9;j<=9;j++)B(i*2.4,roof,j*.49,5,.16,.21,'drift')
    }
  }else{
    B(0,roof-.1,0,8.84,.256,b*2,'plaster')
    B(0,roof+.411,0,8.26,.836,8.26,'sandstone')
    B(0,roof+.802,0,8.65,.219,8.65,'ivory')
    turned('cap',0,roof+.89,0,4.043,3.881,'mosaic')
    C(0,roof+5.219,0,.051,1.575,'safety')
    turned('shaft',0,roof+4.771,0,.398,1.066,'bronze')
  }
}

export function spaStreet(api){
  const [x,z]=sites[8]
  const {frame,B,palm,S,bush,turned,wire,C}=localFrame(api,x,z)
  B(-27.6,-.066,-29.6,44.84,.159,48.27,'pavers')
  B(12.346,-.033,31,2.53,.115,44.41,'pavers')
  for(let i=0;i<3;i++){
    const a=17.56+i*12.34
    S(12.364,0,a,1.737,.53,6.34,'sandstone')
    B(12.364,.581,a,1.952,.164,6.526,'ivory')
    palm(12.364,.617,a,6.64+i*.81)
    S(12.364,.5,a,.45,6.5,.45,null)
    for(let j=-2;j<=2;j++)bush(12.36+.32*Math.sin(j*3.7),.567,a+j*1.12,1.27,.839+.22*Math.cos(i+j),j%2?0:2)
  }
  for(const side of [-1,1]){
    for(const s of [-1,1]){
      const border=frame(side*60.465,s*31)
      border.S(0,0,0,.46,1.86,38,'plaster')
      border.B(0,1.84,0,.711,.223,38.29,'ivory')
      for(let j=-3;j<=3;j++){
        const v=j*6.223
        border.B(0,1.12,v,.831,2.279,.868,'sandstone')
        border.B(0,2.213,v,1.068,.26,1.09,'ivory')
        if(j%2===0) {
          border.bush(-side*.946,0,v,1.87,2.38,j===2?1:3)
          border.vine(-side*.307,1.939,v,3.02,1.71,-side*pi*.5)
        }
      }
    }
    for(const s of [-1,1]) {
      // Interrupted paving keeps the street and all four gate crossings clear.
      B(side*32.22,-.072,s*8.038,54.78,.161,6.15,'pavers')
      B(side*8.2,-.072,s*34.46,6.25,.159,48.182,'pavers')
      B(side*32.22,.071,s*5.13,54.87,.162,.31,'ivory')
      B(side*5.237,.079,s*32.25,.39,.167,55.12,'ivory')
      for(const u of [7.239,17.71,43.29,56.53]){
        if(s===1&&side===1&&u>16&&u<44)continue
        const w=u*side,v=s*6.335
        C(w,.22,v,.944,.42,'sandstone')
        C(w,.417,v,.974,.152,'ivory')
        palm(w,.47,v,7.911+1.851*Math.sin(u*.245+s))
        S(w,0,v,1.49,.481,1.49,null)
        S(w,.42,v,.54,7.74,.54,null)
      }
    }
    const entry=frame(0,side*56,side===1?0:pi)
    for(const k of [-1,1]){
      entry.S(k*6.43,0,0,2.14,6.617,2.39,'plaster')
      entry.B(k*6.43,1.021,0,2.288,2.192,2.599,'sandstone')
      entry.B(k*6.43,4.246,0,2.294,3.69,2.484,'mosaic')
      entry.B(k*6.43,6.344,0,2.37,.26,2.688,'ivory')
      entry.turned('cap',k*6.43,6.55,0,1.119,1.291,'bronze')
      const wing=entry.frame(k*32.556,0)
      for(const j of [-1,1]){
        const a=j*15.695
        wing.S(a,0,0,17.77,1.524,.427,'sandstone')
        wing.B(a,1.556,0,17.968,.124,.58,'ivory')
        for(let q=0;q<4;q++)wing.bush(a+j*(q-1.5)*3.92,0,2.471,2.391,1.48+Math.sin(a+q)*.735,q%3?0:1)
      }
    }
    entry.B(0,5.334,0,11.05,1.555,1.28,'plaster')
    entry.B(0,6.07,0,11.46,.204,1.674,'ivory')
    entry.B(0,4.62,0,11.24,.24,1.47,'ivory')
    entry.L(0,5.34,.67,7.48,1.001,'79   /   枫溪小镇','rust')
    entry.wire([-6.31,5.27,1.331],[6.31,5.22,1.331],1.02,.022,true)
    const v=side*49.814
    for(const i of [12,22,44.4,52.31]){
      if(i>30&&side===1)continue
      const a=side>0?-i:i
      bush(a,.02,v,2.51,1.88,i>20?2:0)
      if(i===22)turned('urn',a+1.91,0,v,.626,1.313,'plaster')
    }
  }
  const exchangeCorner=annex(8,0).point(-16,13)
  wire([exchangeCorner[0]-x,6.436,exchangeCorner[1]-z],[17.41,6.14,10.29],1.72,.036,true)
  for(let i=0;i<5;i++) {
    const u=20+i*7.29
    const v=59.131+Math.sin(i*2.9)*1.352
    for(let j=-2;j<=2;j++)bush(u+j*1.38,0,v+Math.sin(i*j)*1.416,1.28+.396*Math.cos(j*.8+i),1.141+.505*Math.sin(i+j+2),j===2?3:0)
    if(i%2===1){
      palm(u,0,v,9.22-i*.146)
      S(u,0,v,.484,7.676,.484,null)
    }
  }
}

export const courtyardCases=[[spring.x-15.8,spring.z+9.32,'行李箱'],[spring.x+9.7,spring.z-17.24,'补给箱']]
