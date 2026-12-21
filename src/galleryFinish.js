import { stormMask, stormCoat } from './stormFinish.js'
import { tideMask, tideCoat } from './tideFinish.js'
// A shared atlas for painted markings on the game cosmetics. The alpha
// channel is ink coverage. Coordinates are projected in the object's frame.
import * as T from 'three'
import { library } from './armory.js'
import { studioGrain } from './studioGrain.js'
import { galleryMesh, unpackCavity } from './galleryArchive.js'

// Shader recompilation and thumbnail clones share the same material. Keep
// a single lease per material and retire the texture with its final view.
const shadows = new WeakMap()
const leases = new WeakMap()
let white
export function contactMask(id, owner) {
  const field = galleryMesh(id)?.cavity
  if (!field) {
    if (!white) {
      white = new T.DataTexture(new Uint8Array([0]), 1, 1, T.RedFormat)
      white.needsUpdate = true
    }
    return white
  }
  const current = leases.get(owner)
  if (current) return current.map
  let entry = shadows.get(field)
  if (!entry) {
    const image = unpackCavity(field)
    const map = new T.DataTexture(image, field.width, field.height * 2, T.RedFormat)
    map.generateMipmaps = true
    map.minFilter = T.LinearMipmapLinearFilter
    map.magFilter = T.LinearFilter
    map.anisotropy = 4
    map.needsUpdate = true
    entry = { map, count: 0 }
    shadows.set(field, entry)
  }
  leases.set(owner, entry)
  entry.count++
  function release() {
    owner.removeEventListener('dispose', release)
    leases.delete(owner)
    if (--entry.count === 0) {
      shadows.delete(field)
      entry.map.dispose()
    }
  }
  owner.addEventListener('dispose', release)
  return entry.map
}

const stampRows = Math.ceil(library.length / 4)
let atlas
function markings() {
  if (atlas) return atlas
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = stampRows * 128
  const ctx = canvas.getContext('2d')
  for (const d of library) {
    if (d.slot !== 'primary' && d.slot !== 'sidearm') continue
    ctx.save()
    ctx.translate((d.id % 4) * 512, Math.floor(d.id / 4) * 128)
    const x = 32,
      y = 28
    ctx.fillStyle = '#e1dbc8'
    ctx.globalAlpha = 0.78
    ctx.font = '625 41px Arial'
    ctx.fillText(d.code, x, y + 26, 288)
    ctx.globalAlpha = 0.49
    ctx.font = '600 15px monospace'
    ctx.fillText('随时随地搜打撤    · ' + String(d.id + 1).padStart(3, '0'), x + 1, y + 54)
    ctx.fillRect(x + 1, y + 35, 140, 1.8)
    const offset = 342
    for (let i = 0; i < 25; i++) ctx.fillRect(offset + 5 * i, 30, ((i * 17 + d.id) % 3) + 1, 26)
    ctx.font = '16px monospace'
    ctx.fillText('DL  ' + String(1099 + d.id * 217), offset, 80, 119)
    ctx.restore()
  }
  atlas = new T.CanvasTexture(canvas)
  atlas.anisotropy = 4
  return atlas
}
const varyings = `
 varying vec3 vArtEdge;
 varying vec2 vArtLayout;
 varying vec4 vArtChart;
 varying float vArtAO;
 varying float vArtSide;
`
const surf = `
 // All pattern coordinates are object-local. Alpha of the shared survey
 // texture is a sparse mask, not a colour, and filters away at icon size.
 vec2 grainUV=vRoughnessMapUv+fract(artInfo.x*vec2(.1713,.3151));
 vec4 coat=texture2D(artGrain,grainUV);
 vec4 broad=texture2D(artGrain,mat2(.31,.13,-.13,.31)*grainUV+.41);
 float patina=texture2D(roughnessMap,vRoughnessMapUv).g;
 float aspect=artInfo.y;
 float coated=artInfo.z;
 float onPaint=1.-step(.5,prism+livery.x+livery.y);
 vec2 plane=vArtLayout;
 vec2 contactUv=vec2(plane.x,(clamp(plane.y,.002,.998)+step(vArtSide,0.))*.5);
 float pressed=texture2D(artShadow,contactUv).r*smoothstep(.38,.95,abs(vArtSide));
 float film=texture2D(map,vMapUv).r;
 float od=min(vArtEdge.x,min(vArtEdge.y,vArtEdge.z));
 float pixel=clamp(fwidth(od),.00005,.015);
 float edge=1.-smoothstep(.00004,.00065*aspect+.48*pixel,od);
 float rim=1.-smoothstep(.0,.00256*aspect+.34*pixel,od);
 float edgeWeight=min(1.,.0011*aspect/(pixel+.000015));
 float edgeDist=edge*edgeWeight;
 vec2 grad=vec2(dFdx(od),dFdy(od));
 vec3 bevel=vec3(grad/max(length(grad),.000001),0.);
 normal=normalize(normal-.205*(.48*edge+.52*edgeDist)*(bevel-normal*dot(bevel,normal)));
 float stain=clamp(.31*coat.r+.35*broad.r+.34*patina,0.,1.);
 float contact=clamp((vArtAO-.25)*1.34,.0,1.);
 float streak=texture2D(artGrain,vec2(grainUV.x*.47,grainUV.y*1.12)).b;
 float cut=clamp(.73*coat.a+.39*broad.a,0.,1.);
 float wear=clamp(smoothstep(.57,.82,.5*coat.r+.23*coat.g+.27*patina)+cut*1.5,0.,1.);
 float flake=clamp(edgeDist*(.039+.6*wear)+.46*rim*cut,0.,1.);
 diffuseColor.rgb*=mix(.49,1.085,pow(contact,.78))*mix(.765,1.215,stain);
 vec3 micro=vec3(dFdx(coat.g),dFdy(coat.g),0.);
 float closeUp=1.-smoothstep(.0028,.012,max(length(dFdx(grainUV)),length(dFdy(grainUV))));
 if(coated<.5){
   // Satin across the planes, with isolated flecks where a change of
   // direction actually catches the softbox. Leave the silhouette dark.
   float polishLine=(streak-.5)*(.45+.55*closeUp);
   float umber=1.-step(.5,abs(artInfo.x-1.));
   // A few irregular polished patches along physical changes of plane.
   // Their projection stays on the surface on both faces of the wrist turn.
   vec4 wash=texture2D(artGrain,vec2(grainUV.x*.23+grainUV.y*.11,grainUV.y*.82-.07*grainUV.x)+.871);
   float dragged=smoothstep(.52,.76,wash.r+.15*(coat.g-.53));
   float worn=onPaint*(.27+.31*umber)*clamp(.43*wash.a+.63*cut+(.93*rim+.086)*dragged,0.,1.);
   float daylight=onPaint*smoothstep(.42,.76,broad.r);
   diffuseColor.rgb*=(1.046+.235*polishLine+.24*(coat.r-.5))*mix(vec3(1.),vec3(1.08,1.025,.96),daylight);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.273,.251,.225),flake*.64);
   diffuseColor.rgb+=vec3(.056,.053,.049)*cut*(.42+rim);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.182,.147),worn*.48);
   diffuseColor.rgb*=1.+umber*onPaint*(.082+.11*(wash.r-.5));
   if(artInfo.x<1.5) {
     // Oil reads as a change of roughness, with a finer grain across
     // the flat faces than the soft finish on the stock.
     float oil=smoothstep(.39,.68,broad.g+.15*(wash.r-.5));
     float satin=(coat.b-.5)*.11;
     diffuseColor.rgb*=mix(vec3(.99,1.,1.018),vec3(.88,.911,.945),oil*onPaint);
     polishLine+=satin-.48*oil*onPaint;
   }
   metalnessFactor=clamp(metalnessFactor+flake*.28-.15*(1.-contact),.18,.92);
   roughnessFactor=clamp(artGrade-.014+.18*(coat.r-.5)+.116*polishLine+.17*(stain-.52)-.12*flake-.081*cut-.052*rim+.14*(wash.r-.45)-.109*worn,.245,.72);
   vec3 brushed=vec3(dFdx(wash.b),dFdy(wash.b),0.);
   normal=normalize(normal-(micro*.068+brushed*.071)*closeUp);
 }else if(coated<1.5){
   // Work in the original page and its signed thickness so a vein winds
   // across a chamfer continuously, even during a turn. Individual islands
   // on the umber print are cut from differently coloured areas of the grain.
   float umber=1.-step(.5,abs(artInfo.x-1.));
   float honey=smoothstep(.465,.53,plane.x)*umber;
   float upright=smoothstep(.274,.285,plane.x)*(1.-smoothstep(.405,.47,plane.x))*umber;
   float garnet=umber-honey-upright;
   vec2 board=vec2(plane.x+.045*vShell.x,vShell.y+.29*vShell.x);
   board.y-=garnet*.191*(plane.x-.18);
   board=mix(board,vec2(board.y+.26,.321-board.x+.276*board.y),upright);
   board+=vec2(honey*.27+garnet*.13,artInfo.x*.046+upright*.114);
   vec4 burl=texture2D(artGrain,board*vec2(1.67,3.29)+vec2(.38,.113));
   float bow=.0054*sin(board.x*26.+board.y*12.+artInfo.x)+.0023*sin(62.*board.x+6.*board.y);
   float warp=bow+.029*(burl.r-.49)+.013*(broad.r-.5);
   // Off-centre, elliptical rings interrupted by streaks and stain.
   vec2 centre=vec2(board.x-.252,board.y-.008);
   float knot=length(centre*vec2(.44,1.));
   float knotMask=(1.-smoothstep(.011,.065,knot))*garnet;
   float wave=board.y+warp+(.87*knot-centre.y)*knotMask*.8+.00068*(coat.g-.52);
   vec2 fibres=vec2(board.x*1.94,wave*6.95);
   vec4 grain=texture2D(artGrain,fibres);
   vec4 inner=texture2D(artGrain,fibres*vec2(.33,.481)+.071);
   float phase=wave*484.+7.7*inner.r+2.9*grain.r+2.7*sin(wave*97.+board.x*14.);
   float seen=1.-smoothstep(.76,3.05,fwidth(phase));
   float curl=.5+.5*sin(phase);
   float ring=curl*curl*curl*seen;
   float tint=clamp(.38*burl.r+.33*inner.r+.29*grain.r,.0,1.);
   float ink=clamp((tint-.5)*2.+.52+.22*(grain.b-.5)+.21*(inner.b-.5)-ring*.25,0.,1.);
   vec3 pigment=mix(vec3(.25,.14,.112),vec3(1.67,1.62,1.48),ink);
   pigment*=mix(vec3(1.),vec3(.905,.673,.63),garnet);
   pigment*=mix(vec3(1.),vec3(1.079,1.192,1.013),honey+upright);
   pigment*=1.+.33*(inner.b-.5)+.24*(grain.b-.5)+.59*(burl.r-.51);
   pigment*=1.-.18*(1.-smoothstep(.22,.61,tint))*umber;
   diffuseColor.rgb*=mix(vec3(1.),pigment,onPaint);
   float fadeEdge=clamp((rim*.31+.74*edgeDist)*(.21+.88*wear)+.63*cut,0.,1.);
   diffuseColor.rgb+=vec3(.14,.084,.042)*fadeEdge*onPaint;
   roughnessFactor=clamp(.44+.17*(grain.r-.54)+.11*(inner.b-.5)+.1*ring-.08*edgeDist-.085*(ink-.5),.31,.62);
   vec3 reliefGrain=vec3(dFdx(ink),dFdy(ink),0.);
   normal=normalize(normal-micro*.042*closeUp-(reliefGrain-normal*dot(reliefGrain,normal))*.18*onPaint);
 }else if(coated<2.5){
   vec2 coordinates=vMapUv*53.;
   vec2 repeats=vec2(coordinates.x+coordinates.y,coordinates.y-coordinates.x);
   float density=1.-smoothstep(.26,.61,max(fwidth(repeats.x),fwidth(repeats.y)));
   if(artInfo.x<.5) density=0.;
   vec2 stamp=abs(fract(repeats)-vec2(.5));
   float printHeight=smoothstep(.16,.50,max(stamp.x,stamp.y));
   diffuseColor.rgb*=(.89+.19*film)*(1.+(.24*printHeight-.115)*density);
   normal=normalize(normal+.175*density*vec3(dFdx(printHeight),dFdy(printHeight),0.)-micro*.135*closeUp);
   roughnessFactor=clamp(.75+.15*(coat.g-.5)+.13*(broad.r-.51),.58,.89);
   diffuseColor.rgb+=vec3(.009)*edgeDist;
 }else if(coated<3.5){
   diffuseColor.rgb+=vec3(.004,.022,.034);
   roughnessFactor=.16;
 }else{
   // A moulded, granular finish. Its glints are much broader than the metal.
   diffuseColor.rgb*=.77+.28*coat.g+.18*stain;
   diffuseColor.rgb+=vec3(.014,.013,.011)*(cut+edgeDist*.62);
   roughnessFactor=clamp(.633+.15*(coat.g-.5)+.14*(broad.r-.5)-.1*edgeDist,.44,.86);
   normal=normalize(normal-micro*.148*closeUp);
 }
 // Stamped finish on the flat islands. All relief is in the material,
 // including the small rounded impressions, folds and bands of satin.
 vec2 plateSize=vArtChart.zw;
 vec2 paintUV=vArtChart.xy;
 float px=clamp(max(length(dFdx(paintUV)),length(dFdy(paintUV))),.075,6.);
 float relief=0., cavity=0., polish=0.;
 if(plateSize.x>0.&&coated<2.5){
   float shortEdge=min(plateSize.x,plateSize.y);
   float longEdge=max(plateSize.x,plateSize.y);
   vec2 patchP=plateSize.x>=plateSize.y?paintUV:paintUV.yx;
   vec2 plateP=abs(patchP);
   float mRadius=clamp(.23*shortEdge,2.35,6.4);
   vec2 sep=plateP-vec2(longEdge,shortEdge)+mRadius;
   float border=mRadius-length(max(sep,vec2(0.)))-min(max(sep.x,sep.y),0.);
   float outline=1.-smoothstep(.08,1.03+px*.51,abs(border-2.6));
   float nearLine=1.-smoothstep(.04,.83+px*.46,abs(border-3.86));
   float factor=smoothstep(8.,13.,shortEdge);
   float seed=fract(sin(dot(floor(plateSize*2.),vec2(7.2713,11.167))+artInfo.x*5.4)*513.61);
   float imprint=coated<.5?.41:coated<1.5?.085:.28;
   relief-=outline*.61*imprint*factor;
   cavity+=outline*.64*imprint*factor;
   polish+=nearLine*.25*imprint*factor;
   if(longEdge>16.&&shortEdge>10.){
     // Subtle pressed grain. Preserve large uninterrupted wood surfaces.
     if(coated<.5&&longEdge>36.){
       vec2 pairP=vec2(plateP.x,shortEdge>21.?plateP.y:patchP.y);
       float yBias=shortEdge>21.?shortEdge-9.4:(seed-.5)*shortEdge*.72;
       vec2 pin=pairP-vec2(longEdge-9.-seed*4.,yBias);
       float rad=length(pin);
       float size=2.9+seed*.98;
       float cut=1.-smoothstep(size-.3*px,size+.57*px,rad);
       float edgePin=1.-smoothstep(.2,.85+.62*px,abs(rad-size-.47));
       float gleam=1.-smoothstep(.17,.76+.42*px,abs(rad-size+1.05));
       float inset=1.-smoothstep(.54,1.1+.4*px,rad);
       relief+=cut*.92-.76*edgePin-.56*inset;
       cavity+=.8*edgePin+.7*inset+.11*cut;
       polish+=.43*gleam;
     }
     if(coated<.5&&longEdge>54.&&shortEdge>12.){
       vec2 pattern=patchP;
       float side=seed<.6?-1.:1.;
       float boff=longEdge*.55;
       float holeW=min(boff*.46,longEdge-21.-boff);
       vec2 offset=vec2(pattern.x-side*boff,pattern.y-(seed-.52)*shortEdge*.47);
       float corner=min(shortEdge*.17,3.);
       vec2 gap=abs(offset)-vec2(holeW,shortEdge*.28)+corner;
       float shape=length(max(gap,vec2(0.)))+min(max(gap.x,gap.y),0.)-corner;
       float depression=1.-smoothstep(-1.5-.4*px,1.76+.4*px,shape);
       float fillet=1.-smoothstep(.09,.68+px*.72,abs(shape-.9));
       cavity+=depression*.31+fillet*.35;
       relief-=1.05*depression+.28*fillet;
       polish+=.23*(1.-smoothstep(.04,.7+px*.48,abs(shape-2.23)));
     }
   }
   if(coated>1.5&&shortEdge>8.){
     float fold=abs(fract((patchP.x+.11*patchP.y)*.112)-.5);
     float rib=(1.-smoothstep(.03,.19,fold))*smoothstep(3.,6.,border);
     cavity+=.3*rib;
     relief-=.28*rib;
   }
 }
 float fade=1.-smoothstep(1.8,4.6,px);
 vec2 emboss=vec2(dFdx(relief),dFdy(relief))/px;
 vec3 detail=vec3(emboss,0.);
 normal=normalize(normal-(detail-normal*dot(normal,detail))*fade*.89);
 diffuseColor.rgb*=1.-min(.93,cavity*fade);
 diffuseColor.rgb+=vec3(.106,.099,.088)*polish*fade;
 roughnessFactor=clamp(roughnessFactor+(cavity*.17-.2*polish)*fade,.17,.98);
 // Short-range contact shading stays attached to the side that cast it.
 float shortAO=1.-.83*pressed;
 diffuseColor.rgb*=shortAO;
 roughnessFactor=clamp(roughnessFactor+.168*pressed,.17,.98);
 // A small paint transfer, readable normally on either side of the prop.
 if(abs(vArtSide)>.81&&!(coated>2.5&&coated<3.5)){
   vec2 local=(plane-artStamp.xy)/artStamp.zw+vec2(.5);
   if(vArtSide<0.)local.x=1.-local.x;
   if(all(greaterThan(local,vec2(.005)))&&all(lessThan(local,vec2(.995)))){
     vec2 cell=vec2(mod(artInfo.x,4.),${stampRows-1}.-floor(artInfo.x/4.));
     vec4 ink=texture2D(artAtlas,(cell+local)*vec2(.25,1./${stampRows}.));
     // Print the light housings in dark ink. Pick once from their base
     // pigment rather than flipping individual letters as reflections move.
     vec3 pigment=artInfo.x>29.5&&coated<.5?vec3(.018,.016,.015):vec3(.69,.67,.63);
     diffuseColor.rgb=mix(diffuseColor.rgb,pigment,ink.a*clamp(film*1.19,.1,1.)*.62);
     metalnessFactor*=1.-.4*ink.a;
   }
 }
`

export function coatGallery(shader, owner, skin, fx) {
  const storm = skin === 'm4-storm'
  const info = owner.userData
  const { surface, studioId: id, studioSmall: small, stamp } = info
  const kind = { alloy: 0, wood: 1, rubber: 2, glass: 3, resin: 4 }[surface]
  if (skin) {
    shader.uniforms.skinPlate = { value: storm ? stormMask() : tideMask() }
    shader.uniforms.skinFx = fx
  }
  shader.uniforms.artInfo = { value: new T.Vector3(id, small ? 0.47 : 1, kind) }
  shader.uniforms.artStamp = { value: new T.Vector4(...(skin ? [-1, -1, 1, 1] : stamp)) }
  shader.uniforms.artAtlas = { value: markings() }
  shader.uniforms.artGrain = { value: studioGrain() }
  shader.uniforms.artGrade = { value: info.artMatte ?? 0.46 }
  shader.uniforms.artShadow = { value: contactMask(id, owner) }
  shader.vertexShader =
    varyings +
    `
    attribute vec3 artEdge;
    attribute vec2 artLayout;
    attribute vec4 artChart;
    attribute float artOcclusion;
  ` +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    vArtEdge=artEdge;
    vArtLayout=artLayout;
    vArtChart=artChart*(1./32.);
    vArtAO=artOcclusion;
    vArtSide=normal.x;
  `,
    )
  shader.fragmentShader =
    varyings +
    `
    ${skin ? 'uniform sampler2D skinPlate; uniform vec4 skinFx;' : ''}
    uniform vec3 artInfo;
    uniform vec4 artStamp;
    uniform sampler2D artAtlas;
    uniform sampler2D artGrain;
    uniform float artGrade;
    uniform sampler2D artShadow;
  ` +
    shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      surf + (skin ? (storm ? stormCoat : tideCoat) : '') + '\n#include <lights_physical_fragment>',
    )
}
