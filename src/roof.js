import { brace } from './industry.js'

const pi=Math.PI,sides=[-1,1]

// The gable end, the last purlin and the overhang share one roof pitch.
// a and b are half-spans at the wall line, not at the gutter.
export function roof(f,a,b,base,rise,finish,wall,trim,options={}){
  const {B,C,gable,frame}=f
  const {eaves=.79,monitor=false,truss=true,timber=false,seam='steel'}=options
  const run=a+eaves
  const slope=rise/a,angle=Math.atan(slope)
  const width=Math.hypot(run,run*slope)
  const bottom=base-eaves*slope,peak=base+rise
  const depth=2*(b+eaves)
  const gap=monitor?1.61:0
  const span=run-gap
  for(const s of sides) {
    const y=bottom+span*slope*.5,x=(run+gap)*.5*s
    const turn=-angle*s
    B(x,y,0,span/Math.cos(angle)+.079,.201,depth,finish,0,0,turn)
    B(s*run,bottom-.057,0,.211,.364,depth+.08,trim)
    B(s*run,bottom-.247,0,.221,.047,depth+.12,seam)
    for(let i=1,n=Math.round(a/1.22);i<n;i++){
      const u=gap+span*i/n
      B(u*s,peak-u*slope+.111,0,.049,.067,depth+.027,seam,0,0,turn)
    }
    const front=frame(0,s*b,s<0?pi:0)
    front.gable(0,base-.047,0,a*2+.16,rise+.075,.253,wall)
    front.B(0,base-.088,.044,a*2+.325,.276,.376,trim)
    for(const k of sides) {
      front.B(k*run/2,(peak+bottom)/2-.053,eaves-.019,width+.133,.343,.206,trim,0,0,-k*angle)
      front.B(k*run/2,(peak+bottom)/2+.143,eaves-.066,width+.117,.071,.289,seam,0,0,-k*angle)
      front.B(k*a,base/2-.052,.29,.14,base,.175,trim)
      front.B(k*a,.53,.29,.217,1.047,.249,seam)
      if(timber) {
        brace(front,[k*a*.692,base,.243],[0,peak-.09,.243],.153,'teak')
        front.B(k*a*.404,base+rise*.299,.19,.192,rise*.569,.15,'teak')
      }
    }
    if(!timber&&rise>1.789){
      front.B(0,base+rise*.561,.154,a*.24,.323*rise,.262,'rubber')
      for(let j=-2;j<=2;j++)front.B(0,base+rise*(.557+j*.061),.309,a*.247,rise*.038,.19,'steel',0,-.311)
    }else if(timber){
      front.B(0,base+rise*.5,.237,.175,rise,.189,'teak')
    }
    if(monitor){
      const h=peak+.682
      B(s*gap,peak+.136,0,.175,1.226,b*1.678,'glass')
      for(let i=-4;i<=4;i++)B(s*gap,peak+.19,i*b*.205,.277,1.268,.104,trim)
      for(const y of [-.379,.188,.672])B(s*gap,peak+y,0,.251,.116,b*1.684,seam)
      B(0,h-.516,s*b*.842,2*gap+.26,1.231,.131,finish)
      B(0,peak-.103,s*b*.93,2*gap+.31,.55,b*.188+eaves*2,finish)
    }
  }
  if(monitor) {
    B(0,peak+.811,0,4.184,.241,b*1.73,trim)
    B(0,peak+.951,0,3.552,.059,b*1.651,seam)
  } else B(0,peak+.066,0,.499,.179,depth+.188,trim)
  if(!truss)return
  const spans=Math.max(2,Math.round(b*.452))
  for(let i=0;i<=spans;i++){
    const z=(i/spans-.5)*b*2
    B(0,base-.235,z,a*2+.211,.267,.185,trim)
    B(0,base+rise*.418-.114,z,.173,rise*.879+.34,.16,trim)
    for(const s of sides){
      B(s*a/2,base+rise*.5-.237,z,Math.hypot(a,rise),.221,.184,trim,0,0,-s*angle)
      brace(f,[s*a*.336,base-.147,z],[s*a*.645,base+.344*rise-.175,z],.103,seam)
      brace(f,[s*a*.336,base-.146,z],[0,peak-.35,z],.131,trim)
      if(i>0&&i<spans){
        B(s*a*.287,base-.454,z,2.818,.17,.425,seam)
        B(s*a*.287,base-.584,z,2.557,.114,.312,'light')
      }
    }
  }
}
export function bench(f,len=2.65,slatted=true) {
  const {B,S}=f
  const support=slatted?'steel':'teak'
  const plank=slatted?'drift':'ivory'
  S(0,0,-.094,len,.643,.771,null)
  for(const s of sides){
    B(s*len*.409,.244,0,.138,.511,.619,support)
    B(s*len*.409,.787,-.358,.127,.742,.103,support,0,-.138)
    B(s*len*.409,.727,.019,.097,.073,.79,support)
  }
  if(slatted)for(let i=0;i<4;i++)B(0,.533,-.223+i*.154,len,.078,.139,plank)
  else B(0,.513,.031,len,.151,.664,plank)
  for(const y of [.816,1.036])B(0,y,-.318-(y-.81)*.128,len,.164,.071,plank,0,-.137)
}
