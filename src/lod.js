import * as T from 'three'
let archive={}
export function readLevels(buffer){
  const offset=new DataView(buffer).getUint32(0,true)
  const catalogue=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,offset-4)))
  archive={}
  for(const [name,record] of Object.entries(catalogue)){
    archive[name]={
      ...record,levels:record.levels.map(([first,count])=>new Uint16Array(buffer,offset+first*2,count))
    }
  }
}
// The near and distant meshes share the GPU vertex buffer. Preserve a
// conservative bound so changing a level never causes a culling oscillation.
export function detailLevels(g,name){
  let parts
  if(name.endsWith('leaves')){
    const index=g.index.array
    parts=[2,4].map(stride=>{
      const list=[]
      for(let j=0;j<index.length;j+=stride*12)
        for(let i=j;i<Math.min(index.length,j+12);i++)list.push(index[i])
      return new Uint16Array(list)
    })
  }else{
    const record=archive[name]
    if(!record||record.indices!==g.index.count||record.vertices!==g.attributes.position.count)return [g,g,g]
    parts=record.levels
  }
  g.computeBoundingSphere()
  return [g,...parts.map(set=>{
    const geo=new T.BufferGeometry()
    for(const [key,a]of Object.entries(g.attributes))geo.setAttribute(key,a)
    geo.setIndex(new T.BufferAttribute(set,1))
    geo.boundingSphere=g.boundingSphere
    return geo
  })]
}
