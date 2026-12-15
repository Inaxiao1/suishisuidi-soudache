import { localFrame } from './oasis.js'
import { annex, sites } from './valley.js'
import { roof, bench } from './roof.js'
import { brace } from './industry.js'
import { boxcar, louver, skids } from './compound.js'

const pi=Math.PI, sides=[-1,1]
// Each pair shares a destination but handles different parts of its work.
// The color of the exposed steel and the entry band carries between bays.
const programs={
  '71':['采样分拣','机修棚','cement','sunset','steel','rust'],
  '72':['遥测阵列','值班中心','ivory','paint','teal','blue'],
  '74':['传动检修','电控间','ivory','safety','aluminum','gold'],
  '75':['增压车间','净水实验室','slab','paint','pearl','blue'],
  '76':['原料仓','装袋线','sage','sunset','steel','rust'],
  '77':['长途候车室','行包提取','ivory','paint','pearl','blue'],
  '80':['灌装车间','滤油间','slab','forest','teal','green'],
  '81':['货运分拨','轮胎库','slab','safety','teal','gold'],
  '82':['线路机房','备件库','sandstone','teal','forest','teal'],
}
function rack(f,type,small=false) {
  const {S,B}=f
  const tiers=small?2:3
  const len=4.38,h=tiers*.793+.268
  S(0,0,0,len,h,1.208,null)
  for(const s of sides)for(const k of sides)B(s*2.071,h*.5,k*.553,.112,h+.173,.119,'steel')
  for(let j=0;j<=tiers;j++){
    const y=.156+j*.793
    B(0,y,0,len,.087,1.226,'steel')
    B(0,y,.613,len+.014,.116,.06,'safety')
    if(j<tiers){
      for(let n=-1;n<=1;n++){
        if(j===tiers-1&&n===1&&!small)continue
        const band=n===0?'cream':'drift'
        const face=type==='lab'?'pearl':type==='power'?'forest':(j+n)%2?'wood':'canvas'
        B(n*1.32,y+.377,0,1.22,.662,.997,face)
        B(n*1.32,y+.364,.512,.478,.198,.039,'ivory')
        B(n*1.32,y+.71,0,1.244,.088,1.018,band)
        for(const k of sides)B(n*1.32+.422*k,y+.379,0,.044,.732,1.048,'rubber')
      }
    }
  }
}
function network(f,label,trim){
  const {B,S,L}=f
  for(let j=-1;j<=1;j++){
    const x=j*1.031
    S(x,0,0,1,2.371,1.19,'steel')
    B(x,1.228,.598,.849,2.096,.066,'black')
    for(let k=0;k<8;k++){
      const y=.311+k*.243
      B(x,y,.638,.81,.204,.061,k===6?trim:'steel')
      for(let m=0;m<3;m++)B(x-.309+.074*m,y+.022,.679,.048,.036,.027,(m+k+j)%4===0?'aqua':'cream')
      B(x+.151,y,.679,.299,.081,.029,'rubber')
    }
    B(x,1.167,-.635,.821,1.687,.116,'rubber')
    B(x,2.371,0,1.039,.153,1.276,trim)
  }
  B(0,2.575,0,2.512,.588,.837,'teal')
  L(0,2.563,.433,2.408,.444,label,'teal')
}
function machineryBench(f,id,trim){
  const {S,B,C,tire}=f
  if(id==='81'){
    for(let j=-1;j<=1;j++) {
      const x=1.541*j,h=j===1?3:j===0?4:5
      S(x,0,0,1.408,.38*h,1.408,null)
      for(let i=0;i<h;i++) {
        // Tires here are stacked flat on their sidewalls.
        C(x,.201+i*.386,0,.736,.378,'rubber')
        C(x,.121+i*.386,0,.759,.038,'black')
        C(x,.291+i*.386,0,.759,.038,'black')
        C(x,.389+i*.386,0,.467,.023,'black')
      }
      C(x,.386*h+.015,0,.358,.027,'steel')
    }
    return
  }
  if(id==='80'){
    S(0,.012,0,4.549,1.597,2.112,null)
    B(0,.164,0,4.648,.282,2.26,'drift')
    for(let i=-2;i<=2;i++){
      for(const k of sides){
        const x=.891*i,z=k*.514
        C(x,.922,z,.411,1.301,i%3?'forest':'pearl')
        C(x,.952,z,.415,.199,trim)
        for(const h of [.411,.799,1.221,1.565])C(x,h,z,.429,.049,'steel')
        C(x+.221,1.583,z,.094,.061,'aluminum')
      }
    }
    return
  }
  S(0,0,0,4.179,.747,1.776,'cement')
  B(0,.831,0,4.22,.188,1.82,trim)
  for(const k of sides){
    const u=k*1.579
    S(u,.836,0,.384,1.686,1.569,'steel')
    C(u,2.233,0,.743,.571,trim,'x')
    C(u+k*.337,2.233,0,.471,.193,'aluminum','x')
    for(let j=0;j<8;j++){
      const t=j*pi/4
      C(u+k*.369,2.233+.559*Math.cos(t),.559*Math.sin(t),.071,.215,'steel','x')
    }
  }
  S(0,.936,0,2.824,2.279,1.953,null)
  C(0,2.129,0,.964,2.971,'steel','x')
  for(let j=-3;j<=3;j++)C(j*.357,2.129,0,1.037,.174,j%3?'aluminum':trim,'x')
}
function waitingRoom(f,side){
  const {B,S,frame,L}=f
  for(const s of sides){
    if(!side) {
      for(let n=0;n<4;n++){
        for(const v of sides)bench(frame(s*(7.124+(n%2)*5.131),v*(1.326+Math.floor(n/2)*4.38),v>0?pi:0),3.688,false)
      }
    } else{
      const u=s*9.626
      S(u,0,0,2.592,.764,10.414,'teal')
      B(u,.788,0,2.731,.121,10.536,'steel')
      for(let i=-11;i<=11;i++) B(u,.868,.44*i,2.501,.11,.38,'rubber')
      for(let j=-1;j<=1;j++){
        const g=frame(u+.314*Math.sin(4*j),j*2.196,j*.693+.042)
        g.panel(0,1.139,0,1.126,.437,.821,j===1?'sunset':'canvas')
        for(const i of sides)g.B(i*.368,1.139,0,.05,.453,.841,'black')
        g.B(0,1.133,.46,.211,.067,.091,'black')
      }
    }
    const v=s*(side?9.612:11.427)
    for(const k of sides){
      const t=frame(k*10.336,v,s===1?pi:0)
      t.S(0,0,0,5.481,1.16,1.236,'teal')
      t.B(0,1.185,0,5.634,.144,1.497,'ivory')
      for(const j of sides){
        t.B(j*1.334,1.394,0,.139,.451,.077,'steel')
        t.B(j*1.334,1.706,0,.914,.547,.103,'black')
        t.B(j*1.334,1.713,.058,.874,.491,.023,'screen')
        t.L(j*1.334,1.712,.076,.808,.212,side?'BAG  /  17':'SOUTH  BAY','blue')
      }
      t.B(0,2.791,0,5.613,.729,.315,'paint')
      t.L(0,2.786,.169,4.588,.62,side?'行李服务   /   77':k===1?'02    东线车队':'01    海角码头','blue')
      for(const j of sides)t.B(j*2.474,1.871,0,.115,1.706,.13,'steel')
    }
    B(s*3.8,.045,0,.109,.024,side?21:25,'gold')
  }
}
function frontWall(f,opts) {
  const {a,h,title,id,side,skin,accent,sign,timber=false}=opts
  const {B,S,C,L,frame}=f
  const terminal=id==='77',lab=id==='72'||id==='82'
  const door=terminal?4.91:3.307
  const clear=side?3.117:terminal?3.892:4.532
  const trim=lab?'teal':'steel'
  for(const s of sides){
    const run=a-door,x=(a+door)*.5*s
    const lintel=terminal?3.49:side?3.04:3.782
    const bottom=terminal?.621:1.222
    S(x,0,0,run,bottom,.326,skin)
    S(x,lintel,0,run,h-lintel,.326,skin)
    B(x,bottom-.201,0,run,.291,.389,accent)
    B(x,.159,0,run,.313,.418,'cement')
    const solidLength=terminal?1.628:Math.max(2.82,run*.411)
    const open=run-solidLength
    const lx=(a-solidLength*.5)*s
    S(lx,bottom,0,solidLength,lintel-bottom,.326,skin)
    const mid=(door+open/2)*s
    B(mid,lintel-.046,0,open,.15,.573,trim)
    B(mid,bottom+.043,0,open,.112,.61,trim)
    if(lab||terminal) {
      S(mid,bottom,0,open,(lintel-bottom)*.376,.104,'glass')
      B(mid,bottom+(lintel-bottom)*.376,0,open,.092,.171,'steel')
    }
    for(let j=0;j<=4;j++){
      const u=s*(door+open*j/4)
      B(u,(bottom+lintel)*.5,0,.087,lintel-bottom,.207,trim)
    }
    if(!terminal&&side){
      for(let j=0;j<7;j++)B(mid,lintel-.111-j*.113,.18,open,.072,.311,trim,0,-.326)
    }
    for(const p of [a-.107,door+.083]){
      B(s*p,h*.499,0,.268,h,.498,trim)
    }
    if(!terminal) {
      for(let j=0;j<5;j++)B(s*(door+.158),.233+j*.361,.277,.269,.177,.072,j%2?'black':'safety',0,0,s*.215)
      B(lx,2.499,.198,2.416,1.826,.12,accent)
      L(lx,2.484,.271,2.206,1.581,id,sign)
      B(lx,3.765,.403,1.742,.111,.876,'steel')
      B(lx,3.676,.69,1.274,.106,.243,'light')
      if(!side){
        for(let j=0;j<5;j++)B(s*(door+.726+j*1.343),h-.978,.175,.097,1.775,.088,accent)
      }
    }else {
      const t=frame(x,1.16)
      t.S(0,0,0,run*.614,.554,1.289,'ivory')
      for(let i=-2;i<=2;i++)t.bush(i*.123*run,.526,0,1.271,.939,i%2?3:0)
    }
    B(s*(door+.049),clear-.024,.117,.462,.446,.842,trim)
    if(!terminal)for(let j=0;j<6;j++)B(s*(a-1.548-j*1.468),h-.657,-.204,.081,1.124,.237,trim)
    const v=terminal?3.033:1.571
    brace(f,[s*door,clear-.884,.227],[s*door,clear+.168,v],.113,'steel')
    B(s*door,clear+.17,v*.5,.109,.119,v,trim)
  }
  S(0,clear,0,door*2,h-clear,.313,trim)
  if(!terminal)for(let j=0;j<4;j++)B(0,clear+.126+j*.181,.163,2*door-.166,.153,.081,accent)
  const w=terminal?a*2+1.222:door*2+2.322
  const d=terminal?3.882:1.961
  B(0,clear+.285,d/2,w,.181,d,trim,0,.049)
  B(0,clear+.21,d,w+.136,.277,.213,accent)
  B(0,clear+.039,d*.674,w*.64,.099,.147,'light')
  B(0,h-.566,.372,9.844,1.111,.459,accent)
  L(0,h-.57,.62,9.54,.983,id+'   /   '+title,sign)
  C(door-.26,clear-.219,.446,.098,.228,'beacon')
}
function flank(f,b,h,side,skin,accent,id) {
  const {B,S}=f
  const bays=side?5:7
  const pitch=b*2/bays
  const height=side?3.108:4.293
  const open=id==='81'||id==='71'||id==='76'
  for(let j=0;j<bays;j++){
    const x=-b+(j+.5)*pitch
    const door=j===(bays-1)/2
    const closed=(j===0||j===bays-1)&&!open
    const h0=id==='77'?.664:1.044
    S(x,height,0,pitch,h-height,.321,skin)
    B(x,height+.166,0,pitch,.321,.376,accent)
    if(!door){
      if(closed)S(x,0,0,pitch,height,.287,skin)
      else {
        S(x,0,0,pitch,h0,.326,'cement')
        B(x,h0+.063,0,pitch,.125,.497,accent)
        if(!open) {
          const mid=height*.779
          B(x,mid,0,pitch,.123,.172,'steel')
          for(const s of sides) B(x+s*pitch*.251,(height+mid)*.5,0,.078,height-mid,.124,'steel')
          S(x,mid,0,pitch,height-mid,.087,'glass')
        }
        if(id==='77')f.awning(x,height-.027,.123,pitch-.11,1.621,0,'blue',.413)
      }
    }else{
      B(x,height+.071,.796,pitch+.783,.147,1.974,'teal',0,.096)
      B(x,height-.093,.629,1.621,.102,.169,'light')
      f.L(x,height+.626,.221,2.699,.499,'侧 门   /   '+id,'teal')
    }
    if(j)S(x-.5*pitch,0,0,.213,h,.481,'steel')
  }
}
export function serviceHall(api,i,side){
  const [,,,id,use]=sites[i]
  const {x,z,angle}=annex(i,side)
  const f=localFrame(api,x,z,angle)
  const {B,S,frame}=f
  const [main,sub,skin,accent,metal,sign]=programs[id]
  const terminal=id==='77'
  const lab=use==='lab'
  const a=side?15:16,b=side?11:13
  const h=(side?4.687:6.146)+(lab?.478:terminal?.276:0)
  const rise=(side?1.956:2.935)+(i%3)*.361
  B(0,-.077,0,2*a+1.4,.207,2*b+1.52,'floor')
  roof(f,a,b,h,rise,metal,accent,'steel',{monitor:!side&&!terminal,seam:terminal?'paint':'aluminum'})
  for(const k of sides){
    const front=frame(0,b*k,k<0?pi:0)
    frontWall(front,{a,h,title:side?sub:main,id,side,skin,accent,sign})
    flank(frame(a*k,0,k*pi*.5),b,h,side,skin,accent,id)
    B(k*3.619,.042,0,.093,.024,2*b,'gold')
    if(terminal)continue
    const sx=k*(a-3.998)
    for(const s of sides) {
      const bay=frame(sx,s*(b-2.521),s===1?pi:0)
      if(lab&&k===s) network(bay,'R'+id+'   /   '+(s===1?'02':'01'),accent)
      else if(!side&&use==='power'&&s===1)louver(bay,accent)
      else if(side&&(k===s||id==='80'))machineryBench(bay,id,accent)
      else rack(bay,use,s===k||side)
    }
    if(id==='81'&&!side||id==='76'&&!side){
      boxcar(frame(k*8.224,-3.177*k,k*pi/2),k===1?'sunset':'paint','SP · '+id+'  17')
    }else if(lab) {
      network(frame(7.378*k,3.077*k,-k*.5*pi),'R'+id+'   /   0'+(k>0?3:4),'paint')
      const console=frame(7.714*k,-3.471*k,-k*pi*.5)
      console.S(0,0,0,4.179,.977,1.313,'teal')
      console.B(0,1.01,0,4.369,.146,1.415,'ivory')
      for(const j of [-1,0,1]){
        console.B(j*1.301,1.597,-.31,1.138,.711,.139,'black',0,-.161)
        console.B(j*1.301,1.595,-.232,1.063,.648,.027,'screen',0,-.161)
        console.B(j*1.301,1.166,-.377,.116,.233,.137,'steel')
        console.B(j*1.301,1.109,.359,.811,.063,.337,'steel')
      }
    }else {
      machineryBench(frame(k*8.174,-k*3.5,k*.5*pi),id,accent)
      skids(api,...f.pt(k*7.929,k*3.983),'wood',angle+pi*.5,k<0)
    }
  }
  if(terminal)waitingRoom(f,side)
}
