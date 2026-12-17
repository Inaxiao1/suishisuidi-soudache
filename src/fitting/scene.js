import * as T from 'three'

// The out-of-focus hangar is shaded at the far plane, behind the live
// skinned model. Its walls do not reframe when the player turns the operator.
export function fittingBay(scene) {
  const uniforms = { clock: { value: 0 }, crop: { value: new T.Vector4(1, 1, 0, 0) }, tint: { value: 0 } }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: true,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec2 tex;
    void main(){tex=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,.9999,1.);}`,
      fragmentShader: `
    varying vec2 tex;uniform float clock,tint;uniform vec4 crop;
    vec2 p;
    float box(vec2 c,vec2 h,float f){
      vec2 q=abs(p-c)-h;
      return 1.-smoothstep(-f,f,max(q.x,q.y));
    }
    float halo(float x,float y,float rx,float ry){
      vec2 d=(p-vec2(x,y))/vec2(rx,ry);
      return exp(-dot(d,d));
    }
    float hash(vec2 q){return fract(sin(dot(q,vec2(41.,289.)))*4191.17);}
    float noise(vec2 q){
      vec2 j=floor(q),f=fract(q);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(j),hash(j+vec2(1,0)),f.x),mix(hash(j+vec2(0,1)),hash(j+1.),f.x),f.y);
    }
    void main(){
      p=(tex*crop.xy+crop.zw)*vec2(1280.,720.);
      vec2 cell=p*.010+vec2(clock*.034,-clock*.018);
      float smoke=noise(cell)*.52+noise(cell*2.5)*.29+noise(cell*5.)*.19;
      vec3 ink=vec3(.03,.02,.026);
      vec3 c=ink*(.89+.48*smoke)+vec3(.008,.012,.013)*halo(640.,215.,390.,218.);
      c*=1.-.22*box(vec2(170.,250.),vec2(188.,120.),14.);
      c*=1.-.18*box(vec2(101.,327.),vec2(121.,117.),5.);
      c*=1.-.21*box(vec2(472.,431.),vec2(428.,102.),5.);
      for(int i=0;i<7;i++){
        float x=float(i)*94.;
        c*=1.-.24*box(vec2(x+36.,356.),vec2(3.,97.),4.);
        c+=vec3(.006)*box(vec2(33.+x,362.),vec2(2.,87.),4.);
        c+=vec3(.03)*halo(68.+x,330.,28.,3.);
      }
      for(int i=0;i<4;i++){
        float y=float(i)*42.;
        c+=vec3(.017,.018,.018)*box(vec2(100.,323.+y),vec2(109.,1.6),4.);
      }
      c*=1.-.31*smoothstep(435.,590.,p.y);
      c*=1.-.22*box(vec2(384.,483.),vec2(450.,29.),5.);
      c+=vec3(.065,.05,.053)*box(vec2(562.,471.),vec2(301.,3.),6.);
      c+=vec3(.13,.09,.085)*halo(772.,478.,82.,4.);
      c+=vec3(.024,.02,.035)*halo(790.,480.,214.,11.);
      c+=vec3(.016,.015,.015)*halo(184.,599.,344.,23.);
      c+=vec3(.034,.033,.030)*halo(629.,322.,200.,147.);
      c+=vec3(.18,.15,.13)*halo(722.,214.,17.,10.)+vec3(.02)*halo(725.,191.,49.,50.);
      c+=vec3(.016)*halo(486.,117.,62.,86.);
      c+=vec3(.10,.019,.021)*halo(129.,114.,44.,35.)*(smoke+.24);
      c+=vec3(.48,.135,.14)*halo(134.,111.,6.,6.);
      c+=vec3(.052,.002,.005)*halo(873.,189.,11.,17.);
      c+=vec3(.108,.014,.018)*halo(1260.,7.,94.,24.);
      c-=vec3(.006,.006,.004)*halo(712.,414.,280.,310.);
      float stripe=box(vec2(154.,520.),vec2(234.,3.),8.);
      c+=vec3(.015,.013,.009)*stripe;
      c+=vec3(.008,.007,.006)*box(vec2(280.,100.),vec2(2.,240.),4.);
      c+=vec3(.054,.044,.042)*halo(731.,475.,160.,7.);
      c*=1.-.16*box(vec2(783.,396.),vec2(10.,90.),9.);
      c+=vec3(.018)*box(vec2(767.,413.),vec2(1.,62.),4.);
      c+=vec3(.022,.01,.01)*halo(720.,254.,40.,46.);
      // Soft silhouettes of the overhead truss and service carts.
      c*=1.-.15*box(vec2(171.,215.),vec2(203.,146.),18.);
      c*=1.-.2*box(vec2(395.,65.+abs(p.x-248.)*.36),vec2(324.,15.),16.);
      c+=vec3(.035,.015,.019)*halo(150.,63.,5.,9.);
      c+=vec3(.032,.011,.014)*halo(861.,205.,3.,4.);
      c+=vec3(.033,.018,.021)*halo(879.,182.,5.,5.);
      c+=vec3(.014)*halo(835.,140.,5.,6.);
      c+=vec3(.026,.024,.021)*box(vec2(686.,498.-.18*(p.x-635.)),vec2(166.,2.),5.);
      c+=vec3(.011,.012,.013)*box(vec2(129.,554.-.16*(p.x-126.)),vec2(85.,39.),4.);
      c*=1.-.32*box(vec2(209.,535.),vec2(6.,29.),3.);
      c+=vec3(.016)*box(vec2(128.,545.-.13*(p.x-130.)),vec2(102.,1.25),4.);
      c+=vec3(.014,.013,.011)*halo(580.,651.,273.,17.);
      c+=vec3(.009,.004,.001)*smoothstep(497.,641.,p.y);
      c*=1.-.16*halo(522.,805.,458.,149.);
      // Retain detail in the dark racks while keeping the hangar out of focus.
      c*=.86-.08*smoothstep(490.,600.,p.y);
      c+=vec3(.012,.005,.0018)*halo(85.,314.,190.,131.);
      c+=vec3(.002,.002,.001)*halo(144.,450.,131.,67.);
      c=mix(c,vec3(.032,.023,.029),.87*tint);
      gl_FragColor=vec4(c,1.);
    }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -80
  mesh.visible = false
  scene.add(mesh)
  return (t, frame, prop) => {
    mesh.visible = !!frame
    if (!frame) return
    uniforms.clock.value = t
    uniforms.tint.value = prop ? 1 : 0
    const { width: w, height: h, left, top } = frame
    uniforms.crop.value.set(innerWidth / w, innerHeight / h, -left / w, -top / h)
  }
}

export const isItem = (slot) => ['weapon', 'secondary', 'sidearm', 'melee'].includes(slot)
export function fittingCamera() {
  // Screen centre, focus height and distance. In the source the crop ends
  // at the thighs, with a separate near view for each fitting room.
  const shots = {
    supplies: [0.194, 1.261, 1.49],
    briefing: [0.50, 1.279, 2.12],
    body: [0.809, 1.222, 2.306],
    profile: [0.62, 1.249, 2.13],
    helmet: [0.688, 1.565, 0.824],
    vest: [0.63, 1.169, 1.199],
    pack: [0.608, 1.19, 1.275],
    rig: [0.63, 1.17, 1.267],
  }
  let active = '',
    cx,
    y,
    d
  return (camera, frame, slot, dt, zoom, angle, yaw, prop, table, catalog = false) => {
    if (!frame) {
      active = ''
      return
    }
    const { left, top, width: w, height: h } = frame
    const item = isItem(slot)
    const [x, height, length] = shots[slot] || shots.body
    const mix = active && !item && !isItem(active) ? 1 - Math.exp(-13.5 * dt) : 1
    active = slot
    let distance = length * (1 - zoom * 0.49)
    let aim = height + zoom * (1.53 - height) * 0.86
    if (item) {
      const size = prop.extent
      const fov = 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))
      // Leave the whole silhouette clear of the catalogue's fixed details column.
      const width = slot === 'melee' && catalog ? .394 : .555
      distance = Math.max(
        size.length() * 0.52 + 0.08,
        (Math.max((size.z * h) / (w * width), (size.y + size.z * 0.1) / 0.49) / fov) * (1.05 - zoom * 0.58),
      )
      aim = table.position.y
      table.rotation.set(-angle, yaw, catalog ? -0.16 : 0.174, 'ZXY')
    }
    const want = item ? (catalog && innerWidth > innerHeight ? (slot === 'melee' ? .74 : .703) : 0.688) : x
    cx = mix === 1 ? want : cx + mix * (want - cx)
    y = mix === 1 ? aim : y + mix * (aim - y)
    d = mix === 1 ? distance : d + mix * (distance - d)
    const pitch = item ? 0 : angle
    camera.position.set(0, y + d * Math.sin(pitch), d * Math.cos(pitch))
    camera.lookAt(0, y, 0)
    camera.setViewOffset(w, h, w * (0.5 - cx) - left, -top, innerWidth, innerHeight)
    return d
  }
}
