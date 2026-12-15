import * as T from 'three'

// Use the same HDR capture for the visible clouds and the environment light.
// The air layer at the horizon conceals the underside of the panorama and
// fades to the sea mist. It follows the camera, including the reflected one.
export function atmosphere(scene, sky) {
  const weather = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      panorama: { value: sky },
      time: { value: 0 },
      lightDirection: { value: new T.Vector3(-69, 84, 43.5).normalize() },
    },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }
    `,
    fragmentShader: `
      uniform sampler2D panorama;
      uniform float time;
      uniform vec3 lightDirection;
      varying vec3 ray;
      void main(){
        vec3 v=normalize(ray);
        vec3 q=normalize(vec3(v.x,max(.065,v.y),v.z));
        vec2 uv=vec2(fract((atan(q.z,q.x)+1.82)*.159154943+.5+time*.000064),asin(q.y)*.318309886+.5);
        vec3 sampleSky=texture2D(panorama,uv).rgb;
        float sky=1.-smoothstep(.29,.71,dot(sampleSky,vec3(.24,.64,.12)));
        vec3 day=sampleSky*vec3(.933,1.136,1.31);
        day+=sky*vec3(.026,.069,.139);
        float sun=max(0.,dot(v,lightDirection));
        float horizon=1.-smoothstep(-.026,.166,v.y);
        vec3 mist=mix(vec3(.49,.64,.79),vec3(.81,.79,.78),pow(sun,4.));
        vec3 glow=vec3(1.,.862,.64)*(.20*pow(sun,9.)+.82*pow(sun,112.)+6.*pow(sun,997.));
        gl_FragColor=vec4(mix(day,mist,horizon*.916)+glow,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const dome = new T.Mesh(new T.BoxGeometry(2, 2, 2), weather)
  dome.frustumCulled = false
  dome.renderOrder = -10000
  scene.add(dome)
  return weather.uniforms.time
}

// A repeatable, band-limited transmittance field. The largest cells are
// catchment-sized. Bilinear hardware sampling supplies the last octave.
export function cloudField() {
  const size = 256,
    values = new Float32Array(size * size)
  let seed = 3075516
  const fade = (t) => t * t * (3 - 2 * t)
  for (let n = 4; n <= 128; n *= 2) {
    const v = Float32Array.from({ length: n * n }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296 - 0.5
    })
    const at = (x, z) => v[(z % n) * n + (x % n)]
    const strength = Math.pow(4 / n, 0.78) * 0.764
    for (let j = 0; j < size; j++) {
      const q = (j * n) / size,
        b = Math.floor(q),
        dz = fade(q - b)
      for (let i = 0; i < size; i++) {
        const p = (i * n) / size,
          a = Math.floor(p),
          dx = fade(p - a)
        values[j * size + i] +=
          strength *
          ((at(a, b) * (1 - dx) + at(a + 1, b) * dx) * (1 - dz) +
            (at(a, b + 1) * (1 - dx) + at(a + 1, b + 1) * dx) * dz)
      }
    }
  }
  const data = Uint8Array.from(values, (n) => Math.round(Math.max(0, Math.min(1, n + 0.5)) * 255))
  const map = new T.DataTexture(data, size, size, T.RedFormat)
  map.generateMipmaps = true
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
