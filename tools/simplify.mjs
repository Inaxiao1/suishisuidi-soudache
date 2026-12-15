// Bake two more index buffers from the shipped scans. Vertices, UVs,
// textures and all of the near-field meshes are shared without resampling.
import { writeFile } from 'node:fs/promises'
import { MeshoptSimplifier } from 'meshoptimizer'
import { readScan } from './landscape-input.mjs'
await MeshoptSimplifier.ready
const chunks=[],summary={}
let offset=0
async function processMesh(name){
  for(const {material,xyz,uv,indices} of await readScan(name)){
    if(material.includes('leaves'))continue
    if(xyz.length>65535*3) throw Error('Needs wide indices: '+material)
    const large=name.includes('cliff')
    const ratios=large?[.198,.057]:[.188,.046]
    const section=summary[material]={vertices:xyz.length/3,indices:indices.length,levels:[]}
    for(const [level,ratio] of ratios.entries()){
      const [result,err]=MeshoptSimplifier.simplifyWithAttributes(indices,xyz,3,uv,2,[.016,.016],null,
        Math.floor(indices.length/3*ratio)*3,level?.097:.027,['Prune','Permissive'])
      if(result.length===0)throw Error('Empty level '+material)
      const blob=new Uint16Array(result)
      section.levels.push([offset,blob.length])
      offset+=blob.length
      chunks.push(Buffer.from(blob.buffer))
      console.log(material,indices.length/3,'to',result.length/3,'error',err.toFixed(5))
    }
  }
}
for(const file of ['namaqualand_boulder_04','namaqualand_cliff_01','island_tree_01','island_tree_02'])
  await processMesh(file)
const header=Buffer.from(JSON.stringify(summary))
const packed=Buffer.alloc((header.length+7)&~3)
packed.writeUInt32LE(packed.length)
header.copy(packed,4)
packed.fill(32,4+header.length)
await writeFile('assets/valley-lod.bin',Buffer.concat([packed,...chunks]))
