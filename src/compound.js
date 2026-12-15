import { localFrame } from './oasis.js'
import { sites, annex } from './valley.js'
import { freightTruck, coach } from './fleet.js'
import { stream } from './dispatch.js'

const sides=[-1,1],pi=Math.PI
const signposts=[
  ['北岭观测站  ↗','峡谷中继台  ↑'],
  ['北岭隧道  ↖','西溪  /  水库  ↗'],
  ['北岭山口  →','检修桥  ↗  水库'],
  ['北岭山口  ←','枫溪小镇  ↑'],
  ['风电基地  ↑','东线车队  ↑'],
  ['枫溪小镇  ↑','沙洲农场  ↑'],
  ['东线车队  ↑','海角码头  ↑'],
  ['石英工厂  ↑','南湾客运站  ↑'],
  ['风电基地  ↑','石英工厂  ↑'],
  ['峡谷中继台  ↑','西溪南桥  ↖'],
  ['东湖泵站  ↑','沙洲农场  ↗'],
  ['山口矿场  ↑','西岭油库  ↑'],
]
function entrance(f,i,k){
  const {B,C,S,L,wire}=f
  const [,,name,id,,color,kind]=sites[i]
  const publicSite=kind==='village'||kind==='farm'
  const posts=publicSite?'teak':'teal'
  const peak=publicSite?5.21:5.746
  const gate=publicSite?6.387:6.04
  for(const side of sides){
    const x=side*gate
    S(x,0,0,1.116,1.51,1.306,publicSite?'sandstone':'slab')
    S(x,1.51,0,.567,peak-.481,.72,posts)
    B(x,1.562,0,1.221,.17,1.392,'ivory')
    B(x,peak-.053,0,.744,1.858,.838,posts)
    B(x,peak+.593,0,.886,.175,1.04,'ivory')
    B(x,peak+.877,0,.241,.278,.211,'bronze')
    C(x,peak+1.134,0,.14,.353,'beacon')
    for(let j=0;j<4;j++)B(x,.219+j*.34,.676,1.051,.166,.071,publicSite?'teak':j%2?'gold':'teal')
    if(publicSite){
      B(x-side*.94,peak-1.42,0,.278,2.58,.282,posts,0,0,-side*.837)
    }else{
      for(const s of sides){
        B(x+side*.37,peak*.5,s*.287,.119,peak,.104,'steel')
        B(x,peak-.826,s*.534,.672,.215,.477,'steel')
        B(x,peak-.95,s*.728,.517,.114,.268,'light')
      }
    }
    for(const v of [-2.11,2.11]){
      C(x,.562,v,.143,1.125,posts)
      C(x,.724,v,.148,.421,publicSite?'cream':'safety')
    }
  }
  B(0,peak,0,gate*2,1.554,.682,posts)
  B(0,peak+.82,0,2*gate+1.47,.184,1.287,color)
  B(0,peak-.817,0,2*gate+.6,.138,.896,'steel')
  for(let j=-2;j<=2;j++){
    B(j*2.576,peak+.724,.643,.074,.121,.71,'steel')
    B(j*2.576,peak+.656,.947,.479,.137,.26,'steel',0,.453)
    B(j*2.576,peak+.569,.902,.386,.061,.131,'light',0,.453)
  }
  L(0,peak,.372,9.13,1.365,id+'   /   '+name,color)
  L(0,peak,-.375,9.67,1.365,signposts[i][k===1?1:0],'green',pi)
  if(publicSite) {
    wire([-gate,peak+.498,.683],[gate,peak+.438,.683],1.925,.017,true)
    for(const s of sides)B(0,peak+1.153,s*.711,2*gate+2.192,.183,1.681,'teal',0,s*.487)
  }
}

export function boxcar(frame,hue='paint',code='BN   17  6421'){
  const {B,S,L,C}=frame
  S(0,0,0,6.06,2.545,2.43,hue)
  for(const k of sides){
    for(let j=-10;j<=10;j++)B(j*.275,1.277,1.216*k,.117,2.379,.088,hue)
    B(0,.133,1.231*k,6.09,.14,.154,'steel')
    B(0,2.483,1.221*k,6.09,.14,.169,'steel')
    B(2.077*k,2.024,1.274*k,1.416,.473,.066,'pearl')
    L(2.077*k,2.029,1.322*k,1.373,.407,code,'teal',k<0?pi:0)
    B(2.977*k,1.315,1.174*k,.136,2.677,.198,'steel')
    B(2.977*k,1.315,-1.174*k,.136,2.677,.198,'steel')
    B(k*3.059,1.333,0,.085,2.461,2.37,hue)
    for(const j of [-.92,-.331,.331,.92]){
      C(k*3.132,1.293,j,.04,2.323,'aluminum')
      B(k*3.176,1.054,j,.068,.07,.275,'steel')
    }
  }
  for(let j=-9;j<=9;j++)B(.293*j,2.562,0,.119,.046,2.372,hue)
}
export function louver({S,B,L,C},paint){
  S(0,0,0,3.687,1.658,1.53,'steel')
  B(0,.971,0,3.786,1.383,1.58,paint)
  B(0,1.686,0,3.87,.141,1.712,'aluminum')
  for(const s of sides){
    B(1.775*s,.967,0,.121,1.462,1.64,'steel')
    B(.619,.997,.813*s,1.953,.967,.118,'rubber')
    for(let j=-4;j<=4;j++) B(.619,.986+.097*j,.89*s,1.881,.051,.096,'steel',0,-.224*s)
    B(-1.051,1,.796*s,1.075,.898,.074,'steel')
    B(-1.051,1.161,.844*s,.795,.284,.038,'black')
    for(let j=0;j<4;j++)B(-1.315+.171*j,.89,s*.878,.083,.086,.073,j?'ivory':'beacon')
  }
  C(1.328,1.927,0,.086,.571,'steel')
  C(1.328,2.213,0,.134,.094,'aluminum')
  L(-1.041,.661,.862,.831,.211,'AUX  /  48','gold')
}
export function skids(api,x,z,hue,angle,tall){
  const {B,S,panel}=localFrame(api,x,z,angle)
  // Two separate pallet loads let a player see over one and pass behind the other.
  for(const k of sides){
    const u=k*1.16,h=k===1&&tall?2.221:1.097
    S(u,0,0,2.14,h,1.674,null)
    for(const v of [-.673,0,.673])B(u,.082,v,2.142,.158,.182,'drift')
    B(u,.172,0,2.22,.065,1.751,'teak')
    if(tall&&k>0){
      panel(u,.21+(h-.22)*.5,0,2.04,h-.22,1.602,'canvas')
      B(u,.336,0,2.05,.156,1.638,hue)
      for(let j=0;j<6;j++) B(u,.661+j*.251,0,2.071,.047,1.626,'canvas',0,0,.04*Math.sin(j))
    }else{
      for(const j of sides){
        B(u+j*.497,.619,0,.981,.817,1.592,hue)
        B(u+j*.497,1.056,0,1.003,.121,1.61,'wood')
        for(const t of sides)B(u+j*.497,.759,t*.8,.429,.23,.027,'ivory')
      }
    }
    for(let i=-1;i<=1;i++)B(u+i*.771,h*.5+.089,0,.049,h-.083,1.698,'rubber')
  }
}
function rest(f,hue,publicSite){
  const {B,S,L,bush,awning}=f
  B(0,-.071,0,6.774,.184,5.5,publicSite?'pavers':'floor')
  for(const s of sides){
    const u=s*2.541
    S(u,0,1.34,.212,3.222,.228,'steel')
    B(u,2.819,.446,.14,.118,2.659,'steel')
    B(u,2.647,.941,.18,.167,1.287,'steel',0,.682)
    B(u,1.477,1.34,.262,.318,.286,hue)
    B(u,1.891,.094,.104,1.227,2.818,'glass')
    B(u,1.045,.094,.107,.468,2.834,hue)
    B(u,.519,.094,.114,.134,2.856,'steel')
    for(const v of [-1.271,.21,1.418]) B(u,.932,v,.075,1.857,.069,'steel')
    bush(s*3.033,0,1.294,.962,.971,s<0?2:0)
  }
  S(0,0,1.329,4.974,2.739,.153,null)
  B(0,1.531,1.325,4.964,2.337,.177,'glass')
  for(const s of sides) {
    B(s*1.246,.553,1.313,2.469,.667,.191,hue)
    B(s*.741,1.782,1.32,.104,2.186,.238,'steel')
  }
  for(let j=0;j<4;j++)B(-1.348,.456,.597+j*.134,1.72,.065,.125,'teak')
  for(const k of sides)B(-1.348+.67*k,.231,.801,.123,.464,.38,'steel')
  S(-1.348,0,.804,1.722,.496,.562,null)
  B(0,2.952,.283,5.798,.237,3.079,hue,0,.056)
  B(0,2.829,-.602,1.586,.088,.219,'light')
  B(0,2.661,-1.195,5.803,.529,.141,'steel')
  L(0,2.658,-1.291,3.082,.426,publicSite?'环线   /   站 台':'人员接驳   /   T17','teal',pi)
  if(publicSite)awning(0,3.1,-1.134,5.61,1.212,pi,'mint',.315)
}
function apron(api,i,side,heavy){
  const {x,z,angle}=annex(i,side)
  const f=localFrame(api,x,z,angle)
  const {B}=f
  const b=side?11:13
  for(const v of sides){
    const extension=side?3.11:4.87
    const pad=b+extension*.5
    B(0,-.072,pad*v,13.17,.171,extension,heavy?'floor':'pavers')
    for(let k=-1;k<=1;k+=2){
      B(k*3.276,.027,pad*v,.108,.031,extension,'cream')
      for(let j=0;j<3;j++)B(k*4.993,.033,(b+1.281+j*.677)*v,1.367,.023,.328,'gold',.467*k*v)
    }
  }
}
export function compound(api,i) {
  const [x,z,name,id,use,hue,kind]=sites[i]
  if(id==='79')return
  const f=localFrame(api,x,z)
  const {frame,B,S,bush,grass,wire,C}=f
  const s=i%2?1:-1
  const publicSite=['ward','market','office'].includes(use)
  const green=publicSite||kind==='radio'||kind==='wind'
  const paved=publicSite?'pavers':'floor'
  const pick=stream(933+i*12345)
  const southern=(x>210||z>40)&&id!=='74'
  function plant(u,v,tall,flower=0){
    if(tall>0){
      if(southern&&pick()>.19)f.palm(u,0,v,tall)
      else api.tree?.(x+u,0,z+v,tall,green&&z<-280?.85:.398)
      S(u,0,v,.461,tall,.461,null)
    }
    for(let j=0;j<4;j++) {
      const k=pick()*.739+.694
      const a=u+Math.cos(j*2.398)*k,b=v+Math.sin(j*2.398)*k
      if(j%3===0)bush(a,.009,b,k*.927,.61+.76*pick(),j?0:flower)
      else api.grass?.(x+a,0,z+b,1.17,.487+pick()*.168)
    }
  }
  for(const k of sides){
    entrance(frame(0,k*56,k>0?0:pi),i,k)
    for (const j of sides) {
      const wall=frame(34*j,56*k,k>0?0:pi)
      if((i+(j===1?1:0)+(k===1?1:0))%3!==1){
        const h=publicSite?1.383:2.238
        wall.S(0,0,0,43,h,.39,publicSite?'sandstone':'cement')
        wall.B(0,h+.07,0,43.27,.15,.56,hue)
        for(let t=-3;t<=3;t++){
          wall.B(7.062*t,h/2,0,.465,h+.086,.57,publicSite?'teak':'slab')
          wall.B(7.062*t,h+.186,0,.614,.198,.684,publicSite?'teak':'ivory')
          if((t+i)%3===0)wall.vine(t*7.04,h+.26,-.245,3.14,1.337,pi)
        }
        if(!publicSite)for(const k of [-1,1])wall.B(k*10.283,h*.38,0,20.25,.175,.419,hue)
      }
      if(k===s||i%3===1){
        const u=61*k,v=j*31
        S(u,0,v,.39,publicSite?1.39:2.21,38,publicSite?'sandstone':'cement')
        B(u,publicSite?1.44:2.32,v,.56,.19,38,hue)
        for(let q=-2;q<=2;q++) B(u,1.087,v+9.374*q,.532,publicSite?1.476:2.454,.574,'slab')
      }
      if(!(j===-s&&k===1&&kind==='bus')) {
        plant(56.832*j,34.386*k,8+pick()*5.19,southern?1:0)
        plant(55.776*j,28.188*k,5.38+pick()*3.72,green?3:0)
      }
      if(id!=='77'&&id!=='81'||j===s||k<0)plant(51.21*j,50.711*k,7.6+pick()*4.81,green?2:0)
      plant(9.16*j,54.09*k,5.57+pick()*3.5,southern?1:0)
      if(k<0&&j===s)plant(44.11*j,-10.231,7.34+3.42*pick(),publicSite?3:0)
    }
    for(let j=-2;j<=2;j++){
      const a=60*k,b=j?j*23:6.7
      C(a,4.53,b,.109,9.081,'steel')
      C(a,.779,b,.203,1.55,'cement')
      B(a-k*1.32,9,b,2.85,.11,.31,'steel')
      B(a-k*2.2,8.89,b,1.42,.14,.38,'light')
      if(j<2)wire([a,8.97,b],[a,8.97,j===-1?6.7:(j+1)*23],.83,.027)
    }
    // Roadside reserve and rain drains. A clear aisle remains at every gate.
    B(k*6.942,-.084,-28,3.284,.178,43.64,paved)
    B(k*6.942,-.084,27,3.284,.177,41.61,paved)
    for(let j=-2;j<=2;j++){
      const u=5.463*k,v=18.683*j
      if(j===0)continue
      B(u,.031,v,.42,.042,1.914,'steel')
      for(let n=-4;n<=4;n++)B(u,.056,v+n*.199,.321,.016,.112,'rubber')
    }
  }
  apron(api,i,0,!green)
  apron(api,i,1,!green)
  // Keep the south cache in reach of both approaches. Each landmark
  // provides a different backdrop from its deployment point.
  if(publicSite)rest(frame(-9,47),hue,publicSite)
  else if(kind==='quarry'||kind==='bus'){
    const sign=id==='81'?-1:1
    skids(api,x-9,z+2.328*sign+47,hue,-.089,false)
    B(-9,-.066,47,7.51,.176,6.881,'floor')
    plant(-12.811,44.756,0,0)
    if(kind==='bus'){
      const v=41.08
      S(-8.11,0,v,2.907,1.421,1.69,null)
      api.asset('portable_generator',x-8.11,0,z+v,2.61,0)
      plant(-6.814,35.69,7.43,1)
    }
  }else{
    if(kind==='tanks') {
      for(let j=0;j<3;j++){
        C(-11.452+j*1.082,.588,49.29,.447,1.167,j===1?'cream':hue)
        C(-11.452+j*1.082,1.168,49.29,.456,.062,'steel')
        C(-11.452+j*1.082,.548,49.29,.452,.133,'steel')
      }
      S(-10.366,0,49.29,3.179,1.219,.931,null)
      plant(-12.422,51.11,0)
    }else{
      api.asset('power_box_01',x-8.51,1.121,z+1.129+47,3.435,pi)
      S(-8.507,0,48.223,1.562,2.212,.643,'steel')
      louver(frame(-9.136,50.12),'pearl')
      plant(-11.631,49.217,0,0)
    }
  }
  if(green&&kind!=='bus'){
    for(const k of sides){
      const u=10.286*k
      plant(u,-11.177,7.55+pick()*2.244,publicSite?1:3)
      plant(k*49.521,-11.231,5.97+pick()*4,publicSite?3:0)
    }
  }
  if(!green||id==='81'){
    const u=s*49.638
    const paint=id==='80'||id==='75'?'forest':id==='81'?'paint':'sunset'
    B(u,-.083,-28.8,13.131,.189,37.268,'road')
    freightTruck(frame(u,-29.121,.11*s),'pearl',paint,'CQ · '+id+'7',kind==='tanks'?'liquid':'dry')
    for(const k of sides)B(u+k*2.406,.037,-28.42,.128,.036,16.25,'cream')
    boxcar(frame(s*49.876,39.427,pi/2),paint)
    skids(api,x+u,z+30.949,hue,-.046,true)
  }else if(id==='77'){
    B(s*49.931,-.091,-29,13.33,.206,36.933,'road')
    coach(frame(s*49.97,-29.73,-.09),'forest','海角  /  直达','S · 8158')
    boxcar(frame(s*49.876,40.572), 'paint')
  }else{
    for(const k of sides){
      plant(47*s,-28+k*9.644,9.392+pick()*1.832,3)
      plant(51*s,35+k*6.662,8.024+pick()*1.43,0)
    }
    louver(frame(s*48.96,-28.225,s*pi/2),'forest')
  }
  if(i%3===0||kind==='bus')skids(api,x-22*s,z-8.827,hue,-.125*s,true)
  else louver(frame(-23*s,-9.168),i%2?'forest':'paint')
  if(i%2===1||id==='81')skids(api,x+26*s,z+10.938,hue,.034,false)
  else louver(frame(27*s,10.619,pi),'steel')
  if(kind!=='farm'&&kind!=='village'){
    louver(frame(-s*12.241,23.794,pi*.5),id==='74'?'pearl':'forest')
    plant(-s*12.918,30.973,6.3+pick()*3.154,southern?1:0)
  }
  if(kind==='bus') {
    B(13.248,-.079,31.343,6.486,.184,38.201,'floor')
    for(const u of [27,42,53])plant(u,9.512,8.126+pick()*2.274,1)
  }
  if(kind==='wind'||kind==='radio'){
    skids(api,x-15.221*s,z+39.68,'steel',.089,true)
    louver(frame(-42.407*s,14.287,pi),'pearl')
  }
}
