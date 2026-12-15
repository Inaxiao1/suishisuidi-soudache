import { localFrame } from './oasis.js'
import { brace } from './industry.js'

const sides = [-1,1], pi = Math.PI

function hazard(f, x, v, facing) {
  const frame=f.frame(x,v,facing)
  frame.B(0,1.166,0,.568,1.718,.234,'steel')
  for(let j=-2;j<=2;j++){
    frame.B(0,1.166+j*.286,.131,.576,.163,.031,'gold',0,0,.417)
  }
  frame.C(0,2.121,0,.112,.172,'beacon')
}

// Steel box, tied arch, timber and low concrete spans. The walking
// surface, rail edges, water cut and map all use the same extents.
export function branchBridge(api,x,z,len,width,i) {
  const f=localFrame(api,x,z,pi/2), {B,C,L}=f
  const timber=i===2
  const trim=['teal','rust','teak','cream'][i]
  const a=width/2-.272,b=len*.5
  B(0,-.319,0,width,.774,len,timber?'drift':i===3?'floor':'road')
  for(const s of sides){
    const u=s*a
    api.rail(x,.063,z-u,len,true,timber?'wood':'steel')
    B(u,.197,0,.353,.313,len+.033,trim)
    B(s*(a-.521),.089,0,.163,.022,len-.183,timber?'cream':'gold')
    for(const k of sides){
      const v=k*(b-.461)
      C(u,.215,v,.651,2.163,timber?'wood':'cement')
      C(u,1.328,v,.706,.136,trim)
      C(u,1.586,v,.231,.397,'lantern')
      C(u,1.802,v,.296,.092,'steel')
      B(u-s*.081,1.09,k*(b+.159),.691,.777,.169,trim)
      L(u-s*.081,1.091,k*(b+.264),.625,.669,'0'+(i+1),timber?'wood':'blue',k<0?pi:0)
    }
    const n=2*Math.ceil(b/4.092)
    const step=(len-1.033)/n
    const point=j=>{
      const t=j/n,v=(len-1.033)*(t-.5)
      const y=i===1?1.28+5.418*4*t*(1-t):i===0?5.239:1.276
      return [u,y,v]
    }
    for(let j=0;j<n;j++){
      const start=point(j),end=point(j+1)
      const v=start[2],h=start[1]
      brace(f,start,end,timber?.246:.292,trim)
      if(i<2){
        if(i===0){
          if(j%2===0){
            if(s<0)B(0,h,v,width,.277,.344,'teal')
            brace(f,[u*.973,h-1.031,v],[u*.723,h,v],.234,'teal')
            if(j>0)brace(f,[u,h,v],[-u,h-.001,v-step*2],.154,'steel')
            B(3.33*s,h-.22,v,.821,.132,.248,'light')
          }
          const low=j%2?end:start, high=j%2?start:end
          brace(f,[u,.478,low[2]],high,.221,'teal')
        } else {
          B(u,h/2,v,.151,h,.151,'steel')
          B(u,h-1.127,v,.224,.264,.259,'rust')
          B(u,.944,v,.328,1.17,.306,'steel')
          C(u,h+.241,v,.071,.238,j%2?'aluminum':'beacon')
          const lower=t=>[t[0],t[1]-.444,t[2]]
          brace(f,lower(start),lower(end),.181,'rust')
        }
        if(i===0||j===0)B(u,h/2,v,.262,h,.264,trim)
      } else if(timber){
        C(u,.569,v,.221,1.785,'teak')
        C(u,1.487,v,.264,.109,'bronze')
        for(const y of [.291,.967])B(u,y,v,.477,.092,.478,'bronze')
        brace(f,[u,.358,v],[u,1.204,v+step],.117,'drift')
        brace(f,[u,1.204,v],[u,.358,v+step],.117,'drift')
      } else {
        B(u,.723,v,.532,1.446,.514,'cement')
        B(u,1.492,v,.656,.156,.681,'slab')
        B(u,.659,v+step*.5,.271,.28,step,'slab')
      }
      if(j%2===1){
        C(u,-.134,v,.483,2.352,timber?'wood':'slab')
        B(u,.412,v,1.077,.214,1.172,trim)
      }
    }
    if(i===0) {
      const v=point(n)[2]
      B(u,2.63,v,.262,5.218,.264,'teal')
      if(s>0)B(0,5.239,v,width,.277,.345,'teal')
    }
  }
  if(timber) {
    for(let j=0,n=Math.ceil(len/.573);j<n;j++)B(0,.076,-b+(j+.5)*len/n,width-.78,.03,.031,'teak')
  } else {
    for(let j=0,n=Math.floor(len/5.74);j<n;j++)B(0,.092,((j+.5)/n-.5)*len,.185,.016,2.914,'cream')
    for(const t of [-.433,0,.433]){
      B(0,.091,t*len,width-.698,.032,.163,'steel')
      for(let j=-3;j<=3;j++)C(j*(width-1.427)/6,.112,t*len,.047,.037,'black')
    }
  }
}

function pylon(f,sign){
  const {B,C,L,wire}=f
  const h=17.26
  const label=sign<0?'17   /   北 岭 引 水 桥':'17   /   水 电 站'
  for(const s of sides){
    const u=5.49*s
    B(u,1.252,0,.991,2.52,1.53,'cement')
    B(u,2.51,0,.992,.233,1.588,'teal')
    B(u,5.368,0,.711,5.824,1.173,'slab')
    brace(f,[u,7.851,0],[u*.636,h,0],.719,'slab',1.116)
    brace(f,[u,2.874,.631],[u,7.966,.631],.331,'paint',.115)
    brace(f,[u,6.946,0],[u*.562,9.127,0],.533,'teal',.652)
    for(const d of sides){
      for(const v of [1,4,7,10,13]){
        const y=h-.191-.187*v
        const offset=(17.119+.331*v)*d
        // Multi-strand stays terminate at widely spaced boxes on the curb.
        const a=(.635+.00748*v)*u
        const b=(4.113+1.643*v)*d
        wire([a,y,0],[u,.789,b],.053,.079)
        B(u,.584,b,.567,.958,1.042,'steel')
        B(u,.958,b,.604,.11,1.077,'safety')
        C(a,y,d*.471,.131,.338,'gold','z')
      }
    }
    B(u*.636,h-.225,0,.916,.656,1.477,'teal')
    B(u*.636,h+.105,0,.974,.122,1.491,'gold')
    C(u*.636,h+.342,0,.165,.338,'beacon')
    for(let i=0;i<4;i++)B(u,3.414+i*.332,0,.752,.148,1.207,'cream')
  }
  B(0,8.392,0,11.436,1.426,1.381,'teal')
  B(0,9.127,0,11.744,.206,1.527,'gold')
  B(0,14.296,0,8.591,.423,.91,'steel')
  for(const d of sides){
    L(0,8.357,.718*d,8.127,1.079,label,'teal',d>0?0:pi)
    for(const s of sides)B(s*3.916,7.639,d*.417,1.366,.136,.231,'light')
  }
  B(0,7.528,0,8.426,.136,.276,'steel')
}

export function northBridge(api,x,width) {
  const z=-253.5,len=142
  const f=localFrame(api,x,z),{B,S,C,L}=f
  B(0,-.324,0,width,.772,len,'road')
  for(const k of sides){
    const a=k*5.74
    api.rail(x+a,.069,z,len,false,'safety',1.196)
    B(a,.226,0,.524,.336,len,'slab')
    B(a,1.294,0,.103,.119,len,'steel')
    B(a*.867,.081,0,.18,.028,len,'cream')
    B(k*.152,.082,0,.154,.026,len,'gold')
    for(let j=-7;j<=7;j++){
      const v=j*9.158
      B(a,.466,v,.64,.346,1.528,'teal')
      B(a,.661,v,.419,.071,1.281,'gold')
      B(a,.882,v,.226,1.213,.321,'steel')
      if(j%3===0)C(a,1.517,v,.092,.277,'aqua')
    }
    for(let j=0;j<8;j++){
      const v=-63.5+j*18
      const u=k*5.508
      const pylonNear=j===2||j===5
      S(u,0,v,.657,pylonNear?8.2:5.55,.934,null)
      if(!pylonNear){
        B(u,2.842,v,.266,5.716,.3,'steel')
        B(u,1.056,v,.489,1.891,.538,'teal')
        B(u,1.597,v,.524,.216,.567,'safety')
        brace(f,[u,5.38,v],[k*4.531,5.971,v],.163,'steel')
        B(k*4.026,5.92,v,1.733,.29,.568,'teal')
        B(k*4.117,5.769,v,1.452,.112,.376,'light')
      }
      // Stagger barriers to leave alternating lay-bys and a continuous central lane.
      if((j+(k>0?1:0))%3!==2) {
        const t=v+3.109
        S(k*3.816,0,t,2.993,1.3,1.026,null)
        api.asset?.('concrete_road_barrier',x+k*3.816,.078,z+t,1.822,k<0?pi:0)
        B(k*3.81,.109,t-1.156,3.371,.029,.197,'gold')
        B(k*3.81,.109,t+1.156,3.371,.029,.197,'gold')
      } else {
        B(k*4.932,.101,v+3.109,.627,.017,5.497,'checker')
        for(let t=-3;t<=3;t++)B(k*4.936,.12,v+3.109+t*.739,.37,.017,.133,'rubber')
      }
    }
    for(const v of [-27.5,26.5]){
      C(a,-.466,v,1.486,3.051,'slab')
      C(a,1.081,v,1.497,.303,'paint')
      for(const s of sides)C(a,.603,v+1.632*s,.361,1.116,'rubber')
    }
    hazard(f,k*5.537,-69.318,pi)
    hazard(f,k*5.537,69.318,0)
  }
  for(const s of sides)pylon(f.frame(0,27*s-.5),s)
  for(let j=-5;j<=5;j++){
    const v=j*11.773
    B(0,.082,v,11.283,.029,.184,'steel')
    for(const s of sides)B(0,.099,v+s*.056,11.227,.028,.037,'aluminum')
  }
  L(2.596,.106,-46.667,3.866,1.933,'N   /   17','teal',pi,true)
  L(-2.596,.106,46.667,3.866,1.933,'S   /   17','teal',0,true)
}
