import { channels, channelAt, annex, sites, outer, roadDistance, waysideAt, wading } from './valley.js'
import { inlet } from './coast.js'
import { level } from './basin.js'
import { lookouts } from './gorge.js'
import { inDrive } from './approaches.js'

// The satellite halls rotate towards their individual branch roads. Test the
// listening position in hall space, including the two open gables.
const halls=sites.flatMap((site,i)=>[0,1].map(side=>({
  ...annex(i,side),a:side?15:16,b:side?11:13,height:side?4.68:5.76,
  cover:i===7?.57:i===8?.68:i===2?.91:.83,
  floor:i===2?'timber':i===7?'gravel':'step'
})))
function hallAt(x,y,z) {
  if(y>5.76)return
  for (const h of halls){
    const dx=x-h.x,dz=z-h.z
    if(Math.abs(dx)>21||Math.abs(dz)>21||y>h.height) continue
    if(Math.abs(dx*h.c-dz*h.h)<h.a&&Math.abs(dx*h.h+dz*h.c)<h.b)return h
  }
}

// A continuous response for exposure and outside ambience. Door transitions
// are eased by the camera and the Web Audio envelopes.
export function shelter({x,y,z},buildings){
  if(y<-.55)return 1
  for(const [a,b,w,d,,,n=2] of buildings)
    if(y<n*level-.2&&Math.abs(x-a)<w*.5&&Math.abs(z-b)<d*.5)return 1
  if(!outer(x,z)){
    if(z< -73.48&&z> -90.34&&x< -141.98&&x> -169.31&&y<8.26)return .74
    if(z< -76.65&&z> -90.56&&x>142.83&&x<158.18&&y<4.6)return .453
    if(x> -43.37&&x< -29.6&&z< -139.33&&z> -148&&y<7.52)return y>4?.72:.493
    if(x> -44&&x< -15.5&&z> -148&&z< -133&&y<4)return .44
    if(x> -8&&x<9&&Math.abs(z+127.65)<2.42&&y>7&&y<11.6)return .58
    return 0
  }
  if(y<9&&Math.abs(x-118)<6.36&&z< -449.8&&z> -480)return Math.min(.97,(-449.8-z)*.32)
  if(Math.abs(x+66)<5.51&&Math.abs(z+172)<6&&y<6)return .83
  if(Math.abs(x+254.275)<3.19&&z< -29&&z> -53&&y<6)return .56
  if(Math.abs(x-355.5)<9.76&&Math.abs(z-482.83)<3.41&&y<3.6)return .34
  for(const [a,b] of lookouts)if(y<8&&Math.abs(x-a)<5&&Math.abs(z-b)<5)return .32
  const hall=hallAt(x,y,z)
  if(hall)return hall.cover
  if(y<4){
    const stop=waysideAt(x,z)
    if(stop&&Math.abs(x-stop[0])<4.91&&Math.abs(z-stop[1])<4.91)
      return stop[3]==='camp'||stop[3]==='timber'? .16:.28
  }
  return 0
}

export function stepSurface(p,solids){
  const {x,z,y}=p
  if(wading(p))return 'splash'
  for(const b of solids.local?.(x,z)??solids)
    if(b.stairs&&Math.abs(b.y+b.h-y)<.21&&x>b.left-.13&&x<b.right+.13&&z>b.top-.13&&z<b.bottom+.13)return 'grate'
  if(y>=-.3&&!outer(x,z)){
    if(Math.abs(z+63)<10)return 'grate'
    if(y>4&&x< -141&&x> -171&&z> -79.81&&z< -50)return 'grate'
    if(y>4&&x> -8&&x<9&&Math.abs(z+120)<12)return 'grate'
  }
  if(y<-.3||!outer(x,z))return 'step'
  if(z>=488&&inlet.piers.some(([a,b,l,r])=>x>=a&&x<=b&&z>=l&&z<=r))return 'timber'
  if(Math.abs(x+254.275)<.966&&z> -56&&z< -26)return 'timber'
  for(const [a,b] of lookouts) if(Math.abs(y-4.2)<.32&&Math.abs(x-a)<5&&Math.abs(z-b)<5)return 'timber'
  const branch=channels[1]
  const i=branch.cuts.findIndex(([a,b])=>z>=a&&z<b)
  if(i!==-1){
    const [l,r]=channelAt(branch.rows,z)
    if(x>=l-2&&x<=r+2)return i===2?'timber':'step'
  }
  const hall=hallAt(x,y,z)
  if(hall)return hall.floor
  if(y<.22&&(z>=472&&z<488&&Math.abs(x-372)<=31 || Math.abs(x-288)<22&&Math.abs(z+147)<25 || Math.abs(x+66)<6&&z>=-324&&z< -156))return 'step'
  const road=roadDistance(x,z)
  if(road<4.7)return 'step'
  if(road<6.98||inDrive(x,z,3)||waysideAt(x,z))return 'gravel'
  for(const [a,b] of sites) if(Math.abs(a-x)<52&&Math.abs(b-z)<50)return y>.18?'step':'gravel'
  for(const {rows} of channels){
    const bank=channelAt(rows,z)
    if(bank&&x>bank[0]-3&&x<bank[1]+3)return 'gravel'
  }
  return 'turf'
}

// Web Audio's +pan is the listener's right. The camera faces -Z at yaw 0.
export function sourcePan(p,x,z){
  return Math.sin(Math.atan2(x-p.x,z-p.z)-p.yaw)
}
