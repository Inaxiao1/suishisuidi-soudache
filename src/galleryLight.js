import * as T from 'three'

// B1 is entirely static except for actors and luggage. Bake a compact
// irradiance field from its actual light strips. Four heights preserve the
// different lighting above, beside and under a table. Each slice is 256 m.
const dim = 512,
  layers = 4,
  span = 256
export function galleryLight() {
  const sources = []
  const map = { value: null },
    finishes = new WeakMap()
  function add(name, x, y, z, w, d) {
    if (y > -0.25 || z < -140 || z > 111 || Math.abs(x) > 98) return
    const length = Math.max(w, d)
    if (name === 'aqua' && length > 0.15)
      sources.push({
        x,
        y,
        z,
        w,
        d,
        color: [0.035, 0.48, 0.39],
        radius: 2.37,
        strength: Math.min(1.28, length * 2.29),
      })
    if (name !== 'light') return
    const archive = z < -106
    const amber = (archive && Math.abs(x) < 9) || z > 66 || x < -65
    const color = amber ? [1, 0.699, 0.366] : [0.433, 0.817, 1]
    sources.push({
      x,
      y: y - 0.1,
      z,
      w,
      d,
      color,
      radius: Math.min(10, Math.max(5.72, 2.11 - y * 1.51 + length * 0.71)),
      strength: archive && Math.abs(x) < 6 ? 0.59 : 1.26,
    })
  }
  function bake(solids) {
    const obstacles = solids.filter(
      (b) => b.y <= -3.55 && b.y + b.h > -5.89 && !b.stairs && !b.water && b.h > 0.29,
    )
    const plane = dim * dim * 4
    const data = new Uint8Array(plane * layers)
    for (let i = 3; i < data.length; i += 4) data[i] = 255
    const coord = (x, shift) => Math.min(dim - 1, Math.max(0, Math.round((x + shift) * 2)))
    for (const { x, y, z, w, d, radius: r, strength, color } of sources) {
      const x0 = coord(x - r, 128),
        x1 = coord(x + r, 128),
        z0 = coord(z - r, 140),
        z1 = coord(z + r, 140)
      const local = obstacles.filter(
        (b) => b.left < x + r && b.right > x - r && b.top < z + r && b.bottom > z - r,
      )
      for (let row = z0; row <= z1; row++)
        for (let col = x0; col <= x1; col++) {
          const dx = (col + 0.5) * 0.5 - 128 - x,
            dz = (row + 0.5) * 0.5 - 140 - z
          const rr = Math.max(0, Math.abs(dx) - w * 0.45) ** 2 + Math.max(0, Math.abs(dz) - d * 0.45) ** 2
          if (rr >= r * r) continue
          const fade = (1 - rr / (r * r)) ** 2
          const shade = [1, 1, 1, 1]
          for (const b of local) {
            const ax = (b.left - x) / dx,
              bx = (b.right - x) / dx,
              az = (b.top - z) / dz,
              bz = (b.bottom - z) / dz
            const near = Math.max(0.04, Math.min(ax, bx), Math.min(az, bz))
            const far = Math.min(0.977, Math.max(ax, bx), Math.max(az, bz))
            if (!(near < far)) continue
            const top = b.y + b.h
            for (let l = 0; l < layers; l++) {
              const delta = -5.93 + 1.76 * l - y
              const py = y + delta * (delta < 0 ? far : near)
              if (py < top && py >= b.y - 0.16)
                shade[l] *= 1 - 0.85 * Math.min(1, (top - py) * 3, (far - near) * 32)
            }
          }
          for (let l = 0; l < layers; l++) {
            const q = (row * dim + col) * 4 + l * plane
            const dh = y + 5.93 - l * 1.76
            const k =
              ((166 * fade * strength * shade[l]) / (1 + 0.053 * dh * dh + 0.073 * rr)) *
              Math.max(0.09, Math.min(1, dh + 1.45))
            for (let c = 0; c < 3; c++) data[q + c] = Math.min(255, data[q + c] + Math.round(color[c] * k))
          }
        }
    }
    // Ambient contact, independent of the count of lights in a gallery.
    for (const b of obstacles) {
      const x0 = coord(b.left - 1.2, 128),
        x1 = coord(b.right + 1.2, 128),
        z0 = coord(b.top - 1.2, 140),
        z1 = coord(b.bottom + 1.2, 140)
      for (let row = z0; row <= z1; row++)
        for (let col = x0; col <= x1; col++) {
          const x = col * 0.5 - 127.75,
            z = row * 0.5 - 139.75
          const dx = Math.max(b.left - x, x - b.right, 0),
            dz = Math.max(b.top - z, z - b.bottom, 0)
          const amount = 125 * Math.exp(-3.5 * (dx * dx + dz * dz))
          for (let l = 0; l < layers; l++) {
            const q = (row * dim + col) * 4 + 3 + l * plane
            const h = -5.93 + l * 1.76
            if (h < b.y + b.h + 0.03) data[q] = Math.min(data[q], 255 - amount * (l ? 0.36 : 1))
          }
        }
    }
    const t = new T.DataTexture(data, dim, dim * layers, T.RGBAFormat)
    t.minFilter = t.magFilter = T.LinearFilter
    t.needsUpdate = true
    map.value = t
  }
  function lit(m) {
    if (!m.isMeshStandardMaterial) return m
    if (finishes.has(m)) return finishes.get(m)
    const p = m.clone()
    p.customProgramCacheKey = () => m.customProgramCacheKey() + '-b1'
    p.onBeforeCompile = (shader, renderer) => {
      m.onBeforeCompile(shader, renderer)
      shader.uniforms.b1Irradiance = map
      shader.vertexShader =
        'varying vec3 b1Pos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        b1Pos=(instanceMatrix*vec4(position,1.)).xyz;
      `,
        )
      shader.fragmentShader =
        'varying vec3 b1Pos; uniform sampler2D b1Irradiance;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 face=inverseTransformDirection(normal,viewMatrix);
        vec2 coord=(b1Pos.xz+face.xz*.32+vec2(128.,140.))/256.;
        if(all(greaterThan(coord,vec2(.003)))&&all(lessThan(coord,vec2(.997)))){
          float h=clamp((b1Pos.y+5.93)/1.76,0.,2.999);
          vec2 uvLight=vec2(coord.x,(coord.y+floor(h))*.25);
          vec4 lit=mix(texture2D(b1Irradiance,uvLight),texture2D(b1Irradiance,uvLight+vec2(0.,.25)),fract(h));
          vec3 tint=lit.rgb*vec3(.96,1.02,1.09);
          vec3 response=diffuseColor.rgb*.96+vec3(.023,.025,.026);
          float wallFactor=.69+.39*max(face.y,0.);
          outgoingLight=(outgoingLight+response*tint*wallFactor)*lit.a;
        }
        #include <opaque_fragment>
      `,
        )
    }
    finishes.set(m, p)
    return p
  }
  return { add, bake, lit }
}
