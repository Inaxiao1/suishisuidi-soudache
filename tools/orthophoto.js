// Authoring tool. Render the playable world in fixed, north-up tiles.
// It uses a separate renderer and does not mutate the runtime camera or save.
import * as T from 'three'
import { engine, loadAssets } from '../src/render.js'
import { createWorld } from '../src/world.js'
import { currentMap } from '../src/content/maps/index.js'
import { elevation } from '../src/valley.js'
import { dispatch } from '../src/dispatch.js'

export async function orthophoto(pixels = 400, report = () => {}, exportGeometry) {
  await loadAssets(() => {}, false)
  const target = document.createElement('canvas')
  const state = engine(target)
  const { scene, sun, renderer, ambient } = state
  const world = createWorld(scene)
  if (exportGeometry) {
    // Keep the surface index, NPCs, player, inventory and save data out.
    exportGeometry({
      mapId: currentMap.id,
      version: currentMap.version,
      boxes: world.solids.slice(),
      steps: world.terrain.steps,
    })
  }
  const record = { x: 0, z: 0, y: 0, yaw: 0, bag: [], secured: [], clock: 840, dispatch: dispatch(0) }
  const paper = document.createElement('canvas')
  const count = 10,
    span = 110,
    extra = 18,
    dim = pixels + extra * 2
  paper.width = paper.height = pixels * count
  const c = paper.getContext('2d')
  const half = (span * 0.5 * dim) / pixels
  const cam = new T.OrthographicCamera(-half, half, half, -half, 0.5, 420)
  cam.rotation.x = -Math.PI / 2
  cam.layers.enable(1)
  renderer.setPixelRatio(1)
  renderer.setSize(dim, dim, false)
  const rt = new T.WebGLRenderTarget(dim, dim, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(dim, dim, T.UnsignedIntType),
    samples: Math.min(4, renderer.capabilities.maxSamples),
  })
  const post = new T.Scene()
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  post.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          colour: { value: rt.texture },
          depth: { value: rt.depthTexture },
          metres: { value: 1 / (2 * half) },
        },
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 t; void main(){ t=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `
      varying vec2 t;
      uniform sampler2D depth,colour;
      uniform float metres;
      void main(){
        vec3 radiance=texture2D(colour,t).rgb;
        float altitude=texture2D(depth,t).x;
        vec2 dir=vec2(1.,0.);
        float occ=0.;
        for(int j=0;j<32;j++){
          float r=.183+.124*float(j);
          float e=420.*(altitude-texture2D(depth,t+dir*r*metres).x);
          occ+=smoothstep(.03,.46,e/r);
          dir=mat2(-.737,.676,-.676,-.737)*dir;
        }
        vec3 light=radiance*(1.-.0327*occ)*.94;
        light=(light*(2.13*light+.11))/(light*(2.19*light+.69)+.268);
        gl_FragColor=vec4(light,1.);
        #include <colorspace_fragment>
      }`,
      }),
    ),
  )
  Object.assign(sun.shadow.camera, { top: 119, bottom: -119, left: -119, right: 119, far: 460 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.intensity = 4.46
  ambient.intensity = 1.11
  for (const o of scene.children) if (o.isPointLight) o.visible = false
  for (const o of world.cases) o.trunk.visible = false
  for (let j = 0; j < count; j++) {
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5 - count / 2) * span,
        z = (j + 0.5 - count / 2) * span
      Object.assign(record, { x, z, y: elevation(x, z) })
      world.terrain.update(record, 19)
      cam.position.set(x, 263, z)
      scene.fog.density = 0.000009
      scene.environmentIntensity = 0.31
      sun.target.position.set(x, 6, z)
      sun.position.set(x - 139, 181, z + 105)
      sun.shadow.needsUpdate = true
      renderer.setRenderTarget(rt)
      renderer.clear()
      renderer.render(scene, cam)
      renderer.setRenderTarget(null)
      renderer.render(post, flat)
      c.drawImage(target, extra, extra, pixels, pixels, i * pixels, j * pixels, pixels, pixels)
    }
    report(j + 1, count)
    await new Promise(requestAnimationFrame)
  }
  renderer.dispose()
  return paper
}
