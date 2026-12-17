import { localFrame, parapet, lantern } from './oasis.js'
const pi=Math.PI
// Structural spans and stairs belong to the shared floor plan. Exterior
// materials, awnings, rooflines and window reveals vary with the occupants.
const palette={
  '79':{cement:'sandstone',slab:'plaster',steel:'bronze',rust:'mosaic',teal:'teak',floor:'ivory'},
  '73':{cement:'ivory',slab:'ivory',steel:'drift',teal:'teak',mint:'teal'},
  '78':{slab:'sandstone',steel:'teak',cement:'plaster',teal:'drift'},
  '77':{slab:'ivory',cement:'ivory',teal:'blue'},
  '80':{slab:'cement',mint:'teal'},
  '72':{slab:'ivory',steel:'teal'},
  '82':{cement:'sandstone',blue:'teal'},
  '74':{slab:'ivory',cement:'slab'},
  '75':{cement:'slab',slab:'cement'},
  '71':{slab:'cement',cement:'sandstone'},
  '23':{slab:'plaster',cement:'sandstone'},
  '24':{slab:'ivory',cement:'plaster'},
  '21':{slab:'ivory'},
  '51':{slab:'plaster',steel:'drift'},
  '52':{slab:'ivory',steel:'teal'},
  '01':{slab:'ivory',cement:'sandstone',teal:'bronze'},
}
export function districtMaterials(api,id){
  const colors=palette[id]
  if(!colors)return api
  const surface=make=>(x,y,z,w,h,d,m,...args)=>make(x,y,z,w,h,d,colors[m]||m,...args)
  return {B:surface(api.B),S:surface(api.S),C:api.C}
}
export function windowTrim(api,x,z,y,u,width,off,ew,s,f,id,closed){
  const rot=ew?s*pi/2:s<0?pi:0
  const X=x+(ew?s*off:u),Z=z+(ew?u:s*off)
  if(id==='79'){
    const arch=localFrame(api,X,Z,rot)
    arch.arch(0,y+2.162,.102,width-.52,.878,.28)
    for(const t of [-1,1]){
      const a=t*(width*.5-.347)
      arch.B(a,y+1.59,.271,.276,1.2,.252,'ivory')
      arch.B(a,y+2.11,.302,.423,.181,.39,'sandstone')
    }
    if(!ew&&f===0&&Math.abs(u)>7)
      arch.awning(0,3.073,.28,width-.113,1.182,0,'teal',.388)
  } else if(id==='73'){
    const g=localFrame(api,X,Z,rot)
    g.B(0,y+3.228,.273,width,.23,.537,'teak')
    for(const k of [-1,1]){
      g.B(k*(width*.5-.283),y+1.972,.295,.214,3.986,.423,'teak')
      if(!f)g.B(k*(width*.5-.53),y+2.836,.52,.131,1.248,.204,'teak',0,0,k*.71)
    }
    if(f&&!ew&&closed) {
      g.B(0,y+.926,.56,width-.47,.391,.65,'teak')
      g.B(0,y+1.097,.576,width-.36,.116,.737,'ivory')
      for(let j=-1;j<=1;j++)g.bush(j*(width-.46)*.337,y+1.112,.53,1.16,.42+.088*j,j?1:3)
    }
  }else if(id==='78'||id==='52'){
    if(!closed&&(f||ew)) api.awning?.(X,y+3.23,Z,width-.21,1.4,rot,id==='78'?'mint':'gold',.47)
    if(!f&&closed&&id==='78'){
      const g=localFrame(api,X,Z,rot)
      for(const k of [-1,1])g.B(0,2,.322,width*.95,.113,.142,'teak',0,0,k*.37)
    }
  }else if((id==='71'||id==='81'||id==='76'||id==='80')&&ew&&f){
    const a=localFrame(api,X,Z,rot)
    for(const t of [-1,1])a.B(t*(width*.5-.326),2.045+y,.247,.139,3.99,.212,'steel')
    a.B(0,y+3.214,.465,width,.089,.958,'steel')
  }else if(['72','77','21','22','74'].includes(id)&&!closed&&f&&!ew){
    const n=Math.floor(width/.47)
    for(let j=0;j<=n;j++){
      const a=(width-.64)*(j/n-.5)
      if(Math.abs(a)<width*.5-.72)continue
      api.B(X+a,y+2.09,Z+s*.412,.084,2.51,.532,'ivory',s*.436)
    }
  }
}
export function crown(api,x,z,w,d,top,id){
  const main=localFrame(api,x,z)
  const {B,frame,S,wire,C}=main
  for(const s of [-1,1]){
    const front=frame(0,s*d*.5,s>0?0:pi)
    const side=frame(s*w*.5,0,s*pi*.5)
    if(id==='79'){
      parapet(front,w+.36,top+.57,.44)
      parapet(side,d,top+.57,.46)
      for(const t of [-1,1]){
        const a=t*(w*.5-.72)
        front.B(a,top*.5,.172,1.059,top,.91,'sandstone')
        front.B(a,top-.16,.469,1.232,1.941,.813,'plaster')
        B(a,top+.821,s*(d*.5-.314),1.474,1.62,1.604,'plaster')
        main.turned('cap',a,top+1.61,s*(d*.5-.314),.81,1.203,'bronze')
        front.B(t*11.58,top+.584,.422,6.912,.681,1.168,'ivory')
        for(let i=0;i<4;i++)front.bush(t*(9.31+i*1.49),top+.872,.52,1.38,1.154+.379*Math.cos(i),i%2?1:2)
        front.vine(t*11.74,top+.961,.971,4.95,2.614)
        front.B(t*11.58,5.076,2.267,7.382,.218,.342,'mosaic')
        front.vine(t*9.66,5.064,2.43,3.053,1.733)
        front.B(t*3.72,1.98,3.044,.622,3.951,.588,'sandstone')
        front.B(t*3.72,3.52,3.036,.728,.132,.774,'mosaic')
        lantern(front,t*2.696,2.676,2.789,.161)
      }
      side.B(0,top+.34,.42,d-.2,.629,.681,'ivory')
      side.B(0,top+.713,.426,d-.136,.112,.763,'bronze')
      for(let i=-2;i<=2;i++){
        const a=i*4.91
        side.bush(a,top+.762,.47,1.68,1+.265*Math.sin(a),i%3===0?1:0)
        side.vine(a,top+.733,.717,2.38,2.2+Math.sin(a))
      }
      front.B(0,3.928,1.68,9.67,.214,3.66,'ivory')
      front.B(0,3.589,3.456,8.808,.302,.237,'mosaic')
      front.B(0,3.391,3.456,4.9,.043,.097,'light')
    } else if(id==='73'||id==='78') {
      const t=id==='73'
      const h=t?3.71:2.94
      const half=d*.25+1.1
      const incline=Math.atan2(h,2*half)
      const len=Math.hypot(2*half,h)
      if(t){
        const tone='teal'
        B(0,top+.57+h/2,s*half,w+4.61,.311,len,tone,0,s*incline)
        B(0,top+.331,s*half*2,w+4.7,.528,.19,'drift')
        for(let i=-7;i<=7;i++){
          B(i*2.68,top+.736+h/2,s*half,.086,.101,len+.14,'steel',0,s*incline)
          B(i*2.68,top+.267+h/2,s*half,.157,.313,len+.14,'teak',0,s*incline)
        }
        B(s*(w/2+1.813),top+.46+h/2,0,.277,h,1.29,'drift')
        side.gable(0,top+.472,.441,4*half,h+.09,.307,'drift')
        side.B(0,top+1.862,.645,3.011,1.682,.197,'teak')
        for(let i=-4;i<=4;i++)side.B(0,top+1.884+i*.164,.802,2.694,.099,.187,'drift',0,-.251)
        for(const t of [-1,1]){
          const chimney=frame(11.36*s,t*5.732)
          chimney.B(0,top+2.31,0,1.29,4.63,1.024,'sandstone')
          chimney.B(0,top+4.62,0,1.473,.32,1.163,'drift')
        }
      }else{
        front.B(0,top+.923,0,w+1.12,.172,.689,'sandstone')
        for(let j=-3;j<=3;j++){
          front.B(j*4.92,top+1.561,-1.193,.168,3.106,.19,'teak')
          front.B(j*4.92,top+3.12,.037,.166,.231,3.29,'teak')
        }
        front.B(0,top+3.124,0,w+1.17,.176,1.7,'mint')
        front.wire([-14.73,top+2.89,-1.17],[14.73,top+2.89,-1.17],.842,.021,true)
      }
    }
    if(id==='77'){
      front.B(0,4.221,2.34,w*.89,.236,4.795,'ivory')
      front.B(0,4.223,4.68,w*.9,.49,.313,'teal')
      for(let j=-3;j<=3;j++)front.B(j*4.57,4.054,2.323,.138,.235,4.642,'steel')
      for(let j=1;j<=3;j++)for(const t of [-1,1]){
        const u=t*j*4.5
        front.B(u,2.476,3.413,.22,3.733,.21,'steel',0,.399)
        front.B(u,2.303,3.007,.22,3.975,.21,'steel',0,.23)
        front.B(u,1.871,2.587,.288,3.739,.288,'teal')
      }
      side.B(0,top+.435,.284,d+1,.897,.411,'blue')
    }
    if(id==='72'||id==='82'){
      const t=s*(w*.5-3.72)
      for(let k=0;k<3;k++) {
        const u=t+.381*(k-1)
        C(u,top+3.68,7.6,.094,7.36,k===1?'red':'steel')
        for(let j=0;j<4;j++)
          C(u,top+j*1.83+1.16,7.6,.116,.513,j%2?'cream':'red')
      }
      for(let j=0;j<6;j++){
        B(t,top+1.281*j+.521,7.6,1.012,.114,.186,'steel')
        B(t,top+1.281*j+1.021,7.6,1.594,.094,.088,'cream',0,0,j%2?.936:-.936)
      }
      wire([t,top+7.26,7.6],[0,top+.73,d*.5],.235)
      wire([t,top+7.26,7.6],[t,top+1.056,-6.73],.29)
    }
  }
}
