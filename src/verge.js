import { inside,sites,services,elevation,channels,channelAt,outerEntries,outerExits } from './valley.js'
import { trails,roadDistance } from './roads.js'
import { inDrive } from './approaches.js'
import { inPort } from './coast.js'
import { isApproach } from './passes.js'
import { lookouts } from './gorge.js'
import { shelves } from './foothills.js'
import { brace } from './industry.js'

const signs=[-1,1]
const pi=Math.PI
function eligible(x,z){
  if(!inside(x,z)||inPort(x,z)||isApproach(x,z)||inDrive(x,z,4.31)||roadDistance(x,z)<5.58)return false
  if(Math.abs(x)<190&&Math.abs(z)<183)return false
  if(x> -274&&x< -198&&z> -84&&z<49)return false
  if(sites.some(([u,v])=>Math.abs(x-u)<63&&Math.abs(z-v)<58))return false
  if(services.some(([u,v])=>Math.abs(x-u)<14.81&&Math.abs(z-v)<13))return false
  if(lookouts.some(([u,v])=>Math.abs(x-u)<14&&Math.abs(z-v-4)<19))return false
  if(shelves.some(([u,v,w,,d])=>Math.abs(x-u)<w*.61+.54&&Math.abs(z-v)<d*.63+.54))return false
  if(outerEntries.some(p=>Math.hypot(p.x-x,p.z-z)<6)||outerExits.some(e=>Math.hypot(e.x-x,e.z-z)<20))return false
  for(const {rows} of channels){
    const edge=channelAt(rows,z)
    if(edge&&x>edge[0]-3.6&&x<edge[1]+3.6)return false
  }
  return true
}

// Arc lengths are measured on the rounded centreline. The averaged
// tangent keeps the posts on the shoulder through a series of short bends.
function sample(path,index){
  const distances=[0]
  for(let j=1;j<path.length;j++)
    distances.push(distances[j-1]+Math.hypot(path[j][0]-path[j-1][0],path[j][1]-path[j-1][1]))
  const length=distances.at(-1)
  function pt(s){
    const d=Math.min(length,Math.max(0,s))
    let j=1
    while(distances[j]<d)j++
    const k=(d-distances[j-1])/(distances[j]-distances[j-1])
    const [a,b]=path[j-1],[u,v]=path[j]
    return [a+(u-a)*k,b+(v-b)*k]
  }
  function at(d,offset){
    const [a,b]=pt(d-2.4),[u,v]=pt(d+2.4),[cx,cz]=pt(d)
    const yaw=Math.atan2(u-a,v-b)
    const nx=Math.cos(yaw),nz=-Math.sin(yaw)
    const x=cx+offset*nx,z=cz+offset*nz
    return {x,y:elevation(x,z),z,nx,nz,yaw,d,index,offset}
  }
  return {length,at}
}
export const roadside=trails.map(sample)

export function lengths(route,side,offset=6.127,pitch=4.332){
  const runs=[]
  let row=[]
  const cut=()=>{
    if(row.length>=2)runs.push(row)
    row=[]
  }
  for(let d=6.18;d<route.length-3.67;d+=pitch){
    const p=route.at(d,side*offset)
    if(!eligible(p.x,p.z)){
      cut()
      continue
    }
    if(row.length){
      const l=row.at(-1)
      const r=Math.hypot(p.x-l.x,p.z-l.z)
      if(r>pitch*1.39||r<pitch*.69||Math.abs(p.y-l.y)>.245*r||!eligible((p.x+l.x)*.5,(p.z+l.z)*.5))cut()
    }
    row.push(p)
  }
  cut()
  return runs
}

// Labels face approaching traffic. The pairing describes the next fork on
// each side of the same gantry, not a direction inferred from a straight line.
export const portals=[
  [1,300,['↑ 叠泉二桥','↑ 西侧货场'],['↑ 中继台','↗ 山口矿场']],
  [7,165,['↑ 北岭观测站','↗ 叠泉一桥'],['↑ 山口矿场','↑ 采石公路 F']],
  [7,616,['↖ 北岭隧道 G','↑ 风电基地'],['↑ 松林疗养院','↑ 观测站']],
  [12,34,['↑ 松林温泉','↖ 疗养院'],['↖ 引水桥','↑ 北岭观测站']],
  [15,342,['↑ 东线车队','↖ 东湖环线'],['↑ 东湖泵站','↑ 风电基地']],
  [17,437,['↑ 沙洲农场','↑ 南湾客运站'],['↑ 石英工厂','↗ 东线车队']],
  [19,213,['↖ 东湖泵站','↗ 东线车队'],['↑ 石英工厂','↑ 水电站']],
  [22,271,['↑ 南湾客运站','↑ 海角码头 J'],['↖ 沙洲农场','↗ 东线车队']],
  [25,405,['↑ 东线车队','↑ 东湖泵站'],['↑ 南湾驿站 H','↗ 南湾客运站']],
  [26,46,['↑ 东线车队','↑ 东湖泵站'],['↑ 沙洲农场','↖ 南湾客运站']],
]
const english={
  '叠泉二桥':'DIEQUAN    II','西侧货场':'WEST   FREIGHT','中继台':'RELAY   82',
  '山口矿场':'QUARRY   71','北岭观测站':'RADIO   72','叠泉一桥':'DIEQUAN    I',
  '采石公路 F':'EXIT    F','北岭隧道 G':'EXIT    G','风电基地':'WIND   74',
  '松林疗养院':'PINES   73','观测站':'RADIO   72','松林温泉':'HOT   SPRINGS',
  '疗养院':'PINES   73','引水桥':'RESERVOIR','东线车队':'FREIGHT   81',
  '东湖环线':'EAST   RING','东湖泵站':'PUMP   75','沙洲农场':'ORCHARD   78',
  '南湾客运站':'TERMINAL   77','石英工厂':'QUARTZ   76','水电站':'SPILLWAY   17',
  '海角码头 J':'PIER    J','南湾驿站 H':'EXIT    H'
}
function fix(api,x,y,z,w,h,d,kind='post'){
  const b=api.S(x,y,z,w,h,d,null)
  b.slope=true
  b.verge=kind
}

function gantry(api,[i,d,front,back]){
  const r=roadside[i],origin=r.at(d,0)
  const {x,z,yaw,nx,nz}=origin
  const posts=signs.map(s=>r.at(d,s*6.536))
  const y=Math.max(...posts.map(p=>p.y),origin.y)+6.875
  const pt=(u,h,v=0)=>[x+nx*u-nz*v,h,z+nz*u+nx*v]
  const B=(u,h,v,w,t,l,m,rot=0,rx=0,rz=0)=>api.B(...pt(u,h,v),w,t,l,m,yaw+rot,rx,rz)
  for(const p of posts){
    const u=p.offset
    fix(api,p.x,p.y-.37,p.z,.669,y-p.y+1.52,.753,'sign')
    B(u,p.y+.199,0,.77,.818,.839,'slab')
    B(u,p.y+.634,0,.674,.112,.766,'steel')
    B(u,(p.y+y+1.03)*.5,0,.326,y-p.y+1.03,.44,'aluminum')
    B(u,y+1.055,0,.425,.123,.524,'steel')
    for(let j=0;j<3;j++)B(u,p.y+.918+.217*j,0,.353,.114,.469,j===1?'black':'gold')
    brace(api,pt(u,y-2.119),pt(u*.773,y-.412),.134,'aluminum')
    for(const a of [-.22,.22])for(const k of signs)api.C(...pt(u+a,p.y+.714,k*.305),.042,.112,'steel')
  }
  for(const k of signs){
    B(0,y+k*.584,0,13.37,.155,.219,'aluminum')
    for(let j=0;j<7;j++)B((j-3)*1.94,y,.041*k,.077,1.868,.083,'steel',0,0,k*.857)
    const u=k*2.819
    B(u,y,0,5.472,2.24,.318,'aluminum')
    for(const s of signs){
      const label=(s<0?front:back)[s*k>0?1:0],a=s<0?pi:0
      const tint=/[FGHJ]$/.test(label)?'blue':'green'
      B(u,y,s*.178,5.373,2.118,.122,'teal')
      api.L(...pt(u,y+.221,.25*s),5.193,1.223,label,tint,yaw+a)
      api.L(...pt(u,y-.62,.25*s),5.193,.456,english[label.slice(2)],tint,yaw+a)
      B(u,y+1.168,s*.271,5.44,.069,.263,'steel')
      B(u,y+1.12,s*.357,1.95,.041,.081,'light')
      for(const j of signs)B(u+j*2.649,y,.218*s,.076,2.104,.123,'pearl')
    }
  }
}

function beam(api,marks){
  // Follow sharp crests / dips instead of stretching a straight bar
  // between end posts and leaving a floating or buried collision strip.
  const posts=[]
  let prev
  for(const p of marks){
    if(prev){
      const x=(p.x+prev.x)*.5,z=(p.z+prev.z)*.5,y=elevation(x,z)
      if(Math.abs(y-(p.y+prev.y)*.5)>.099)posts.push({...p,x,y,z})
    }
    posts.push(p)
    prev=p
  }
  const {B}=api
  for(const [i,p] of posts.entries()){
    const {x,y,z,yaw,nx,nz}=p
    const s=Math.sign(p.offset)
    B(x,y+.271,z,.164,1.073,.223,'steel',yaw)
    B(x,y+.657,z,.232,.119,.219,'aluminum',yaw)
    if(i===0||i===posts.length-1||i%2===0){
      B(x,y+.879,z,.209,.311,.231,'cream',yaw)
      B(x,y+.894,z,.237,.172,.251,'gold',yaw)
    }
    if(!i)continue
    const prev=posts[i-1]
    const at=(point,h,offset)=>[point.x-offset*s*point.nx,point.y+h,point.z-offset*s*point.nz]
    brace(api,at(p,.559,.116),at(prev,.559,.116),.137,'aluminum',.337)
    for(const h of [.467,.661])brace(api,at(p,h,.182),at(prev,h,.182),.093,'cream',.056)
    // Collision slices follow the incline independently. The clear ends
    // let players path around a run, and the complete beam can be jumped.
    const dx=x-prev.x,dz=z-prev.z
    const n=Math.ceil(Math.hypot(dx,dz)/.853)
    for(let j=0;j<n;j++){
      const t=(j+.5)/n
      const u=prev.x+t*dx-.096*nx*s,v=prev.z+t*dz-.096*nz*s
      const ground=elevation(u,v)
      const top=prev.y+(y-prev.y)*t+.771
      fix(api,u,ground-.196,v,Math.abs(dx)/n+.23,top-ground+.196,Math.abs(dz)/n+.23,'rail')
    }
  }
}

function pole(api,p,station){
  const {x,y,z,yaw,nx,nz}=p
  const {B,C}=api
  const h=y+10.887
  const u=(a,height)=>[x+nx*a,h+height,z+nz*a]
  fix(api,x,y-.368,z,.347,11.367,.347,'wire')
  C(x,y+5.269,z,.156,11.26,'teak')
  C(x,y+.41,z,.241,1.414,'slab')
  for(const k of signs){
    C(x,y+1.369+.148*k,z,.162,.12,'gold')
    B(...u(0,-.846+.112*k),2.356,.114,.162,'steel',yaw)
    brace(api,u(0,-1.548),u(k*.881,-.859),.073,'steel')
  }
  const ends=[]
  for(const a of [-.977,0,.977]){
    const start=a===0?.072:-.791
    C(...u(a,start+.183),.062,.496,'steel')
    for(let j=0;j<3;j++)C(...u(a,start+.148+j*.081),.116,.062,'teal')
    ends.push(u(a,start+.396))
  }
  if(station){
    const k=Math.sign(p.offset)
    B(...u(0,-3.033),1.492,.178,.98,'teak',yaw)
    C(...u(k*.591,-2.524),.379,1.153,'forest')
    for(const j of signs)C(...u(k*.591,-2.524+j*.477),.398,.071,'aluminum')
    api.wire?.(ends[2],u(k*.659,-1.912),.467,.026)
  }
  return ends
}

function join(api,line){
  let previous
  for(const [i,p] of line.entries()){
    const top=pole(api,p,!i||i===line.length-1)
    if(previous){
      const span=Math.hypot(p.x-line[i-1].x,p.z-line[i-1].z)
      for(let j=0;j<top.length;j++)api.wire?.(previous[j],top[j],span*(j===1?.032:.053),.031)
    }
    previous=top
  }
}

function isLedge(p){
  const u=p.x+Math.sign(p.offset)*p.nx*9,v=p.z+Math.sign(p.offset)*p.nz*9
  if(p.y-elevation(u,v)>1.15)return true
  return channels.some(({rows})=>{
    const q=channelAt(rows,v)
    return q&&u>q[0]-8&&u<q[1]+8
  })
}

export function furnishRoads(api){
  const utility=new Set([1,3,4,7,8,10,12,13,15,16,17,19,20,21,22,23,24,25,26,27])
  const poles=[],fences=[]
  const nearPortal=({index,d},r)=>portals.some(([i,t])=>i===index&&Math.abs(d-t)<r)
  for(const p of portals)gantry(api,p)
  for(const [index,r] of roadside.entries()) {
    if(utility.has(index)){
      const sign=index%3===1?1:-1
      for(const row of lengths(r,sign,7.166,4.23)){
        const valid=row.filter(p=>!nearPortal(p,5)&&!poles.some(v=>Math.hypot(v.x-p.x,v.z-p.z)<8))
        if(valid.length<6)continue
        const n=Math.max(1,Math.round((valid.at(-1).d-valid[0].d)/28.7))
        const chain=[]
        for(let j=0;j<=n;j++){
          const p=valid[Math.round(j*(valid.length-1)/n)]
          if(chain.length&&Math.hypot(chain.at(-1).x-p.x,chain.at(-1).z-p.z)<14)continue
          chain.push(p)
        }
        if(chain.length<2)continue
        join(api,chain)
        poles.push(...chain)
      }
    }
    for(const s of signs)for(const row of lengths(r,s)){
      for(let j=0;j<row.length;j+=8){
        const points=row.slice(j,j+6)
        const a=points[0],b=points.at(-1)
        if(points.length<3||points.some(p=>nearPortal(p,1.12)))continue
        const turn=Math.sin(b.yaw-a.yaw)*s
        const high=points.some(isLedge)
        if(!high&&turn>-.187&&!(Math.max(a.y,b.y)>2.66&&s===(index%2?1:-1)))continue
        if(points.some(p=>fences.some(q=>Math.abs(p.x-q.x)<2&&Math.abs(p.z-q.z)<2)))continue
        beam(api,points)
        fences.push(...points)
      }
    }
  }
}
