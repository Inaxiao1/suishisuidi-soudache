import { localFrame } from './oasis.js'
import { brace, fixedLadder, tower, walkway } from './industry.js'
import { louver } from './compound.js'

const sides=[-1,1],pi=Math.PI

// Mount the dish high enough that the low point of its rim always sweeps
// above the handrail. Its fork and pedestal turn around the same pivot.
function antenna(f,h,r,heading,label){
  const {B,C,L,dish,S}=f
  const span=r*.594
  const tray=span+2.16
  tower(f,span,h,'steel',Math.ceil(h/3.644))
  walkway(f,h,tray,tray,'safety')
  const mount=h+.71+r*.145
  C(0,h+.41,0,span*.377,.761,'pearl')
  C(0,h+.646+r*.069,0,span*.277,r*.137+.33,'paint')
  C(0,mount,0,span*.346,.318,'sunset')
  dish(0,mount+.567*r,0,r,heading)
  fixedLadder(f,-span*.5,span*.5+.19,h+1.126)
  if(h>9){
    walkway(f,h*.54,tray-.399,tray-.399,'safety')
    C(0,h*.261,0,1.379,h*.522,'steel')
    S(0,0,0,2.4,h*.522,2.4,null)
    for(let j=0;j<6;j++)C(0,.717+j*.823,0,1.444,.12,'aluminum')
  }
  for(const k of sides){
    B(0,h-.356,k*tray*.502,tray*.674,1.244,.294,'paint')
    L(0,h-.352,k*(tray*.502+.166),tray*.649,1.093,label,'blue',k===1?0:pi)
    B(k*tray*.5,h+1.19,tray*.5,.105,2.48,.11,'steel')
    C(k*tray*.5,h+2.442,tray*.5,.128,.331,'beacon')
  }
}
function station(f,id){
  const {S,B,C,L,frame}=f
  S(0,0,0,7.53,3.839,5.16,'slab')
  B(0,3.294,0,7.61,.55,5.26,'paint')
  B(0,3.91,0,8.244,.295,5.782,'steel')
  for(const s of sides){
    B(0,.384,s*2.619,7.593,.643,.163,'teal')
    B(s*3.437,2,s*2.656,.061,3.982,.07,'aluminum')
    B(s*3.767,1.97,0,.177,3.829,4.881,'cement')
    B(s*3.839,2.658,0,.149,1.081,3.412,'paint')
    L(s*3.934,2.653,0,3.31,.873,id+'   /   调 度','blue',s*pi/2)
    for(let j=-2;j<=2;j++)B(-1.421,1.363+j*.123,s*2.69,.291,.075,.159,'steel')
    B(.411,3.387,s*3.034,4.813,.139,1.192,'pearl',0,s*.06)
    B(.499,3.261,s*2.927,1.52,.137,.231,'light')
  }
  B(1.03,1.334,2.667,2.016,2.744,.227,'steel')
  for(const s of sides){
    B(1.026+.481*s,1.37,2.797,.921,2.586,.08,'forest')
    B(1.026+.481*s,1.881,2.842,.644,.556,.043,'glass')
    B(1.026+.147*s,1.121,2.923,.054,.35,.097,'aluminum')
  }
  B(-1.947,2.241,2.68,2.426,.863,.123,'glass')
  for(let i=-2;i<=2;i++)B(-1.942+i*.579,2.252,2.763,.041,.917,.088,'steel')
  louver(frame(-1.396,-3.69,pi),'pearl')
  C(-2.461,5.112,-1.111,.12,2.36,'steel')
  C(-2.461,6.287,-1.111,.14,.33,'beacon')
}
function observation(f) {
  const {B,frame,wire}=f
  antenna(frame(6.312,-3.246),12.54,10.67,.818,'72   /   N 01')
  antenna(frame(-10.818,-7.31),6.618,5.563,1.92,'N · 02')
  antenna(frame(-11.492,8.248),7.339,5.82,-1.492,'N · 03')
  station(frame(5.847,12.824,pi/2),'72')
  for(const i of [-1,1]){
    wire([6.312,6.48,-3.246],[-11.49,7.216,8.248+i*.123],1.34,.061)
    wire([-10.818+i*.152,6.515,-7.31],[-11.492+i*.152,7.216,8.248],1.28,.061)
    wire([4.736,5.421,15.285],[6.312,6.654,-3.246+i*.15],.965,.043)
    B(6.569*i,.047,17.482,7.658,.019,.22,'cream')
  }
  for(let i=0;i<8;i++)B(-3.72,.049,6+i*1.306,3.694,.023,.449,'gold',.225)
}
function relay(f){
  const {B,C,L,S,frame,wire}=f
  const base=frame(-4.146,-1.802)
  const foot=4.048,top=.862,h=42.66
  const width=t=>foot*(1-t)+top*t
  // Tapered two-tone lattice, with a clear ground floor between the feet.
  for(const s of sides)for(const k of sides){
    base.S(foot*s,0,foot*k,1.046,1.292,1.026,'cement')
    base.S(foot*s,1,foot*k,.47,3.124,.467,null)
  }
  for(let i=0;i<12;i++){
    const a=h*i/12,b=h*(i+1)/12,r=width(i/12),q=width((i+1)/12)
    const tone=(i>>1)%2?'pearl':'sunset'
    const v=i%2?1:-1
    for(const s of sides){
      for(const k of sides)brace(base,[s*r,a,k*r],[s*q,b,k*q],.346-i*.013,tone)
      base.B(0,b,s*q,q*2+.11,.199,.227,tone)
      base.B(s*q,b,0,.232,.2,q*2+.122,tone)
      if(i>0){
        brace(base,[s*r,a,v*r],[s*q,b,-v*q],.136,tone)
        brace(base,[-v*r,a,s*r],[v*q,b,s*q],.136,tone)
      }
    }
    if(i===5||i===9||i===11)walkway(base,b+.234,q*2+2.68,q*2+2.68,'safety')
  }
  fixedLadder(base,0,0,h+.664)
  base.S(0,0,.217,.767,h,.69,null)
  base.C(0,h+3.153,0,.173,6.426,'sunset')
  base.C(0,h+6.47,0,.191,.547,'beacon')
  for(let i=0;i<4;i++){
    const side=base.frame(0,0,pi*i/2)
    for(const a of [24.395,38.772]){
      const r=width(a/h)
      side.B(0,a,r+.571,r*2+.242,.168,.176,'steel')
      for(const s of sides){
        side.B(r*s,a,r+.341,.163,.14,1.046,'steel')
        side.panel(r*s,a,r+.736,.584,3.525,.343,'pearl')
      }
    }
    side.C(0,17.32,3.37,1.28,1.071,'pearl','z')
    side.C(0,17.32,3.941,1.32,.12,'steel','z')
    side.C(0,17.32,4.021,1.231,.056,'cream','z')
    side.B(0,5.93,3.803,6.34,2.408,.217,'sunset')
    side.L(0,5.935,3.94,6.146,2.24,'82  /  中 继','rust')
  }
  for(const s of sides){
    const a=-13.443,v=14.548*s
    S(a,0,v,2.533,1.825,1.734,'slab')
    C(a,1.779,v,.172,1.873,'steel')
    wire([a,2.645,v],[-4.146,21.33,-1.802],.263,.045)
    for(let j=0;j<4;j++)B(a-.966+.621*j,1.33,v+.906,.241,.806,.101,'gold',0,0,-.441)
  }
  station(frame(9.966,10.262,.27),'82')
  antenna(frame(10.564,-7.606),8.43,6.371,1.714,'W · 08')
  wire([-4.146,11,-1.802],[10.564,8.398,-7.606],1.39,.053)
}
function turbines(api,f){
  const {B,C,S,frame,pt}=f
  for(const j of [-1,0,1]){
    const a=j*11.397,b=14.194*j,h=j===0?38.195:34.74+j*2.774
    const r=j?1.086:1.41
    C(a,h/2,b,r,h,'pearl')
    S(a,0,b,2*r,h,2*r,null)
    C(a,h,b,1.628,5.143,'pearl','z')
    C(a,h,b+2.426,1.647,.572,'paint','z')
    C(a,h,b+3.073,1.22,1.176,'pearl','z')
    B(a,h+.436,b-1.641,3.476,2.933,3.32,'pearl')
    B(a,h+.104,b-3.319,2.166,1.447,.143,'steel')
    for(let i=-3;i<=3;i++)B(a,h+.161+i*.193,b-3.43,2.17,.073,.114,'aluminum')
    const [x,z]=pt(a,b+3.438)
    api.rotor?.(x,h,z,j)
    C(a,h+2.119,b-1.51,.202,.525,'beacon')
    for(let q=0;q<3;q++)C(a,3.612+q*.872,b,r+.023,.56,q===1?'pearl':'sunset')
    for(let q=1;q<6;q++)C(a,(h-4.427)*q/5,b,r+.022,.068,'aluminum')
    C(a,.27,b,2.47,.54,'cement')
    for(let q=0;q<12;q++){
      const t=q*pi/6
      B(a+1.956*Math.sin(t),.631,b+1.956*Math.cos(t),.141,.241,.143,'steel',t)
    }
    B(a,1.883,b+r,1.238,2.741,.341,'steel')
    B(a,1.891,b+r+.174,1.068,2.521,.087,'paint')
    B(a+.375,1.73,b+r+.251,.059,.385,.098,'aluminum')
    B(a,2.813,b+r+.253,.73,.112,.083,'light')
    B(a,7.332,b+r-.035,1.341,1.409,.336,'paint')
    f.L(a,7.339,b+r+.156,1.249,1.257,'0'+(j+2),'blue')
  }
  const works=frame(9.361,-9.958)
  for(const s of sides){
    const u=s*3.778
    const row=works.frame(u,0)
    louver(row,'forest')
    row.C(0,2.303,0,.691,1.24,'steel')
    row.C(0,2.959,0,.777,.196,'aluminum')
    row.C(0,3.528,0,.217,.987,'bronze')
    for(let j=0;j<4;j++)row.C(0,3.274+j*.256,0,.434,.102,'pearl')
    for(const k of sides){
      works.S(u*1.66,0,3*k,.232,6.271,.229,'teal')
      works.B(u*1.66,5.912,0,.184,.204,7.291,'teal')
      works.B(0,6.069,3*k,13.912,.23,.311,'steel')
      works.wire([u*1.66,5.912,k],[u,4.041,0],.62,.047)
    }
    works.wire([-6.237,5.912,s],[6.237,5.912,s],.541,.048)
  }
  station(frame(-10.821,10.31,-.229),'74')
}
export function highlands(api,x,z,id){
  const f=localFrame(api,x,z)
  f.B(0,-.081,0,36.626,.19,37.714,'floor')
  for(const s of sides){
    f.B(s*18.134,.037,0,.174,.019,37.361,'gold')
    f.B(0,.037,s*18.612,36.143,.019,.177,'cream')
  }
  if(id==='72')observation(f)
  else if(id==='82')relay(f)
  else turbines(api,f)
}

export function loadingCrane(api,x,z){
  const f=localFrame(api,x,z,.523)
  const {B,S,C,L,wire}=f
  const h=26.898
  tower(f,3.595,h,'safety',8)
  S(0,0,0,2.92,2.311,2.96,'steel')
  fixedLadder(f,1.799,1.934,h)
  walkway(f,h-.695,5.24,5.229,'safety')
  C(0,h+.098,0,2.017,1.263,'steel')
  C(0,h+.736,0,2.192,.256,'sunset')
  B(.122,h+1.181,0,7.167,.851,4.256,'safety')
  // Counterweight, machinery deck and glazed cab.
  B(7.26,h+1.183,0,8.53,.547,3.442,'safety')
  B(6.14,h+2.121,0,3.516,1.637,2.736,'steel')
  for(let j=0;j<4;j++)B(8.573+j*.803,h+1.225,0,.727,2.612,3.216,'slab')
  B(-2.473,h+2.744,1.623,2.628,2.69,1.924,'safety')
  B(-2.498,h+2.931,1.647,2.646,1.671,1.956,'glass')
  B(-2.503,h+4.136,1.659,2.911,.147,2.166,'steel')
  B(-2.481,h+2.911,2.652,.117,1.916,.15,'safety')
  const reach=43.26
  for(const s of sides){
    const z=.998*s
    B(-reach*.5,h+1.736,z,reach,.211,.233,'safety')
    brace(f,[-1.582,h+1.793,z],[.451,h+10.201,0],.256,'safety')
    brace(f,[2.373,h+1.822,z],[.451,h+10.201,0],.256,'safety')
    wire([.451,h+10.201,0],[10.816,h+2.664,1.449*s],.006,.066)
    wire([.451,h+10.201,0],[-(s>0?41.434:22.481),h+3.322,0],.192,.065)
    for(let j=0;j<24;j++){
      const a=-reach*j/24,b=-reach*(j+1)/24
      brace(f,[a,h+1.739,z],[(a+b)*.5,h+3.392,0],.104,'safety')
      brace(f,[b,h+1.739,z],[(a+b)*.5,h+3.392,0],.104,'safety')
      if(s===1)B(a,h+1.764,0,.147,.169,2.081,'safety')
    }
    B(-5.916,h+2.56,1.076*s,4.123,1.557,.13,'steel')
    L(-5.916,h+2.56,1.169*s,4.02,1.401,'东 线  /  81','gold',s>0?0:pi)
  }
  B(-reach*.5,h+3.399,0,reach,.25,.215,'safety')
  B(-reach,h+2.496,0,.354,1.969,2.133,'sunset')
  C(.451,h+10.427,0,.213,.663,'beacon')
  C(-reach,h+3.67,0,.152,.381,'beacon')
  B(-29.157,h+1.498,0,1.673,.613,2.691,'steel')
  for(const s of sides)wire([-29.157+.541*s,h+1.401,0],[-29.157+.39*s,14.285,0],.009,.045)
  B(-29.157,14.072,0,1.145,.883,.712,'safety')
  C(-29.157,13.397,0,.153,.838,'steel')
  B(-29.157,12.935,0,.729,.227,.197,'steel')
  B(-29.46,13.136,0,.155,.49,.203,'steel',0,0,-.138)
}
