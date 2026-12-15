import * as T from 'three'
import { canvasTex, plane } from './render.js'
import { boards } from './passes.js'
import { carriedMass } from './cargo.js'
import { carryLimit } from './dispatch.js'

export function crossingBoards(root) {
  const displays=new Map()
  for(const [key,x,y,z,w,h,angle] of boards) {
    if(!displays.has(key)){
      let ctx
      const map=canvasTex(896,144,c=>{ctx=c})
      const material=new T.MeshBasicMaterial({map,toneMapped:false})
      displays.set(key,{map,ctx,material,last:''})
    }
    const {material}=displays.get(key)
    plane(root,x,y,z,w,h,material,angle)
  }
  function update(key,text,open) {
    const sign=displays.get(key)
    if(sign.last===text)return
    sign.last=text
    const {ctx,map}=sign
    ctx.fillStyle='#0a161b'
    ctx.fillRect(0,0,896,144)
    ctx.fillStyle=open?'#65ffc9':'#ffad36'
    ctx.lineWidth=14
    ctx.lineJoin='round'
    ctx.lineCap='round'
    ctx.strokeStyle=ctx.fillStyle
    ctx.beginPath()
    if(open){
      ctx.moveTo(40,75);ctx.lineTo(75,109);ctx.lineTo(109,75)
      ctx.moveTo(75,100);ctx.lineTo(75,33)
    }else{
      ctx.moveTo(43,35);ctx.lineTo(107,104)
      ctx.moveTo(43,104);ctx.lineTo(107,35)
    }
    ctx.stroke()
    ctx.font='700 73px "PingFang SC",sans-serif'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(text,505,75,731)
    map.needsUpdate=true
  }
  return (p)=>{
    const open=p.dispatch?.road
    for(const key of ['F','G']){
      update(key,open===key?'本班通行   /   OPEN':'本局停运    改走 '+(open||'A')+' 点',open===key)
    }
    if(p.z<110||p.x<230)return
    const kg=carriedMass(p)
    const clear=kg<=carryLimit
    update('H',(clear?'通行':'超重')+'    '+kg.toFixed(2)+'  /  '+carryLimit+' kg',clear)
  }
}
