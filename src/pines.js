import { localFrame, lantern } from './oasis.js'
import { roof, bench } from './roof.js'
import { annex } from './valley.js'
import { brace } from './industry.js'
import { stream } from './dispatch.js'

const sides=[-1,1],pi=Math.PI
function post(f,x,z,h,size=.266){
  const {B,S}=f
  S(x,0,z,size*1.77,.719,size*1.77,'sandstone')
  S(x,.719,z,size,h-.69,size,'teak')
  B(x,.762,z,size*1.86,.148,size*1.86,'ivory')
  B(x,h-.557,z,size*1.31,.4,size*1.29,'drift')
  B(x,h-.228,z,size*1.56,.18,size*1.59,'teak')
}
function pergola(f) {
  const {B,frame,vine,S}=f
  const h=3.753,half=10.816,w=2.217
  for(const s of sides){
    for(let i=-2;i<=2;i++){
      const v=i*half*.5
      post(f,s*w,v,h)
      for(const j of sides){
        if(Math.abs(i+j*.5)>2)continue
        brace(f,[s*w,h-1.293,v],[s*w,h-.176,v+j*1.198],.147,'teak')
      }
      if(i===0)continue
      B(s*w,h-.08,v,.208,.196,5.526,'teak')
      if(s===1&&i%2===0)vine(0,h+.117,v+.15,3.071,.964)
      if(s===-1&&i%2!==0){
        const seat=frame(-1.768,v*.84,pi/2)
        bench(seat,2.793)
      }
    }
    B(s*w,h-.086,0,.319,.232,23.657,'teak')
    for(let k=-1;k<=1;k++){
      const z=k*7.53
      const v=frame(s*w,z,s*pi*.5)
      v.vine(0,h+.39,.132,4.47,1.461+.282*s)
      for(let i=-1;i<=1;i++)v.bush(i*.974,h+.15,0,1.122,.665,k===s?1:0)
    }
    for(const z of [-7.291,7.291]){
      const deck=frame(s*2.151,z)
      deck.S(0,0,0,.327,.837,2.401,'teak')
      deck.B(0,.913,0,.451,.14,2.658,'drift')
    }
  }
  for(let i=-13;i<=13;i++){
    const v=.887*i
    B(0,h+.108,v,5.669,.228,.185,i%3?'teak':'drift')
    for(const s of sides)B(s*2.717,h+.097,v,.181,.213,.19,'bronze')
    if(i%4===0) B(0,h+.221,v,3.989,.092,.629,'mint')
  }
  B(0,-.044,0,5.69,.14,25.596,'pavers')
  B(0,h-.049,0,.141,.23,22.881,'teak')
  for(let j=-1;j<=1;j++)lantern(f,0,2.821,j*7.096,.193)
}
function pavilion(f,name) {
  const {B,S,L}=f
  const half=4.186,b=3.794,h=3.83
  roof(f,half,b,h,2.516,'teal','drift','teak',{timber:true,eaves:.998,truss:false,seam:'bronze'})
  B(0,-.028,0,2*half+.967,.131,b*2+.792,'drift')
  for(let i=-7;i<=7;i++)B(.593*i,.041,0,.019,.015,b*2+.719,'teak')
  for(const s of sides){
    B(s*half,h-.08,0,.324,.277,2*b+.555,'teak')
    for(const k of sides){
      const x=half*k,z=b*s
      post(f,x,z,h,.371)
      brace(f,[x,2.11,z],[x-k*1.55,h-.132,z],.217,'teak')
      brace(f,[x,2.283,z],[x,h-.139,z-1.621*s],.181,'teak')
      lantern(f,x-k*.931,2.833,z,.193)
      S(x,.02,s*(b-1.576),.187,.923,3.014,'drift')
      B(x,1.058,s*(b-1.576),.312,.162,3.163,'teak')
    }
    bench(f.frame(s*3.561,0,-s*pi/2),3.32)
    B(0,3.398,b*s,4.168,.877,.174,'teak')
    L(0,3.399,(b+.113)*s,3.843,.741,name,'wood',s===1?0:pi)
  }
}
function bath(api,f,seed) {
  const {C,S,pt,tree,bush}=f
  const rand=stream(seed)
  const r=4.212
  C(0,.282,0,r,.562,'sandstone')
  C(0,.572,0,r+.124,.173,'ivory')
  C(0,.648,0,r-.169,.045,'water')
  api.pool?.(...pt(0,0),.6705)
  for(let j=-3;j<=3;j++){
    const z=r*.28*j
    S(0,0,z,2*Math.sqrt(r*r-z*z),.651,.294*r,null)
  }
  for(let j=0;j<8;j++){
    const a=j*2.395,rad=j*.381,w=1.166+rand()*.771
    const u=Math.cos(a)*rad,v=Math.sin(a)*rad
    api.scan?.('namaqualand_boulder_04',pt(u,v)[0],.101,pt(u,v)[1],w,w*(.884+rand()*.598),w*1.37,a,-1,112)
  }
  tree(.296,.781,-.507,8.636,.831)
  S(.281,.623,-.522,.473,6.837,.467,null)
  for(let j=0;j<7;j++){
    const a=2.395*j
    bush(1.117*Math.cos(a),.647,1.067*Math.sin(a),1.39,.791+rand()*.439,j%4===0?1:0)
  }
}
function flowerBed(f,len,seed){
  const {B,S,bush}=f
  S(0,0,0,1.599,.523,len,'sandstone')
  B(0,.536,0,1.737,.163,len+.148,'ivory')
  B(0,.627,0,1.381,.034,len-.18,'gravel')
  const rand=stream(seed)
  for(let j=0;j<len/.862;j++){
    const v=len*.5-.476-j*.839
    bush(rand()*.716-.358,.646,v,.813+rand()*.561,.511+.577*rand(),j%3?(seed%3+1):0)
  }
}
export function pineGarden(api,x,z){
  const f=localFrame(api,x,z)
  const {frame,S,B,tree,grass,bush,L}=f
  const rand=stream(573)
  const pine=(u,v,t)=>{
    tree(u,0,v,t,.873)
    S(u,0,v,.464,t,.458,null)
    for(let j=0;j<7;j++){
      const a=u+Math.sin(j*2.39)*1.36,b=v+Math.cos(j*2.39)*1.37
      grass(a,0,b,1.281,.51+rand()*.278)
      if(j%3===1)bush(a,0,b,1.194,.734+rand()*.635,j===4?2:0)
    }
  }
  // An off-centre tea pavilion with two paths around the thermal pool.
  pavilion(frame(1.446,-13.685),'73   松 风 亭')
  bath(api,frame(-.451,.159),83)
  B(-.31,-.085,0,17.994,.227,17.713,'pavers')
  for(const s of sides){
    pergola(frame(s*11.638,2.135))
    for(let k=0;k<=3;k++){
      const u=16.076*s,v=-13.151+8.644*k
      pine(u+.25*rand(),v+rand(),9.16+5.218*rand())
      if(k<3)pine(u+1.491*s,v+3.213,6.212+4.815*rand())
    }
    pine(s*7.777,-14.697,13.64+s)
    pine(s*8.483,16.666,9.733-s)
    for(const k of sides)flowerBed(frame(s*8.091,k*4.494),5.151,17+k+s)
    flowerBed(frame(s*5.467,15.474),7.942,86+s)
    flowerBed(frame(s*12.543,-10.562,pi/2),5.131,74+s)
    for(let j=0;j<4;j++){
      const v=-7.438+j*6.1
      const u=s*6.331
      S(u,0,v,.318,2.113,.311,'teak')
      B(u,1.768,v,.438,.519,.443,'lantern')
      for(const a of sides)for(const b of sides)B(u+a*.216,1.768,v+b*.219,.051,.557,.051,'bronze')
      B(u,1.474,v,.548,.127,.548,'teak')
      B(u,1.803,v,.453,.025,.453,'bronze')
      B(u,2.124,v,.632,.223,.626,'teal')
      f.turned('cap',u,2.219,v,.417,.367,'teal')
    }
    const a=frame(s*6.278,19.941)
    a.S(0,0,0,4.987,1.318,1.121,'sandstone')
    a.B(0,1.387,0,5.276,.151,1.187,'teak')
    a.L(0,.84,.591,3.996,.627,'松 林   /   温 泉','green')
    for(let t=-2;t<=2;t++)a.bush(t*.972,1.471,.096,.936,.604,t%2?1:0)
    B(s*4.151,-.074,14.96,2.376,.19,13.218,'drift')
    for(let j=-6;j<=6;j++)B(4.152*s,.029,14.96+j,2.388,.022,.024,'teak')
    bench(frame(3.317*s,7.611,pi),3.347)
  }
  for(let j=-8;j<=8;j++){
    const v=14.563+.714*j
    B(.588*Math.sin(v*.379),.016,v,3.413,.048,.689,'ivory',Math.cos(v*.379)*.182)
    for(const k of sides)grass(.588*Math.sin(v*.379)+2.106*k,0,v,.731+rand(),.438+rand()*.156)
  }
}
function bed(f,num) {
  const {S,B,C,panel,L}=f
  S(0,0,0,1.331,.883,2.52,null)
  B(0,.438,0,1.326,.136,2.45,'aluminum')
  panel(0,.621,0,1.293,.259,2.412,'linen')
  panel(0,.781,.389,1.318,.117,1.562,'forest')
  panel(0,.866,-.255,1.326,.082,.387,'pearl')
  panel(0,.858,-.843,1.087,.19,.588,'linen',0,.137)
  for(const s of sides){
    B(0,s===1?.658:.842,s*1.221,1.382,s===1?.421:.804,.079,'drift')
    B(.67*s,.848,0,.044,.062,1.619,'steel')
    for(const j of sides) {
      C(s*.629,.412,1.174*j,.042,.631,'steel')
      C(.623*s,.154,1.151*j,.108,.062,'rubber','x')
      B(.671*s,.646,.761*j,.045,.419,.047,'steel')
    }
  }
  L(0,.719,1.271,.409,.236,num,'green')
  S(.989,0,-.877,.661,.821,.633,'drift')
  B(.989,.852,-.877,.733,.118,.706,'ivory')
  C(.912,1.063,-.847,.12,.343,'pearl')
  C(.912,1.241,-.847,.118,.063,'paint')
  C(-.574,1.433,-1.219,.021,1.998,'aluminum')
  B(-.583,2.38,-1.22,.571,.053,.041,'steel')
  panel(-.771,2.09,-1.22,.199,.378,.087,'pearl')
}
function bookcase(f){
  const {S,B}=f
  S(0,0,0,3.719,2.411,.733,'teak')
  for(let i=0;i<5;i++){
    const base=.111+i*.451
    B(0,base,.021,3.75,.11,.771,'drift')
    for(let j=-8;j<=8;j++){
      const h=.18+.126*Math.abs(Math.sin(j*4+i*9))
      B(j*.199,base+.061+h*.5,.341,.166,h,.231,['red','blue','cream','forest'][(j+i+8)%4])
    }
  }
}
function chaletFace(f,half,h,main,title){
  const {B,S,L,frame}=f
  const pitch=half*.4
  for(let i=-2;i<=2;i++){
    const u=i*pitch
    if(i!==0){
      S(u,0,0,pitch,1.076,.291,'sandstone')
      B(u,1.121,0,pitch,.159,.471,'teak')
      if(Math.abs(i)===2)S(u,1.07,0,pitch,2.06,.183,'ivory')
      else {
        for(const k of sides){
          B(u+pitch*k*.39,2.094,.201,pitch*.18,1.932,.144,'drift')
          for(let j=-3;j<=3;j++)B(u+pitch*k*.39,2.108+j*.245,.278,pitch*.188,.154,.139,'teak',0,.172)
        }
        B(u,3.039,0,pitch,.164,.342,'teak')
        B(u,2.681,0,pitch*.643,.084,.128,'teak')
        for(let k=-2;k<=2;k++)B(u+k*pitch*.104,2.884,0,.084,.474,.14,'teak')
        flowerBed(frame(u,.873,pi*.5),pitch*.691,i+23)
      }
    }
    S(u,3.128,0,pitch,h-3.128,.268,'ivory')
    B(u,h-.211,0,pitch,.233,.361,'teak')
    for(const k of sides){
      const x=u+k*pitch*.5
      if(k>0&&i<2)continue
      post(f,x,0,h,.316)
      for(const j of sides)B(x+j*.491,h-.624,.237,1.696,.164,.147,'teak',0,0,j*.767)
    }
  }
  if(main){
    for(const k of sides) {
      const x=k*(pitch/2+.367)
      post(f,x,2.579,3.391,.316)
      B(x,3.373,1.559,.27,.183,3.712,'teak')
      B(x,2.913,1.841,.144,.151,2.21,'teak',0,-.521)
      lantern(f,x-.623*k,2.981,2.63,.167)
    }
    B(0,3.687,1.463,pitch+3.837,.219,4.095,'teal',0,.137)
    B(0,3.343,3.462,pitch+3.934,.371,.218,'teak')
    B(0,h-.728,.356,7.821,1.005,.311,'teak')
    L(0,h-.721,.539,7.636,.852,title,'wood')
  }
}
export function chalet(api,side){
  const {x,z,angle}=annex(2,side)
  const f=localFrame(api,x,z,angle)
  const {B,S,L,frame}=f
  const a=side?15:16,b=side?11:13,h=side?4.701:5.381
  const title=side?'松林   /   阅览室':'松林   /   疗养病房'
  B(0,-.057,0,a*2+3.16,.169,b*2+3.38,'drift')
  roof(f,a,b,h,side?4.206:5.388,'teal','drift','teak',{timber:true,eaves:1.152,seam:'bronze'})
  for(const s of sides){
    chaletFace(frame(0,s*b,s>0?0:pi),a,h,true,title)
    chaletFace(frame(s*a,0,s*pi/2),b,h,false,title)
    for(const k of sides) {
      const u=k*(a-3.411)
      if(!side){
        const ward=frame(u,s*6.756,k*pi*.5)
        const row=(k>0?1:0)+(s>0?2:0)
        for(let j=-1;j<=1;j++)bed(ward.frame(j*3.097,0,pi),String(row*3+j+2).padStart(2,'0'))
        const x=7.738*k
        S(x,0,s*6.566,.111,2.041,6.927,'forest')
        for(let i=0;i<8;i++)B(x,1.144,s*(3.354+i*.91),.253,1.886,.11,'mint')
        B(x,2.111,s*6.566,.176,.189,7.212,'steel')
        B(x+.116*k,1,s*6.566,.165,.272,6.932,'pearl')
      }else{
        bookcase(frame(u,s*(b-.494),s===1?pi:0))
        bookcase(frame((a-.473)*k,s*5.184,-k*pi/2))
        const table=frame(k*7.823,s*3.696)
        table.S(0,0,0,4.341,.963,1.17,null)
        table.B(0,.867,0,4.378,.167,1.226,'teak')
        for(const d of sides){
          table.B(d*1.817,.454,0,.166,.873,1.121,'drift')
          bench(table.frame(0,1.193*d,d===1?pi:0),3.637)
          table.B(.852*d,.97,.072,.511,.11,.827,'wood',d*.276)
          table.B(.852*d,1.032,.072,.488,.04,.711,'pearl',d*.273)
        }
        lantern(table,0,h-1.133,0,.226)
      }
    }
    B(s*3.582,.051,0,.189,.026,b*2,'teak')
    B(s*3.194,.055,0,.117,.023,b*2,'teal')
    // Match each flue's flashing to the actual pitch of its roof.
    const chimney=frame(s*10.43,-b*.691)
    const slope=(side?4.206:5.388)/a
    const line=h+slope*(a-10.43)
    chimney.B(0,line+.072,0,1.916,.184,1.561,'bronze',0,0,-s*Math.atan(slope))
    chimney.B(0,line+1.065,0,1.383,2.73,1.131,'sandstone')
    chimney.B(0,line+2.45,0,1.517,.219,1.286,'teak')
    for(const k of sides)chimney.C(k*.344,line+2.844,0,.226,.654,'sandstone')
    if(side) {
      chimney.S(0,0,0,1.819,.214,1.65,'sandstone')
      chimney.S(0,.213,0,1.421,1.716,1.176,'slab')
      chimney.B(0,1.935,0,1.563,.165,1.295,'steel')
      chimney.B(0,1.046,.62,1.162,1.058,.104,'rubber')
      chimney.B(0,.557,.747,1.372,.125,.421,'steel')
      chimney.B(0,1.05,.674,.91,.794,.028,'glass')
      chimney.C(0,1+(line+.24)/2,0,.291,line-1.76,'steel')
      for(const y of [2.13,line-.861])chimney.C(0,y,0,.344,.181,'bronze')
    } else {
      chimney.B(0,line-.182,0,1.443,.612,1.181,'steel')
      chimney.B(0,line-.392,0,4.727,.467,1.014,'aluminum')
      chimney.B(2.283*s,(line+h)/2-.233,0,.992,line-h+.45,1.012,'aluminum')
      chimney.B(2.283*s,h-.331,0,1.348,.224,1.413,'steel')
      for(let i=-3;i<=3;i++)chimney.B(2.283*s,h-.452,i*.164,1.11,.066,.091,'rubber')
    }
  }
}
