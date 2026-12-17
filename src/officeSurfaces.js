import * as T from 'three'
import { mat, canvasTex } from './render.js'

// These are small emissive surfaces inside the level. The charts are drawn once
// at load so every monitor in the building shares a texture and a material.
function monitor(c, w, h) {
  c.fillStyle = '#09192b'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 40; i++) {
    c.fillStyle = i % 5 ? '#10283e' : '#163450'
    c.fillRect((i * w) / 40, 0, 1, h)
    c.fillRect(0, (i * w) / 40, w, 1)
  }
  c.lineWidth = 1.5
  for (let i = 0; i < 36; i++) {
    c.beginPath()
    for (let j = 0; j < 360; j++) {
      const a = (j * Math.PI) / 180,
        r =
          11 + 5 * i + 9 * Math.sin(a * 6 + i * 0.1) + 13 * Math.cos(2 * a + i * 0.119) + 5 * Math.sin(a * 17)
      c.lineTo(0.32 * w + r * 1.41 * Math.cos(a), h * 0.52 + r * Math.sin(a))
    }
    c.closePath()
    c.strokeStyle = i % 4 ? '#17637d' : '#54beca'
    c.stroke()
  }
  c.fillStyle = '#071526'
  c.fillRect(w * 0.65, 0, w * 0.35, h)
  c.strokeStyle = '#77e5f3'
  c.lineWidth = 4
  c.beginPath()
  for (let i = 0; i < 140; i++)
    c.lineTo(i * 5.1, 247 + Math.sin(i * 0.076) * 68 + Math.sin(i * 0.199) * 45 + Math.sin(i * 0.42) * 12)
  c.stroke()
  for (let j = 0; j < 3; j++) {
    c.fillStyle = '#102d43'
    c.fillRect(685, 28 + j * 171, 308, 158)
    for (let i = 0; i < 24; i++) {
      c.fillStyle = (i + j * 3) % 17 ? '#589ec5' : '#f8b870'
      c.fillRect(
        705 + i * 11,
        162 + j * 171,
        7,
        -20 - 76 * Math.sin(0.16 * i + j) ** 2 - 12 * Math.cos(i * 4),
      )
    }
    c.fillStyle = '#c1dbe1'
    c.fillRect(704, 42 + j * 171, 84, 6)
  }
}

// A continuous landscape print, without typography.
function mural(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h)
  for (const [p, col] of [
    [0, '#0d384b'],
    [0.32, '#77b3b4'],
    [0.52, '#fce9bf'],
    [1, '#283b48'],
  ])
    sky.addColorStop(p, col)
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fff3d2'
  c.beginPath()
  c.arc(w * 0.69, h * 0.357, h * 0.144, 0, Math.PI * 2)
  c.fill()
  for (const [i, color] of ['#b1c5b4', '#79a4a4', '#54888b', '#245969', '#0a3448'].entries()) {
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w; x++) {
      const t = x / w
      const y =
        0.51 +
        i * 0.084 +
        0.068 * Math.sin(8 * t + i) +
        0.021 * Math.sin(32 * t + 8 * i) +
        0.01 * Math.cos(t * 87 + i) +
        0.004 * Math.sin(228 * t - i) +
        0.002 * Math.cos(x * 2.7)
      c.lineTo(x, h * y)
    }
    c.lineTo(w, h)
    c.fillStyle = color
    c.fill()
  }
}
function vitals(c, w, h) {
  c.fillStyle = '#07181c'
  c.fillRect(0, 0, w, h)
  for (let j = 0; j < 3; j++) {
    const y = ((j + 0.5) * h) / 3
    c.strokeStyle = ['#66f6af', '#61dcff', '#dfb676'][j]
    c.lineWidth = 6
    c.beginPath()
    for (let i = 0; i < w; i++) {
      const t = i / 203,
        p = t % 1
      const peak =
        j === 0
          ? 1.43 * Math.exp(-1200 * (p - 0.4) ** 2) - 0.672 * Math.exp(-539 * (p - 0.46) ** 2)
          : 0.55 * Math.sin(6.283 * t * (j === 1 ? 1 : 0.5))
      c.lineTo(i, y - peak * 49 + 8 * Math.sin(18 * t))
    }
    c.stroke()
  }
}
export function officeSurfaces() {
  const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
  const display = (draw, intensity) =>
    new T.MeshBasicMaterial({
      map: canvasTex(1024, 512, draw),
      color: new T.Color(intensity, intensity, intensity),
    })
  const pane = (opacity) =>
    mat(0x7199a6, 0.46, 0.16, { transparent: true, opacity, depthWrite: false, envMapIntensity: 0.69 })
  return {
    downlight: glow(2.55, 2.9, 3.17),
    tungsten: glow(3.6, 1.95, 0.77),
    coldStrip: glow(0.17, 0.62, 3.9),
    nightGlow: glow(2.88, 0.032, 0.014),
    daylightPane: pane(0.45),
    smokedPane: pane(0.245),
    wallPanel: mat(0xd6d5cc, 0.12, 0.465),
    blueBand: mat(0x117777, 0.27, 0.28),
    frost: mat(0xc5dedc, 0.19, 0.23, { transparent: true, opacity: 0.56, depthWrite: false }),
    casing: mat(0x20262d, 0.51, 0.29),
    silverEdge: mat(0xb5bcc1, 0.78, 0.28),
    brass: mat(0xb99051, 0.76, 0.26),
    leather: mat(0x533630, 0.04, 0.54),
    porcelain: mat(0xaba699, 0.09, 0.223),
    slate: mat(0x252326, 0.31, 0.244),
    monitor: display(monitor, 1.32),
    vitals: display(vitals, 1.47),
    velvet: mat(0x306161, 0.02, 0.89),
    carpet: mat(0x9b5233, 0.01, 0.91),
    mural: display(mural, 1.29),
    leaf: mat(0x427457, 0.03, 0.56, { side: T.DoubleSide, vertexColors: true }),
  }
}

// Curved, folded blades grow from a common crown. Vertex colour gives the
// underside and stem a darker tint without alpha-tested billboards.
export function leafMesh() {
  const points = [],
    colors = [],
    indices = []
  for (let j = 0; j <= 12; j++) {
    const t = j / 12,
      r = 0.5 * Math.sin(Math.PI * t ** 1.5) ** 0.74
    for (let i = -1; i <= 1; i++) {
      points.push(r * i, t - 0.51 * t ** 4 - 0.11 * Math.abs(i) * r, t * t * 0.69 + 0.051 * i * r)
      const k = 0.5 + t * 0.6 + (i === 0 ? 0.26 : i * 0.065)
      colors.push(k * 0.89, k, k * 0.73)
    }
    if (j) for (let k = j * 3; k < j * 3 + 2; k++) indices.push(k - 3, k, k + 1, k - 3, k + 1, k - 2)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
