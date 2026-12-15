import { services,sites,annex } from './valley.js'
import { trails } from './roads.js'

// Join each forecourt to the actual nearest bend in front of the sign.
// The narrow tracks share the road texture's two spare off-road channels.
function entrance([x,z,,kind,q]) {
  const c=Math.cos(q*Math.PI/2), s=Math.sin(q*Math.PI/2)
  const point=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
  const paved=kind==='fuel'||kind==='freight'||kind==='clinic'
  const start=point(paved?1.012:1.7,4.74)
  const [u,v]=point(1.32,8.41)
  let end,best=Infinity
  for(const path of trails) for(let j=1;j<path.length;j++) {
    const [l,r]=path[j-1],[a,b]=path[j]
    const dx=a-l,dz=b-r
    const t=Math.min(1,Math.max(0,((u-l)*dx+(v-r)*dz)/(dx*dx+dz*dz)))
    const i=l+dx*t,k=r+dz*t
    const d=Math.hypot(u-i,v-k)
    if(d<best){end=[i,k];best=d}
  }
  const control=point(2.71,8.71+best*.25)
  const curve=[]
  for(let j=0;j<=7;j++){
    const t=j/7
    curve.push(start.map((p,k)=>p*(1-t)**2+2*t*(1-t)*control[k]+t*t*end[k]))
  }
  return {curve,paved}
}
// A pair of loading entrances in each compound opens onto the cross road.
// Sweep from the real door normal and ease into the main carriageway.
function loadingLane(index,side) {
  const source=annex(index,side)
  const [x,z,,,kind]=sites[index]
  const sign=side?-1:1,depth=side?11:13
  const a=source.point(0,sign*(depth+.33))
  const b=source.point(0,sign*(depth+6.64))
  const s=source.x>x?-1:1
  const c=[b[0]+.74*s,z+sign*1.23]
  const e=[b[0]+7.415*s,z]
  const curve=[]
  for(let j=0;j<=12;j++){
    const t=j/12,k=1-t
    curve.push(a.map((v,i)=>k*k*k*v+3*k*k*t*b[i]+3*k*t*t*c[i]+t*t*t*e[i]))
  }
  return {curve,paved:!['ward','market','home'].includes(kind),bay:true}
}
const lanes=services.map(entrance)
for(const i of sites.keys())if(i!==8)for(const side of [0,1])lanes.push(loadingLane(i,side))

export function accessTracks(c){
  for(const {curve,paved,bay} of lanes) {
    function path(offset,width,color){
      c.lineWidth=width
      c.strokeStyle=color
      c.beginPath()
      for(let j=0;j<curve.length;j++){
        const [x,z]=curve[j]
        const [l,r]=curve[Math.max(0,j-1)],[u,v]=curve[Math.min(curve.length-1,j+1)]
        const a=Math.atan2(u-l,v-r)
        c.lineTo(x+offset*Math.cos(a),z-offset*Math.sin(a))
      }
      c.stroke()
    }
    const w=bay?8.13:paved?6.531:4.31
    path(0,w+2.138,'rgba(86,63,0,.51)')
    path(0,w+.942,'#635600')
    path(0,w,'#598720')
    path(0,w-.835,'#599938')
    for(const s of [-1,1]){
      if(bay)path(s*3.28,.83,'#599684')
      path(s*1.083,.807,'#539485')
      path(s*1.082,.389,'#5199e6')
    }
    if(paved) for(const s of [-1,1]) path(s*2.261,.578,'#529739')
  }
}
export function inDrive(x,z,r=2.604) {
  for(const {curve,paved,bay} of lanes){
    if(Math.abs(x-curve[0][0])>35||Math.abs(z-curve[0][1])>35) continue
    const width=bay?r+1.731:paved?r+.692:r
    for(let j=1;j<curve.length;j++){
      const [a,b]=curve[j-1],[u,v]=curve[j]
      const dx=u-a,dz=v-b
      const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
      if((x-a-dx*t)**2+(z-b-dz*t)**2<width*width) return true
    }
  }
  return false
}
