import * as T from 'three'

// Render only the selected object's silhouette against the existing depth buffer.
// Two position-only instanced draws share the scene depth. No second scene, extra
// render target, support furniture or through-wall pass is involved.
const contour = new T.ShaderMaterial({
  vertexShader: `
    void main() {
      vec4 view = modelViewMatrix * vec4(position,1.);
      vec4 p = projectionMatrix * view;
      float a = float(gl_InstanceID)*.785398163;
      vec2 shift = vec2(cos(a)*projectionMatrix[0][0]/projectionMatrix[1][1],sin(a));
      p.xy += shift*.0034*p.w;
      // Bias the copies away from the eye so the item's own surface masks them.
      p.z = (projectionMatrix * vec4(view.xyz*1.022,1.)).z/1.022;
      gl_Position = p;
    }
  `,
  fragmentShader: `void main() { gl_FragColor=vec4(1.22,1.44,1.39,1.); }`,
  side: T.DoubleSide,
  forceSinglePass: true,
  depthWrite: false,
  transparent: true,
})

function silhouette(part, base) {
  base.updateWorldMatrix(true, true)
  const local = base.matrixWorld.clone().invert()
  const geometry = new T.InstancedBufferGeometry()
  let count = 0
  part.traverse((o) => {
    if (o.isMesh) count += o.geometry.index?.count ?? o.geometry.attributes.position.count
  })
  const points = new T.BufferAttribute(new Float32Array(3 * count), 3)
  const p = new T.Vector3()
  let offset = 0
  part.traverse((o) => {
    if (!o.isMesh) return
    const matrix = new T.Matrix4().multiplyMatrices(local, o.matrixWorld)
    const {
      index,
      attributes: { position },
    } = o.geometry
    const n = index?.count ?? position.count
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
      points.setXYZ(offset++, p.x, p.y, p.z)
    }
  })
  geometry.setAttribute('position', points)
  geometry.instanceCount = 8
  return new T.Mesh(geometry, contour)
}

export function searchOutline(body, moving, subject = body) {
  const frame = new T.Group()
  frame.visible = false
  frame.add(silhouette(subject, body), silhouette(moving, moving))
  return frame
}
