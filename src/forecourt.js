import { brace, tower, walkway, fixedLadder } from './industry.js'
import { boxcar, louver } from './compound.js'
import { forkLift } from './fleet.js'
import { roof } from './roof.js'

const pi=Math.PI,sides=[-1,1]

function dispenser(f,slot,hue){
  const {S,B,C,L,panel}=f
  S(0,.02,0,1.36,2.25,.924,null)
  panel(0,.764,0,1.16,1.271,.854,hue)
  B(0,1.854,0,1.219,.943,.865,'pearl')
  panel(0,2.336,0,1.295,.145,.94,'steel')
  for(const k of sides){
    const t=k<0?pi:0
    B(0,1.911,k*.424,.967,.613,.114,'rubber')
    B(-.115,2.013,k*.493,.532,.21,.033,'screen')
    L(-.115,2.013,k*.521,.516,.177,k<0?'35.72':'9.408','black',t)
    for(let j=0;j<3;j++)B(.299,1.747+j*.173,k*.486,.143,.102,.059,j===2?'aqua':'safety')
    L(0,.935,k*.437,.787,.428,slot===1?'92':'95',hue==='mint'?'green':'rust',t)
    C(.738*k,1.756,0,.064,.418,'steel','x')
    // Form the return loop away from the face of the dispenser.
    const p=t=>[k*(.793+.467*Math.sin(t*pi)),1.73-.531*t-1.045*Math.sin(pi*t),-.184+t*.372]
    for(let i=0;i<11;i++)brace(f,p(i/11),p((i+1)/11),.055,'rubber')
    B(.678*k,1.238,.247,.171,.461,.152,'black',0,-.187,-.234*k)
    B(.691*k,1.361,.269,.195,.143,.154,'forest')
    C(0,.524,2.418*k,.091,.963,'safety')
    C(0,.648,2.418*k,.098,.223,'black')
  }
}
export function fuel(f,i){
  const {frame,B,C,L,S}=f
  const hue=i===5?'mint':i===2?'sunset':'teal'
  B(0,-.049,0,16.982,.157,16.385,'road')
  B(0,5.44,-.326,15.923,.446,10.948,'pearl')
  B(0,5.656,-.326,16.372,.357,11.117,hue)
  B(0,5.976,-.326,16.476,.366,11.225,'pearl')
  for(const s of sides){
    const u=s*3.273
    S(u,.021,-1.96,.633,5.334,.679,'pearl')
    B(u,1.414,-1.96,.681,.654,.724,hue)
    B(u,4.601,-1.96,.687,.407,.728,hue)
    for(const k of sides){
      brace(f,[u,4.074,-1.96],[u+1.419*k,5.336,-1.96],.197,'steel')
      B(3.991*k,5.116,2.857*s,4.157,.168,.605,'light')
    }
    C(u,.146,0,.114,1.175,'steel')
    B(u,.094,0,1.538,.16,6.471,'slab')
    for(const k of sides)B(u+k*.712,.171,0,.154,.09,6.372,'gold')
    B(0,5.712,-.326+5.611*s,8.883,.953,.21,hue)
    L(0,5.714,-.326+5.736*s,8.419,.755,'17   /   峡 谷 能 源',i===2?'rust':'teal',s>0?0:pi)
    dispenser(frame(u,.438),s,hue)
    B(u-1.743*s,.047,.247,.143,.028,12.745,'cream')
    B(u+1.658*s,.047,.247,.148,.028,12.745,'cream')
    for(let j=0;j<3;j++)B(u+2.633*s,.045,-.41+j*1.379,.744,.028,.185,'gold',.371)
  }
  louver(frame(.277,-6.616,0),hue)
  for(const s of sides) B(s*3.261,.057,4.55,2.088,.061,.721,'checker')
}

export function relay(f,i){
  const {frame,C,L,S,B,dish,wire}=f
  const scale=i===11?1:.753
  B(0,-.053,0,15.683,.187,14.367,'gravel')
  const rear=frame(-1.456,-3.318)
  tower(rear,3.65,8.45*scale,'steel',3)
  walkway(rear,8.45*scale,5.19,5.19,'gold')
  fixedLadder(rear,1.832,2.046,8.45*scale+.82)
  const mount=8.45*scale+.426
  C(-1.456,mount,-3.318,.898,.919,'paint')
  C(-1.456,mount+.53,-3.318,.673,.31,'gold')
  dish(-1.456,mount+.65+2.446*scale,-3.318,4.31*scale,.833+i*.16)
  for(const k of sides) {
    const x=4.391*k
    S(x,0,1.818,.284,6.294,.296,'steel')
    B(x,5.81,1.818,2.192,.232,.387,'aluminum')
    B(x,.831,1.818,.452,1.612,.456,'cement')
    for(let j=-1;j<=1;j++)C(x+.839*j,6.238,1.818,.115,.633,'forest')
    for(let j=0;j<3;j++)B(x+.972*k,1.132+j*.507,-3.625,.11,.108,4.497,'steel')
    for(const v of [-5.865,-1.359])S(x+.972*k,0,v,.136,2.323,.137,'steel')
    if(k>0) {
      S(3.513,0,-3.679,1.763,2.411,2.747,'paint')
      for(let j=0;j<7;j++)B(3.569,1.451,-4.863+.386*j,1.895,1.707,.118,'steel')
      for(let j=0;j<3;j++){
        C(3.981,2.717,-4.513+j*.786,.135,.89,'ivory')
        for(let n=0;n<4;n++)C(3.981,2.518+n*.165,-4.513+j*.786,.216,.065,'forest')
      }
      wire([4.391,6.199,1.818],[3.981,3.073,-2.941],.338,.033)
    }
  }
  for(const k of [-.839,0,.839])wire([-4.391+k,6.39,1.818],[4.391+k,6.39,1.818],.572,.036)
  louver(frame(-1.721,2.719),'forest')
  S(1.974,0,2.811,1.961,1.936,.81,'cream')
  B(1.989,1.46,3.221,1.848,.559,.106,'teal')
  L(1.989,1.466,3.291,1.741,.436,'R 17  /  继电','blue')
}

export function freightDepot(api,f,i,color){
  const {S,B,C,wire,pt,frame}=f
  const tilt=i===1?.123:i===9?-.106:.189
  B(0,-.056,0,16.91,.193,16.328,'floor')
  boxcar(frame(-.914,-6.281),color,'17   /   LY '+(260+i))
  if(i!==9) {
    const [x,z]=pt(-3.614,.421)
    api.asset?.('portable_generator',x,.046,z,2.489,0)
    S(-3.614,0,.421,1.97,1.42,1.46,null)
  }
  forkLift(frame(2.558,.221,tilt),i===9?'sunset':'gold')
  for(const k of sides){
    S(5.031*k,0,-2.793,.219,5.455,.226,'teal')
    C(k*5.031,.563,-2.793,.221,1.045,'slab')
    B(k*5.031,4.8,-2.793,.267,.482,.279,'gold')
    B(k*5.031,5.321,-2.027,.18,.165,1.911,'steel')
    B(k*5.031,5.126,-1.315,.781,.196,.496,'light')
    B(k*5.294,.061,.006,.142,.061,9.177,'gold')
  }
  wire([-5.031,5.024,-2.793],[5.031,5.024,-2.793],.417,.044)
  for(let j=-4;j<=4;j++) B(j*.838,.063,4.731,.42,.028,1.386,'gold',-.392)
  if(i===9){
    for(let j of [-1,0,1])for(const k of sides)S(-3.457+j*.91,.048,1.948+.923*k,.865,.922,.875,k>0?'teak':color)
  }
}

export function lumber(f,i) {
  const {S,B,C,L,frame,wire}=f
  const shed=frame(0,-1.802)
  const tone=i===3?'teal':i===15?'rust':'forest'
  B(0,-.058,-1.539,12.579,.17,10.474,'gravel')
  roof(shed,4.738,3.85,3.968,1.677,tone,'drift','teak',{timber:true,eaves:.855,truss:false})
  for(const s of sides){
    for(const k of [-1,0,1]) {
      const u=s*4.683,v=k*3.77
      shed.S(u,0,v,.247,4.083,.239,'teak')
      if(k!==0)brace(shed,[u,2.717,v],[u-1.45*s,3.946,v],.184,'teak')
      shed.B(u,.484,v,.387,.953,.398,'slab')
    }
    shed.B(s*4.68,3.968,0,.276,.267,8.759,'teak')
    for(const k of sides)shed.B(s*4.68,1.024,k*1.831,.192,.167,3.767,'drift')
    if(i!==17||s===1) {
      S(3.137*s,.032,.344,1.987,1.904,5.414,null)
      for(let j=0;j<3;j++)for(let k=0;k<3-j;k++){
        const u=s*(2.51+.624*k+j*.312),h=.396+j*.564
        const v=.24+.115*Math.sin(j*5+k*7+i)
        C(u,h,v,.312,5.32,'teak','z')
        for(const t of sides) {
          C(u,h,v+t*2.665,.259,.039,'ivory','z')
          C(u,h,v+t*2.684,.113,.043,'wood','z')
        }
      }
      for(const k of sides){
        const v=.233+k*1.639
        for(const d of sides)brace(f,[s*3.129+d*.971,.238,v],[s*3.129+d*.246,1.815,v],.082,'steel')
        B(s*3.129,1.818,v,.491,.079,.092,'steel')
      }
    }
  }
  wire([-4.691,3.659,1.97],[4.691,3.659,1.97],.412,.029)
  B(0,3.237,1.977,1.479,.135,.363,'light')
  for(let j=0;j<4;j++)B(.546,.748+j*.233,-4.125,6.676,.174,.847,j===1?'teak':'wood')
  S(.546,0,-4.122,6.78,.681,.953,'drift')
  S(-3.371,0,4.963,3.102,.832,.967,'teak')
  B(-3.371,.914,4.963,3.29,.171,1.073,'drift')
  L(-3.371,.558,5.469,2.51,.548,'防 火   /   禁 烟','red')
}
