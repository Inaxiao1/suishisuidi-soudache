import * as T from 'three'

// The sun shadow map is cached for static architecture. Three soft contact
// patches share one draw call so moving feet never leave a baked silhouette.
export function contactShadow(root) {
  const geometry = new T.BufferGeometry()
  const vertices = new T.BufferAttribute(new Float32Array(36), 3).setUsage(T.DynamicDrawUsage)
  const uv = [], indices = []
  for (let i = 0; i < 12; i += 4) {
    uv.push(-1, -1, -1, 1, 1, 1, 1, -1)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', vertices)
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const strength = new T.Vector3()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: { strength: { value: strength } },
    vertexShader: `
      uniform vec3 strength;
      varying vec2 point;
      varying float opacity;
      void main() {
        point = uv;
        opacity = strength[gl_VertexID / 4];
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 point;
      varying float opacity;
      void main() {
        float edge = max(0., 1. - dot(point, point));
        gl_FragColor = vec4(.04, .035, .03, opacity * edge * edge);
      }`,
  })
  const patch = new T.Mesh(geometry, material)
  patch.frustumCulled = false
  patch.name = 'GroundContact'
  root.add(patch)
  function quad(i, x, y, z, w, d) {
    vertices.setXYZ(i, x - w, y, z - d)
    vertices.setXYZ(i + 1, x - w, y, z + d)
    vertices.setXYZ(i + 2, x + w, y, z + d)
    vertices.setXYZ(i + 3, x + w, y, z - d)
  }
  function update(p, m, lod) {
    patch.visible = lod < 2 && p.ground !== false
    if (!patch.visible) return
    quad(0, 0, 0.011, 0, 0.53, 0.59 + 0.22 * m.slide)
    strength.x = 0.28 + 0.1 * p.crouch + 0.23 * m.slide
    for (let i = 0; i < 2; i++) {
      const a = m.feet[i]
      quad(4 + 4 * i, a.localX, a.level + 0.013, a.localZ + 0.058, 0.174, 0.296)
      strength.setComponent(i + 1, 0.46 * (1 - a.lift))
    }
    vertices.needsUpdate = true
  }
  return {
    update,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
