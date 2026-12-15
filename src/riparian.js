import { lookouts } from './gorge.js'
import { localFrame } from './oasis.js'
import { brace } from './industry.js'

const sides=[-1,1],pi=Math.PI

function meter(f,x,y,z){
  const {B,C,panel}=f
  panel(x,y,z,1.147,.815,.209,'rubber',0,-.134)
  B(x,y+.026,z+.094,1.05,.617,.048,'screen',0,-.134)
  C(x,y-.529,z,.083,.494,'steel')
  B(x,y-.692,z,.473,.063,.296,'rubber')
  for(let j=0;j<9;j++) {
    const h=.052+Math.cos(.697*j)**2*.277
    B(x-.42+j*.105,y-.159+h*.5,z+.141-h*.068,.062,h,.011,j>6?'gold':'aqua',0,-.134)
  }
  panel(x,y-.681,z+.527,1.044,.056,.338,'black',0,.047)
  for(let i=0;i<3;i++)B(x,y-.649,z+.416+.083*i,.943,.01,.052,'steel')
}

function lookout(api,x,z,i){
  const f=localFrame(api,x,z)
  const {B,C,S,panel,L,wire}=f
  // Roof ridge, verge rafters and a working weather mast.
  B(0,10.296,0,.373,.203,11.86,'steel')
  B(0,9.913,0,.262,.446,11.623,'teak')
  for(const k of sides){
    const v=k*4.513
    B(0,9.334,v,.231,1.739,.249,'teak')
    B(0,4.379,k*4.852,9.839,.099,.153,'teak')
    for(const s of sides){
      brace(f,[s*3.597,8.471,v],[s*.057,9.997,v],.249,'drift')
      brace(f,[s*2.654,8.429,v],[s*1.588,9.367,v],.164,'drift')
      const u=s*4.47
      B(u,.333,v,.62,.618,.624,'slab')
      for(const y of [.719,1.92,3.976,5.86,7.685])B(u,y,v,.538,.112,.534,'teal')
      for(const n of sides)C(u+n*.191,4.072,v+k*.304,.056,.102,'steel','z')
      brace(f,[u,6.848,v],[s*2.896,8.306,v],.181,'teak')
      brace(f,[u,6.848,v],[u,8.306,k*2.941],.181,'teak')
    }
    for(let j=-4;j<=4;j++)B(k*4.866,4.724,j,.093,1.033,.119,'drift')
    B(4.894*k,5.314,0,.201,.127,9.986,'teak')
    B(4.893*k,4.435,0,.196,.267,9.986,'drift')
    for(let j=-6;j<=6;j++)B(2.451*k,4.21,j*.77,4.909,.034,.016,'teak')
    for(let j=0;j<7;j++)B(4.492*k,3.913,-4.39+j*1.45,1.275,.334,.273,'teak')
  }
  B(0,5.313,-4.933,10.137,.148,.208,'teak')
  B(-2.09,5.326,4.928,6.193,.148,.202,'teak')
  for(let j=-4;j<=4;j++)B(j,4.731,-4.941,.159,1.082,.139,'drift')
  for(let j=-4;j<1;j++)B(j,4.731,4.941,.159,1.082,.146,'drift')
  B(0,8.272,0,.158,.237,9.823,'drift')
  for(const k of sides)B(1.497*k,8.214,0,.093,.223,.272,'steel')
  C(0,11.893,-2.482,.114,4.238,'aluminum')
  C(0,10.187,-2.482,.225,.765,'steel')
  for(const k of sides)wire([0,12.754,-2.482],[3.994*k,9.073,-4.124],.057,.025)
  api.anemometer?.(x,14.152,z-2.482)
  api.sock?.(x,13.09,z-2.482)
  // Solar cells lie on the south landing's east roof pitch.
  for(const s of sides){
    const u=2.761,v=s*2.554
    B(u,9.564,v,4.267,.139,3.813,'aluminum',0,0,-.32)
    B(u+.024,9.646,v,4.146,.059,3.697,'glass',0,0,-.32)
    for(let j=-3;j<=3;j++)B(u+.027,9.685,v+j*.491,4.142,.027,.027,'aluminum',0,0,-.32)
    for(let j=-3;j<=3;j++)B(u+.041+j*.511,9.681-j*.169,v,.028,.026,3.692,'aluminum',0,0,-.32)
    B(2+s*.91,4.728,-1.371,1.687,.866,.068,'teal')
    for(let j=0;j<3;j++)B(2+s*.91,4.447+.293*j,-1.305,.377,.058,.031,'cream')
  }
  meter(f,1.13,6.072,-2.298)
  meter(f,2.482,6.072,-2.298)
  C(3.33,5.571,-1.913,.11,.374,'pearl')
  B(3.386,6.739,-2.351,.046,1.933,.044,'steel')
  for(let j=0;j<3;j++)panel(3.436,5.43+.089*j,-2.19,.39,.091,.389,j===1?'teak':'canvas')
  S(1.95,4.228,-.421,.761,.611,.73,null)
  C(1.95,4.458,-.421,.173,.481,'steel')
  panel(1.95,4.79,-.421,.818,.166,.733,'canvas',-.298)
  panel(1.833,5.162,-.058,.78,.711,.131,'canvas',-.298,-.103)
  // Pump enclosure, life ring and a calibrated steel staff below the deck.
  for(let j=-2;j<=2;j++)B(-3.423,.502+j*.161,3.116,2.21,.127,.131,'drift')
  for(const s of sides)B(-3.4+s*1.032,.69,3.136,.078,1.341,.106,'steel')
  L(-3.351,1.088,3.181,1.734,.361,'W 0'+(i+1)+'   /   泵组','teal')
  api.asset?.('portable_generator',x-3.33,1.357,z+2.19,1.837,.08)
  S(-3.36,1.35,2.183,1.54,1.046,1.046,null)
  B(-4.813,2.083,4.43,.489,1.607,.317,'drift')
  api.ring?.(x-5.119,2.221,z+4.397,.502,'sunset',-pi*.5)
  for(const s of sides) {
    B(-5.118,2.221+.499*s,4.397,.24,.197,.14,'pearl')
    B(-5.118,2.221,4.397+.502*s,.245,.139,.196,'pearl')
  }
  for(let i=1;i<4;i++)L(-4.866,.171+.906*i,-4.497,.31,.292,String(i),'teal',-pi/2)
}

function chest(api,x,z,w,h,count){
  const depth=1.307
  api.S(x,0,z,w,h,depth,null)
  for(const s of [-1,0,1])api.B(x+.401*w*s,.071,z,.131,.143,depth,'teak')
  for(let i=-2;i<=2;i++)api.B(x,.166,z+i*.273,w+.087,.072,.229,'drift')
  const size=Math.min(w/.82,(h-.202)/(.341*count))
  for(let i=0;i<count;i++){
    for(const k of sides) {
      api.asset?.('wooden_crate_01',x,.208+i*.341*size,z+.309*k,size,k===1?.029:pi-.021)
    }
  }
}

function corridor(api){
  const {B,C,S,L,wire,vine,bush}=api
  const steps=[-52.86,-48.221,-44.875,-41.992,-38.953,-34.577,-29.909]
  const x=-254.275
  const f=localFrame(api,x,0)
  for(let i=0;i<steps.length;i++){
    const z=steps[i],last=steps[i-1],h=3.587+Math.sin(i*2.114)*.104
    for(const s of sides){
      const u=x+s*2.094
      S(u,0,z,.248,h,.253,'teak')
      B(u,.232,z,.383,.467,.384,'slab')
      B(u,.486,z,.361,.174,.358,'steel')
      B(u,h-.309,z,.312,.247,.319,'bronze')
      brace(api,[u,h-1.119,z],[u-s*1.203,h-.079,z],.167,'drift')
      for(const k of sides)C(u,h-.321,z+k*.178,.059,.068,'aluminum','z')
      if(!i)continue
      B(u,h-.081,(z+last)/2,.244,.258,z-last+.258,'teak',0,-.014*Math.cos(2*i))
      if(s<0){
        wire?.([u+.213,2.872,last],[u+.213,2.872,z],.411,.04)
        wire?.([u+.213,2.865,last],[u+.213,2.865,z],.264,.023)
      } else if(i===3||i===4) {
        for(const y of [.539,1.059]) wire?.([u+.144,y,last],[u+.144,y,z],.106,.029)
      }
    }
    B(x,h,z,5.171,.339,.357,'drift')
    if(i%2===1){
      B(x,h-.193,z,.419,.136,.379,'steel')
      C(x,h-.433,z,.176,.369,'lantern')
      C(x,h-.697,z,.221,.117,'bronze')
      for(let j=0;j<7;j++)C(x+.191*Math.sin(j*.897),h-.446,z+.191*Math.cos(j*.897),.015,.428,'bronze')
      wire?.([x-1.847,2.914,z],[x,h-.173,z],.162,.029)
      B(x-1.852,2.78,z,.162,.34,.293,'teal')
    }
    if(i===0||i===steps.length-1){
      const sign=i===0?-1:1
      B(x,3.116,z,3.331,.694,.191,'teak')
      L(x,3.116,z+sign*.103,2.891,.546,'W 07   /   叠泉石廊','green',sign<0?pi:0)
      for(const k of sides){
        const a=x+k*2.04
        B(a,.913,z,.277,.135,.284,'gold')
        B(a,1.332,z,.277,.135,.284,'gold')
        vine?.(x+k*2.181,3.796,z+.243*sign,1.27,.81+.21*k,sign<0?pi:0)
        bush?.(a+k*.651,.033,z+.381*sign,1.566,1.056,k<0?0:3)
      }
    }
  }
  S(-256.035,0,-48.957,.537,2.669,.641,'teak')
  api.asset?.('power_box_01',-255.68,1.831,-48.971,2.06,pi/2)
  C(-255.806,.698,-48.965,.042,1.392,'steel')
  api.scan?.('namaqualand_boulder_04',-259.647,-1.22,-41.72,5.6,4.572,12.415,.044,-1,159)
  for(const v of [-33.2,-37.33,-42.961,-48.991,-52.61]){
    api.scan?.('namaqualand_boulder_04',-257.643,-.482,v,1.54,1.361,2.49,v,-1,63)
    bush?.(-257.211,.093,v-.539,1.23,.733)
  }
  chest(api,-256.13,-37,1.421,1.357,2)
  chest(api,-252.7,-43.8,1.38,.859,1)
  chest(api,-256.2,-45.8,1.228,1.721,3)
  // Narrow timber path stays below the normal step height.
  for(let j=0;j<77;j++){
    const z=-55.814+j*.382
    f.B(.041*Math.cos(z*2.),.016,z,1.79+.093*Math.sin(j*7.51),.083,.361,j%7===2?'teak':'drift',.006*Math.sin(z))
    for(const s of sides) {
      f.C(s*.721,.058,z,.032,.018,'steel')
      if(j%3===0)f.B(s*.716,-.037,z,.119,.131,1.169,'teak')
    }
  }
  for(const z of [-55.921,-26.647])B(x,.073,z,1.837,.05,.087,'gold')
  for(const z of [-35.38,-40.96,-46.243]){
    vine?.(x-1.89,3.748,z,2.294,1.168,pi/2)
    vine?.(x+1.918,3.736,z,2.436,1.657,-pi/2)
  }
}

export function riverWorks(api){
  corridor(api)
  lookouts.forEach(([x,z],i)=>lookout(api,x,z,i))
}
