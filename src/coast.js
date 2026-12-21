import { RAID_SECONDS } from './simulation/timing.js'

// Metres. The landing is a connected union of rectangles shared by the
// navigation raster, collision strips, water surface, plan and deck meshes.
export const inlet = {
  tide: -0.84,
  rows: [
    [488, 343, 402],
    [495, 342, 402],
    [503, 335, 407],
    [511, 324, 419],
    [522, 316, 423],
    [536, 299, 447],
    [557, 290, 477],
    [594, 235, 503],
    [666, 150, 617],
    [1096, -480, 1291],
  ],
  piers: [
    [348,354,488,503],
    [348,365,503,509],
    [365,379,502,516],
    [367,377,488,502],
  ]
}
export const landing = { id: 'J', mode: 'ferry', x: 372, z: 508, name: '海角码头' }
export const berthTime = RAID_SECONDS - 4 * 60
export const approachSeconds = 60
export const pierCargo=[
  [349, 466, '行李箱'],
  [351, 453, '工具箱'],
  [392, 466, '补给箱'],
]
export function inPort(x,z){
  return z>465 && z<560 && x>325 && x<418
}
export function waterIntervals(channel,z,left,right) {
  const covered=channel.piers
    ?channel.piers.filter(([, ,a,b])=>z>=a&&z<b)
    :channel.spans || []
  const gaps=[]
  let x=left
  for(const [a,b] of covered) {
    if(b<=x||a>=right) continue
    if(x<a) gaps.push([x,a])
    x=Math.max(x,b)
  }
  if(x<right) gaps.push([x,right])
  return gaps
}
// Use simulation time throughout. Pausing, delayed entry into view and
// switching to the map cannot make the boat arrive before the gate opens.
export function ferryAt(clock=RAID_SECONDS) {
  const remaining = Math.max(0,clock-berthTime)
  const f = Math.min(1,remaining/approachSeconds)
  const speed = f*(2-f)
  return {
    docked: remaining===0,
    remaining: Math.ceil(remaining),
    speed,
    x: 382.4+f*f*f*(62+25*f),
    z: 508+f*f*(575-135*f),
    yaw: Math.atan2(f*(186+100*f), 1150-405*f),
  }
}
