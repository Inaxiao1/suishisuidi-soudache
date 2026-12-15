// Crop decorative artwork to the outside of the skinned performer's contact
// patch. Interpolate every vertex attribute, including the studio shader data.
// The inside of the rig stays shared across all of the actor's costumes.
import { BufferGeometry, Float32BufferAttribute } from 'three'
export function slicedSurface(geometry, windows) {
  const attrs = Object.entries(geometry.attributes)
  const outputs = attrs.map(() => [])
  const p = geometry.attributes.position
  const original = geometry.index?.array
  const at = (n) => (original ? original[n] : n)
  const total = original?.length ?? p.count
  const append = ([a, b, t]) => {
    for (let i = 0; i < attrs.length; i++) {
      const { array, itemSize: n } = attrs[i][1],
        out = outputs[i]
      for (let c = 0; c < n; c++) {
        const first = array[a * n + c]
        out.push(first + t * (array[b * n + c] - first))
      }
    }
  }
  for (let j = 0; j < total; j += 3) {
    const ids = [at(j), at(j + 1), at(j + 2)]
    for (const [sign, plane] of windows) {
      const d = ids.map((i) => sign * (p.getZ(i) - plane))
      if (d.every((v) => v < 0)) continue
      if (d.every((v) => v >= 0)) {
        for (const i of ids) append([i, i, 0])
        continue
      }
      const poly = []
      for (let t = 0; t < 3; t++) {
        const next = (t + 1) % 3,
          a = ids[t],
          b = ids[next]
        if (d[t] >= 0) poly.push([a, a, 0])
        if ((d[t] > 0 && d[next] < 0) || (d[t] < 0 && d[next] > 0)) poly.push([a, b, d[t] / (d[t] - d[next])])
      }
      for (let i = 1; i + 1 < poly.length; i++) {
        append(poly[0])
        append(poly[i])
        append(poly[i + 1])
      }
    }
  }
  const result = new BufferGeometry()
  for (const [i, [name, a]] of attrs.entries())
    result.setAttribute(name, new Float32BufferAttribute(outputs[i], a.itemSize))
  return result
}
