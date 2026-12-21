import { compactGraphics } from './device.js'
import * as T from 'three'
import { canvasTex, V } from './render.js'

// Allocate the exact number of rows for the current plan. Short identifiers
// use narrow slots so tall entrance markers and long names both stay legible.
const tones={
  teal:'#0d3a45',mint:'#216e63',gold:'#ba7420',green:'#087258',
  blue:'#205879',rust:'#963622',red:'#832821',wood:'#593822',black:'#202a2d',
}
const width=4096,ch=72,margin=3
export function signs(){
  const labels=[],slots=new Map()
  function L(x,y,z,w,h,text,bg,angle=0,flat=false){
    const cw=Math.max(96,Math.min(576,Math.round(64*w/h/16)*16))
    const key=[text,bg,cw].join('/')
    if(!slots.has(key))slots.set(key,{text,bg,cw})
    labels.push({x,y,z,w,h,angle,flat,slot:slots.get(key)})
  }
  function finish(scene){
    let x=0,y=0
    for(const slot of slots.values()){
      if(x+slot.cw>width){x=0;y+=ch}
      slot.x=x
      slot.y=y
      x+=slot.cw
    }
    const height=y+ch
    const scale = compactGraphics ? 0.5 : 1
    const graphic=canvasTex(width*scale,height*scale,c=>{
      c.scale(scale,scale)
      c.textAlign='center'
      c.textBaseline='middle'
      c.font='bold 49px Arial, "PingFang SC", sans-serif'
      for(const {x,y,cw,text,bg} of slots.values()){
        if(bg){
          c.fillStyle=tones[bg]||tones.teal
          c.fillRect(x,y,cw,ch)
          if(cw>155){
            c.fillStyle='#ffffff70'
            c.fillRect(x+9,y+10,4,ch-20)
          }
          c.fillStyle='#0000002c'
          c.fillRect(x+margin,y+ch-margin-4,cw-2*margin,4)
        }
        c.fillStyle='#fff9e8'
        c.fillText(text,x+cw*.5,y+ch*.527,cw-27)
      }
    })
    graphic.anisotropy=8
    const positions=[],uvs=[],tmp=new V()
    for(const {x,y,z,w,h,angle,flat,slot} of labels){
      const g=new T.PlaneGeometry(w,h)
      if(flat)g.rotateX(-Math.PI/2)
      g.rotateY(angle)
      g.translate(x,y,z)
      const {position,uv}=g.attributes
      for(const i of g.index.array){
        tmp.fromBufferAttribute(position,i)
        positions.push(tmp.x,tmp.y,tmp.z)
        uvs.push((slot.x+margin+uv.getX(i)*(slot.cw-margin*2))/width,1-(slot.y+margin+(1-uv.getY(i))*(ch-margin*2))/height)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    const m=new T.MeshBasicMaterial({map:graphic,alphaTest:.39,polygonOffset:true,polygonOffsetFactor:-1})
    scene.add(new T.Mesh(geo,m))
    slots.clear()
    labels.length=0
  }
  return {L,finish}
}
