import { readFile } from 'node:fs/promises'
import { MeshoptDecoder } from 'meshoptimizer'

// GLB reader for the mesh-optimised environment assets. Keep UVs and
// normals aligned with the exact vertex order used in the browser.
export async function readScan(name){
  await MeshoptDecoder.ready
  const data=await readFile('assets/'+name+'.glb')
  const size=data.readUInt32LE(12)
  const gltf=JSON.parse(data.subarray(20,20+size))
  const bin=data.subarray(size+28)
  const cache=new Map()
  function bytes(view){
    if(!cache.has(view)){
      const meta=gltf.bufferViews[view]
      const ext=meta.extensions?.EXT_meshopt_compression
      if(!ext)return bin.subarray(meta.byteOffset||0,(meta.byteOffset||0)+meta.byteLength)
      const raw=new Uint8Array(ext.count*ext.byteStride)
      const start=ext.byteOffset||0
      MeshoptDecoder.decodeGltfBuffer(raw,ext.count,ext.byteStride,bin.subarray(start,start+ext.byteLength),ext.mode,ext.filter)
      cache.set(view,raw)
    }
    return cache.get(view)
  }
  function read(id){
    const meta=gltf.accessors[id]
    const size={SCALAR:1,VEC2:2,VEC3:3}[meta.type]
    const C={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[meta.componentType]
    const block=bytes(meta.bufferView)
    const elements=new C(block.buffer,block.byteOffset+(meta.byteOffset||0),Math.floor((block.byteLength-(meta.byteOffset||0))/C.BYTES_PER_ELEMENT))
    const stride=gltf.bufferViews[meta.bufferView].byteStride/C.BYTES_PER_ELEMENT||size
    const factor=meta.normalized?1/({5120:127,5121:255,5122:32767,5123:65535}[meta.componentType]):1
    const values=new (size===1?Uint32Array:Float32Array)(meta.count*size)
    for(let i=0;i<meta.count;i++)for(let j=0;j<size;j++)values[size*i+j]=elements[stride*i+j]*factor
    return values
  }

  return gltf.meshes.flatMap(m=>m.primitives).map(part=>({
    material:gltf.materials[part.material].name,
    xyz:read(part.attributes.POSITION),
    uv:read(part.attributes.TEXCOORD_0),
    indices:read(part.indices),
  }))
}
