import { localFrame } from './oasis.js'
import { sites } from './valley.js'
const pi=Math.PI,signs=[-1,1]

export function brace({B},a,b,w,m,depth=w){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
  B((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,depth,Math.hypot(dx,dy,dz),m,Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)))
}
function crownWalk({B,C},r,h,trim='safety'){
  const n=4*Math.ceil(r*1.01)
  const len=2*Math.tan(pi/n)*r
  for(let j=0;j<n;j++){
    const a=2*pi*j/n,k=a+pi/n,s=Math.sin(k),c=Math.cos(k)
    const u=r*Math.sin(a),v=r*Math.cos(a)
    C(u,h+.506,v,.044,1.083,trim)
    B(u,h+.08,v,.149,.212,.145,'steel',a)
    for(const y of [.531,1.051])B(r*s,h+y,r*c,len,.081,.071,trim,k)
  }
}
export function fixedLadder(f,x,z,h){
  const {B}=f
  for(const s of signs)B(x+s*.342,h*.5,z,.081,h,.063,'steel')
  for(let i=0;i<h/.365;i++)B(x,.24+i*.365,z,.661,.057,.061,'cream')
  for(let i=3;i<h;i+=2.018){
    for(const s of signs)B(x+s*.456,i,z+.17,.061,.056,.77,'safety')
    B(x,i,z+.538,.965,.063,.07,'safety')
  }
  for(const s of signs)B(x+s*.428,(h+3)/2,z+.535,.071,h-3,.08,'safety')
}
// A lattice bay is open below its service decks; the structural feet have
// real collision, and the tall bracing starts above the walkable space.
export function tower(f,w,h,tone='steel',tiers=6,solid=false){
  const {S,B}=f,r=w/2
  if(solid)S(0,0,0,w+.24,h,w+.24,null)
  for(const s of signs)for(const k of signs){
    const a=r*s,b=r*k
    S(a,0,b,.981,1.127,.981,'cement')
    S(a,1,b,.296,h-.881,.298,tone)
    B(a,1.115,b,.78,.157,.78,'steel')
  }
  for(let j=0;j<tiers;j++){
    const u=h*j/tiers,v=h*(j+1)/tiers
    for(const s of signs){
      B(0,v,r*s,w+.36,.249,.196,tone)
      B(r*s,v,0,.201,.244,w+.337,tone)
      if(!j&&!solid)continue
      const k=j%2===0?r:-r
      brace(f,[-k,u,r*s],[k,v,r*s],.141,tone)
      brace(f,[r*s,u,k],[r*s,v,-k],.145,tone)
    }
  }
}
export function walkway(f,h,w,d,trim='gold'){
  const {B}=f
  B(0,h,0,w,.256,d,'checker')
  for(const s of signs){
    B(0,h-.12,s*d*.5,w,.36,.173,'steel')
    B(s*w*.5,h-.12,0,.171,.376,d,'steel')
    for(const y of [.62,1.16]){
      B(0,h+y,s*d*.5,w,.065,.059,trim)
      B(s*w*.5,h+y,0,.061,.066,d,trim)
    }
    for(let j=0,n=Math.ceil(w/1.712);j<=n;j++)B(w*(j/n-.5),h+.636,s*d*.5,.079,1.107,.069,trim)
    for(let j=1,n=Math.ceil(d/1.712);j<n;j++)B(s*w*.5,h+.636,d*(j/n-.5),.079,1.107,.069,trim)
  }
}
function conveyor(f,start,end,h1,h2,w=2.45){
  const {B,S}=f,dist=end-start,len=Math.hypot(dist,h2-h1),n=Math.ceil(len/2.1)
  const y=t=>h1+(h2-h1)*t
  const z=t=>start+t*dist
  brace(f,[0,h1,start],[0,h2,end],w,'rubber',.29)
  for(const s of signs){
    const x=s*(w/2+.07)
    for(const k of [0,.7,1.45])brace(f,[x,h1+k,start],[x,h2+k,end],.152,k===0?'steel':'sunset')
    for(let i=0;i<n;i++){
      const t=i/n,u=t+1/n
      const a=y(t),b=y(u),v=z(t),q=z(u)
      B(x,a+.773,v,.118,1.751,.113,'steel')
      brace(f,[x,a+(i%2?1.47:0),v],[x,b+(i%2?0:1.47),q],.092,'steel')
    }
  }
  for(let i=0;i<=n;i++){
    const t=i/n,u=(i+.5)/n
    B(0,y(t)+1.413,z(t),w+.5,.138,.146,'steel')
    if(i<n&&i%3!==0)brace(f,[0,y(t)+1.494,z(t)],[0,y(u+.5/n)+1.494,z(u+.5/n)],w+.61,'teal',.101)
    if(i<n&&i%4===3){
      const b=y(t)
      for(const s of signs)S(s*w*.46,0,z(t),.188,b+.1,.211,'steel')
      B(0,b-.237,z(t),w+.43,.443,.443,'sunset')
      if(b>7.2)for(const s of signs)brace(f,[w*.441*s,b-3.9,z(t)],[-s*w*.441,b-.42,z(t)],.136,'steel')
    }
  }
}

function storage(f,r,h,trim,tag,industrial=false){
  const {S,B,C,L}=f
  const body=industrial?'slab':'pearl'
  // Five strips follow a round footprint more closely than a square box.
  for(let j=-2;j<=2;j++){
    const d=r*.398
    S(0,0,j*d,2*Math.sqrt(r*r-(Math.abs(j)*d+.21*d)**2),h,d+.003,null)
  }
  C(0,h/2,0,r,h,body)
  C(0,.37,0,r+.24,.741,'cement')
  C(0,h,0,r+.21,.358,'steel')
  C(0,h+.201,0,r+.151,.113,'checker')
  C(0,h+.281,0,r*.928,.118,'ivory')
  for(let j=1;j<h;j+=2.514)C(0,j,0,r+.052,.067,'aluminum')
  for(const y of [1.073,h*.69,h-.51])C(0,y,0,r+.08,y===h*.69?1.7:.55,trim)
  for(const s of signs) {
    const side=1.007*s
    C(side*r,h*.513,0,.165,h*1.057,'steel')
    C(r*s-.319*s,h+.481,0,.162,.91,'steel','x')
    C(r*s-.808*s,h+.522,0,.227,.368,'bronze')
    C(s*1.686,h+.712,0,.496,.851,'steel')
    C(s*1.686,h+1.133,0,.553,.125,'cream')
    for(let j=0;j<6;j++) C(side*r,1.42+j*(h-2.3)/5,0,.245,.176,'aluminum')
    const a=s>0?0:pi
    B(0,h*.69,s*(r+.127),4.753,1.606,.227,trim)
    L(0,h*.69,s*(r+.265),4.64,1.302,tag,industrial?'rust':'teal',a)
    B(s*(r+.111),h*.69,0,.246,1.606,4.573,trim)
    L(s*(r+.27),h*.69,0,4.46,1.334,tag,industrial?'rust':'teal',pi*s/2)
    if(!industrial){
      const z=2.066*s
      C(2.51,h+.517,z,.324,.437,'aluminum')
      C(2.51,h+.754,z,.357,.118,trim)
    }
  }
  crownWalk(f,r-.19,h+.247,'safety')
  fixedLadder(f,1.85,r+.231,h+1.303)
  B(0,h+1.091,-r+.034,.34,1.816,.381,'steel')
  C(0,h+2.154,-r+.034,.188,.433,'beacon')
  for(let j=0;j<8;j++) {
    const a=j*pi/4
    B(Math.sin(a)*r*.535,h+.375,Math.cos(a)*r*.535,.176,.128,r*.801,'aluminum',a)
  }
}
function quarry(api,f){
  const {B,S,C,L,frame,funnel}=f
  for(let j=0;j<2;j++)storage(frame(10.048,j*16.06-9.043),5.21,15.614+j*3.79,'sunset','71  /  '+(j+1),true)
  walkway(frame(10,0),15.892,3.116,10.697)
  const crusher=frame(-9.134,-7.196)
  tower(crusher,6.639,15.504,'steel',5)
  walkway(crusher,7.465,8.665,8.634)
  walkway(crusher,14.668,9.026,8.927)
  C(-9.134,10.777,-7.196,2.576,6.233,'sunset')
  C(-9.134,7.822,-7.196,2.876,.635,'steel')
  S(-9.134,0,-7.196,2.841,8.51,2.882,'steel')
  funnel(-9.134,5.683,-7.196,3.216,3.206,'rust')
  S(-9.134,2.884,-7.196,6.87,4.23,6.684,null)
  crusher.B(0,16.246,0,7.053,3.037,6.58,'teal')
  crusher.B(0,17.78,0,7.983,.265,7.143,'cream')
  for(const s of signs){
    crusher.B(0,16.56,s*3.328,6.766,1.456,.196,'glass')
    for(let i=-3;i<=3;i++)crusher.B(i*1.028,16.56,s*3.491,.128,1.597,.166,'steel')
    crusher.B(s*3.521,16.262,0,.31,2.734,6.304,'sunset')
    crusher.L(s*3.705,16.265,0,4.51,1.547,'71  /  破碎','rust',s*pi/2)
  }
  conveyor(frame(-9.134,0),-7.196,14.732,12.951,1.622)
  conveyor(frame(0,-8.689,pi/2),-9.134,10.048,16.094,16.713)
  S(-9.134,0,13.262,3.677,2.577,5.812,'steel')
  for(let j=0;j<13;j++){
    const a=j*2.4
    const x=-9.13+4.26*Math.cos(a),z=15.317+2.965*Math.sin(a)
    const w=2.66+1.54*Math.sin(j*6.138)
    const [u,v]=f.pt(x,z)
    api.scan?.('namaqualand_boulder_04',u,-.56,v,w*1.62,w*1.27,w*1.29,a,-1,168)
    S(x,0,z,w*1.07,w*.73,w*.943,null)
  }
  for(const k of signs){
    B(-9.134+k*2.14,2.472,13.62,.288,2.92,6.45,'gold')
    for(let j=0;j<6;j++)B(-9.134+k*2.307,2.59,11.071+.972*j,.102,1.284,.581,'black',0,.4)
  }
  L(-9.134,1.153,16.212,2.95,.756,'01   /   矿 料','gold')
}
function quartz(f){
  const {B,C,L,S,funnel,frame}=f
  for(const s of signs){
    const axis=s*11.012
    for(let j=0;j<3;j++){
      const z=j*11.327-11.526,h=16.27+(s>0?4.181:0)
      const a=frame(axis,z)
      tower(a,5.51,5.384,'teal',2)
      S(axis,0,z,1.724,3.259,1.741,'steel')
      S(axis,2.526,z,6.564,h-2.526,6.516,null)
      funnel(axis,4.411,z,3.484,3.291,'steel')
      C(axis,5.878,z,3.508,.381,'orange')
      C(axis,h*.5+3,z,3.423,h-5.9,'ivory')
      C(axis,h-.77,z,3.483,1.173,'sunset')
      C(axis,h+.061,z,3.549,.305,'steel')
      C(axis,h+.521,z,.931,.87,'cream')
      for(const k of signs){
        B(axis+k*3.429,10.581,z,.361,2.824,3.58,'teal')
        L(axis+k*3.634,10.599,z,3.401,1.642,'Q · '+(s===1?4+j:1+j),'teal',k*pi*.5)
        C(axis+k*3.581,h/2+.21,z-1.333,.128,h+.29,'steel')
      }
      crownWalk(a,3.224,h+.242)
      if(j===2)fixedLadder(a,0,3.598,h+1.061)
    }
    walkway(frame(axis,0),s>0?21.394:17.254,2.704,28.362)
    conveyor(frame(axis,0),-13.414,12.663,s>0?21.908:17.811,s>0?21.908:17.811,1.138)
  }
  conveyor(frame(0,-10.834,pi/2),-11.012,11.012,17.937,21.772)
  tower(frame(0,-11.317),4.467,18.623,'steel',5)
  B(0,18.596,-11.317,5.615,1.718,4.84,'sunset')
  B(0,20.25,-11.317,4.869,2.597,4.29,'steel')
}
function depot(f){
  const {B,C,S,L,frame}=f
  for(const s of signs){
    const u=10.678*s
    storage(frame(u,-7.952),7.168,s>0?14.36:11.566,'forest','80   /   T0'+(s>0?1:2))
    for(const j of [-1,1]) {
      const x=u+j*2.81
      C(x,1.28,1.73,.326,6.361,'steel','z')
      C(x,3.376,4.717,.335,4.497,'aluminum')
      C(x,5.548,8.307,.332,7.326,j>0?'forest':'steel','z')
      for(let k=0;k<5;k++)C(x,5.55,5.122+1.643*k,.397,.137,'steel','z')
      S(x,0,2.154,.657,1.606,5.41,null)
      S(x,1.361,4.721,.638,4.163,.62,null)
      C(x,1.27,1.636,.556,.251,'aluminum','z')
      C(x,2.029,1.683,.097,.81,'bronze')
      C(x,2.51,1.682,.417,.119,'red')
    }
    S(u,0,10.868,2.875,3.862,3.12,'forest')
    B(u,3.891,10.868,3.041,.223,3.37,'steel')
    B(u,2.278,12.497,2.22,1.258,.253,'teal')
    L(u,2.281,12.638,2.213,.938,'80  /  阀 组','teal')
    for(const k of signs){
      S(u+k*3.863,0,10.83,.277,6.382,.294,'teal')
      B(u+k*3.863,1.49,10.83,.292,1.602,.334,'gold')
      B(u+k*.156,6.686,10.813,9.954,.251,7.473,'steel',0,0,k*.019)
    }
    B(u,6.144,10.815,8.222,.471,.262,'steel')
    C(u,5.561,11.601,.351,6.456,'aluminum','x')
    C(u,4.758,11.605,.328,1.686,'forest')
  }
  for(let i=0;i<3;i++) {
    const v=-9+i*1.174
    C(0,6.602+i*.587,v,.276,9.27,i?'aluminum':'teal','x')
    C(0,7.191,v,.076,9.31,'black','x')
  }
  walkway(frame(0,-8.049),8.246,9.222,3.812)
  for(let i=0;i<6;i++)B(0,.048,5+i*1.988,5.382,.021,.548,'gold',-.361)
}
function plant(f){
  const {S,C,B,L,rake,frame}=f
  for(const s of signs){
    const u=s*9.934
    C(u,.884,7.086,7.947,1.771,'cement')
    C(u,1.541,7.086,7.981,.332,'paint')
    C(u,1.793,7.086,7.553,.063,'water')
    for(let j=-4;j<=4;j++){
      const d=j*1.746
      S(u,0,7.086+d,2*Math.sqrt(7.924**2-d*d),1.812,1.759,null)
    }
    rake(u,1.873,7.086,7.394)
    crownWalk(frame(u,7.086),7.797,1.792,'safety')
    storage(frame(u,-10.374),5.063,8.787,'paint','75   /   W'+(s>0?1:2))
    for(const k of signs){
      C(u+3*k,1.478,-3.943,.332,4.739,'blue','z')
      S(u+3*k,0,-3.943,.69,1.788,4.738,null)
    }
  }
  S(0,0,-7.811,3.327,3.861,6.481,'cream')
  B(0,3.881,-7.811,4.325,.217,7.54,'teal')
  B(0,1.898,-4.543,3.384,.957,.269,'blue')
  L(0,1.91,-4.39,3.281,.84,'循 环 水','blue')
}
export function processYard(api,i,x,z){
  const f=localFrame(api,x,z)
  const id=sites[i][3]
  f.B(0,-.076,0,42.828,.193,40.893,id==='71'?'gravel':'floor')
  for(const s of signs) {
    f.B(s*20.256,.04,0,.182,.027,39.69,'cream')
    f.B(0,.043,s*19.243,40.564,.034,.183,'gold')
    for(let j=0;j<5;j++)f.B(-9.03+j*4.669,.044,s*18.851,2.178,.017,.249,'cream')
  }
  if(id==='71')quarry(api,f)
  if(id==='76')quartz(f)
  if(id==='80')depot(f)
  if(id==='75')plant(f)
}
