import * as T from 'three'
import { randomSequence } from './render.js'
import { channelAt } from './valley.js'
import { inlet } from './coast.js'

// The mountains surrounding the valley are a real continuation of its
// heightfield. Fit distant trees to both triangles of each widening cell.
// Their irregular crowns still have volume when viewed from the dam.
const tau=Math.PI*2
function silhouette(rand,round,coarse=false){
  const vertices=[],colors=[],indices=[]
  const leaf=new T.Color(round?0x617047:0x445e45)
  const bark=new T.Color(0x5c4934)
  function point(x,y,z,tone,col=leaf){
    vertices.push(x,y,z)
    colors.push(col.r*tone,col.g*tone,col.b*tone)
    return vertices.length/3-1
  }
  const lean=(rand()-.5)*.066
  const strips=coarse?3:5
  for(let i=0;i<=strips;i++){
    const c=Math.cos(tau*i/strips),s=Math.sin(tau*i/strips)
    const v=point(c*.025,-.112,s*.025,.418,bark)
    point(c*.014+lean*.65,.66,s*.014,.84,bark)
    if(i)indices.push(v-2,v-1,v,v,v-1,v+1)
  }
  const count=coarse?round?2:3:round?5:7
  for(let j=0;j<count;j++){
    const f=j/count,a=2.4*j
    const r=round?.212+.068*rand():(.228+.062*rand())*(1-f*.832)
    const dx=round?.193*Math.cos(a)*(1.-f*.67):lean*(f+.3)
    const dz=round?.193*Math.sin(a)*(1.-f*.67):.018*Math.sin(a)
    const y=round?.41+.32*f:.186+f*.731
    const h=coarse?round?.477:.494-.159*f:round?.368+.053*rand():.36-.161*f
    const n=coarse?5:round?8:13
    const top=point(dx,y+h,dz,1.14+rand()*.474)
    const low=point(dx,y-.067,dz,.312)
    let start
    for(let i=0;i<n;i++){
      const angle=tau*i/n+a
      const w=r*(round?.79+.34*rand():(i%2===0?.86:.524)+rand()*.26)
      const l=rand()*.549+.388
      const u=point(dx+w*Math.sin(angle),y+.087*rand(),dz+w*Math.cos(angle),l)
      if(!i)start=u
      else if(!round)indices.push(u-1,u,top,u,u-1,low)
      if(round){
        const v=point(dx+w*.833*Math.sin(angle),y+h*.687+.046*rand(),dz+w*.838*Math.cos(angle),l*1.326)
        if(i){
          indices.push(u-2,u,v,u-2,v,v-2,v-2,v,top,u,u-2,low)
        }
        if(i===n-1)indices.push(u,start,start+1,u,start+1,v,v,start+1,top,start,u,low)
      }else if(i===n-1)indices.push(u,start,top,start,u,low)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
export function woodsDensity(weather,x,z){
  const moist=weather(x*.0133,z*.0136)+.58*weather(x*.028,z*.028)
  const aspect=.247*Math.sin(x*.023-z*.037)+.144*Math.cos(z*.029)
  return T.MathUtils.smoothstep(moist+aspect-.00085*z,-.372,1.015)
}

export function horizonTrees(root,row,positions,distances,weather,noise){
  const rand=randomSequence(46062)
  const lush=silhouette(rand,true),pine=silhouette(rand,false)
  const shader=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  shader.onBeforeCompile=s=>{
    s.uniforms.needleNoise={value:noise}
    s.vertexShader='varying vec3 stand;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stand=(instanceMatrix*vec4(position,1.)).xyz;
    `)
    s.fragmentShader='varying vec3 stand; uniform sampler2D needleNoise;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float clump=texture2D(needleNoise,vec2(stand.x+stand.z*.627,stand.y+stand.z*.292)*.271).r;
        if(clump<.287)discard;
        diffuseColor.rgb*=clamp(.996+1.31*(clump-.5),.524,1.423);
      `)
      .replace('#include <fog_fragment>',`
        #ifdef USE_FOG
          float mist=1.-exp(-pow(max(0.,fogDensity*vFogDepth*.724),1.73));
          vec3 air=vec3(.256,.388,.518);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,air,mist*.891);
        #endif
      `)
  }
  const groves=new Map()
  let total=0
  const variants=randomSequence(707)
  const far=new Map([[pine,silhouette(variants,false,true)],[lush,silhouette(variants,true,true)]])
  const forest=[]
  const cursor=new T.Object3D()
  for(let j=1;j<row;j++)for(let i=1;i<row;i++){
    const id=j*row+i
    const depth=distances[id]
    if(depth<48||depth>418)continue
    const k=id*3
    const x=positions[k],z=positions[k+2]
    const width=x-positions[k-3],height=z-positions[k-3*row+2]
    const density=woodsDensity(weather,x,z)
    const shore=channelAt(inlet.rows,z)
    if(shore&&x>shore[0]-71&&x<shore[1]+71)continue
    if(density<.073)continue
    const odds=density*(1-T.MathUtils.smoothstep(depth,269,418))*width*height/29.52
    const count=Math.floor(odds+rand())
    for(let n=0;n<count;n++){
      const u=rand(),v=rand()
      const a=x-u*width,b=z-v*height
      const h=positions[k+1],left=positions[k-2],up=positions[k+1-3*row],opp=positions[k-2-3*row]
      const y=u+v<1?h+(left-h)*u+(up-h)*v:opp+(up-opp)*(1-u)+(left-opp)*(1-v)
      if(y<9||y>132)continue
      const tree=rand()<.221+.324*T.MathUtils.smoothstep(b,-300,200)?lush:pine
      const key=[tree.id,Math.floor(a/178),Math.floor(b/178)].join('/')
      if(!groves.has(key))groves.set(key,{tree,items:[]})
      const tall=(.69+rand()*.591)*(6.26+7.168*density)
      const w=tall*(.719+rand()*.591)
      cursor.position.set(a,y-.582,b)
      cursor.rotation.y=tau*rand()
      cursor.scale.set(w,tall,w)
      cursor.updateMatrix()
      groves.get(key).items.push(cursor.matrix.clone())
      total++
    }
  }
  for(const {tree,items} of groves.values()){
    const cluster=new T.InstancedMesh(tree,shader,items.length)
    for(const [i,m] of items.entries()){
      cluster.setMatrixAt(i,m)
      const value=.729+rand()*.658
      cluster.setColorAt(i,new T.Color((.881+rand()*.467)*value,value,value*.961))
    }
    cluster.computeBoundingSphere()
    forest.push([cluster,tree,far.get(tree),cluster.boundingSphere])
    root.add(cluster)
  }
  root.userData.distantTrees=total
  let prevX=NaN,prevZ=NaN,prevPad
  return (p,compact,minimal)=>{
    // These distant crowns are outside the playable perimeter.
    const visPad=minimal?250:compact?430:600
    if(visPad===prevPad&&Number.isFinite(prevX)&&(p.x-prevX)**2+(p.z-prevZ)**2<9)return
    prevPad=visPad
    prevX=p.x;prevZ=p.z
    for(const [cluster,close,distant,{center,radius}] of forest){
      const delta=(p.x-center.x)**2+(p.z-center.z)**2
      cluster.visible=delta<(visPad+radius)**2
      if(!cluster.visible)continue
      cluster.geometry=!compact&&delta<(55+radius)**2?close:distant
    }
  }
}
