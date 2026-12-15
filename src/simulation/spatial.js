// Registration order breaks distance ties, independent of cell traversal.
// Index entities by reference so that moving across a cell never duplicates one.
export class SpatialGrid {
  #cells = new Map()
  #entries = new Map()
  #serial = 0
  constructor(size = 32) {
    if (!Number.isFinite(size) || size <= 0) throw RangeError('invalid cell size')
    this.size = size
  }
  update(entity) {
    if (!Number.isFinite(entity.x) || !Number.isFinite(entity.z)) throw RangeError('missing entity position')
    const key = Math.floor(entity.x / this.size) + ',' + Math.floor(entity.z / this.size)
    const old = this.#entries.get(entity)
    if (old?.key === key) return
    if (old) this.remove(entity)
    if (!this.#cells.has(key)) this.#cells.set(key, new Set())
    this.#cells.get(key).add(entity)
    this.#entries.set(entity, { key, rank: old?.rank ?? this.#serial++ })
  }
  remove(entity) {
    const prev = this.#entries.get(entity)
    if (!prev) return false
    const set = this.#cells.get(prev.key)
    set.delete(entity)
    if (!set.size) this.#cells.delete(prev.key)
    return this.#entries.delete(entity)
  }
  around({ x, z }, radius) {
    if (![x, z, radius].every(Number.isFinite) || radius < 0) throw RangeError('invalid spatial query')
    const out = [],
      r2 = radius * radius
    const scan = (set) => {
      if (set) for (const e of set) if ((e.x - x) ** 2 + (e.z - z) ** 2 <= r2) out.push(e)
    }
    const x0 = Math.floor((x - radius) / this.size),
      x1 = Math.floor((x + radius) / this.size)
    const z0 = Math.floor((z - radius) / this.size),
      z1 = Math.floor((z + radius) / this.size)
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > this.#cells.size || ![x0, x1, z0, z1].every(Number.isSafeInteger)) {
      for (const set of this.#cells.values()) scan(set)
    } else for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) scan(this.#cells.get(a + ',' + b))
    return out.sort((a, b) => this.#entries.get(a).rank - this.#entries.get(b).rank)
  }
}
