import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { karstGeometry } from '../src/karst.js'
import { cliffGarden, crownHeights } from '../src/cliffGarden.js'
import { ramparts } from '../src/shelves.js'

const rock = karstGeometry()
const cliff = new Mesh(rock, new MeshBasicMaterial({ side: DoubleSide }))

test('Every western ledge is a closed triangular surface with consistent winding', () => {
  const { position, color, normal } = rock.attributes
  const n = position.count
  for (const attribute of [position, color, normal]) {
    assert.equal(attribute.count, n)
    assert.ok(attribute.array.every(Number.isFinite))
  }
  const triangles = rock.index.array
  const edges = new Set()
  const triangle = new Triangle()
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i],
      b = triangles[i + 1],
      c = triangles[i + 2]
    triangle.setFromAttributeAndIndices(position, a, b, c)
    assert.ok(triangle.getArea() > 0, 'Collapsed face ' + i / 3)
    edges
      .add(a * n + b)
      .add(b * n + c)
      .add(c * n + a)
  }
  // Each directed edge must occur once and have exactly one opposing edge.
  assert.equal(edges.size, triangles.length)
  for (const edge of edges) assert.ok(edges.has((edge % n) * n + Math.floor(edge / n)))
  // The ledges are individually capped solids. Each contributes V - E + F = 2.
  assert.equal(n - edges.size / 2 + triangles.length / 3, 2 * ramparts.length)
})

test('The stone passage stays clear at the feet and at eye height in the rendered mesh', () => {
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, 1), 0, 44)
  for (const x of [-255, -254, -253.5]) {
    for (const y of [0.1, 0.9, 1.69, 2.1]) {
      ray.ray.origin.set(x, y, -61)
      assert.equal(ray.intersectObject(cliff).length, 0, JSON.stringify({ x, y }))
    }
  }
})

test('Cliff trees, shrubs and boulders meet actual triangle heights and leave space between roots', () => {
  const surface = crownHeights(rock)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const roots = []
  let trees = 0
  function sample(name, x, y, z, width, height) {
    if (name.startsWith('island_tree')) trees++
    const label = JSON.stringify({ name, x, y, z })
    // Cast through the actual placement, independently of the height grid.
    ray.ray.origin.set(x, 32, z)
    const top = ray.intersectObject(cliff)[0]?.point.y
    assert.ok(Math.abs(top - surface(x, z)) < 0.001, label)
    assert.ok(y < top && y + height > top, label)
    for (const [a, b] of roots) assert.ok(Math.hypot(x - a, z - b) >= 1.5, label)
    roots.push([x, z])
  }
  cliffGarden(rock, {
    scan: sample,
    bush: (...args) => sample('bush', ...args),
    vine() {},
  })
  assert.equal(trees, 12)
  assert.ok(roots.length >= 100)
})
