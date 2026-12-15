import { fieldFinds } from './stowage.js'
import { localFrame } from './oasis.js'
import { brace } from './industry.js'

// Low key survey landmarks connect the dry banks and abandoned outposts.
// Leave a clear approach around the hinge and on the water side.
export function surveyTeams(api){
  for(const [i,[x,z]] of fieldFinds.entries()){
    const side=[0,12,22].includes(i)?-1:[3,5,7,10,15].includes(i)?1:i%2?1:-1
    const g=localFrame(api,x+side*1.47,z)
    const {B,C,L,S,grass,bush,panel}=g
    const number='S '+String(i+1).padStart(2,'0')
    if([0,4,6,9,11,15,20].includes(i)){
      // Adjustable three-leg instrument stand, levelling drum and prism.
      S(0,0,0,.527,1.585,.5,null)
      for(let j=0;j<3;j++){
        const a=i+Math.PI*2*j/3
        const f=g.frame(0,0,a)
        brace(f,[0,0,.523],[0,1.346,.104],.065,'aluminum',.072)
        for(const s of [-1,1])brace(f,[s*.053,.457,.382],[s*.053,1.334,.109],.046,'safety')
        f.B(0,.515,.364,.165,.094,.152,'steel',0,-.33)
        f.C(0,.035,.512,.055,.123,'black')
      }
      C(0,1.322,0,.193,.069,'steel')
      C(0,1.437,0,.162,.121,'safety')
      C(0,1.51,0,.129,.047,'black')
      const h=g.frame(0,0,.174+i*2.6)
      for(const s of [-1,1])h.panel(.109*s,1.645,0,.058,.271,.212,'safety')
      h.C(0,1.666,0,.084,.29,'blue','z')
      h.C(0,1.666,.157,.071,.052,'glass','z')
      h.B(0,1.815,0,.263,.038,.096,'black')
      h.L(0,1.56,.124,.201,.059,number,'teal')
    }else if([1,3,8,13,17,21,22].includes(i)){
      S(0,0,0,.256,1.833,.25,'drift')
      for(let j=0;j<8;j++)B(0,.123+.212*j,0,.277,.193,.263,j%2?'linen':'sunset')
      B(0,1.682,0,.693,.4,.154,'steel')
      for(const s of [-1,1])L(0,1.689,s*.144,.638,.3,number,'teal',s<0?Math.PI:0)
      for(let j=0;j<5;j++)B(.187*side,.264+j*.205,.153,.114,.047,.048,'steel')
      bush(0,.006,.237,.715,.624,i%2?0:1)
    }else{
      // Split sample cores, numbered canisters and folding canvas mat.
      S(0,0,0,.827,.46,.646,null)
      B(0,.016,0,1.143,.039,.926,'canvas',.129)
      for(const side of [-1,1])B(0,.189,.282*side,.911,.307,.047,'teak')
      for(const side of [-1,1])B(.437*side,.189,0,.045,.307,.527,'drift')
      for(let j=-2;j<=2;j++)for(let t=0;t<2;t++){
        const r=.103*j
        C(0,.273+t*.097,r,.052,.825,j%2===0?'sandstone':'slab','x')
        C(-.32,.273+t*.097,r,.055,.038,'safety','x')
      }
      for(const s of [-1,1])L(0,.218,s*.311,.39,.17,number,'teal',s<0?Math.PI:0)
    }
    grass(.094,0,-.454,.681,.414)
    grass(-.033,0,.456,.505,.338)
  }
}
