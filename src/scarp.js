import * as T from 'three'

// An exposed rock face in the original scan is an open sheet. Weld UV
// seams by position before looking for its actual cut edge. The level of
// detail changes that edge, so each index buffer gets its own return face.
export function outline(g){
  const pos=g.attributes.position
  const keys=new Map(),lookup=[]
  for(let i=0;i<pos.count;i++) {
    const k=pos.getX(i)+','+pos.getY(i)+','+pos.getZ(i)
    if(!keys.has(k))keys.set(k,i)
    lookup.push(keys.get(k))
  }
  const boundary=new Map()
  const edge=(a,b)=>{
    if(a===b)return
    const k=Math.min(a,b)*pos.count+Math.max(a,b)
    if(boundary.has(k))boundary.delete(k)
    else boundary.set(k,[a,b])
  }
  const faces=g.index.array
  for(let j=0;j<faces.length;j+=3){
    const a=lookup[faces[j]],b=lookup[faces[j+1]],c=lookup[faces[j+2]]
    edge(a,b);edge(b,c);edge(c,a)
  }
  return [...boundary.values()]
}

export function scarpBack(g){
  const vertices=[],tex=[],shade=[],faces=[],loops=new Map()
  const pos=g.attributes.position
  const add=(x,y,z,k)=>{
    vertices.push(x,y,z)
    tex.push(x*1.68+.82*z,y*1.91-z*.73)
    shade.push(k,k*.959,k*.894)
    return vertices.length/3-1
  }
  const core=add(0,-.251,-.216,.658)
  function border(id){
    if(loops.has(id))return loops.get(id)
    const x=pos.getX(id),y=pos.getY(id),z=pos.getZ(id)
    const k=add(x,y,z,.817)
    const top=T.MathUtils.smoothstep(y,.06,.76)
    const ridge=.042*Math.sin(23*x-7*z)+.033*Math.sin(11*y+19*z)
    const bulge=.965-.092*top+ridge
    add(x*bulge,y-.094+.456*ridge,z*.883-.121*top+.31*ridge,.846)
    add(x*.889+ridge*.41,y*.693-.101+ridge,z*.59-.199*top+.42*ridge,.819)
    add(x*.679+ridge*.39,y*.37-.185+ridge,z*.488-.257*top+ridge,.694)
    add(x*.511,-.199+.111*y,z*.369-.231*top,.694)
    loops.set(id,k)
    return k
  }
  for(const [a,b] of outline(g)){
    const u=border(a),v=border(b)
    for(let j=0;j<4;j++)faces.push(v+j,u+j,u+j+1,v+j,u+j+1,v+j+1)
    faces.push(v+4,u+4,core)
  }
  const result=new T.BufferGeometry()
  result.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  result.setAttribute('color',new T.Float32BufferAttribute(shade,3))
  result.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  result.setIndex(faces)
  result.computeVertexNormals()
  result.computeBoundingSphere()
  return result
}

// Pull the two ragged tips inwards before fitting the backing. Keep the
// scanned front and its UV islands intact. This is never applied to caves.
export function roundOutcrop(g) {
  const pos=g.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const edge=T.MathUtils.smoothstep(Math.abs(x),.318,.5)
    const tuck=T.MathUtils.smoothstep(-z,.117,.5)
    const bevel=edge*(.41+tuck*.59)
    pos.setXYZ(i,x*(1-.123*bevel),y*(1-.327*bevel)-.104*bevel,z+.258*tuck*edge)
  }
  g.computeBoundingSphere()
  g.computeBoundingBox()
}
export function scarpMaterial(stone,normals){
  const m=new T.MeshStandardMaterial({map:stone,normalMap:normals,vertexColors:true,
    color:0xada99f,roughness:.902,emissive:0x251e15,side:T.DoubleSide})
  m.name='scarp-fill'
  m.normalScale.set(.81,.81)
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 seamWorld;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      seamWorld=(instanceMatrix*vec4(position,1.)).xyz;

      vec2 seamUV=seamWorld.xy+seamWorld.zy*vec2(.89,.13);
      vMapUv=seamUV*.193;
      vNormalMapUv=vMapUv;
    `)
    shader.fragmentShader='varying vec3 seamWorld;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 layer=texture2D(map,vec2(seamWorld.x+seamWorld.z*.42,seamWorld.y*3.68)*.064).rgb;
      diffuseColor.rgb=diffuseColor.rgb*1.071+layer*vec3(.234,.276,.291);
      float luma=dot(diffuseColor.rgb,vec3(.33,.52,.15));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.019,.012)+luma*vec3(1.286,1.095,.884),.75);
      diffuseColor.rgb*=.784+.316*smoothstep(.03,.532,layer.r);
    `)
  }
  return m
}
