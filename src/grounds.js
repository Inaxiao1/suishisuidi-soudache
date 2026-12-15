import { sites, services, inside, roadDistance, elevation, outer } from './valley.js'
import { extraPoints, shafts } from './basin.js'
import { inDrive } from './approaches.js'
import { randomSequence } from './render.js'

// Temporary half-metre occupancy field. Record actual paving and rotated
// floor plates, so a yard can have both a clean interior and a weedy gutter.
const pitch=2,side=2208,origin=side/2
export function groundSurvey(){
  const mask=new Uint8Array(side*side)
  function patch(x,z,w,d,rot=0,margin=.32){
    const c=Math.cos(rot),s=Math.sin(rot)
    const a=w*.5+margin,b=d*.5+margin
    const rx=Math.abs(c)*a+Math.abs(s)*b,rz=Math.abs(c)*b+Math.abs(s)*a
    const left=Math.max(0,Math.floor((x-rx)*pitch+origin))
    const right=Math.min(side,Math.ceil((x+rx)*pitch+origin))
    const top=Math.max(0,Math.floor((z-rz)*pitch+origin))
    const bottom=Math.min(side,Math.ceil((z+rz)*pitch+origin))
    if(left>=right||top>=bottom)return
    for(let j=top;j<bottom;j++){
      if(Math.abs(c*s)<.0001){
        mask.fill(1,j*side+left,j*side+right)
        continue
      }
      const dz=(j+.5-origin)/pitch-z
      for(let i=left;i<right;i++){
        const dx=(i+.5-origin)/pitch-x
        if(Math.abs(c*dx-s*dz)<a&&Math.abs(c*dz+s*dx)<b)mask[j*side+i]=1
      }
    }
  }
  const marked=(x,z)=>mask[Math.floor(x*pitch+origin)+Math.floor(z*pitch+origin)*side]
  const paving=(x,z,w,d,rot)=>patch(x,z,w,d,rot,.383)
  function finish(solids){
    for(const b of solids){
      if(b.ground||b.deck||b.slope||b.water||b.boundary||b.y>.55||b.y+b.h<.04)continue
      patch(b.x,b.z,b.w,b.d)
    }
    for(const [x,z,,y] of extraPoints)if(!y)patch(x,z,2.51,2.13)
    for(const {x,top,foot} of shafts)patch(x,(top+foot)*.5,5.1,15.4)
    const greens=[],stone=[],rand=randomSequence(71376)
    function plant(x,z,warm){
      if(marked(x,z)||roadDistance(x,z)<5.38||inDrive(x,z,2.247))return
      if(!inside(x,z)||Math.abs(x)<48&&Math.abs(z)<45)return
      if(!outer(x,z)&&(Math.abs(z+63)<12||z>140))return
      const edge=marked(x+1.54,z)||marked(x-1.54,z)||marked(x,z+1.54)||marked(x,z-1.54)
      const wet=.34*Math.cos(x*.348+z*.157)+.167*Math.sin(x*.811-z*.418)+.27*Math.cos(x*.223-z*.066)
      const green=wet+(edge?.501:.153)+(warm?-.168:.114)
      const litter=rand()<.23
      if(!litter&&green<rand()*.861)return
      const n=litter?7:5
      const height=(.177+.214*rand())*(edge?1:.77)
      for(let j=0;j<n;j++){
        const off=.13+1.246*rand()
        const a=x+off*Math.cos(j*2.398),b=z+off*.78*Math.sin(j*2.398)
        if(marked(a,b)||roadDistance(a,b)<5.22||inDrive(a,b,1.907))continue
        if(litter)stone.push([a,b,.042+rand()**3*.112])
        else greens.push([a,b,height*(.748+.513*rand()),(warm?.72:.387)+rand()*.211])
      }
    }
    for(const [i,[x,z,,,kind]] of sites.entries()){
      const warm=['shop','power'].includes(kind)
      for(let j=0;j<2550;j++){
        const a=x+(rand()-.5)*122.1,b=z+(rand()-.5)*116
        if(i===8&&a>x+12&&b>z+6)continue
        if(i===2&&a>x+14&&b>z+6)continue
        if(elevation(a,b)<.06)plant(a,b,warm)
      }
    }
    for(const [x,z] of services)for(let j=0;j<88;j++)
      plant(x+(rand()-.5)*25.6,z+(rand()-.5)*20.1,false)
    for(let j=0;j<18400;j++){
      const x=(rand()-.5)*354,z=(rand()-.5)*280
      if(Math.abs(x)<45&&Math.abs(z)<47)continue
      plant(x,z,true)
    }
    return {greens,stone}
  }
  return {paving,finish}
}
