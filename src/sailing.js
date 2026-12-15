import * as T from 'three'
import { V, batch, group, mat, box, mesh, bar, cyl, label, plane, canvasTex } from './render.js'
import { berthTime, ferryAt, inlet, landing } from './coast.js'
import { headland } from './lighthouse.js'

const pi = Math.PI
const tau = pi*2

// The frames share a sheer line, with a flared bow, a narrow waterline and
// a short transom. Reuse the same offsets for the rubbing strake and rails.
function buildFerry(root, palette) {
  const boat=group(root), cabin=group(boat)
  const navy=mat(0x164462,.47,.45),marine=mat(0x067577,.35,.36)
  const enamel=mat(0xe4e6df,.24,.36), trim=mat(0x9aabae,.7,.31)
  const glass=mat(0x193845,.63,.12,{envMapIntensity:1.41})
  const red=mat(0xf05f2c,.23,.46), dark=palette.black
  const { light, steel }=palette
  const B=(...args)=>box(cabin,...args)
  const C=(...args)=>cyl(cabin,...args)
  const tube=(a,b,r=.027,m=trim)=>bar(cabin,a,b,r,m)
  const points=[
    [-10.3,.065,.45],[-9.84,.91,.36],[-8.93,1.76,.24],[-7.65,2.47,.14],[-6.2,2.8,.08],
    [-4.5,2.94,.042],[-2.32,2.97,.02],[1.78,2.97,0],[6.8,2.94,.04],[8.9,2.78,.061],[9.41,2.45,.066],
  ]
  for(const [a,b,w1,w2,color] of [
    [-1.08,-.18,.54,.84,navy],[-.18,.16,.84,.9,red],[.16,.84,.9,.99,marine],
    [.84,.92,.99,1.02,dark],[.92,1.12,1.02,1,enamel],[1.12,1.15,1,0,steel],
  ]) {
    const vertices=[],indices=[]
    for(const s of [-1,1]){
      for(const [z,x,rise] of points) {
        const k=vertices.length/3
        vertices.push(x*s*w1,a+rise,z,x*s*w2,b+rise,z)
        if(z!==points[0][0]){
          const face=[k-2,k-1,k,k-1,k+1,k]
          indices.push(...(s>0?face:face.reverse()))
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const m=color.clone();m.side=T.DoubleSide
    mesh(cabin,g,m)
  }
  B(0,.37,9.31,4.92,1.61,.19,marine,.08)
  B(0,.83,9.5,4.81,.19,.39,dark,.044)
  B(0,.69,-10.24,.178,1.39,.23,dark,.071)
  // Lower passenger saloon. Two recessed boarding doors face the landing.
  B(0,2.44,.26,4.55,2.56,12.86,enamel,.22)
  B(0,2.91,.24,4.68,1.31,12.69,glass,.215)
  B(0,3.72,.25,5.55,.27,13.85,marine,.131)
  B(0,3.87,.25,5.59,.112,13.91,enamel,.051)
  for(const s of [-1,1]){
    for(let j=0;j<10;j++){
      const z=-5.96+j*1.376
      B(2.34*s,2.89,z,.1,1.39,.096,steel,.036)
      if(j<9)B(2.34*s,3.46,z+.68,.047,.062,1.3,trim)
      if(j%2===0)tube([s*2.74,1.16,z],[s*2.6,3.58,z],.043,enamel)
    }
    B(s*2.3,1.57,.18,.075,.31,12.26,red)
    B(s*2.3,1.83,.18,.089,.061,12.31,marine)
    B(s*2.39,2.37,.31,.21,2.36,1.63,navy,.069)
    for(const d of [-1,1]){
      B(s*2.514,2.37,.31+d*.371,.053,2.21,.701,marine,.024)
      B(s*2.55,2.84,.31+d*.371,.055,.97,.57,glass,.026)
      tube([s*2.61,1.91,.31+d*.126],[s*2.61,2.32,.31+d*.126],.027)
    }
    for(const z of [-5.4,-3.2,3.26,6.84]){
      const buoy=mesh(cabin,new T.TorusGeometry(.331,.102,8,26),dark,s*2.888,.66,z)
      buoy.rotation.y=pi/2
      tube([s*2.91,.94,z],[s*2.88,1.37,z+.06],.023,enamel)
    }
    for(const z of [-4.45,4.24]){
      const x=2.4*s
      mesh(cabin,new T.TorusGeometry(.373,.091,10,48),red,x,2.01,z).rotation.y=pi/2
      for(let j=0;j<4;j++){
        const u=pi*.5*j+pi*.25
        B(x,2.01+.37*Math.sin(u),z+.37*Math.cos(u),.198,.119,.188,enamel,.03).rotation.x=-u
      }
    }
    for(let j=0;j<points.length;j++){
      const [z,x,r]=points[j]
      const p=[s*x*.962,1.15+r,z]
      tube(p,[p[0],p[1]+.91,p[2]],.036)
      if(j===0||j===7)continue
      const [a,b,c]=points[j-1]
      for(const h of [.46,.89])tube([p[0],p[1]+h,p[2]],[s*b*.962,1.15+c+h,a],h===.89?.041:.017)
    }
    for(let j=0;j<9;j++){
      const z=1.2+j*.72
      tube([s*2.54,3.89,z],[s*2.54,4.82,z],.028)
    }
    for(const y of [4.3,4.82])tube([s*2.54,y,-.22],[s*2.54,y,6.99],.038)
    for(let j=0;j<3;j++){
      const z=1.61+j*1.81
      B(1.79*s,4.24,z,1.17,.62,1.48,enamel,.23)
      B(1.79*s,4.26,z,1.21,.086,1.49,red,.042)
      for(const side of [-1,1])B(1.79*s,4.24,z+.4*side,1.19,.65,.074,steel,.029)
    }
    label(cabin,s*2.517,3.392,.34,1.48,.216,'GATE   01','#fcfbf2','#055666',s*pi/2)
    label(cabin,s*2.185,4.47,-2.91,3.3,.46,'   南湾   /   N 17   ','#f6f2df','#07586a',s*pi/2)
    for(const a of [-.74,.74])tube([s*2.2,4.13,a+3.26],[s*1.09,6.14,3.26],.067,enamel)
  }
  // Wheelhouse with a rake on the forward panes, deck equipment and mast.
  B(0,4.38,-2.91,4.32,.98,5.87,enamel,.171)
  B(0,5.31,-2.91,4.13,1.26,5.74,glass,.169)
  B(0,5.98,-2.91,4.83,.16,6.21,marine,.077)
  B(0,6.1,-2.91,4.73,.11,6.09,enamel,.052)
  for(let i=-2;i<=2;i++){
    B(i*.958,5.33,-5.8,.075,1.21,.12,enamel)
    for(const s of [-1,1])B(s*2.067,5.36,-2.91+1.31*i,.13,1.17,.087,enamel)
  }
  C(0,6.4,-1,.37,.6,enamel)
  C(0,7.3,-1,.061,2.7,trim)
  C(0,8.64,-1,.108,.173,light)
  for(const s of [-1,1]) {
    tube([s*1.36,6.13,-1],[0,7.55,-1],.054)
    C(s*.86,7.47,-1,.11,.17,s<0?red:marine)
    C(s*.91,7.89,-1,.022,1.38,steel)
    C(s*1.69,5.06,5.15,.261,2.41,navy,'y',20,.277).rotation.x=.17
    C(s*1.69,6.19,5.35,.292,.33,red).rotation.x=.17
    C(s*1.69,6.4,5.39,.294,.16,dark).rotation.x=.17
  }
  B(0,7.32,-1,2.29,.099,.12,enamel)
  C(0,6.52,-3.88,.206,.83,steel)
  C(0,7,-3.88,.53,.26,enamel)
  B(0,3.97,4.94,2.63,.26,3.01,steel)
  for(const z of [6.78,7.74,8.7]){
    B(0,1.52,z,3.93,.5,.64,enamel,.125)
    B(0,1.78,z,3.96,.086,.66,marine,.024)
  }
  B(0,2.07,-6.17,3.54,.49,.078,marine,.026)
  label(cabin,0,2.09,-6.22,3.31,.42,'南 湾   0 7','#fff6ec',null,pi)
  label(cabin,0,.49,9.44,3.67,.53,'NANWAN  /  07')
  for(let j=-2;j<=2;j++) B(j*.78,2.94,-6.14,.13,1.38,.14,steel)
  batch(cabin)
  // The vessel is moving relative to the cached sun map. Contact in the
  // water shader follows it continuously without leaving a baked shadow.
  for(const part of cabin.children)part.castShadow=false
  const radar=box(boat,0,7.31,-3.88,2.11,.32,.31,enamel,.061)
  radar.castShadow=false
  const ramp=group(boat,-2.94,1.16,.32)
  const plank=box(ramp,-.63,0,0,1.26,.066,2.3,palette.checker)
  plank.castShadow=false
  for(const s of [-1,1])box(ramp,-.63,.027,s*1.13,1.28,.092,.067,palette.ochre).castShadow=false
  return {boat,radar,ramp}
}

function statusBoard(root) {
  let ctx
  const board=canvasTex(1024,160,c=>{ctx=c})
  const surface=new T.MeshBasicMaterial({map:board})
  const display=plane(root,372,3.64,485.66,6.42,.97,surface,pi)
  let seen=-1
  return (state)=>{
    if(seen===state.remaining)return
    seen=state.remaining
    ctx.fillStyle='#091d24'
    ctx.fillRect(0,0,1024,160)
    ctx.fillStyle=state.docked?'#73ffce':'#ffbc56'
    ctx.fillRect(14,12,12,136)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='700 71px "PingFang SC", sans-serif'
    const eta=Math.floor(seen/60)+'分'+String(seen%60).padStart(2,'0')+'秒'
    ctx.fillText(state.docked?'07  南湾号    已靠岸   ›   1 号泊位':'07  南湾号     预计靠岸    '+eta,514,83,945)
    board.needsUpdate=true
    display.visible=true
  }
}
export function sailing(root, palette) {
  const fleet=group(root)
  const {boat,radar,ramp}=buildFerry(fleet,palette)
  const display=statusBoard(fleet)
  const updateHeadland=headland(fleet,palette)
  return (p,t)=>{
    fleet.visible=(p.x-landing.x)**2+(p.z-landing.z)**2<348**2
    if(!fleet.visible)return
    updateHeadland(p,t)
    const state=ferryAt(p.clock)
    const { x,z,yaw,speed }=state
    boat.position.set(x,inlet.tide+Math.sin(t*1.46)*.05+Math.sin(t*2.2)*.015,z)
    boat.rotation.set(.009*Math.sin(t*1.93)+speed*.015,yaw,.015*Math.cos(t*1.49),'YXZ')
    radar.rotation.y=t*1.42
    ramp.rotation.z=.22-1.78*T.MathUtils.smoothstep(p.clock-berthTime,.0,1.61)
    display(state)
  }
}
