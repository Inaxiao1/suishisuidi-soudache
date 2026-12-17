import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, canvasTex, mat, randomSequence } from './render.js'
import { spring } from './oasis.js'

const pi = Math.PI
// The old spa was built in several stages. Tiles wrap the new pumps and
// the light-colored key courses on the original arched stone openings.
export function mosaic(){
  const paint = canvasTex(512,512,c=>{
    c.fillStyle='#184754'
    c.fillRect(0,0,512,512)
    const rand=randomSequence(631)
    for(let j=-1;j<6;j++)for(let i=-1;i<6;i++){
      const x=i*128,y=j*128
      for(const [radius,shade] of [[69,'#dec9a0'],[65,'#04696a'],[51,'#f0ddbe'],[47,'#185566'],[24,'#c58a43'],[16,'#23474c']]){
        c.beginPath()
        for(let k=0;k<16;k++){
          const a=pi*k/8,r=radius*(k%2?.62:1)
          c.lineTo(x+r*Math.cos(a),y+r*Math.sin(a))
        }
        c.closePath()
        c.fillStyle=shade
        c.fill()
      }
      c.fillStyle=rand()>.5?'#fbefcc':'#ceb888'
      for(const k of [0,1,2,3]){
        const a=k*pi/2
        c.beginPath()
        for(let h=0;h<4;h++){
          const b=a+h*pi/2
          const r=h%2?9:17
          c.lineTo(x+64+22*Math.cos(a)+r*Math.cos(b),y+64+22*Math.sin(a)+r*Math.sin(b))
        }
        c.closePath()
        c.fill()
      }
    }
  })
  paint.wrapS=paint.wrapT=T.RepeatWrapping
  const tile=mat(0xfbf8ef,.11,.37,{map:paint})
  tile.userData.tile=1.16
  return tile
}

// Build the soffit and each stone reveal from the same continuous curve.
// Each contour is extruded and instanced; no cutout planes across the arch.
function moulding(inner,outer,points=34){
  const shape=new T.Shape()
  for(let i=0;i<=points;i++)shape[i?'lineTo':'moveTo'](...inner(i/points))
  for(let i=points;i>=0;i--)shape.lineTo(...outer(i/points))
  shape.closePath()
  const g=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:1})
  g.translate(0,0,-.5)
  return g
}
function contour(size){
  return t=>{
    const angle=pi*t
    const w=Math.cos(angle),h=Math.sin(angle)
    return [-.5*size*w*(.96+.135*h),size*h*(1-.214*Math.abs(w))]
  }
}
const profiles = {
  fruit:[[0,0],[.74,.11],[1,.471],[.912,.748],[.487,.944],[0,.925]],
  bowl:[[0,0],[.31,0],[.31,.1],[.24,.12],[.25,.17],[.32,.21],[.37,.32],[.64,.44],[.81,.59],[.94,.83],[1,.84],[1,.99],[.87,.99],[.86,.85],[.69,.68],[.44,.57],[.19,.51],[0,.51]],
  shaft:[[0,0],[.89,0],[1,.067],[.96,.14],[.75,.19],[.45,.27],[.47,.34],[.78,.43],[.8,.51],[.61,.57],[.35,.81],[.42,.86],[.68,.94],[.72,1],[0,1]],
  urn:[[0,0],[.54,0],[.6,.093],[.53,.13],[.65,.25],[.91,.48],[1,.69],[.92,.81],[.63,.9],[.64,.93],[.77,.95],[.76,1],[.59,1],[.56,.96],[.53,.92],[.76,.8],[.79,.6],[0,.36]],
  cap:[[0,0],[.95,0],[1,.057],[.93,.12],[.9,.26],[.79,.43],[.53,.7],[.2,.89],[.091,.98],[0,1]],
  tent:[[0,0],[.98,0],[1,.06],[.98,.08],[.77,.16],[.44,.4],[.16,.78],[.047,.99],[0,1]],
}
export function arcadeTools(primitive){
  const crown=moulding(contour(1),t=>[1.17*(t-.5),1.21])
  const inner=moulding(contour(.995),contour(1.047))
  const inlay=moulding(contour(1.046),contour(1.103))
  const lip=moulding(contour(1.098),contour(1.163))
  const lathe=new Map()
  function arch(x,y,z,w,rise,depth,angle=0,body='plaster',strip='mosaic'){
    for(const [g,d,m] of [[crown,0,body],[inner,.24,'ivory'],[inlay,.12,strip],[lip,.28,'ivory']]){
      primitive(g,x,y,z,w,rise,depth+d,m,angle)
    }
  }
  function turned(kind,x,y,z,r,h,surface='ivory'){
    if(!lathe.has(kind)){
      const profile=profiles[kind].map(e=>new T.Vector2(...e))
      lathe.set(kind,new T.LatheGeometry(profile,kind==='fruit'?8:kind==='urn'?16:40))
    }
    primitive(lathe.get(kind),x,y,z,r,h,r,surface)
  }
  // An elliptical window head fills just the spandrels of the rectangular
  // opening. A second, deeper extrusion forms the projecting stone archivolt.
  const curve = r => t => [-.5*r*Math.cos(pi*t),r*Math.sin(pi*t)]
  const spandrel = moulding(curve(1), t => [t-.5,1.01], 16)
  const architrave = moulding(curve(.993),curve(1.185),16)
  function roundHead(x,y,z,w,rise,depth,angle) {
    primitive(spandrel,x,y,z,w,rise,depth,'sandstoneRender',angle)
    primitive(architrave,x,y,z,w,rise,depth+.16,'firedBrick',angle)
  }
  return {arch,turned,roundHead}
}

export function springWater(root,flow,site=spring){
  const center=new T.Group()
  center.position.set(site.x,0,site.z)
  root.add(center)
  const rand=randomSequence(12187),streams=[]
  const splashes=[],spray=[],color=[]
  // Ballistic streams enter the lower bowl and basin. Only the shimmer and
  // detached drops animate, avoiding per-frame tube allocation.
  function jet(a,r,y,r2,y2,boost,radius){
    const pts=[],x=Math.cos(a),z=Math.sin(a)
    for(let j=0;j<=18;j++){
      const t=j/18,u=r+(r2-r)*t
      pts.push(new V(x*u,y+(y2-y)*t+boost*4*t*(1-t),z*u))
    }
    streams.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts),23,radius,6,false))
    splashes.push([x*r2,y2,z*r2])
    for(let j=0;j<13;j++) {
      const q=rand()*pi*2,k=.086+rand()*.146
      spray.push(x*r2,y2-.019,z*r2)
      color.push(Math.cos(q)*k,Math.sin(q)*k,rand()*.236+.09,rand())
    }
  }
  if(site!==spring){
    for(let j=0;j<24;j++){
      const a=(j+.5)*pi/12
      jet(a,3.679,.698,2.834,.674,j%3===0?1.266:.611,.038)
    }
  }else{
  for(let j=0;j<14;j++)jet(j*2*pi/14,1.05,1.42,1.56,.313,.15,j%2?.016:.022)
  for(let j=0;j<8;j++)jet(j*pi/4,.54,2.35,.83,1.429,.073,.021)
  for(let j=0;j<9;j++)jet(j*2*pi/9,.027,2.63,.28,2.329,.51+.25*rand(),.017)
  for(let j=0;j<8;j++)jet(j*pi/4+pi/8,3.07,.51,2.05,.302,.55,.024)
  }
  const water=new T.MeshStandardMaterial({color:0xb2e2e8,emissive:0x557575,metalness:.29,roughness:.14,transparent:true,opacity:.84,depthWrite:false})
  water.onBeforeCompile=shader=>{
    shader.uniforms.jetTime=flow
    shader.fragmentShader='uniform float jetTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float glitter=sin(vUv.x*113.+vUv.y*18.-jetTime*51.)*.37+sin(vUv.x*222.-jetTime*82.)*.29;
      diffuseColor.a=.69+.39*glitter;
      diffuseColor.rgb+=.31*glitter;
    `)
    shader.defines.USE_UV=''
  }
  const tubes=new T.Mesh(mergeGeometries(streams),water)
  tubes.receiveShadow=true
  center.add(tubes)
  const rings=new T.InstancedMesh(new T.RingGeometry(.75,1,19).rotateX(-pi/2),new T.MeshBasicMaterial({color:0xade5df,transparent:true,opacity:.44,depthWrite:false}),splashes.length*2)
  const cursor=new T.Object3D()
  for(let j=0;j<splashes.length;j++){
    cursor.position.set(...splashes[j])
    for(const k of [0,1]){
      cursor.position.y+=.008
      cursor.scale.setScalar(.095+.11*k)
      cursor.updateMatrix()
      rings.setMatrixAt(j*2+k,cursor.matrix)
    }
  }
  center.add(rings)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(spray,3))
  g.setAttribute('flight',new T.Float32BufferAttribute(color,4))
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:flow},
    vertexShader:`
    uniform float time;attribute vec4 flight;varying float vAlpha;
    void main(){
      float t=fract(time*2.06+flight.w);
      vec3 p=position+vec3(flight.x*t,flight.z*4.*t*(1.-t),flight.y*t);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(21./max(1.,-view.z),1.,6.);
      vAlpha=(1.-t)*.81;
    }`,
    fragmentShader:`
    varying float vAlpha;
    void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(.78,.92,1.,(1.-smoothstep(.18,.5,r))*vAlpha);
      #include <colorspace_fragment>
    }`
  })
  center.add(new T.Points(g,m))
  center.layers.set(1)
  return p=>{center.visible=(p.x-site.x)**2+(p.z-site.z)**2<78**2}
}
