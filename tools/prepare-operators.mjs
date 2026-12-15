import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune, compactPrimitive, simplifyPrimitive } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
// Run from the project root. See CREDITS.md for the source files and optional dependencies.
if (!process.argv[2]) throw new Error('Specify an input directory containing the three source GLBs')
const dir = process.argv[2] + '/'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
for (const [name, out, f] of [
  ['female-soldier', 'falcon-rig', true],
  ['soldier', 'escort-rig', false],
]) {
  const doc = await io.read(dir + name + '.glb'),
    r = doc.getRoot(),
    p = r.listMeshes()[0].listPrimitives()[0]
  r.listAnimations().forEach((a) => a.dispose())
  if (f) {
    const hi = await io.read(dir + name + '-hi.glb')
    for (let i = 0; i < 3; i++) r.listTextures()[i].setImage(hi.getRoot().listTextures()[i].getImage())
  }
  const ind = p.getIndices(),
    data = ind.getArray(),
    pos = p.getAttribute('POSITION')
  // Remove the relaxed hands beyond the cuffs. Custom articulated gloves take their place.
  const drop = (n) => {
    const [x, y] = pos.getElement(n, [])
    const u = Math.abs(x)
    return f ? u > 0.324 && y - 0.6 * (u - 0.414) < 0.952 : u > 0.415 && y - 0.8 * (u - 0.526) < 1.014
  }
  let k = 0
  for (let i = 0; i < data.length; i += 3) {
    const a = data[i],
      b = data[i + 1],
      c = data[i + 2]
    if (drop(a) && drop(b) && drop(c)) continue
    data[k++] = a
    data[k++] = b
    data[k++] = c
  }
  ind.setArray(data.slice(0, k))
  compactPrimitive(p)
  if (!f) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.0015 })
  const xyz = p.getAttribute('POSITION'),
    rest = new Int16Array(xyz.getCount() * 3)
  for (let i = 0; i < xyz.getCount(); i++) {
    const xyzv = xyz.getElement(i, [])
    xyzv.forEach((n, j) => (rest[i * 3 + j] = Math.round(32767 * (j === 1 ? n - 0.9 : n))))
  }
  const attr = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(rest)
    .setNormalized(true)
    .setBuffer(xyz.getBuffer())
  p.setAttribute('_REST', attr)
  await doc.transform(
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeTexcoord: 16 }),
  )
  console.log(out, p.getAttribute('POSITION').getCount(), p.getIndices().getCount() / 3)
  await io.write('assets/' + out + '.glb', doc)
}
