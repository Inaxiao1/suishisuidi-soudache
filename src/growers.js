import { localFrame, lantern } from './oasis.js'
import { annex } from './valley.js'
import { roof } from './roof.js'
import { brace } from './industry.js'
import { stream } from './dispatch.js'

const pi=Math.PI, sides=[-1,1]
export function fruitCrate(f,x,y,z,hue='citrus',seed=3){
  const {B,turned}=f
  const rand=stream(seed*2158)
  B(x,y+.049,z,1.036,.11,.816,'teak')
  for(const s of sides){
    B(x+s*.493,y+.226,z,.063,.371,.819,'wood')
    for(const a of [.152,.351]) B(x,y+a,z+s*.388,1.023,.123,.062,'drift')
    B(x+s*.499,y+.366,z,.064,.078,.372,'teak')
  }
  for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
    const r=.081+.021*rand()
    turned('fruit',x+i*.183+.026*rand(),y+.22+.076*rand(),z+j*.204+.03*rand(),r,1.92*r,hue)
  }
}
function stall(f,hue,seed){
  const {S,B,awning,bush,L}=f
  S(0,0,0,4.377,.98,1.563,'teak')
  B(0,.979,0,4.551,.152,1.722,'wood')
  for(let i=-2;i<=2;i++)B(i*.849,.51,.774,.776,.782,.096,'drift')
  for(const k of sides){
    S(k*2.353,0,-.681,.161,3.398,.148,'teak')
    brace(f,[k*2.353,1.917,-.68],[k*2.353,2.715,1.72],.092,'teak')
  }
  B(0,3.239,-.683,5.311,.183,.172,'teak')
  awning(0,3.33,-.672,4.983,2.448,0,hue,.657)
  for(let j=-1;j<=1;j++)fruitCrate(f,j*1.314,1.053,.145,j===0?'redfruit':'citrus',seed+j)
  B(0,.71,.839,2.38,.572,.119,'teak')
  L(0,.71,.914,2.343,.512,'沙洲   /   鲜 果','wood')
  bush(-2.983,0,-.414,1.18,.96,3)
}
function growBed(f,len,rand){
  const {B,S,crop}=f
  S(0,0,0,1.847,.449,len,'teak')
  B(0,.437,0,1.739,.071,len-.131,'gravel')
  for(const s of sides){
    B(s*.911,.373,0,.119,.238,len+.056,'wood')
    B(0,.387,s*len*.5,1.914,.286,.117,'drift')
    for(let n=-1;n<=1;n++)B(.934*s,.293,n*(len*.5-.121),.114,.618,.137,'teak')
  }
  const n=Math.floor(len/.93)
  for(let j=0;j<n;j++){
    const v=(j/(n-1)-.5)*(len-1.07)
    for(const s of sides)crop(s*.413,.461,v+.176*rand(),.742+rand()*.441)
  }
}
function greenhouse(f,id,rand){
  const {B,C,S,L,frame,wire}=f
  const half=11.982,h=2.19,r=3.911
  const joints=14,span=half*2/6
  B(0,-.06,0,r*2+.451,.149,half*2+.747,'gravel')
  for(let j=0;j<7;j++){
    const v=j*span-half
    for(const k of sides){
      S(k*r,0,v,.116,h,.122,'steel')
      B(k*r,.139,v,.371,.323,.372,'cement')
    }
    for(let i=0;i<joints;i++){
      const angle=pi*(i+.5)/joints
      const x=r*Math.cos(angle),y=h+r*Math.sin(angle)
      const w=2*r*Math.tan(pi/(2*joints))
      B(x,y,v,w+.034,.074,.094,'steel',0,0,angle-pi/2)
      if(j!==0)continue
      // One side is rolled back to show the frame and irrigation.
      if(i>2&&!(i===joints-1&&id===1)){
        B(x,y,0,w+.017,.022,half*2+.092,'orchard',0,0,angle-pi/2)
      }
      if(i===2)C(x,y,0,.162,half*2+.633,'canvas','z')
    }
    if(j%2===0)B(0,h+.13,v,2*r+.03,.094,.114,'steel')
  }
  for(const k of sides){
    B(k*r,h,0,.143,.119,half*2,'steel')
    B(k*r*.631,h+r*.78,0,.127,.129,half*2,'forest')
    B(k*r*.881,h-.769,0,.073,.095,half*2,'steel')
    C(k*r,.694,0,.113,half*2,'steel','z')
    for(let j=0;j<=3;j++){
      const v=j*span*2-half
      B(k*r,1.06,v,.114,2.22,.176,'forest')
    }
    for(const t of sides){
      growBed(frame(k*2.211,t*6.719),9.515,rand)
      B(k*2.201,2.261,0,.091,.112,half*2,'steel')
      for(let j=0;j<8;j++){
        const v=t*(2.222+j*1.265)
        wire([k*2.201,2.25,v],[k*2.016,.629,v+.21],.014,.012)
      }
    }
    const door=frame(0,half*k,k<0?pi:0)
    door.B(0,3.241,0,5.217,.938,.217,'forest')
    door.L(0,3.243,.121,5.083,.792,'78   /   育苗   0'+id,'green')
    for(const s of sides) {
      door.B(s*2.58,2.906,0,.135,1.778,.137,'steel')
      door.B(s*2.589,1.112,0,.127,2.229,.126,'steel')
    }
  }
  B(0,h+r,0,.178,.194,half*2+.274,'steel')
}
export function orchard(api,x,z){
  const f=localFrame(api,x,z)
  const {B,C,S,L,crop,grass,frame,wire}=f
  const rand=stream(877)
  greenhouse(frame(-12.482,-2.351),1,rand)
  greenhouse(frame(-2.614,-2.351),2,rand)
  B(-7.525,-.073,13.114,25.426,.209,5.965,'pavers')
  stall(frame(-13.316,17.087,pi),'mint',29)
  stall(frame(-2.776,17.087,pi),'gold',65)
  wire([-10.965,3.363,17.774],[-5.126,3.363,17.774],.614,.018,true)
  for(let i=0;i<2;i++){
    const u=6.897+i*7.938
    for(let j=0;j<5;j++){
      const v=-14.631+7.156*j
      const k=1.19+rand()*.396
      crop(u,0,v,k,true)
      S(u,0,v,.368,1.817*k,.369,null)
      for(let m=0;m<8;m++){
        const a=m*2.394+j,r=rand()*2.131+.53
        grass(u+r*Math.sin(a),0,v+r*Math.cos(a),1.18,.33+rand()*.397)
      }
      if(j===0||j===4)f.bush(u+.962,0,v+1.062,1.019,1.032,3)
    }
    for(const j of [-1,0,1]){
      const v=j*10.822
      B(u+.962,.099,v,.087,.098,10.92,'black')
      C(u+.967,.283,v,.088,.587,'steel')
      C(u+.967,.597,v,.162,.119,'forest')
    }
  }
  for(const k of sides){
    B(10.886,-.062,k*10,3.521,.154,19.987,'gravel')
    const row=frame(10.888,k*18.641,k>0?0:pi)
    for(const s of sides){
      row.S(s*2.996,0,0,.227,3.708,.239,'teak')
      row.B(s*2.987,.334,0,.391,.682,.39,'sandstone')
      brace(row,[s*2.95,1.967,0],[s*1.589,3.338,0],.162,'teak')
    }
    row.B(0,3.371,0,6.814,.729,.375,'teak')
    row.B(0,3.817,0,7.326,.163,.936,'mint')
    row.L(0,3.398,.211,3.971,.632,'沙洲柑橘园','wood')
    row.vine(2.623,3.794,.482,2.219,1.557)
    row.vine(-2.536,3.791,.48,2.317,1.282)
  }
}
export function barn(api,side){
  const {x,z,angle}=annex(7,side)
  const f=localFrame(api,x,z,angle)
  const {B,S,L,frame,wire}=f
  const a=side?15:16,b=side?11:13,h=side?4.281:5.74
  const rand=stream(476+side)
  B(0,-.07,0,a*2+2.92,.191,b*2+3,side?'pavers':'floor')
  roof(f,a,b,h,side?3.787:5.127,side?'rust':'mint',side?'drift':'teak','teak',{timber:true,eaves:1.427,seam:'wood'})
  for(const k of sides){
    const face=frame(0,k*b,k>0?0:pi)
    for(const s of sides){
      const l=a-3.341,u=s*(a-l*.5)
      face.S(u,0,0,l,1.124,.411,'sandstone')
      face.S(u,3.08,0,l,h-3.08,.236,'drift')
      face.B(u,1.17,0,l,.182,.487,'wood')
      for(let j=0;j<=3;j++){
        const q=s*(3.36+j*l/3)
        face.S(q,0,0,.259,h,.355,'teak')
        face.B(q,.229,0,.372,.476,.471,'sandstone')
        if(j<1) continue
        const shut=face.frame(q-s*l/6,0)
        if(side&&j===2)continue
        if(!side||j===3) {
          shut.S(0,1.18,0,l/3-.092,1.97,.133,'teak')
          for(let m=-2;m<=2;m++)shut.B(m*.171*l/3,2.169,.072,.154*l/3,1.86,.081,m%2?'drift':'teak')
          for(const d of sides)shut.B(0,2.158,.171,l/3-.129,.116,.131,'wood',0,0,.392*d)
        }
      }
      face.awning(u,3.465,.303,l-.157,1.934,0,side?'rust':'mint',.513)
      face.vine(s*(a-1.01),h-.081,.337,3.793,2.188)
      const v=s*(b-3.148)
      if(!side) {
        for(let j=0;j<3;j++) {
          const t=frame(k*(8.136+j*2.551),v)
          t.S(0,0,0,2.389,1.278,2.193,'teak')
          t.B(0,1.258,0,2.523,.182,2.264,'wood')
          for(const a of sides)fruitCrate(t,.532*a,1.376,.416*s,j===1?'redfruit':'citrus',j+k*5+s)
        }
      } else stall(frame(k*10.011,s*(b-2.964),s===1?pi:0),k===s?'rust':'mint',s*k*17)
    }
    face.S(0,3.44,0,6.793,h-3.44,.411,'teak')
    face.B(0,h-.456,.361,7.972,.971,.397,'teak')
    face.L(0,h-.452,.591,7.639,.82,side?'78   /   农贸街':'78   /   分选仓','wood')
    const m=side?4:6
    for(let j=0;j<=m;j++){
      const v=b*(2*j/m-1)
      S(k*a,0,v,.262,h,.241,'teak')
      B(k*a,.38,v,.471,.772,.456,'sandstone')
      for(const d of sides) B(k*a,h-.781,v+.687*d,.156,.152,2.258,'teak',0,d*.822)
    }
    for(const d of sides){
      const len=b-2.271
      S(k*a,0,d*(b-len*.5),.271,.91,len,'sandstone')
      B(k*a,.966,d*(b-len*.5),.37,.173,len+.23,'teak')
      if(side){
        const p=frame(k*8.914,d*2.879,k*pi*.5)
        p.S(0,0,0,3.471,.903,1.447,'teak')
        for(let j=-1;j<=1;j++)fruitCrate(p,1.096*j,.911,0,'citrus',j+71)
      } else {
        growBed(frame(k*8.426,d*3.271,pi*.5),7.216,rand)
        growBed(frame(k*8.426,d*5.596,pi*.5),7.216,rand)
      }
    }
    wire([-a,h-.22,k*6.118],[a,h-.22,k*6.118],1.207,.018,true)
    if(!side)B(k*3.034,.051,0,.171,.016,2*b,'cream')
  }
  for(let j=-1;j<=1;j++)lantern(f,0,h-1.17,j*2*b/Math.round(b*.452),.221)
}
