import { box, cyl, bar, label, pbr, mat } from './render.js'

// Types use the same searchable footprint and back hinge, so the existing
// storage interaction and reach checks match the visible container.
export function softContainer(body,lid,name,materials){
  const {steel,black,bronze,cream,safety,red,teal}=materials
  const field=name==='勘测包'
  const shell=pbr('fabric_leather_02',field?0xa7bc8a:0x75b4d1,.73,.75,.04,.767)
  shell.color.multiplyScalar(2)
  const thread=mat(field?0x796648:0x253744,.11,.871)
  const belt=field?safety:teal
  box(body,0,.214,0,1.164,.41,.616,shell,.139)
  box(body,0,.046,0,1.081,.079,.545,black,.036)
  for(const s of [-1,1]){
    box(body,s*.565,.226,0,.138,.259,.479,thread,.055)
    box(body,s*.558,.337,0,.165,.088,.492,shell,.039)
    for(const k of [-1,1]){
      box(body,s*.344,.219,k*.294,.086,.371,.055,belt,.013)
      box(body,s*.344,.228,k*.33,.097,.12,.033,black,.009)
      box(body,s*.344,.223,k*.352,.081,.046,.011,steel)
    }
    box(body,0,.212,s*.302,.51,.227,.077,thread,.036)
    box(body,0,.268,s*.341,.481,.118,.037,shell,.016)
    box(body,0,.193,s*.351,.208,.073,.019,cream,.008)
    box(body,-.132,.193,s*.351,.034,.073,.019,red)
    box(body,.11,.276,s*.37,.17,.018,.012,black)
  }
  box(body,0,.41,0,1.031,.042,.541,black,.017)
  for(let i=-2;i<=2;i++)box(body,i*.201,.419,0,.172,.049,.407,i%2?steel:thread,.018)
  box(lid,0,.048,.332,1.102,.139,.597,shell,.067)
  for(const s of [-1,1]){
    box(lid,s*.344,.107,.329,.093,.033,.531,belt,.01)
    bar(lid,[s*.293,.117,.337],[s*.164,.194,.337],.023,thread)
  }
  cyl(lid,0,.196,.337,.027,.36,thread,'x')
  if(field){
    cyl(lid,0,.14,.148,.079,.962,bronze,'x')
    for(const s of [-1,1])cyl(lid,s*.331,.14,.148,.086,.078,thread,'x')
    label(lid,0,.123,.501,.392,.089,'SURVEY  17','#efe7c8',null,0,true)
  }
}
export function fileCase(body,lid,{steel,black,cream,bronze,teal,wood}){
  box(body,0,.216,0,1.202,.422,.606,teal,.027)
  for(const s of [-1,1]){
    for(let i=0;i<2;i++) {
      const h=.121+.189*i
      box(body,0,h,s*.311,1.151,.177,.039,steel,.014)
      box(body,-.308,h,s*.336,.256,.101,.022,bronze,.005)
      box(body,-.308,h,s*.349,.219,.072,.009,cream)
      box(body,.156,h,s*.367,.321,.031,.04,black)
      for(const k of [-1,1])box(body,.156+k*.144,h,s*.348,.033,.053,.057,black)
    }
    box(body,s*.557,.419,0,.083,.029,.582,bronze)
  }
  for(let i=-3;i<=3;i++){
    box(body,.006*i,.442+i*.005,i*.064,.956,.081,.055,i%2?cream:wood,.011)
    box(body,i*.116,.48+i*.005,i*.064,.142,.026,.038,i===2?teal:bronze)
  }
  box(lid,0,.074,.333,1.246,.128,.631,teal,.025)
  for(const s of [-1,1])box(lid,s*.592,.082,.333,.074,.15,.64,bronze,.011)
  label(lid,0,.144,.336,.647,.199,'档 案   /   17','#f0ead5',null,0,true)
}
