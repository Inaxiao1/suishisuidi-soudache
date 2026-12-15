import { trails } from './roads.js'

// Each texel stores distance to the closest road, which side it is on, and
// the longitudinal dash phase. Derivatives in the material reconstruct a
// continuous narrow edge even where the map covers more than one kilometre.
export function lanes(ctx) {
  const dim=ctx.canvas.width,scale=dim/1104
  const field=ctx.getImageData(0,0,dim,dim)
  const bytes=field.data
  const toTex=v=>Math.max(0,Math.min(dim-1,Math.floor((v+552)*scale)))
  for(const path of trails){
    let run=0
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i]
      const length=Math.hypot(u-x,v-z)
      const a=(u-x)/length,b=(v-z)/length
      const ex=toTex(Math.max(x,u)+7.2),ez=toTex(Math.max(z,v)+7.2)
      const sx=toTex(Math.min(x,u)-7.2),sz=toTex(Math.min(z,v)-7.2)
      for(let j=sz;j<=ez;j++) {
        const y=(j+.5)/scale-552-z
        for(let k=sx;k<=ex;k++) {
          const p=(k+.5)/scale-552-x
          const t=Math.max(0,Math.min(length,p*a+y*b))
          const q=(p-t*a)**2+(y-t*b)**2
          if(q>49) continue
          const d=Math.sqrt(q)
          const m=4*(k+j*dim),value=255-Math.round(18*d)
          if(bytes[m]>value&&bytes[m+3]>253)continue
          bytes[m]=value
          bytes[m+1]=128+(p*b-y*a)*18
          bytes[m+2]=128+126*Math.cos((run+t)*Math.PI*.25)
          bytes[m+3]=255
        }
      }
      run+=length
    }
  }
  ctx.putImageData(field,0,0)
}
