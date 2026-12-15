// Public transport infrastructure at the rim. The G portal and the west
// weighbridge share the dispatch cycle. H reports a live load on both faces.
const pi=Math.PI
export function isApproach(x,z) {
  return (Math.abs(x-118)<29 && z< -437) ||
    (x< -480 && Math.abs(z+209)<19) ||
    (Math.abs(x-471)<19 && Math.abs(z-313)<19)
}
export const boards=[
  ['G',118,6.94,-449.02,7.72,1.24,0],
  ['F',-483.2,5.46,-209,8.41,1.24,pi/2],
  ['H',471,4.48,319.48,7.76,1.18,0],
  ['H',471,4.48,306.52,7.76,1.18,pi],
]

export function passes(api){
  tunnel(api)
  quarry(api)
  scale(api)
}
function tunnel({B,C,L,S,scan,tree,bush}) {
  const x=118,face=-450
  function roll(z,depth,r,t,m,segments=29,from=-pi*.5,to=pi*.5) {
    const angle=(to-from)/segments
    const width=2*Math.tan(angle*.5)*(r+t*.49)
    for(let j=0;j<segments;j++){
      const a=from+angle*(j+.5)
      const u=x+(r+t*.5)*Math.sin(a),v=3.21+(r+t*.5)*Math.cos(a)
      B(u,v,z,width+.082,t,depth,m,0,0,-a)
    }
  }
  for(const s of [-1,1]){
    S(x+s*8.54,-.22,-465,4.39,12.19,30.41,'slab')
    S(x+s*12.14,-.29,-452,3.74,14.15,6.85,'cement')
    B(x+s*12.14,13.97,-452,4.23,.44,7.71,'steel')
    for(let i=0;i<5;i++){
      const u=x+s*12.14
      B(u,1+i*.72,-448.46,3.62,.28,.28,i%2?'steel':'gold')
      B(u,5+i*1.56,-448.55,3.62,.04,.3,'steel')
    }
    L(x+s*12.14,7.47,-448.32,2.86,2.41,'G','green')
    B(x+s*6.31,1.18,-465,.13,.74,30,'gold')
    B(x+s*6.29,.66,-465,.13,.23,30,'black')
    B(x+s*6.18,.22,-465,.47,.44,30,'cement')
    B(x+s*6.12,2.39,-465,.13,.13,29.7,'steel')
    for(let j=0;j<14;j++){
      const z=-450.65-j*2.16
      B(x+s*6.28,2.91,z,.129,5.79,.132,'steel')
      B(x+s*6.09,1.18,z,.089,.32,.26,'light')
      B(x+s*5.84,4.74,z,.12,.13,1.31,j%5?'light':'aqua')
      if(j%3===1)B(x+s*5.77,2.67,z,.44,.76,.81,'rust')
    }
    for(let j=0;j<3;j++)C(x+s*(4.47-j*.382),6.63+j*.34,-465,.14,28.8,j===0?'rust':'steel','z')
    for(let j=0;j<3;j++) {
      const a=x+s*(13.6+j*4.78),b=-459-6.39*j
      const w=9+j*3.6,h=17.7+4.77*j,d=24
      S(a,-1,b,w*.91,h*.86,d*.86,null)
      scan?.('namaqualand_cliff_01',a,-2,b,w,h,d,pi*(s>0?0:1),-1,310)
      scan?.('namaqualand_boulder_04',a,-.56,-447-j*2.7,5+j*1.81,3.2+j,4.28+j*1.67,j,-1,148)
      tree?.(x+s*(13.5+6*j),0,-442+2.76*j,7.47+j*2.67,.81)
      S(x+s*(13.5+6*j),-.2,-442+2.76*j,.46,9.8,.46,null)
      for(let t=0;t<5;t++)bush?.(a+s*Math.sin(t*1.5)*2,0,-444+j+.63*t,1.4,.65+.85*Math.abs(Math.sin(t+j)),j===2?1:0)
    }
  }
  // Cross-section is continuous through to the inset terminal shutter.
  S(x,9.27,-465,15.01,4.32,29.9,'slab')
  for(const [z,w,r,t,m] of [[-465,30,6.21,.54,'slab'],[-450.41,1.06,6.06,1.43,'cement'],[-449.82,.33,6.02,.3,'steel']])roll(z,w,r,t,m)
  for(let i=0;i<6;i++)roll(-451.2-5.4*i,.334,5.99,.33,i%2?'cement':'steel',19)
  S(x,0,-479.62,12.6,9.33,.46,'steel')
  for(let i=0;i<34;i++)B(x,.17+i*.254,-479.29,12.19,.237,.25,i%7?'teal':'black')
  L(x,3.83,-479.11,8.15,1.17,'北 岭   /   换 乘 区','blue')
  for(let j=0;j<3;j++){
    const a=x+(j-1)*3.05
    C(a,8.04,-462,.82,4.78,'steel','z')
    C(a,8.04,-459.58,.73,.1,'black','z')
    C(a,8.04,-459.48,.21,.14,'cream','z')
    for(let k=0;k<6;k++)
      B(a+.41*Math.sin(k*pi/3),8.04+.41*Math.cos(k*pi/3),-459.46,.24,.55,.096,'teal',0,0,-k*pi/3-.34)
  }
  B(x,10.99,-449.72,22.44,1.68,1.04,'teal')
  L(x,11.01,-449.16,16.92,1.44,'北 岭 隧 道     /     NORTH    RANGE','teal')
  B(x,12.06,-449.76,22.27,.29,1.57,'cream')
  B(x,6.94,-449.55,7.94,1.49,.89,'black')
  for(const d of [-1,1]){
    B(x+d*2.85,8.43,-449.56,.096,2.13,.18,'steel')
    B(x+d*8.21,4.96,-449.76,2.86,9.9,1.26,'cement')
    for(let i=0;i<5;i++)B(x+d*7.48,.44+i*.65,-449.03,1.43,.25,.13,'gold',0,0,-d*.33)
  }
  for(let i=0;i<6;i++) {
    const z=-450.14-5*i
    B(x,8.97,z,4.97,.119,.21,'light')
    B(x,8.99,z-.18,5.02,.17,.1,'steel')
  }
  for(const [a,z,w,h] of [[118,-466,32,15.27],[123,-478,35,17.83],[105,-476,19,18.86]]){
    scan?.('namaqualand_cliff_01',a,13.447,z,w,h-2.751,27,.06,-1,360)
    scan?.('namaqualand_boulder_04',a,12.63,z+7,w*.79,h*.63,19,.17,-1,320)
  }
  for(let j=0;j<7;j++) {
    const a=103+j*4.6
    tree?.(a,22+Math.cos(j)*1.4,-470+3*Math.sin(j*3),6+j%4,.79)
  }
}
function quarry({B,C,L,S,scan,bush}){
  const x=-490,z=-209
  for(const s of [-1,1]){
    const v=z+s*6.89
    S(x-3,0,v,22.9,.43,.62,'slab')
    for(let j=0;j<4;j++) {
      const u=-484-j*6.39
      S(u,0,v,.54,6.65,.61,'steel')
      for(let k=0;k<5;k++)B(u,.32+k*.4,v,.562,.23,.65,'gold')
      B(u,6.63,z,.41,.49,15.6,'steel')
      B(u,6.22,z+s*3.44,.8,.15,3.98,'light')
      B(u,5.92,v-s*.69,.26,2.28,.31,'steel',0,-s*.73)
    }
    B(x-3,6.67,v,23.62,.34,.41,'rust')
    B(x-3,7.47,v,23.52,.16,.36,'steel')
    for(let j=0;j<16;j++)B(-482.56-j*1.43,7.09,v,1.69,.13,.13,'steel',0,0,j%2?.43:-.43)
    B(x-4,.015,z+s*1.49,19,.04,.61,'checker')
    for(let i=0;i<7;i++){
      const u=-505-i*3.8
      B(u,1.03,z+s*5.58,.14,2.08,.12,'steel')
      B(u,1.06,z+s*5.58,3.91,.23,.16,i%2?'cream':'gold')
    }
  }
  B(x-3.32,7.59,z,24.57,.24,16.94,'rust')
  B(-481.03,7.21,z,.47,1.31,16.92,'gold')
  L(-480.72,7.19,z,12.79,1.01,'F     /     采 石 公 路     01','rust',pi/2)
  B(-483.89,5.47,z,1.17,1.47,8.85,'black')
  for(const s of [-1,1])B(-483.88,6.31,z+s*3.51,.18,1.56,.14,'steel')
  S(-494.14,0,-218.48,8.7,3.54,4.15,'slab')
  B(-494.14,2.31,-218.48,8.81,1.46,4.31,'glass')
  B(-494.14,3.64,-218.48,9.91,.22,5.4,'teal')
  for(let i=-2;i<=2;i++)B(-494.14+i*1.86,2.32,-216.24,.104,1.54,.132,'cream')
  L(-494.14,1.08,-216.31,6,.63,'车辆称重   /   SCALE','rust')
  for(const s of [-1,1]){
    const a=-516.3,b=z+11.23*s
    S(a,-.6,b,12.23,10.1,8.16,'cement')
    for(let j=0;j<8;j++)B(a+6.18,.6+j*1.17,b,.3,.13,8.4,'steel')
    for(let i=0;i<2;i++){
      const q=a+i*6.21
      C(q,13.31,b,2.41,9.32,'rust')
      C(q,17.91,b,2.69,.44,'steel')
      C(q,15.26,b,2.45,1.22,'cream')
    }
    B(-513.2,18.18,b,12.7,.45,.73,'steel')
    for(const d of [-1,1])B(-513.2+4.88*d,17.49,b,.24,1.37,.44,'steel')
    scan?.('namaqualand_cliff_01',-524,-2,b+s*6.8,16.9,17.24,15.3,1.59,-1,346)
    for(let i=0;i<5;i++)bush?.(a+6.86,0,b+Math.sin(i)*2,1.22,.64+i*.11)
  }
  for(const u of [-518,-513]){
    B(u,9.3,z,.41,.66,22.2,'steel')
    B(u,12.31,z,.4,.41,22.7,'steel')
    for(let j=0;j<11;j++)B(u,10.81,z-10.42+j*2,.24,3.62,.27,'gold',0,j%2?.61:-.61)
  }
  B(-515.5,10.74,z,5.1,.37,23.28,'rust')
  B(-515.5,12.67,z,5.91,.25,23.44,'teal')
  for(let j=0;j<6;j++){
    const u=-520-j*1.31
    S(u,0,z+sweep(j),.27,7.4,.48,'steel')
  }
  function sweep(j){return j%2?5.32:-5.32}
  S(-527,0,z,.39,7.4,11.26,'teal')
  for(let i=0;i<15;i++)B(-526.7,.21+i*.48,z,.38,.32,11.32,'steel')
  L(-526.46,4,z,6.74,1.14,'西 线    /    通 勤 车','gold',pi/2)
}
function scale({B,C,L,S,palm,bush}){
  const x=471,z=313
  for(const s of [-1,1]){
    const u=x+s*6.8
    for(const d of [-1,1]){
      const v=z+d*5.7
      S(u,0,v,.47,6.26,.48,'teal')
      B(u,1,v,.55,1.46,.55,'gold')
      B(u,5.46,v-d*.82,.31,2.45,.28,'teal',0,-d*.79)
    }
    B(x,6.21,z+s*5.85,15.43,1.37,.79,'teal')
    L(x,6.28,z+s*6.28,12.46,1.16,'H    /   南湾驿站   ·   轻装','green',s>0?0:pi)
    B(x,4.48,z+s*6.19,8.08,1.4,.52,'black')
    for(const d of [-1,1])B(x+d*3.41,5.29,z+s*6.19,.13,.86,.16,'steel')
    B(u,5.91,z,.36,.67,13.55,'teal')
    B(x+s*3.65,6.97,z,7.89,.31,14.15,'cream',0,0,-s*.11)
    B(x+s*3.65,5.99,z,.62,.22,9.4,'light')
    B(x+2.3*s,.021,z,.14,.022,6.4,'gold')
  }
  B(x,-.08,z,4.52,.19,6.66,'checker')
  for(const s of [-1,1]){
    const cx=x+s*11.38
    S(cx,0,z,4.61,1.32,8.4,'slab')
    B(cx,1.36,z,4.91,.21,8.9,'steel')
    B(cx,3.67,z,5.41,.31,9.27,'teal')
    for(const d of [-1,1])for(const a of [-1,1])B(cx+d*1.98,2.41,z+a*3.94,.22,2.68,.22,'teal')
    for(let j=-2;j<=2;j++){
      B(cx,1.77,z+j*1.53,1.72,.63,1.38,j%2?'cream':'wood')
      B(cx,1.82,z+j*1.53,1.81,.72,.16,'gold')
    }
    L(cx-s*2.34,.85,z,6.11,.79,'随身物资    ≤   12 kg','teal',-s*pi/2)
    for(const k of [-1,1]){
      const a=cx+s*k*1.56,b=z+k*9
      S(a,-.44,b,.58,10,.58,null)
      palm?.(a,0,b,8.5+s*1.54)
      for(let j=0;j<4;j++)bush?.(a+Math.cos(j),0,b+Math.sin(j),1,.74+.09*j,j%3)
    }
  }
}
