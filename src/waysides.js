import { fishStand } from './fishery.js'
import { localFrame, lantern } from './oasis.js'
import { services,roadDistance } from './valley.js'
import { bench, roof } from './roof.js'
import { fruitCrate } from './growers.js'
import { barrow } from './market.js'
import { brace } from './industry.js'
import { stream } from './dispatch.js'
import { rescueVan } from './fleet.js'
import { fuel, relay, freightDepot, lumber } from './forecourt.js'

const pi=Math.PI, sides=[-1,1]

function cot({B,S,panel},x,z,medical){
  S(x,0,z,1.148,.697,2.459,null)
  for(const t of sides)for(const k of sides)
    B(x+t*.509,.289,z+k*.914,.072,.571,.071,'steel',0,0,.326*t)
  B(x,.559,z,1.177,.079,2.428,'steel')
  panel(x,.664,z,1.142,.161,2.382,medical?'linen':'canvas')
  panel(x,.766,z-.814,.972,.153,.511,'pearl')
  B(x,.766,z+.496,1.175,.084,1.424,medical?'paint':'forest')
}

// Both ends are open. A rolled fabric ridge covers the roof seam.
function flysheet(f,medical){
  const {B,C,S,L,wire,gable}=f
  const tone=medical?'linen':'canvas'
  const band=medical?'paint':'forest',a=3.541,b=3.014
  const h=2.37,rise=1.415
  B(0,-.054,0,7.614,.174,6.753,'drift')
  C(0,h+rise,0,.086,6.654,band,'z')
  for(const s of sides){
    S(s*a,.037,0,.095,h,2*b,tone)
    B(s*a,.263,0,.147,.45,2*b,band)
    B(s*a,1.82,0,.132,.24,2*b,band)
    B(s*a/2,h+rise/2,0,Math.hypot(a,rise)+.236,.082,6.389,tone,0,0,-s*Math.atan2(rise,a))
    gable(0,h-.033,s*b,2*a,rise+.04,.094,band)
    B(0,h+.189,s*(b+.049),5.596,.416,.111,band)
    L(0,h+.273,s*(b+.116),3.736,.551,medical?'17    /    医 疗 站':'营   地    /    17',medical?'blue':'green',s>0?0:pi)
    for(let j=-2;j<=2;j++){
      const v=j*b*.5
      C(s*a,1.204,v,.059,2.482,'aluminum')
      B(s*a*.5,h+rise*.5+.044,v,Math.hypot(a,rise)+.286,.083,.077,band,0,0,-s*Math.atan2(rise,a))
      B(s*a,1.173,v,.181,2.321,.071,band)
      if(Math.abs(j)===2){
        S(s*2.614,.046,v,1.792,2.338,.126,tone)
        C(1.713*s,1.221,v,.133,2.461,band)
        for(const y of [.419,1.922])C(1.713*s,y,v,.147,.082,'teak')
      }else if(j) {
        C(s*4.297,.271,v,.066,.557,'steel')
        wire([s*4.297,.493,v],[s*a,2.386,v],.015,.032)
      }
    }
    cot(f,s*2.482,.943,medical)
    S(s*2.492,0,-1.258,1.491,.982,.848,medical?'pearl':'wood')
    B(s*2.491,1.004,-1.258,1.616,.085,.962,'steel')
    for(let j=-1;j<=1;j++){
      C(s*2.497+j*.387,1.251,-1.359,.14,.422,j?'mint':'pearl')
      C(s*2.497+j*.387,1.496,-1.359,.121,.083,band)
    }
    if(medical){
      C(s*1.79,1.17,.256,.026,2.279,'aluminum')
      B(s*1.791,2.288,.252,.716,.06,.056,'steel')
      f.panel(s*1.558,2.049,.252,.243,.421,.113,'pearl')
    }
  }
  for(let j=-1;j<=1;j++) {
    B(0,h+.027,j*2.218,7.161,.108,.115,'steel')
    B(0,h-.105,j*2.218,1.574,.113,.197,medical?'light':'lantern')
  }
}

function clinic(f,river,i,api){
  const {B,C,S,frame,wire,pt}=f
  if(!river){
    flysheet(frame(-1.631,-2.531),true)
    rescueVan(frame(5.134,1.1,-.23))
    B(4.966,-.067,.672,4.325,.179,8.285,'floor')
    bench(frame(.273,3.633,pi),3.146)
    bench(frame(-3.832,3.707,pi),2.961)
    wire([-5.13,2.398,.392],[-4.011,4.535,4.412],.274,.027)
    S(-4.011,0,4.412,.133,4.669,.124,'steel')
    B(-4.011,4.736,4.411,.171,.206,.157,'beacon')
    return
  }
  const house=frame(.091,-2.316)
  roof(house,4.421,3.441,3.721,1.561,'teal','teak','drift',{timber:true,eaves:.814,truss:false})
  B(.091,-.055,-2.34,9.736,.171,7.733,'drift')
  for(const s of sides) {
    const u=s*4.339
    for(const k of sides){
      const v=k*3.381
      house.S(u,0,v,.28,3.831,.279,'teak')
      brace(house,[u,2.53,v],[u-1.3*s,3.661,v],.18,'wood')
      house.S(s*2.974,0,v,2.67,1.224,.168,'teak')
      house.B(s*2.976,1.254,v,2.831,.117,.199,'cream')
      for(let j=-2;j<3;j++)house.B(s*2.991+.522*j,2.536,v,.064,2.471,.064,'drift')
    }
    house.S(u,0,0,.121,1.041,6.761,'teak')
    house.B(u,2.01,0,.114,1.957,4.84,'forest')
    house.B(u,3.396,0,.156,.631,6.87,'teak')
    cot(house,u*.666,.633,true)
    const [a,b]=house.pt(s*3.126,3.608)
    api.ring?.(a,1.385,b,.526,'sunset',services[i][4]*pi/2)
    for(const k of sides){
      house.B(s*3.126,1.385+k*.523,3.608,.117,.233,.267,'pearl')
      house.B(s*3.126+k*.52,1.385,3.608,.236,.139,.268,'pearl')
    }
  }
  house.awning(0,3.334,3.416,7.066,1.61,0,'teal',.49)
  house.B(0,3.539,3.343,8.856,.259,.197,'drift')
  lantern(house,0,3.581,-.161,.174)
  for(const k of sides){
    const u=k*4.021
    S(u,0,4.221,.264,3.519,.244,'teak')
    B(u,.347,4.221,.318,.677,.316,'slab')
  }
  wire([-4.021,3.459,4.221],[4.021,3.459,4.221],.492,.026,true)
  const [u,v]=pt(-4.021,4.221)
  api.sock?.(u,5.017,v,1.76)
  C(-4.021,4.351,4.221,.081,2.169,'aluminum')
  bench(frame(.104,4.755,pi),3.981)
}

function camp(f,i){
  const {S,C,frame,B,wire}=f
  flysheet(frame(0,-2.719,.064),false)
  for(const k of sides) {
    const a=k*3.331
    bench(frame(a,3.361,-k*pi/2),3.116)
    S(4.216*k,0,4.807,.153,4.086,.14,'teak')
    C(4.216*k,4.184,4.807,.146,.344,'lantern')
    lantern(f,k*4.216,3.256,4.807,.148)
  }
  wire([-4.216,4.079,4.807],[4.216,4.079,4.807],.867,.026,true)
  S(0,0,3.61,1.584,.463,1.582,null)
  C(0,.209,3.61,.897,.394,'steel')
  C(0,.391,3.61,.828,.111,'black')
  for(let j=0;j<12;j++){
    const a=j*pi/6
    B(.914*Math.sin(a),.279,3.61+.914*Math.cos(a),.48,.51,.329,'slab',a)
    if(j%2===0) {
      const x=.33*Math.sin(a),z=3.61+.33*Math.cos(a)
      f.panel(x,.535,z,.143,.151,.923,j%4===0?'teak':'wood',a,.344)
      f.panel(.168*Math.sin(a),.585,3.61+.168*Math.cos(a),.151,.159,.593,'rubber',a,.344)
    }
    B(.271*Math.sin(a*2.17),.47,3.61+.28*Math.cos(a*2.17),.196,.121,.272,j%2?'steel':'black',a*.63,.221)
  }
  C(0,.433,3.61,.433,.041,'coral')
  for(let j=0;j<12;j++)B(.281*Math.sin(j*1.131),.522,3.61+.234*Math.cos(j*1.131),.093,.034,.068,'beacon')
  const a=frame(i===19?3.21:-3.21,6.581)
  a.S(0,0,0,2.613,.838,1.121,'wood')
  a.B(0,.881,0,2.63,.136,1.193,'drift')
  for(const k of sides) {
    a.B(.598*k,1.194,-.13,.863,.531,.68,'canvas')
    a.B(.598*k,1.269,-.13,.896,.1,.729,'teak')
  }
}

function market(f,i){
  const {frame,B,S,C,wire,awning,turned}=f
  const tone=i===7?'rust':i===13?'teal':i===10?'gold':'blue'
  B(0,-.056,.298,15.49,.166,14.51,'pavers')
  for(const s of sides){
    const u=s*3.177
    for(const k of sides){
      const x=u+2.545*k
      S(x,0,-2.932,.177,3.817,.196,'teak')
      B(x,.532,-2.932,.331,1.057,.354,'sandstone')
      C(x,3.331,-2.932,.164,.128,'bronze')
      S(x,0,1.011,.157,2.966,.151,'teak')
      brace(f,[x,1.976,1.011],[x,2.866,-.612],.118,'teak')
    }
    B(u,3.73,-2.978,5.541,.199,.216,'drift')
    B(u,2.991,.986,5.51,.166,.166,'teak')
    awning(u,3.839,-2.929,5.423,4.016,0,s===1?tone:'teal',.773)
    awning(u,3.819,-2.95,5.423,1.512,pi,tone,.541)
    const counter=frame(u,.252)
    if(i===14)fishStand(counter,s)
    else if(s===1||i===7)barrow(counter,'teal',i%2)
    else {
      counter.S(0,0,0,4.213,.963,1.592,'teak')
      counter.B(0,.968,0,4.319,.113,1.642,'ivory')
      for(let j=-1;j<=1;j++)fruitCrate(counter,j*1.323,1.019,.239,j===1?'redfruit':'citrus',j+i)
    }
    wire([u-2.637,2.924,1.11],[u+2.637,2.924,1.11],.253,.017,true)
    S(6.201*s,.03,3.516,.197,3.18,.187,'teak')
    turned('tent',6.201*s,2.726,3.516,1.824,1.148,s===1?'rust':'teal')
    C(6.201*s,3.383,3.516,.081,1.27,'bronze')
    S(6.201*s,.036,3.516,1.362,.856,1.136,'drift')
    for(const j of sides)turned('urn',6.201*s+j*.448,.893,3.516,.197,.589,'ivory')
  }
  bench(frame(0,5.177,pi),3.316)
}


export function wayside(api,i){
  const [x,z,label,kind,q]=services[i]
  const f=localFrame(api,x,z,q*pi/2)
  const {B,C,S,pt,L,palm,bush,grass,tree}=f
  const rand=stream(i*48171+16871)
  const wood=['camp','timber','market','river'].includes(kind)
  const shade=wood?'teak':'teal'
  const hue=kind==='clinic'?'blue':kind==='market'?'wood':kind==='fuel'?'rust':wood?'green':'teal'
  if(kind==='camp'){
    camp(f,i)
    api.hearth?.(...pt(0,3.61))
  }
  else if(kind==='fuel')fuel(f,i)
  else if(kind==='freight')freightDepot(api,f,i,i===1?'sunset':'paint')
  else if(kind==='market')market(f,i)
  else if(kind==='timber')lumber(f,i)
  else if(kind==='relay')relay(f,i)
  else clinic(f,kind==='river',i,api)
  // The fascia faces the nearest road. Keep both diagonal cache positions
  // free, regardless of whether the approach is north-south or east-west.
  const h=wood?2.782:kind==='fuel'?3.511:3.864
  const sign=f.frame(-3.264,7.847,(rand()-.5)*.351)
  for(const k of sides) {
    const u=k*1.728
    sign.S(u,0,0,.201,h+.593,.214,shade)
    sign.B(u,.256,0,.363,.519,.354,'slab')
    sign.B(u,h-.972,0,.214,.222,.257,'gold')
    sign.L(0,h,k*.151,4.837,.957,'R '+String(i+1).padStart(2,'0')+'   /   '+label,hue,k<0?pi:0)
  }
  sign.B(0,h,0,5.101,1.14,.252,shade)
  sign.B(0,h+.596,0,5.284,.139,.674,shade,0,.134)
  sign.B(0,h+.534,.259,2.918,.093,.132,'lantern')
  const native=z< -80||x< -280
  for(const s of sides) {
    const u=s*(kind==='fuel'?10.509:8.448),v=s*2.17+(rand()-.5)*2.441
    const [a,b]=pt(u,v)
    if(roadDistance(a,b)<6.486)continue
    if(native)tree(u,0,v,6.29+rand()*3.95,.791)
    else palm(u,0,v,6.467+3.318*rand())
    S(u,0,v,.411,6.19,.418,null)
    for(let j=0;j<6;j++){
      const tx=u+.769*Math.sin(j*2.887),tz=v+.62*(j-2)
      if(j%2)bush(tx,0,tz,1.17,.689+rand()*.778,wood&&j%3===0?2:0)
      else grass(tx,0,tz,1.328,.466+.33*rand())
    }
    for(let j=-3;j<=3;j++) {
      const v=-7.867+rand()*.277
      grass(2.511*j+.236*s,0,v,.86+rand()*.89,.316+.46*rand())
    }
  }
}
