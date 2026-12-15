import { localFrame } from './oasis.js'
import { bench } from './roof.js'
import { brace } from './industry.js'
import { stream } from './dispatch.js'

const sides=[-1,1]
const pi=Math.PI
function emblem({B},x,y,z,r){
  B(x,y,z,r*.27,r,.072,'pearl')
  B(x,y,z+.001,r,r*.27,.074,'pearl')
}
function bed(f){
  const {B,C,panel,S}=f
  S(0,0,0,2.14,1.124,.866,null)
  panel(0,.836,0,2.136,.134,.82,'steel')
  panel(.241,.981,0,1.567,.218,.811,'paint')
  panel(-.747,1.124,0,.622,.222,.815,'paint',0,0,-.434)
  panel(-.831,1.296,0,.43,.169,.746,'linen',0,0,-.437)
  for(const s of sides){
    const x=.769*s
    B(x,.509,0,.058,.611,.851,'aluminum')
    for(const k of sides) {
      C(x,.134,k*.387,.133,.074,'rubber','z')
      C(x,.134,k*.411,.079,.044,'aluminum','z')
      B(.022,.481,.309*s,1.585,.068,.074,'safety',0,0,.417*k)
      C(x,1.127,.428*k,.035,.398,'aluminum')
    }
    C(.09,1.305,.443*s,.032,1.66,'aluminum','x')
    B(.631*s,1.112,0,.169,.044,.856,'black')
  }
  C(-.97,1.574,-.316,.029,1.509,'aluminum')
  C(-.961,2.299,-.164,.023,.342,'aluminum','z')
  panel(-.949,2.019,-.13,.127,.48,.245,'linen')
  C(-.948,1.699,-.114,.034,.136,'steel')
  f.wire([-.948,1.653,-.114],[-.56,1.171,-.32],.278,.014)
}
function garden(f,len,trees,flower) {
  const {B,S,frame,bush,palm}=f
  S(0,0,0,len,.587,1.88,'sandstone')
  B(0,.596,0,len+.125,.118,1.959,'pearl')
  B(0,.664,0,len-.191,.039,1.712,'wood')
  for(const x of trees){
    S(x,.654,0,.376,7.488,.374,null)
    palm(x,.6,0,7.91+1.06*Math.sin(x*34.33))
  }
  const n=Math.round(len/1.32)
  for(let j=0;j<n;j++){
    const u=(j+.5-n*.5)*len/n
    bush(u,.611,Math.sin(j)*.29,1.187,.589+.17*Math.sin(j*6.85),j%3===1?flower:0)
    if(j%2===0){
      const a=frame(u,0)
      B(u,.264,1.006,.368,.181,.066,'steel')
      a.B(0,.296,1.042,.316,.051,.024,'lantern')
    }
  }
}
function triage(api) {
  const f=localFrame(api,-134,41)
  const {S,B,C,L,frame}=f
  B(0,-.081,0,12.872,.226,6.94,'floor')
  for(const s of sides){
    for(const k of sides){
      const x=5.51*s,z=2.353*k
      S(x,0,z,.203,3.58,.208,'steel')
      B(x,.467,z,.347,.93,.346,'slab')
      B(x,1.297,z,.224,.234,.228,'sunset')
      brace(f,[x,2.561,z],[x-.987*s,3.388,z],.107,'teal')
      B(x+s*.195,3.323,z,.873,.091,.137,'aluminum')
    }
    B(s*5.51,3.431,0,.172,.228,5.779,'steel')
    B(0,3.461,s*2.427,11.634,.207,.141,'teal')
    B(0,3.585,s*1.442,12.476,.102,3.409,'linen',0,s*.153)
    B(0,3.517,s*3.037,12.534,.391,.18,'paint')
    B(0,3.686,s*3.172,12.621,.13,.311,'pearl')
    B(s*2.36,3.356,0,2.441,.088,.163,'light')
    B(-.96,2.843,s*3.011,5.36,.826,.111,'teal')
    L(-.89,2.839,s*3.093,4.987,.717,'西 岸  /  分 诊 处','blue',s>0?0:pi)
    for(let j=-4;j<=4;j++)B(j*1.371,3.655,s*1.442,.17,.067,3.437,'teal',0,s*.153)
  }
  C(0,3.889,0,.079,12.596,'steel','x')
  B(-5.444,1.659,0,.082,2.626,4.631,'linen')
  S(-5.444,0,0,.109,2.884,4.638,null)
  S(-2.611,0,.396,4.491,1.104,1.046,'teal')
  B(-2.611,1.111,.396,4.611,.126,1.136,'pearl')
  B(-2.611,.654,.943,.937,.866,.051,'paint')
  emblem(f,-2.611,.654,.986,.596)
  B(-2.214,1.36,.277,.391,.139,.224,'steel')
  panelScreen(f,-2.21,1.698,.277)
  for(const j of [-4,-3.36,-1.465]){
    f.panel(j,1.351,.522,.449,.348,.339,'linen')
    B(j,1.422,.701,.456,.091,.013,'paint')
  }
  bed(frame(2.53,.107,-.087))
  bench(frame(2.51,-2.298),3.516,'teal','aluminum',false)
}

function panelScreen({B,panel},x,y,z) {
  panel(x,y,z,.783,.533,.09,'black')
  B(x,y,z+.053,.689,.427,.021,'screen')
  for(let j=0;j<8;j++)
    B(x-.277+j*.075,y+.07*Math.sin(2.331*j),z+.066,.018,.066+.114*Math.abs(Math.sin(j)),.01,'aqua')
}

export function westWard(api){
  triage(api)
  const f=localFrame(api,-143,38)
  const {B,S,C,L,frame,wire}=f
  // Two open lanes meet before the service road. Leave the medical case
  // outside the kerb, in reach of the original west deployment point.
  B(0,-.084,4.38,10.692,.199,22.974,'road')
  B(-8.748,-.091,4.222,5.673,.196,24.194,'pavers')
  B(7.953,-.083,11.456,6.836,.189,8.714,'pavers')
  B(0,-.104,-6.292,25.698,.232,5.521,'floor')
  for(const s of sides) {
    B(4.978*s,.021,4, .162,.018,22.831,'cream')
    B(1.906*s,.023,-.26,.141,.018,8.457,'ivory')
    B(3.69*s,.022,7.461,1.795,.019,.134,'gold')
    B(2.294*s,.022,12.896,.792,.021,.156,'ivory',-.759*s)
    B(1.989*s,.022,11.92,.173,.024,2.116,'ivory')
    for(let j=0;j<5;j++)B(3.57*s,.029,-3.46+j*1.069,1.642,.019,.208,'gold',-.472*s)
  }
  for(let j=-4;j<=4;j++)B(j*1.044,.024,9.968,.447,.018,2.38,'pearl')
  B(0,.024,11.361,9.551,.018,.163,'cream')
  for(let j=0;j<6;j++)B(-5.735,.043,-4.976+3.413*j,.365,.106,3.341,'slab')
  garden(frame(-14.157,8.612,-pi/2),11.294,[-3.698,2.933],1)
  garden(frame(10.523,14.631),6.965,[-2.131],2)
  bench(frame(-12.416,8.35,pi/2),3.87,'drift','teal',true)
  garden(frame(-23.181,-2.44),9.89,[-3.066,3.311],3)
  const sign=frame(-12.728,14.872)
  sign.S(0,0,0,1.338,4.261,.389,'teal')
  sign.B(0,3.497,.184,1.309,1.315,.131,'paint')
  emblem(sign,0,3.512,.26,.963)
  sign.L(0,2.288,.219,1.29,.912,'22','teal')
  sign.L(0,1.519,.22,1.286,.406,'康 复 楼','teal')
  for(let j=0;j<4;j++)sign.B(0,.37+j*.187,0,1.351,.087,.403,j%2?'teal':'gold')
  sign.B(0,4.309,0,1.414,.139,.572,'aluminum')
  sign.B(0,4.34,0,1.367,.103,.443,'light')
  for(const k of sides){
    const x=k*5.16
    S(x,0,-4.687,.253,4.081,.249,'teal')
    B(x,.501,-4.687,.429,1.013,.421,'slab')
    B(x,4.025,-7.521,.283,.286,6.196,'steel')
    brace(f,[x,3.113,-4.66],[x,3.931,-5.953],.12,'teal')
    B(x,1.727,-4.674,.261,.336,.278,'sunset')
  }
  B(0,4.214,-7.452,11.131,.226,6.699,'ivory')
  B(0,4.062,-4.058,11.179,.458,.219,'paint')
  B(0,3.649,-4.068,6.96,.779,.182,'teal')
  L(0,3.643,-3.946,6.378,.697,'急 救 车 道   /   EMS','blue')
  for(let j=-2;j<=2;j++)B(j*1.682,4.054,-7.132,.253,.148,5.491,'steel')
  for(const k of sides)B(2.119*k,4.041,-6.721,1.392,.069,.226,'light')
  wire([-5.11,4.28,-4.41],[-14.862,5.064,-2.52],.758,.021)
  C(-14.862,2.578,-2.52,.073,5.14,'steel')
}

// Low outcrops nestle into the retaining wall, replacing oversized
// standalone rock scans that protruded through the wall on both lanes.
export function embankment(api,x,z,size,a){
  const s=Math.sign(x)
  const w=2.76+size*.078
  const h=1.06+size*.063
  const u=s*(174.94+1.838*Math.cos(a))
  const rand=stream(Math.abs((x*377+z*116)|0))
  api.scan?.('namaqualand_boulder_04',u,-.71,z,w,h+.58,w*1.395,a,-1,148)
  api.S(u,0,z,w*.753,h*.643,w*1.12,null)
  for(let j=-2;j<=2;j++){
    const v=z+j*1.272
    const q=u-s*(w*.411+rand()*.756)
    if(j%2)api.bush?.(q,0,v,1.166+rand(),.681+rand()*.466)
    else api.grass?.(q,0,v,1.321,.747)
  }
}
