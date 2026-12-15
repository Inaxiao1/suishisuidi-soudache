import { terrainGrid } from './valley.js'

// Draw smooth relief lines from the same pair of triangles used by
// elevation(). The map shares the cut between the two terrain samples.
let relief
export function terrainPlan(c) {
  const { field, pitch, n, half } = terrainGrid
  if (!relief) {
    const paper = document.createElement('canvas')
    paper.width = paper.height = n
    const ctx = paper.getContext('2d')
    const shade = ctx.createImageData(n, n)
    const contours = new Path2D()
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = j * n + i
        const h = field[k]
        const grade =
          (field[k - 1] ?? h) - (field[k + 1] ?? h) + 0.6 * ((field[k + n] ?? h) - (field[k - n] ?? h))
        const l = Math.min(1, h / 41)
        const light = 1 + Math.min(0.29, Math.max(-0.32, 0.047 * grade))
        const o = 4 * k
        shade.data[o] = (52 + l * 101) * light
        shade.data[o + 1] = (75 + l * 65) * light
        shade.data[o + 2] = (66 + l * 41) * light
        shade.data[o + 3] = 255
        if (i === n - 1 || j === n - 1) continue
        const a = i * pitch - half,
          b = j * pitch - half
        const u = [a, b, h],
          v = [a + pitch, b, field[k + 1]],
          w = [a, b + pitch, field[k + n]],
          z = [a + pitch, b + pitch, field[k + n + 1]]
        cut(u, v, w)
        cut(z, v, w)
      }
    function cut(p, q, r) {
      const lo = Math.min(p[2], q[2], r[2]),
        hi = Math.max(p[2], q[2], r[2])
      if (Math.floor(hi / 4) === Math.floor(lo / 4)) return
      for (let y = 4 * Math.ceil((lo + 0.000001) / 4); y <= hi; y += 4) {
        let begun = false
        function edge(a, b) {
          if (a[2] >= y === b[2] >= y) return
          const t = (y - a[2]) / (b[2] - a[2])
          const x = a[0] + (b[0] - a[0]) * t,
            z = a[1] + (b[1] - a[1]) * t
          if (begun) contours.lineTo(x, z)
          else contours.moveTo(x, z)
          begun = true
        }
        edge(p, q)
        edge(q, r)
        edge(r, p)
      }
    }
    ctx.putImageData(shade, 0, 0)
    relief = { paper, contours }
  }
  c.drawImage(relief.paper, -half - pitch * 0.5, -half - pitch * 0.5, n * pitch, n * pitch)
  c.lineWidth = 0.61
  c.strokeStyle = '#22382ec4'
  c.stroke(relief.contours)
}

// Preserve the high-resolution wall edges and individual treads in a
// close map without allocating a full-size image for every floor.
export function planTiles() {
  const cells = new Map(),
    pitch = 64
  const colors = ['#8da09c', '#c6d2c9', '#293e43', '#93d9fa', '#a2b7b6']
  function rect(x, z, w, d, kind) {
    const a = Math.floor(x / pitch),
      b = Math.floor(z / pitch),
      id = a + 64 * b
    let cell = cells.get(id)
    if (!cell) {
      cell = { x: (a + 0.5) * pitch, z: (b + 0.5) * pitch, r: pitch * 0.5, paths: [] }
      cells.set(id, cell)
    }
    const path = (cell.paths[kind] ??= new Path2D())
    cell.r = Math.max(cell.r, Math.abs(x - cell.x) + w * 0.5, Math.abs(z - cell.z) + d * 0.5)
    path.rect(x - w * 0.5, z - d * 0.5, w, d)
  }
  function draw(c, s, x, z, range) {
    c.save()
    c.scale(s, s)
    for (const cell of cells.values()) {
      if (Math.abs(cell.x - x) > cell.r + range || Math.abs(cell.z - z) > cell.r + range) continue
      for (let i = 0; i < cell.paths.length; i++) {
        const path = cell.paths[i]
        if (!path) continue
        c.fillStyle = colors[i]
        c.fill(path)
      }
    }
    c.restore()
  }
  return { draw, rect }
}

// An orthographic survey, baked from the game at the same metre scale.
// At street scale remove roofs but retain the roads and ground dressing.
export function groundPlate(c, source, outline, buildings, annex, count, s) {
  if (!source) return
  c.save()
  c.scale(s, s)
  c.clip(outline)
  c.drawImage(source, -550, -550, 1100, 1100)
  c.fillStyle = '#04212dc4'
  c.globalAlpha = 0.476
  c.fillRect(-550, -550, 1100, 1100)
  c.globalAlpha = 1
  c.lineWidth = 1.3 / s
  c.strokeStyle = '#849c9e56'
  c.beginPath()
  for (let j = -550; j <= 550; j += 110) {
    c.moveTo(j, -550)
    c.lineTo(j, 550)
    c.moveTo(-550, j)
    c.lineTo(550, j)
  }
  c.stroke()
  if (s > 2.16) {
    const tint = { mint: '#335955', blue: '#324d62', gold: '#68553c', rust: '#70483b' }
    c.globalAlpha = Math.min(0.972, (s - 2.16) * 1.07)
    c.strokeStyle = '#c9e1df'
    c.lineWidth = Math.max(0.172, 1.2 / s)
    for (const [x, z, w, d, , , , , tone] of buildings) {
      c.fillStyle = tint[tone] || '#665746'
      c.fillRect(x - w * 0.5, z - d * 0.5, w, d)
      c.strokeRect(x - w * 0.5, z - d * 0.5, w, d)
    }
    c.fillStyle = '#474f4b'
    for (let i = 0; i < count; i++)
      for (const side of [0, 1]) {
        const { x, z, angle } = annex(i, side)
        const w = side ? 30 : 32,
          d = side ? 22 : 26
        c.save()
        c.translate(x, z)
        c.rotate(-angle)
        c.fillRect(-w * 0.5, -d * 0.5, w, d)
        c.strokeRect(-w * 0.5, -d * 0.5, w, d)
        c.restore()
      }
  }
  c.restore()
}
