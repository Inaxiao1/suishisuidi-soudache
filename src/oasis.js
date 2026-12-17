import { sites } from './valley.js'

const pi=Math.PI
const [originX,originZ]=sites[8]
export const spring={x:originX+36,z:originZ+31}

// Axes are local to the portico. Angled storefronts and their collision
// posts agree with the cache plan even when the whole hall is rotated.
export function localFrame(api,x,z,angle=0){
  const c=Math.cos(angle),s=Math.sin(angle)
  const pt=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
  function at(fn){
    return (u,y,v,...args)=>{
      const [a,b]=pt(u,v)
      return fn?.(a,y,b,...args)
    }
  }
  const B=at((a,y,b,w,h,d,m,rot=0,rx=0,rz=0)=>api.B(a,y,b,w,h,d,m,angle+rot,rx,rz))
  function S(u,y,v,w,h,d,m,kind=1){
    if(m)B(u,y+h*.5,v,w,h,d,m)
    const across=w>=d
    const n=Math.abs(s*c)<.001?1:Math.ceil(Math.max(w,d)/Math.max(.58,Math.min(w,d)))
    const a=across?w/n:w,b=across?d:d/n
    for(let j=0;j<n;j++){
      const t=(j+.5)/n-.5
      const [i,k]=pt(u+(across?t*w:0),v+(across?0:t*d))
      api.S(i,y,k,Math.abs(c)*a+Math.abs(s)*b,h,Math.abs(c)*b+Math.abs(s)*a,null,kind)
    }
  }
  return {
    B,S,pt,
    leaf:at((a,y,b,w,h,d,m,rot=0,rx=0,rz=0)=>api.leaf?.(a,y,b,w,h,d,m,angle+rot,rx,rz)),
    funnel:at(api.funnel),dish:at((a,y,b,r,yaw)=>api.dish?.(a,y,b,r,angle+yaw)),rake:at(api.rake),
    C:at((a,y,b,r,h,m,axis)=>api.C(a,y,b,r,h,m,axis,angle)),
    panel:at((a,y,b,w,h,d,m,rot=0,rx=0,rz=0)=>(api.panel||api.B)(a,y,b,w,h,d,m,angle+rot,rx,rz)),
    gable:at((a,y,b,w,h,d,m,rot=0)=>api.gable?.(a,y+h*.5,b,w,h,d,m,angle+rot)),
    tree:at(api.tree),grass:at(api.grass),crop:at(api.crop),
    fish:at((a,y,b,l,rot=0)=>api.fish?.(a,y,b,l,angle+rot)),
    tire:at((a,y,b,r,w)=>api.tire?.(a,y,b,r,w,angle)),
    turned:(kind,u,y,v,...args)=>{
      const [a,b]=pt(u,v)
      api.turned?.(kind,a,y,b,...args)
    },palm:at(api.palm),bush:at(api.bush),
    vine:at((a,y,b,w,h,rot=0)=>api.vine?.(a,y,b,w,h,angle+rot)),
    awning:at((a,y,b,w,d,rot=0,...rest)=>api.awning?.(a,y,b,w,d,angle+rot,...rest)),
    wire:([a,y,b],[u,h,v],...args)=>{
      const [ax,az]=pt(a,b),[bx,bz]=pt(u,v)
      api.wire?.([ax,y,az],[bx,h,bz],...args)
    },
    L:at((a,y,b,w,h,text,bg,rot=0,flat=false)=>api.L(a,y,b,w,h,text,bg,angle+rot,flat)),
    roundHead:at((a,y,b,w,h,d)=>api.roundHead?.(a,y,b,w,h,d,angle)),
    arch:at((a,y,b,w,h,d,m,t)=>api.arch?.(a,y,b,w,h,d,angle,m,t)),
    frame:(u,v,rot=0)=>localFrame(api,...pt(u,v),angle+rot),
  }
}
function pier({B,S,C},x,z,w,h,fluted=true){
  S(x,0,z,w*.82,h,w*.82,null)
  if(fluted){
    C(x,h*.5,z,w*.39,h,'ivory')
    C(x,1,z,w*.415,.11,'bronze')
    C(x,h-.62,z,w*.42,.09,'bronze')
  }else B(x,h*.5,z,w*.84,h,w*.9,'plaster')
  for(const [y,a,b,m] of [
    [.18,1.08,.36,'sandstone'],[.58,.95,.44,'ivory'],[.8,1.02,.13,'mosaic'],[.91,1.04,.09,'ivory'],
    [h-.38,.96,.28,'ivory'],[h-.22,.98,.09,'mosaic'],[h-.083,1.11,.183,'ivory'],
  ])B(x,y,z,w*a,b,w*a,m)
}
export function arcade(frame,n,pitch,height,rise,depth,stone='plaster'){
  const {B,S,arch}=frame
  const w=pitch*.871,y=height+1.21*rise
  for(let j=0;j<=n;j++){
    const u=(j-n/2)*pitch
    pier(frame,u,0,pitch*.422,height+.026)
    if(j===n)break
    arch(u+pitch*.5,height,0,w,rise,depth,stone)
    for(const s of [-1,1]){
      const x=u+pitch*.5+s*(w*.5+.128)
      B(x,height+rise*.57,0,.51,rise*1.16,depth*.99,stone)
    }
    S(u+pitch*.5,height+rise*.71,0,pitch,rise*.54,depth,null)
  }
  const wide=n*pitch+pitch*.421
  B(0,y+.03,0,wide,.27,depth+.25,'ivory')
  B(0,y+.36,0,wide-.1,.41,depth+.09,'sandstone')
  B(0,y+.329,0,wide,.154,depth+.19,'mosaic')
  B(0,y+.604,0,wide+.34,.163,depth+.44,'ivory')
  return y+.68
}
export function lantern({C,turned},x,y,z,r=.23){
  C(x,y+.58,z,r*.19,1.14,'bronze')
  C(x,y-.09,z,r*1.16,.09,'bronze')
  C(x,y-.383,z,r,.58,'light')
  for(let j=0;j<8;j++)
    C(x+Math.cos(j*pi*.25)*r,y-.383,z+Math.sin(j*pi*.25)*r,r*.078,.56,'bronze')
  C(x,y-.72,z,r*1.21,.14,'bronze')
  turned('cap',x,y-.05,z,r*1.18,.27,'bronze')
  C(x,y-.846,z,r*.25,.2,'bronze')
}
export function parapet({B},w,y,depth){
  B(0,y+.24,0,w,.48,depth,'plaster')
  B(0,y+.49,0,w+.09,.085,depth+.09,'ivory')
  const n=Math.round(w/1.18)
  for(let j=0;j<n;j++){
    const u=w*((j+.5)/n-.5)
    B(u,y+.732,0,.69,.42,depth,'sandstone')
    B(u,y+.969,0,.42,.1,depth,'ivory')
  }
}
function gate(frame,front){
  const {arch,B,S,frame:sub}=frame
  arch(0,3.5,0,6.51,4.12,1.16)
  S(0,6.66,0,8.8,3.7,1.14,null)
  for(const s of [-1,1]){
    const u=s*4.02
    S(u,0,0,1.94,9.7,1.68,'plaster')
    B(u,1,0,2.04,2,1.77,'sandstone')
    for(const [y,h,m] of [[.16,.32,'ivory'],[1.87,.243,'mosaic'],[2.05,.15,'ivory'],[3.44,.18,'ivory'],[8.23,.18,'ivory']])
      B(u,y,0,2.14,h,1.88,m)
    B(u,5.83,0,.75,4.43,1.86,'ivory')
    B(u,5.78,0,.47,4.13,1.9,'mosaic')
    B(u,8.96,0,2.11,1.05,1.79,'sandstone')
    const strip=s*2.79
    B(strip,6.67,0,.16,1.22,1.31,'ivory',0,0,-s*.59)
    B(strip,6.67,0,1.22,.16,1.31,'ivory',0,0,-s*.59)
  }
  for(const [y,w,h,b,m]of [[8.51,10.24,.21,2.07,'ivory'],[8.94,10,.72,1.68,'plaster'],[9.17,10.11,.26,1.73,'mosaic'],[9.42,10.6,.23,2.06,'ivory'],[9.65,10.94,.241,2.36,'sandstone']])
    B(0,y,0,w,h,b,m)
  for(let j=-11;j<=11;j++)B(j*.446,9.25,0,.209,.28,2.18,'ivory')
  parapet(frame,10.17,9.766,.53)
  if(front)for(const s of [-1,1])lantern(sub(s*4.07,1.42),0,3.45,0)
}

function fountain(f){
  const {S,B,C,turned}=f
  // Follow the rounded edge without making the pool a step.
  for(let i=-4;i<=4;i++){
    const v=i*.739,w=2*Math.sqrt(3.36**2-v*v)
    S(0,0,v,w,.49,.754,null,'basin')
  }
  for(const [r,y,h,m]of [[3.56,.117,.13,'sandstone'],[3.42,.205,.127,'mosaic'],[3.26,.287,.034,'water'],[1.13,.33,.23,'ivory'],[.97,.49,.12,'mosaic'],[.903,.57,.17,'ivory']])
    C(0,y,0,r,h,m)
  S(0,.436,0,.78,2.08,.78,null)
  for(let i=0;i<32;i++){
    const a=i*pi/16,x=Math.sin(a),z=Math.cos(a)
    B(x*3.305,.4,z*3.305,.665,.19,.342,'ivory',a)
    B(x*3.472,.245,z*3.472,.695,.17,.079,'mosaic',a)
    if(i%4===2){
      C(x*3.07,.416,z*3.07,.115,.196,'bronze')
      C(x*3.07,.51,z*3.07,.068,.051,'safety')
    }
  }
  turned('shaft',0,.46,0,.631,.624)
  turned('bowl',0,.91,0,1.142,.581)
  C(0,1.41,0,.979,.043,'water')
  turned('shaft',0,1.37,0,.37,.61)
  turned('bowl',0,1.911,0,.593,.478)
  C(0,2.309,0,.52,.044,'water')
  turned('shaft',0,2.31,0,.17,.32,'bronze')
  for(let j=0;j<42;j++){
    const a=pi*j/21,x=Math.sin(a),z=Math.cos(a)
    B(x*4.002,.065,z*4.002,.6,.023,.584,j%2===0?'mosaic':'ivory',a)
  }
}
function bed(f,h,i,s){
  const {S,B,bush,palm}=f
  S(0,0,0,3.15,.765,8.53,'plaster')
  for(const k of [-1,1]){
    B(k*1.579,.486,0,.082,.28,8.515,'mosaic')
    B(k*1.533,.871,0,.33,.223,8.99,'ivory')
    B(0,.486,k*4.26,3.16,.28,.102,'mosaic')
    B(0,.877,k*4.306,3.39,.229,.31,'ivory')
    B(0,.183,k*4.24,3.36,.17,.35,'sandstone')
    B(k*1.58,.183,0,.207,.17,8.64,'sandstone')
  }
  for(const k of [-1,1]) {
    palm(k*.09,.731,k*2.29,h+k*1.38)
    S(k*.09,.76,k*2.29,.46,h,.46,null)
  }
  for(let j=-4;j<=4;j++)bush(Math.sin(j+i)*.61,.679,j*.853,1.22,1.06+.26*Math.cos(2*j*s+i),j%3===0?(i>0?1:3):0)
  // Low seating along the outer edge, open on the fountain side.
  for(const k of [-1,1])B(s*1.949,.322,k*1.021,.63,.55,.18,'bronze')
  for(let j=0;j<4;j++)B(s*(1.682+.18*j),.589,0,.159,.084,2.72,'teak')
  S(s*1.968,0,0,.735,.59,2.72,null)
}
export function waterGarden(api){
  const f=localFrame(api,spring.x,spring.z)
  const {frame,B,S,C,bush,palm,turned}=f
  B(0,-.067,0,45.21,.215,48.16,'pavers')
  for(let j=-2;j<=2;j++)B(j*7.93,.047,21,7.9,.029,.44,'ivory')
  for(const side of [-1,1]){
    B(side*5,.051,3,.323,.031,35,'ivory')
    B(side*5.35,.051,3,.21,.027,35,'mosaic')
    B(side*21.7,.06,0,.65,.091,48,'sandstone')
  }
  gate(frame(0,-15),true)
  gate(frame(0,-21),false)
  B(0,9.28,-18,9.38,.47,6,'sandstone')
  for(const s of [-1,1]) {
    // The upper rooms project over two traversable passages.
    B(s*4.3,7.815,-18,.89,3.29,5.28,'plaster')
    B(s*4.31,6.301,-18,1.13,.19,6.328,'ivory')
    for(const z of [-15,-21]) {
      const wing=frame(s*11.81,z)
      const roof=arcade(wing,3,4.66,2.825,2.48,1.14)
      parapet(wing,14,roof,.52)
    }
    B(s*12.3,6.241,-18,15,.334,7.1,'sandstone')
    for(let j=0;j<3;j++) {
      const x=s*(7.13+4.66*j)
      lantern(f,x,5.14,-18)
      if(j!==1){
        S(x,0,-18,2.31,.84,.92,'plaster')
        B(x,.867,-18,2.44,.098,1.02,'ivory')
        turned('urn',x-.76*s,.921,-18,.301,.74,'mosaic')
        turned('urn',x-.27*s,.91,-17.9,.191,.46,'bronze')
      }
    }
    const transept=frame(s*18.6,-1.11,pi*.5)
    const top=arcade(transept,5,5.2,2.84,2.38,1.05)
    B(s*18.6,top+.04,-1.11,3.185,.24,27.9,'sandstone')
    for(let j=0;j<6;j++){
      const z=-14.11+5.2*j
      B(s*18.6,top+.241,z,3.78,.211,.312,'teak')
      if(j%3===0){
        turned('urn',s*16.78,0,z,.621,1.18,'plaster')
        bush(s*16.78,.931,z,1.34,1.36,1)
      }
      if(j%2===1||j===2) {
        B(s*18.26,top+.321,z,2.233,.37,1.383,'plaster')
        B(s*18.26,top+.531,z,2.311,.09,1.465,'ivory')
        bush(s*17.847,top+.496,z,1.67,1.004,j===1?1:2)
        f.vine(s*16.785,top+.445,z,2.67,1.61+.638*Math.sin(j*s),-s*pi/2)
      }
    }
    for(const j of [-1,1])bed(frame(s*8.046,1.45+j*7.556),8.03+Math.cos(j*2.384+s*2.125)*1.504,j,s)
    const x=s*15.873,z=17.851
    S(x,0,z,6.69,.71,3.68,'plaster')
    B(x,.705,z,6.88,.11,3.84,'ivory')
    palm(x,.712,z,9.753+s*.65)
    S(x,.71,z,.46,7.29,.46,null)
    for(let i=-3;i<=3;i++)bush(x+i*.85,.637,z+.46*Math.sin(i*4),1.315,1.59,i%3===0?1:0)
    for(let j=0;j<2;j++){
      const x=s*12.036,z=-9.45+21.96*j
      C(x,.333,z,.207,.664,'bronze')
      C(x,2.67,z,.075,5.28,'bronze')
      C(x,4.824,z,.142,.281,'bronze')
      B(x,4.535,z,1.686,.095,.097,'bronze')
      for(const d of [-1,1])lantern(f,x+.779*d,4.246,z,.189)
    }
  }
  turned('cap',0,9.45,-18,3.065,2.48,'bronze')
  C(0,12.24,-18,.057,1.336,'safety')
  turned('cap',0,12.293,-18,.251,.716,'safety')
  lantern(f,0,6.816,-18,.452)
  fountain(f)
}
