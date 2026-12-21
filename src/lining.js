import { compactGraphics } from './device.js'
import * as T from 'three'
import { canvasTex, mat, texture } from './render.js'
import { administration, blocks as wings, level } from './content/maps/spillway.js'

const blocks = [...wings, administration]

// Four independent occlusion cells per building, including the roof.
// Building coordinates are separate from world position so a stair opening
// can split a slab into several rectangles without splitting the tile pattern.
const sx = 40,
  sz = 32,
  columns = 16,
  rows = Math.ceil((blocks.length * 4) / columns),
  density = compactGraphics ? 3 : 6
const extentX = sx * columns,
  extentZ = sz * rows
const centres = (slot) => [((slot % columns) + 0.5) * sx, (Math.floor(slot / columns) + 0.5) * sz]

function buildingIndex(x, z) {
  return blocks.findIndex(
    ([a, b, w, d]) => Math.abs(a - x) <= w * 0.5 + 0.61 && Math.abs(b - z) <= d * 0.5 + 0.61,
  )
}
function surface(b, f) {
  const [, , , , id, , n, use] = b
  if (f === n) return 5
  if (id === '02A') return 6 + f
  if (id === '01') return 8
  if (id === '03') return f === 1 ? 9 : 7
  if (id === '79' || id === '52') return 4
  if (use === 'home' || id === '73' || id === '24') return 1
  if (use === 'lab' || use === 'ward') return 2
  if (use === 'shop' || use === 'power') return 3
  return 0
}
export function slabGeometry(geo, list) {
  const data = new Float32Array(list.length * 4)
  for (let i = 0; i < list.length; i++) {
    const a = list[i].elements
    const index = buildingIndex(a[12], a[14])
    const f = Math.round((a[13] + 0.09) / level)
    if (index < 0) throw Error('Missing building at ' + a[12] + ',' + a[14])
    const b = blocks[index]
    data.set([b[0], b[1], index * 4 + f, surface(b, f)], i * 4)
  }
  const g = geo.clone()
  g.setAttribute('floorInfo', new T.InstancedBufferAttribute(data, 4))
  return g
}

export function lining(noise) {
  const material = mat(0xffffff, 0.085, 0.48)
  const contact = { value: null }
  function bake(solids) {
    const result = canvasTex(density * extentX, density * extentZ, (c, w, h) => {
      c.fillStyle = 'white'
      c.fillRect(0, 0, w, h)
      c.scale(density, density)
      c.fillStyle = '#15181c'
      for (const o of solids) {
        if (o.ground || o.deck || o.slope || o.water || o.boundary || o.y + o.h < 0.14 || o.w > 36 || o.d > 27)
          continue
        const f = Math.max(0, Math.round(o.y / level))
        if (f > 3 || o.y > level * f + 0.19 || o.y + o.h <= level * f + 0.12) continue
        const i = buildingIndex(o.x, o.z)
        if (i < 0 || f > blocks[i][6]) continue
        const [x, z] = centres(4 * i + f)
        const [a, b] = blocks[i]
        const x0 = Math.max(-sx * 0.489, o.left - a - 0.095),
          x1 = Math.min(sx * 0.489, o.right - a + 0.095)
        const z0 = Math.max(-sz * 0.489, o.top - b - 0.095),
          z1 = Math.min(sz * 0.489, o.bottom - b + 0.095)
        c.fillRect(x + x0, z + z0, x1 - x0, z1 - z0)
      }
      c.resetTransform()
      const copy = document.createElement('canvas')
      copy.width = w
      copy.height = h
      copy.getContext('2d').drawImage(c.canvas, 0, 0)
      c.fillStyle = 'white'
      c.fillRect(0, 0, w, h)
      // Dark contacts under furniture plus the softer falloff at walls.
      c.globalCompositeOperation = 'multiply'
      for (const [radius, opacity] of [
        [1, 0.56],
        [3.1, 0.61],
        [8.2, 0.55],
      ]) {
        c.globalAlpha = opacity
        c.filter = 'blur(' + (radius * density / 6) + 'px)'
        c.drawImage(copy, 0, 0)
      }
      copy.width = copy.height = 0
    })
    result.colorSpace = T.NoColorSpace
    result.anisotropy = 1
    result.flipY = false
    contact.value = result
  }
  material.customProgramCacheKey = () => 'lining'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      shadeAtlas: contact,
      closeGrain: { value: noise },
      worn: { value: texture('concrete_floor_worn_02') },
      veneer: { value: texture('plywood') },
    })
    shader.vertexShader =
      'attribute vec4 floorInfo; varying vec4 vFloor; varying vec3 vBoard;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 site=(instanceMatrix*vec4(position,1.)).xyz;
      vBoard=vec3(site.xz-floorInfo.xy,normal.y);
      vFloor=vec4(site.xz,floorInfo.zw);
    `,
      )
    shader.fragmentShader =
      `
      varying vec4 vFloor; varying vec3 vBoard;
      uniform sampler2D closeGrain,worn,veneer,shadeAtlas;
      float bevel(float d, float w) {
        float pixel=max(.001,fwidth(d)*.63);
        return (1.-smoothstep(w-pixel,w+pixel,abs(d)))*min(1.,w*1.43/pixel);
      }
      float seam(vec2 q,vec2 tile,float gap){
        vec2 dist=(.5-abs(fract(q/tile)-.5))*tile;
        return bevel(min(dist.x,dist.y),gap);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      vec2 q=vBoard.xy;
      float style=vFloor.w;
      float dust=texture2D(closeGrain,vFloor.xy*.091).x-.5;
      float fleck=texture2D(closeGrain,vFloor.xy*.51).x-.5;
      vec3 stains=texture2D(worn,vFloor.xy*.27).rgb;
      float polish=.435;
      vec3 surface;
      float contact=1.;
      if(vBoard.z<-.5){
        // A suspended acoustic ceiling, or a deeper open industrial soffit.
        float grid=seam(q+.36,vec2(1.44,.72),.014);
        surface=mix(vec3(.39,.41,.431),vec3(.078,.09,.09),grid);
        surface+=vec3(.163*dust+.129*fleck)+.197*stains;
        float vent=seam(q+.36,vec2(4.32,5.76),.064);
        surface=mix(surface,vec3(.087,.096,.1),vent);
        polish=.82;
      } else if(vBoard.z<.5) {
        surface=vec3(.23,.25,.26)+.34*stains;
      } else {
        float slot=vFloor.z;
        vec2 cell=vec2(mod(slot,${columns}.),floor(slot/${columns}.))+.5;
        vec2 places=(cell*vec2(${sx}.,${sz}.)+q)/vec2(${extentX}.,${extentZ}.);
        contact=texture2D(shadeAtlas,places).r;
        if(style<.5){
          float edge=seam(q+.6,vec2(1.2),.009);
          float band=bevel(abs(q.x)-2.103,.112);
          float marker=bevel(abs(q.x)-2.331,.027);
          float variation=texture2D(closeGrain,floor(q/1.2+.5)*.064).r-.5;
          surface=vec3(.29,.291,.248)+stains*.746+variation*.29;
          surface=mix(surface,vec3(.036,.073,.077),band);
          surface=mix(surface,vec3(.676,.334,.08),marker);
          surface*=1.-edge*.54;
          polish=.269+.155*edge;
        } else if(style<1.5){
          vec2 board=q;
          board.x+=mod(floor(board.y/.193),3.)*.763;
          float edge=seam(board,vec2(2.289,.193),.008);
          surface=texture2D(veneer,vec2(board.x*.409,board.y*.527)).rgb;
          surface*=vec3(.884,.677,.564)*(.95+.71*dust)*(1.-edge*.756);
          polish=.395+edge*.22;
        } else if(style<2.5){
          float edge=seam(q+.407,vec2(.814),.007);
          float line=bevel(abs(q.x)-1.96,.255);
          surface=mix(vec3(.401,.478,.492),vec3(.042,.208,.202),line)+.47*stains;
          surface*=1.-.56*edge;
          polish=.314+edge*.16;
        } else if(style<3.5){
          float stripe=bevel(abs(q.x)-2.415,.075);
          surface=mix(.822*stains+vec3(.064,.073,.079),vec3(.76,.412,.076),stripe*smoothstep(-.276,.077,fleck));
          surface*=1.-.61*seam(q,vec2(4.83,3.7),.016);
          polish=.67;
        } else if(style<4.5){
          vec2 p=mat2(.7071,.7071,-.7071,.7071)*q;
          vec2 local=abs(fract(p/1.068)-.5);
          float detail=bevel(max(local.y,local.x)-.355,.016);
          float diamond=1.-smoothstep(.166,.183,local.x+local.y);
          surface=mix(vec3(.47,.397,.281),vec3(.029,.124,.139),diamond+.74*detail)+.5*stains;
          surface*=1.-.658*seam(p,vec2(1.068),.009);
          polish=.344;
        } else if(style<5.5) {
          surface=stains*.74+vec3(.14,.145,.153);
          surface*=1.-.563*seam(q,vec2(1.2,5.97),.024);
          polish=.727;
        } else {
          // Grey terrazzo, safety linoleum, inlaid dark stone and raised tiles.
          float tile=seam(q+vec2(.16,.2),vec2(1.36),.009);
          float variation=texture2D(closeGrain,floor((q+.16)/1.36)*.078).x-.5;
          float wear=.02*fleck+.019*dust+.075*variation;
          if(style<6.5){
            surface=vec3(.137,.15,.161)+wear+.183*stains;
            surface*=1.-tile*.74;
            polish=.27+.41*tile;
          } else if(style<7.5){
            float stripe=1.-smoothstep(1.21,1.23,abs(abs(q.y)-7.71));
            float edge=bevel(abs(abs(q.y)-7.71)-1.311,.026);
            surface=mix(vec3(.082,.094,.105),vec3(.51,.164,.03),stripe)+wear+.098*stains;
            surface*=1.-tile*.5-edge*.73;
            polish=.43;
          } else if(style<8.5){
            float gold=bevel(abs(q.x)-3.62,.03);
            float band=bevel(abs(q.x)-3.49,.077);
            float carpet=step(abs(q.x),3.322)*step(abs(q.y),3.633);
            vec3 stone=vec3(.065,.058,.054)+wear+.119*stains;
            stone*=1.-tile*.82-band*.53;
            stone=mix(stone,vec3(.42,.236,.072),gold);
            surface=mix(stone,vec3(.098,.078,.074)+.067*fleck,carpet);
            polish=.225+.63*carpet;
          } else {
            float edge=seam(q,vec2(.67),.011);
            surface=vec3(.11,.13,.17)+wear+.085*stains;
            surface*=1.-edge*.79;
            polish=.48;
          }
        }
        surface*=mix(.24,1.,contact)*clamp(.991+.587*dust+.371*fleck,.612,1.23);
      }
      diffuseColor.rgb*=max(surface,vec3(.004));
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(polish+.29*dust+.093*fleck,.18,.93);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight*=.544+.456*contact;
      #include <opaque_fragment>
    `,
        )
  }
  return { material, bake }
}
