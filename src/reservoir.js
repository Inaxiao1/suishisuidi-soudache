import { localFrame } from './oasis.js'
import { brace, fixedLadder, walkway } from './industry.js'

const sides=[-1,1],pi=Math.PI

function intake(f,n){
  const {B,C,L,frame,wire}=f
  const h=n===1?16.5:12.15,r=n===1?6.17:5.312
  // Rock socket, stepped penstock and a dark screened inlet below the valve house.
  C(0,2.657,0,r+.294,8.074,'slab')
  C(0,1.088,0,r+.358,.366,'steel')
  C(0,6.642,0,r+.527,.721,'cement')
  C(0,(h+5.88)/2,0,r-.636,h-5.826,'slab')
  for(let j=0;j<32;j++) {
    const a=j*pi/16
    const bay=frame(0,0,a)
    bay.B(0,3.735,r+.29,r*.196,4.01,.227,'black')
    bay.B(.093*r,3.728,r+.472,.211,4.405,.296,'steel')
    for(const k of sides)bay.B(r*.046*k,3.826,r+.427,.061,3.964,.12,'forest')
    if(j%4===0){
      bay.B(0,3.039,r+.599,.562,7.213,.728,'cement')
      bay.B(0,2.161,r+.967,.597,.514,.091,'gold')
      bay.B(0,1.441,r+.967,.597,.514,.091,'gold')
      bay.B(0,6.927,r+.51,.614,.411,.731,'steel')
    }
    if(j%2===0){
      bay.B(0,h-2.267,r-.674,r*.306,1.967,.382,'teal')
      bay.B(0,h-2.31,r-.467,r*.267,1.452,.057,'glass')
      bay.B(0,h-2.312,r-.413,.091,1.536,.092,'steel')
    }
  }
  C(0,h-.413,0,r+.25,.743,'paint')
  C(0,h-.849,0,r+.112,.118,'gold')
  walkway(f,h,2*r+.66,2*r+.66,'safety')
  const drum=frame(0,-1.447)
  drum.B(0,h+1.851,0,7.438,3.738,5.412,'cement')
  drum.B(0,h+3.812,0,8.167,.412,6.039,'teal')
  drum.B(0,h+3.474,0,7.705,.271,5.725,'gold')
  for(const s of sides){
    drum.B(0,h+2.04,s*2.731,7.288,1.372,.212,'glass')
    for(let j=-3;j<=3;j++)drum.B(j*1.101,h+2.012,s*2.849,.106,1.653,.171,'steel')
    drum.B(s*3.714,h+1.322,.832,.188,2.647,1.642,'steel')
    drum.B(s*3.857,h+2.068,.832,.081,.72,1.241,'glass')
    drum.B(s*3.911,h+2.959,.832,1.631,.132,2.257,'teal',0,0,-s*.114)
    drum.C(s*3.428,h+5.329,-2.201,.11,3.039,'aluminum')
    drum.C(s*3.428,h+6.952,-2.201,.134,.374,'beacon')
    B(0,h-.296,s*(r+.459),6.794,1.563,.362,'paint')
    L(0,h-.29,s*(r+.663),6.528,1.257,'0'+n+'   /   取 水 塔','blue',s===1?0:pi)
    for(let j=0;j<3;j++)B(s*4.235,h+.236+j*.197,0,.148,.093,3.811,'steel')
  }
  fixedLadder(drum,2.351,2.973,4.069+h)
  if(n===1){
    C(.48,h+7.56,-1.616,.128,7.717,'cream')
    for(let j=0;j<3;j++)B(.48,h+9.143+j*.643,-1.616,3.927-j*.632,.122,.169,'steel')
    for(const k of sides)wire([.48,h+9.928,-1.616],[4.34*k,h+.164,3.121],.283,.027)
  }
  // An elevated inspection walkway and two exposed conduits join the face of the dam.
  const len=n===1?34:26,w=3.869
  B(0,h-.187,len*.5,w,.402,len,'checker')
  for(const s of sides){
    C(.943*s,h-2.059,len*.5,.758,len,'paint','z')
    B(w*.48*s,h+.998,len*.5,.086,.083,len,'gold')
    B(w*.48*s,h+.519,len*.5,.068,.061,len,'gold')
    B(w*.48*s,h-1.61,len*.5,.286,.266,len,'steel')
    for(let j=0;j<=9;j++){
      const v=j*len/9
      B(w*.48*s,h+.488,v,.11,1.127,.116,'gold')
      C(.943*s,h-2.069,v,.874,.15,'aluminum','z')
      if(j<9)brace(f,[1.863*s,h-1.61,v],[1.863*s,h-.217,v+len/9],.179,'steel')
    }
  }
}
function damHoist(f,id){
  const {B,C,L,wire}=f
  for(const s of sides) {
    const u=9.996*s
    B(u,25.718,0,1.222,7.114,5.922,'gold')
    B(u,22.937,0,2.078,1.263,7.642,'steel')
    B(u,28.896,0,1.469,.578,7.847,'safety')
    for(const k of sides) {
      B(u,27.927,k*3.636,1.45,1.568,.381,'rust')
      B(u,24.177,k*2.979,1.355,.571,.181,'black')
      B(u,24.983,k*2.979,1.355,.571,.181,'black')
      brace(f,[u,26.019,k*2.913],[u*.632,29.942,k*2.913],.432,'gold')
      C(u,31.621,k*3.428,.173,.531,'beacon')
    }
    B(0,30.107,s*3.215,25.911,2.154,.907,'gold')
    B(0,31.338,s*3.356,26.218,.311,1.353,'steel')
    B(0,28.858,s*3.213,26.319,.246,1.017,'steel')
    B(0,30.146,s*3.771,13.193,1.683,.211,'teal')
    L(0,30.127,s*3.91,12.912,1.421,'S 17    /    起 重 机   0'+id,'teal',s>0?0:pi)
    wire([s*6.38,28.733,-3.34],[s*6.38,21.433,-7.812],.016,.073)
  }
  B(-6.391,27.857,-3.18,3.327,2.963,2.871,'teal')
  B(-6.391,27.949,-3.31,3.442,1.426,3.11,'glass')
  B(-6.391,29.43,-3.18,3.876,.232,3.412,'gold')
  for(let i=-5;i<=5;i++){
    const x=2.381*i
    B(x,30.016,0,.276,.478,6.116,'steel')
    for(const s of sides)B(x,30.042,s*3.679,.097,2.271,.118,'safety')
  }
}

export function reservoir(api){
  const f=localFrame(api,0,-172)
  const {B,frame}=f
  for(const s of sides){
    B(0,22.766,s*3.46,359,.327,.391,'steel')
    B(0,23.571,s*5.641,359,.138,.123,'gold')
    B(0,23.113,s*5.641,359,.087,.094,'gold')
    for(let j=-43;j<=43;j++)B(4.137*j,23.016,s*5.641,.125,1.187,.125,'steel')
  }
  for(const [i,x] of [-124,18,108].entries())damHoist(frame(x,0),i+1)
  for(const [i,x] of [18,-113,101].entries())intake(frame(x,i===0?-36:-28),i+1)
  for(const u of [-144,-108,-36,0,48,84,132]){
    for(let j=-1;j<=1;j++){
      const x=u+j*9.411
      B(x,7.13,-8.731,9.251,14.916,.594,'teal')
      for(let k=0;k<8;k++)B(x,1.116+k*1.761,-9.211,9.421,.331,.356,'steel')
      B(x,7.824,-9.431,.378,14.232,.592,'paint')
      for(const s of sides)B(x+s*4.44,8.76,-9.116,.617,17.679,1.343,'slab')
      B(x,14.687,-9.173,9.773,.522,1.529,'gold')
      B(x,15.411,-9.581,8.224,.152,.293,'gold')
      for(let k=-2;k<=2;k++)B(x+k*1.983,15.142,-9.581,.109,.841,.214,'gold')
    }
  }
  for(const [x,z,u,v] of [[-137,-216,-77,-226],[-56,-236,119,-232]]){
    api.boom?.(x,z,u,v)
  }
}
