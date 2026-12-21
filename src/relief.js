import { compactGraphics, graphicsProfile } from './device.js'
import { horizonTrees,woodsDensity } from './treeline.js'
import * as T from 'three'
import { lanes } from './asphalt.js'
import { accessTracks } from './approaches.js'
import { inlet } from './coast.js'
import {
  terrainGrid,
  inside,
  channels,
  channelAt,
  sites,
  services,
  perimeter,
  elevation,
} from './valley.js'
import { canvasTex, randomSequence, mesh, group, texture } from './render.js'

export function buildReliefIndices(coords, row, ext, compact = false) {
  const indices = new Uint32Array((row - 1) ** 2 * 6)
  let used = 0
  // The outer relief is hidden by fog and contains no playable collision.
  // Low-memory tiers use two-by-two cells there, while the central combat
  // area keeps the original grid so nearby ground contours remain sharp.
  for (let j = 0; j < row - 1; j++)
    for (let i = 0; i < row - 1; i++) {
      const id = j * row + i,
        x = (coords[id * 3] + coords[(id + 1) * 3]) * 0.5,
        z = (coords[id * 3 + 2] + coords[(id + row) * 3 + 2]) * 0.5,
        outer = compact && Math.max(Math.abs(x), Math.abs(z)) > 240,
        step = outer ? 2 : 1
      if (!i || !j || i + step >= row || j + step >= row) continue
      if (outer && (((i - ext) & 1) || ((j - ext) & 1))) continue
      if (x > -180 && x <= 180 && z > -156 && z <= 156) continue
      const a = id,
        b = id + step,
        c = id + step * row,
        d = c + step
      indices[used++] = a
      indices[used++] = c
      indices[used++] = b
      indices[used++] = c
      indices[used++] = d
      indices[used++] = b
    }
  return indices.subarray(0, used)
}

export function relief(scene, palette, contact) {
  const root = group(scene)
  const { pitch, n, half } = terrainGrid
  // The survey grid ends at the outermost playable vertices. Continue the
  // same triangles beyond them with a widening pitch and a second mountain chain.
  const noise = randomSequence(715)
  const tile = Float32Array.from({ length: 256 * 256 }, () => noise() * 2 - 1)
  function weather(x, z) {
    const a = Math.floor(x),
      b = Math.floor(z)
    const sample = (i, j) => tile[(i & 255) + 256 * (j & 255)]
    const sx = x - a,
      sz = z - b,
      u = sx * sx * (3 - 2 * sx),
      v = sz * sz * (3 - 2 * sz)
    const north = sample(a, b) * (1 - u) + sample(a + 1, b) * u
    const south = sample(a, b + 1) * (1 - u) + sample(a + 1, b + 1) * u
    return north * (1 - v) + south * v
  }
  function setback(x, z) {
    if (inside(x, z)) return 0
    let best = Infinity
    for (let i = 0, j = perimeter.length - 1; i < perimeter.length; j = i++) {
      const [a, b] = perimeter[i],
        [c, d] = perimeter[j],
        dx = c - a,
        dz = d - b
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)))
      best = Math.min(best, (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2)
    }
    return Math.sqrt(best)
  }
  const ext = 46,
    row = n + 2 * ext
  function axis(i) {
    const v = (i - ext) * pitch - half,
      extra = Math.max(0, Math.abs(v) - half)
    return v + Math.sign(v) * extra * extra * 0.024
  }
  const distances=new Float32Array(row*row)
  const coords = new Float32Array(row * row * 3),
    uv = new Float32Array(row * row * 2),
    colors = new Float32Array(row * row * 3)
  for (let j = 0; j < row; j++)
    for (let i = 0; i < row; i++) {
      const x = axis(i),
        z = axis(j),
        id = j * row + i
      const d = setback(x, z)
      distances[id]=d
      const slope = Math.min(1, Math.max(0, (d - 5) / 40))
      const basin = weather(x / 86, z / 86)
      const scree = weather(x / 27, z / 27)
      const rock = weather(x / 9, z / 9)
      const k = weather(x / 185 + 6, z / 185)
      const summit = 31 + Math.min(81, Math.max(0, d - 38) * 0.29)
      let y =
        elevation(x, z) * (1 - slope) +
        slope * summit * (0.93 + basin * 0.36 + scree * 0.105 + rock * 0.033 + 0.41 * k)
      let bed = 0
      for (const { rows,piers } of channels) {
        const bank = channelAt(rows, z)
        if (piers && bank) {
          const shore=Math.min(x-bank[0],bank[1]-x)
          // Carve the tidal basin through the outer relief. Overlap the
          // vertical quay by half a cell so there is no dry lip at ebb tide.
          const cut=T.MathUtils.smoothstep(shore,-10,1)
          const beach=T.MathUtils.smoothstep(shore,-72,-2)
          y*=1-.9*beach
          y=y*(1-cut)-cut*(3.7+Math.max(0,shore)*.05)
          continue
        }
        if (bank) bed = Math.max(bed, Math.min(2.6, 0.65 * (x - bank[0] - 1), 0.65 * (bank[1] - x - 1)))
      }
      coords[id * 3] = x
      coords[id * 3 + 1] = y - 0.035 - bed
      coords[id * 3 + 2] = z
      uv[id * 2] = x / 5.6
      uv[id * 2 + 1] = z / 5.6
      const l = 0.81 + 0.17 * basin + 0.16 * scree + 0.09 * rock
      const woodland=d<24?0:woodsDensity(weather,x,z)*T.MathUtils.smoothstep(d,24,66)*(1-T.MathUtils.smoothstep(d,305,439))
      colors[id * 3] = l*(1-slope*.52)*(1-.58*woodland)
      colors[id * 3 + 1] = l*(1-slope*.48)*(1-.291*woodland)
      colors[id * 3 + 2] = l*(.94-slope*.44)*(1-.532*woodland)
    }
  const indices = buildReliefIndices(coords, row, ext, compactGraphics)
  const updateForest=horizonTrees(root,row,coords,distances,weather,palette.noise)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(coords, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  const dim = compactGraphics ? 1536 : 3072
  const mask = canvasTex(dim, dim, (c) => {
    c.fillStyle = 'black'
    c.fillRect(0, 0, dim, dim)
    c.translate(dim / 2, dim / 2)
    c.scale(dim / 1104, dim / 1104)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    // Alpha encodes the transition from wet sand to the drier shoulder.
    c.globalCompositeOperation = 'destination-out'
    for (const { rows } of channels)
      for (const k of [1, 2]) {
        c.beginPath()
        for (const row of rows) c.lineTo(row[k], row[0])
        for (const [width, weight] of [
          [15, 0.18],
          [9, 0.46],
          [5, 0.5],
          [2.38, 0.66],
        ]) {
          c.lineWidth = width
          c.strokeStyle = 'rgba(0,0,0,' + weight + ')'
          c.stroke()
        }
      }
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#800000'
    for (const [x, z] of sites) {
      const tone = c.createRadialGradient(x, z, 14, x, z, 68)
      tone.addColorStop(0, '#7a0000')
      tone.addColorStop(0.74, '#620000')
      tone.addColorStop(1, '#120000')
      c.fillStyle = tone
      c.fillRect(x - 61, z - 57, 122, 114)
    }
    c.fillStyle = '#720000'
    for (const [x, z] of services) c.fillRect(x - 12, z - 9, 24, 18)
    accessTracks(c)
    lanes(c)
  })
  mask.colorSpace = T.NoColorSpace
  mask.flipY = false
  mask.anisotropy = graphicsProfile.anisotropy
  const surface = palette.gravel.clone()
  surface.vertexColors = true
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.routes = { value: mask }
    shader.uniforms.tarmac = { value: palette.road.map }
    shader.uniforms.outcrop = { value: palette.stone.map }
    shader.uniforms.dust = { value: palette.noise }
    shader.uniforms.contact = contact
    shader.uniforms.talus={value:texture('rocky_terrain_02')}
    shader.uniforms.hay={value:texture('withered_grass')}
    shader.uniforms.crust={value:texture('dry_ground_01')}
    shader.uniforms.talusNormal={value:texture('rocky_terrain_02_n')}
    shader.uniforms.hayNormal={value:texture('withered_grass_n')}
    shader.uniforms.crustNormal={value:texture('dry_ground_01_n')}
    shader.uniforms.asphaltNormal={value:palette.road.normalMap}
    shader.vertexShader =
      'varying vec3 site, groundNormal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsite=position; groundNormal=normal;')
    shader.fragmentShader =
      'varying vec3 site, groundNormal; uniform sampler2D routes,tarmac,dust,contact,outcrop,talus,hay,crust,talusNormal,hayNormal,crustNormal,asphaltNormal;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 uv=site.xz/1104.+.5;
      vec3 scheme=texture2D(routes,uv).rgb*(1.-step(552.,max(abs(site.x),abs(site.z))));
      float sand=texture2D(dust,site.xz*.035).r;
      float bank=texture2D(dust,site.xz*.0043+vec2(.53,.82)).r;
      float tileNoise=texture2D(dust,site.xz*.31).r;
      float thin=texture2D(dust,site.xz*.011).r;
      float grass=smoothstep(.306,.641,sand+.86*(bank-.5)+.096*max(0.,site.y)/(max(0.,site.y)+8.)+.19*(tileNoise-.5));
      float aridity=clamp(.27+smoothstep(43.,420.,site.x)*.22-.16*smoothstep(18.,90.,site.z)+.25*thin,.1,.91);
      vec2 talusUV=site.xz*.13+site.y*.044;
      vec2 strawUV=mat2(.868,-.496,.496,.868)*site.xz*.31;
      vec2 clayUV=site.xz*.492;
      vec3 turf=texture2D(talus,talusUV).rgb*vec3(1.33,1.71,1.34);
      turf*=mix(vec3(.632,.871,.546),vec3(1.127,1.,.864),smoothstep(.164,.691,thin+(bank-.5)*1.222));
      vec3 straw=texture2D(hay,strawUV).rgb*vec3(.93,1.,.76);
      vec3 pan=texture2D(crust,clayUV).rgb*vec3(1.17,1.24,1.26);
      float tracks=(1.-smoothstep(.456,.51,scheme.r))*smoothstep(.029,.566,scheme.g);
      float rut=tracks*smoothstep(.233,.691,scheme.b+.381*(sand-.5));
      float stem=clamp(.18+.91*(thin-.32)+.8*(tileNoise-.5),.015,.69);
      diffuseColor.rgb=mix(diffuseColor.rgb,pan,.47+.31*(bank-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(turf,straw,stem*aridity+.062),grass);
      vec3 rutDirt=mix(pan,texture2D(talus,site.xz*.496).rgb,.368)*vec3(.968,.876,.778);
      diffuseColor.rgb=mix(diffuseColor.rgb,rutDirt*(1.-.38*rut),tracks);
      vec3 slopeNormal=abs(normalize(groundNormal));
      float steep=1.-slopeNormal.y;
      float cliff=smoothstep(.103,.327,steep+(sand-.5)*.32+.11*smoothstep(9.,43.,site.y));
      vec3 projection=pow(slopeNormal,vec3(3.));
      projection/=max(.001,dot(projection,vec3(1.)));
      vec3 bedrock=site*vec3(.097,.12,.097);
      vec3 stone=texture2D(outcrop,bedrock.zy).rgb*projection.x
                 +texture2D(outcrop,bedrock.xz).rgb*projection.y
                 +texture2D(outcrop,bedrock.xy).rgb*projection.z;
      vec3 vein=texture2D(outcrop,site.xz*.036-site.y*vec2(.008,.079)).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,(stone*.91+vein*.41)*vec3(1.28,1.13,1.02),cliff);
      float beach=clamp(1.-texture2D(routes,uv).a+.65*(sand-.5),0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.34,.226)*(.65+sand*.78),smoothstep(.18,.61,beach)*.87);
      diffuseColor.rgb*=1.-.63*smoothstep(.63,1.,beach);
      float dist=(1.-scheme.r)*14.166667;
      float signedDist=(scheme.g*255.-128.)/18.;
      float width=clamp(fwidth(dist)*.54,.016,.25);
      float centre=clamp(fwidth(signedDist)*.61,.014,.29);
      float white=1.-smoothstep(.074-width,.074+width,abs(dist-4.17));
      float yellow=(1.-smoothstep(.098-centre,.098+centre,abs(signedDist)))*smoothstep(.42,.55,scheme.b)*(1.-smoothstep(.25,.54,dist));
      vec2 roadUV=site.xz/6.;
      vec3 road=texture2D(tarmac,roadUV).rgb*vec3(.72,.79,.86);
      float scar=texture2D(dust,site.xz*.39).r;
      float tread=1.-smoothstep(.06,.56,min(abs(dist-1.43),abs(dist-3.09)));
      road*=1.-.24*tread*(scar+.3);
      float border=smoothstep(4.47,5.96,dist+.39*(tileNoise-.5));
      road*=1.-.35*smoothstep(3.97,5.45,dist);
      float paint=clamp(.84+1.28*(scar-.5)-.25*tread,.17,1.);
      road=mix(road,vec3(.93,.905,.74),white*paint);
      road=mix(road,vec3(1.,.57,.077),yellow*paint);
      float hard=smoothstep(.48,.66,scheme.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,road,clamp(1.-border+min(.42,scheme.r)*.94*(1.-hard),0.,1.));
      diffuseColor.rgb*=clamp(.958+(sand-.5)*1.614+(thin-.49)*.761,.612,1.31);
      diffuseColor.rgb*=.24+.76*mix(texture2D(contact,uv).r,1.,smoothstep(549.,554.,max(abs(site.x),abs(site.z))));
    `,
      )
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 detail = texture2D(normalMap,vNormalMapUv).xyz;
      vec3 trail = texture2D(asphaltNormal,roadUV).xyz;
      vec3 rooted = mix(texture2D(talusNormal,talusUV).xyz,texture2D(hayNormal,strawUV).xyz,stem*aridity+.062);
      detail=mix(detail,texture2D(crustNormal,clayUV).xyz,.47);
      detail=mix(detail,rooted,grass*(1.-cliff));
      detail=mix(trail,detail,border);
      detail=detail*2.-1.;
      detail.xy*=normalScale;
      normal=normalize(tbn*detail);
    `)
    // Distant rock catches blue skylight. Retain the folds of each ridge
    // rather than fogging an entire skyline to a single flat colour.
    shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float heightMask=smoothstep(3.,42.,site.y);
        float air=1.-exp(-pow(max(0.,fogDensity*vFogDepth*(1.-.31*heightMask)),1.7));
        vec3 haze=mix(fogColor,vec3(.29,.429,.575),heightMask);
        vec3 skylight=haze*(.91+.18*smoothstep(.03,.5,gl_FragColor.r));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,skylight,air*(1.-.163*heightMask));
      #endif
    `)
  }
  const floor = mesh(root, geo, surface)
  floor.castShadow = false
  // Folded rock walls rise directly from the playable perimeter. The outer
  // ring is deliberately irregular in height, depth and plan.
  const cliffs = palette.stone.clone()
  cliffs.onBeforeCompile=shader=>{
    shader.uniforms.rimNoise={value:palette.noise}
    shader.uniforms.rimMoss={value:texture('rocky_terrain_02')}
    shader.vertexShader='varying vec3 wall,wn;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wall=position;
      wn=normal;
    `)
    shader.fragmentShader='varying vec3 wall,wn;uniform sampler2D rimNoise,rimMoss;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float cracks=texture2D(rimNoise,wall.xz*.083+wall.y*.016).r;
      float dune=texture2D(rimNoise,wall.xz*.019-wall.y*.0041).r;
      float schist=wall.y*.317+.47*dune+.111*cracks+wall.x*.018;
      float band=(1.-smoothstep(.04,.167,abs(fract(schist)-.5)))*.142;
      float slope=smoothstep(.44,.78,abs(wn.y)+.42*(cracks-.3));
      float moss=smoothstep(.325,.61,dune+.31*cracks-.159)*slope;
      vec3 growth=texture2D(rimMoss,wall.xz*.114).rgb*vec3(.83,1.16,.747);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.087,1.052,.993),growth,moss*.893);
      diffuseColor.rgb*=.788+.441*cracks-band;
    `).replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float haze=1.-exp(-pow(max(0.,fogDensity*vFogDepth*.859),1.81));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.394,.523,.664),haze*.946);
      #endif
    `)
  }
  cliffs.vertexColors = true
  cliffs.side = T.DoubleSide
  const rim = [],
    tex = [],
    shades = [],
    faces = []
  let run = 0
  const spline = []
  for (let i = 0; i < perimeter.length; i++) {
    const [x, z] = perimeter[i],
      [a, b] = perimeter[(i + 1) % perimeter.length]
    const len = Math.hypot(a - x, b - z),
      steps = Math.ceil(len / 2.35)
    for (let j = 0; j < steps; j++) spline.push([x + ((a - x) * j) / steps, z + ((b - z) * j) / steps])
  }
  // Average the tangent over a longer section as the offset grows. A single
  // edge normal at each corner would leave narrow triangular spurs on the skyline.
  const stride = 18
  const crown = [0, .019, .006, -.073, -.26, -.58, -1.055]
  const outerRun = [0, 3.69, 7.64, 12.96, 19.19, 26.83, 37.92]
  const neighbour=(i,k)=>spline[(spline.length+i+k)%spline.length]
  for (let i = 0; i <= spline.length; i++) {
    const [x, z] = spline[i % spline.length],
      [px, pz] = spline[(spline.length + i - 1) % spline.length]
    run += Math.hypot(x - px, z - pz)
    const stoneGroup=weather(x*.019,z*.019)
    const pocket=weather(x*.063,z*.063)
    const peak = Math.max(11,29 +
      8 * Math.sin(0.011 * x - 0.023 * z) +
      12 * stoneGroup+ 7 * pocket+
      2.41*Math.sin(.104*z-.06*x))
    const base = elevation(x, z)
    const mouth = channelAt(inlet.rows,z)
    const opening = mouth ? T.MathUtils.smoothstep(Math.min(x-mouth[0],mouth[1]-x),-49,0) : 0
    for (let j = 0; j < stride; j++) {
      const f = Math.min(1,j/11)
      const k=Math.max(0,j-11)
      const fall=crown[k],back=outerRun[k]
      const step=1+Math.round(f*f*12+back*.382)
      const [ex,ez]=neighbour(i,step),[sx,sz]=neighbour(i,-step)
      const len=Math.hypot(ex-sx,ez-sz),dx=(ez-sz)/len,dz=-(ex-sx)/len
      const flake=weather(.116*x+.083*j,.116*z-.141*j)
      const lip = 1.879*f*Math.sin(f*16.2+.561*pocket)
      const d = -.79+Math.pow(f,1.75)*27+back + lip+(f*2.318+.28)*flake+f*pocket*3.328
      const h = base-2+(f+fall)*peak+fall*base+f*(1.248*flake+.616*Math.sin(x*.17+z*.169+.478*j))
      rim.push(x+d*dx,h*(1-opening)-opening*6,z+d*dz)
      tex.push(run/8.621,(h+d*.924)/9.813)
      const key=.628+f*.196+.09*Math.sin(j*1.398+x*.019)+.07*flake
      const green=T.MathUtils.smoothstep(stoneGroup-.79*pocket+.413*flake,-.179,.926)
      const cover=green*T.MathUtils.smoothstep(j,7,13)
      shades.push(key*(1-.462*cover),key*(.91-.273*cover),key*(.842-.411*cover))
      const v = i * stride + j
      if (i && j) faces.push(v - stride - 1, v - 1, v, v - stride - 1, v, v - stride)
    }
  }
  const escarpment = new T.BufferGeometry()
  escarpment.setAttribute('position', new T.Float32BufferAttribute(rim, 3))
  escarpment.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  escarpment.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  escarpment.setIndex(faces)
  escarpment.computeVertexNormals()
  mesh(root, escarpment, cliffs)
  // Rock shelves just behind the playable rim extend the geology into
  // the sightline. Roots sink into the sampled wall, not the flat survey.
  function skyline({scan,tree}){
    const rnd=randomSequence(7015)
    const crownRng=randomSequence(97717)
    for(let j=0;j<spline.length;j++){
      const [x,z]=spline[j], [a,b]=spline[(j+1)%spline.length]
      const length=Math.hypot(a-x,b-z)
      const u=(b-z)/length,v=(x-a)/length
      const tier=3+Math.floor(6*rnd())
      const k=(j*stride+tier)*3
      const wx=rim[k],wy=rim[k+1],wz=rim[k+2]
      if(wy<.4||z>469||x>79&&x<151&&z<-455) continue
      // Plant in groups on upper ledges as well as along the cliff toe.
      const density=woodsDensity(weather,x,z)
      if(density>.23&&j%2===0&&crownRng()<.183+density*.62){
        const t=9+Math.floor(crownRng()*6)
        const q=(j*stride+t)*3
        const px=rim[q],h=rim[q+1],pz=rim[q+2]
        if(h>9)tree(px,h-1.45,pz,5.438+8.167*crownRng(),.891)
      }
      if(j%11===3) {
        const size=23+15*rnd()
        const angle=-Math.atan2(b-z,a-x)+.12*rnd()
        scan('namaqualand_cliff_01',x+u*10.8,elevation(x,z)-6,z+v*10.8,size,15+rnd()*18,17.5,angle,-1,326)
      } else if(j%3===2&&tier>=6&&wy>6&&rnd()>.49){
        tree(wx,wy-1.3,wz,4.8+9.4*rnd(),.89)
      }
    }
  }
  return {skyline,root,updateForest}
}
