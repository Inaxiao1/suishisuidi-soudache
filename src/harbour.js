import { inlet } from './coast.js'

// The passenger walk joins the service finger at its far end. Both routes
// meet the same departure circle. No special movement code on the pier.
export function harbourside({ S, B, C, L, rail, palm }) {
  const pi = Math.PI
  const timber='teak', red='coral'
  const guard=(x1,z1,x2,z2)=>{
    const along=x1!==x2
    const l=Math.abs((x2-x1)+(z2-z1))
    rail((x1+x2)/2,0,(z1+z2)/2,l,along,'cream',1.04)
    B((x1+x2)/2,.09,(z1+z2)/2,along?l:.14,.18,along?.14:l,'teal')
    for(let j=0,n=Math.ceil(l/4);j<=n;j++){
      const a=x1+(x2-x1)*j/n,b=z1+(z2-z1)*j/n
      C(a,.57,b,.07,1.14,'steel')
      C(a,1.14,b,.087,.06,'gold')
    }
  }
  const marker=(x,z,h=4)=>{
    C(x,h*.5,z,.092,h,'steel')
    for(let i=0;i<4;i++)C(x,.15+.3*i,z,.142,.3,i%2?'cream':'teal')
    C(x,h-.41,z,.245,.13,'teal')
    C(x,h-.18,z,.164,.35,'light')
    C(x,h,z,.23,.063,'teal')
  }
  function bench(x,z,side=1) {
    S(x,0,z,3.1,.65,.69,null)
    for (const d of [-1,1]) {
      B(x+d*1.15,.21,z,.12,.42,.56,'steel')
      B(x+d*1.15,.67,z+side*.26,.08,.57,.077,'steel',0,.12*side)
    }
    for(let i=0;i<4;i++)B(x,.47,z+(i-1.5)*.15,3.18,.073,.135,timber)
    for(let i=0;i<3;i++)B(x,.59+.132*i,z+side*(.31+i*.022),3.18,.117,.072,timber,0,.12*side)
  }
  function crate(x,z,w,d,h) {
    S(x,0,z,w,h,d,'wood')
    for(const s of [-1,1]) {
      B(x+s*(w*.5-.12),h*.5,z,.099,h+.032,d+.034,'steel')
      B(x,h*.5,z+s*d*.5,w*.89,.12,.03,'teak')
      for(let j=0;j<3;j++)B(x,(.06+.43*j)*h,z+s*d*.51,w,.063,.03,'teak')
    }
    B(x,h*.6,z-d*.5-.022,w*.21,h*.23,.032,'cream')
  }
  // Original seafront shelter with a sheltered ticket desk, open sides and
  // clerestory. Fine detail shares the district material batches.
  B(372,-.17,480,62,.356,16.22,'floor')
  B(372,-1.4,487.72,62,2.88,.84,'slab')
  for(let i=0;i<15;i++){
    B(343.2+i*4.1,.036,487.64,4.04,.052,.69,'cement')
    B(343.2+i*4.1,-.43,488.26,.37,1.76,.25,'black')
  }
  for(const [a,b] of [[343,348],[354,367],[377,401]]) guard(a,487.71,b,487.71)
  for(const [a,b,l,r] of inlet.piers) {
    const w=b-a,d=r-l,x=(a+b)/2,z=(l+r)/2
    B(x,-.19,z,w,.28,d,'steel')
    // Butt joints, hand-cut boards and end fasteners; the tops stay below
    // the extraction ring and all four decks share one walking plane.
    const across=d>w||l===502
    const count=Math.ceil((across?d:w)/.294)
    const step=(across?d:w)/count
    for (let j=0;j<count;j++) {
      const u=(j+.5-count*.5)*step
      const len=across?w:d,n=Math.ceil(len/5.15)
      const dx=len/n
      for(let k=0;k<n;k++) {
        const v=(k+.5-n*.5)*dx
        B(x+(across?v:u),-.022,z+(across?u:v),across?dx-.015:step-.012,.062,across?step-.012:dx-.015,(j*7+k*3)%13<3?'drift':timber)
      }
    }
    const nw=Math.ceil(w/4),nd=Math.ceil(d/4)
    for(let i=0;i<=nw;i++)for(let j=0;j<=nd;j++){
      const tx=a+.27+i*(w-.54)/nw,tz=l+.27+j*(d-.54)/nd
      C(tx,-1.6,tz,.19,3,'teak')
      C(tx,-.33,tz,.22,.35,'black')
      if(i===0||i===nw||j===0||j===nd) C(tx,.014,tz,.04,.01,'black')
    }
    for(const s of [-1,1]){
      B(x+s*(w/2-.094),-.17,z,.19,.33,d,timber)
      B(x,-.17,z+s*(d/2-.094),w,.33,.19,timber)
    }
  }
  for(const edge of [
    [348,488,348,509],[354,488,354,503],[354,503,365,503],
    [348,509,365,509],[365,509,365,516],[365,516,379,516],
    [365,502,367,502],[367,488,367,502],[377,488,377,502],
    [377,502,379,502],[379,502,379,506.15],[379,510.45,379,516]
  ]) guard(...edge)
  for(const x of [367.35,376.65]){
    B(x,.027,495,.21,.025,14,'gold')
    for(const z of [489.4,497.6,502.5,514.9])marker(x,z,3.98)
  }
  for(const z of [504,512.8,515.5]){
    C(378.6,.24,z,.19,.48,'steel')
    C(378.6,.5,z,.265,.083,'gold')
    C(379.03,-.33,z,.26,1.16,'black')
    C(379.03,.25,z,.22,.084,'cream')
  }
  for(const x of [348.5,353.5]) {
    for(const z of [493,499]){
      S(x,0,z,.18,3.11,.18,'teal')
      B(x,1.63,z,.24,.17,.24,'gold')
      B(x+(x>350?-.33:.33),2.64,z,.14,1.12,.11,'steel',0,0,x>350?.68:-.68)
    }
    B(x,3.06,496,.16,.21,8,'teal')
  }
  for(let i=0;i<15;i++)B(351,3.22,492.34+i*.52,6.31,.13,.495,i%4===0?'cream':'sage')
  bench(349.8,497.8)
  crate(349.53,494,1.57,2.05,1.1)
  crate(362.85,504.2,2,1.14,1.37)
  crate(366.1,514.73,1.18,1.5,.88)
  L(351,2.61,492.92,4.74,.63,'02   /   维修泊位','teal',pi)
  for (const z of [480.8,484.79]){
    for(const x of [347,356,364.4]){
      S(x,0,z,.24,3.9,.24,'teal')
      B(x,1.08,z,.27,.33,.27,'cream')
      B(x,3.44,z,.13,.79,.095,'steel',0,0,Math.sign(354-x)*.72)
    }
    B(355.5,3.72,z,19,.31,.29,'teal')
  }
  for(const s of [-1,1]){
    B(355.5,4.22,482.83+s*1.91,20,.24,4.06,'cream',0,s*.215)
    B(355.5,3.87,482.83+s*3.86,20.24,.34,.17,red)
    B(355.5,3.61,482.83+s*3.33,19.62,.098,.17,'teal')
    for(let i=0;i<3;i++) B(349.6+i*6,3.51,482.83+s*1.61,2,.13,.27,'light')
  }
  for(let i=0;i<6;i++){
    const x=346.1+i*3.74
    B(x,3.64,482.83,.12,.26,7.05,'teal')
    B(x,4.09,482.83,.125,.88,.12,'teal')
  }
  B(355.5,4.73,482.83,20.29,.16,.25,'teal')
  S(349.66,0,482.74,5.06,3.54,4.03,'teak')
  for(const s of [-1,1]){
    const z=482.74+s*2.04
    B(349.66,1.79,z,4.78,1.49,.07,'glass')
    for(let i=0;i<4;i++)B(347.38+1.52*i,1.78,z+.061*s,.065,1.51,.07,'cream')
    B(349.66,1.02,z+.12*s,4.82,.128,.43,'cream')
    L(349.66,2.99,z+.06*s,4.72,.61,'船 票   /   TICKETS','teal',s<0?pi:0)
    L(357.87,3.83,482.83+4*s,11.6,1.17,'海 角  客 运 港     /    PIER  17','teal',s<0?pi:0)
  }
  for(const x of [356.7,362.3]) bench(x,483.6)
  // The numbered gantry frames the approach. Keep the direction board
  // readable from the last bend of the downhill road.
  for(const s of [-1,1]){
    const x=372+s*4.34
    S(x,0,486,.42,5.18,.57,'teal')
    for(let i=0;i<4;i++)B(x,.5+i*.38,486,.46,.29,.61,i%2?red:'cream')
    B(372+s*3.5,3.97,486,.24,2.5,.37,'teal',0,0,s*.86)
    C(x,5.38,486,.14,.46,'beacon')
  }
  B(372,4.69,486,9.48,1.31,.74,'teal')
  B(372,3.64,486,6.57,1.07,.63,'black')
  B(372,5.47,486,9.72,.17,1.6,'cream')
  L(372,4.66,485.6,9.29,1.21,'J    /    海角码头    ↓','green',pi)
  L(372,4.66,486.4,9.29,1.21,'↑    南湾客运站    /   77','blue')
  for(const z of [488.8,501.2]){
    for(const d of [-1,1])B(372+d*.54,.028,z,1.46,.024,.24,'cream',d*.55)
  }
  // Refrigerated freight, an open customs canopy and hand carts on the east quay.
  for(const x of [383.4,396.6]) for (const z of [475,484.4]){
    S(x,0,z,.39,5.53,.39,'steel')
    B(x,1.12,z,.43,2.26,.43,'gold')
  }
  for(let j=0;j<3;j++){
    const z=474.94+j*4.73
    B(390,5.19,z,14,.5,.24,'teal')
    B(390,4.89,z,6,.08,.19,'light')
  }
  for(let j=0;j<31;j++)B(390,5.62+(j%2)*.087,474.13+j*.37,15.55,.13,.38,'teal')
  for(const s of [-1,1]) {
    const z=479.68+5.82*s
    B(390,5.35,z,15.53,.66,.24,'cream')
    L(390,5.32,z+.14*s,6,.76,'B   /   快件转运','rust',s<0?pi:0)
  }
  for(let i=0;i<5;i++){
    const x=385.5+(i%2)*2.44,z=477+Math.floor(i/2)*2.68
    crate(x,z,2.29,2.61,1.48+(i*71%11)*.154)
  }
  crate(395.2,482.2,2.08,3.36,1.53)
  crate(394.2,476.2,2.89,2.14,2.65)
  for(const [x,z,h] of [
    [343.4,474.8,11],[344.5,485.3,7.8],[365.77,477,9.9],
    [379.56,473.62,12],[380.3,485.5,7.75],[399.7,476.45,10.1],
    [401.22,485.31,7.9],[360.4,465.03,10.3],[407.9,471,11.8],
  ]){
    S(x,0,z,2.36,.55,2.35,'slab')
    B(x,.6,z,2.49,.14,2.49,'cream')
    B(x,.68,z,2.18,.07,2.18,'teak')
    S(x,.66,z,.44,h,.45,null)
    palm?.(x,.66,z,h)
  }
  for (const [x,z] of [[356,475],[383,469],[400,484],[343.6,486.2]])marker(x,z,5.1)
}
