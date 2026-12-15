import * as T from 'three'

// Resolve highlights on the linear scene image before the display curve.
// A compact blur catches glints, the lower resolution pass spreads skylight.
// Neither pass touches the DOM interface or interpolates the screen centre.
export function daylight(renderer,input){
  const vertexShader=`
    varying vec2 tex;
    void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
  `
  const target=()=>new T.WebGLRenderTarget(1,1,{
    type:input.texture.type,depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter
  })
  const small=target(),tmp=target(),wide=target(),glow=target()
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const source={value:input.texture},step={value:new T.Vector2()}
  function shader(fragment){
    return new T.ShaderMaterial({
      vertexShader,uniforms:{source,delta:step},depthTest:false,depthWrite:false,
      fragmentShader:`
        varying vec2 tex;
        uniform sampler2D source;
        uniform vec2 delta;
        ${fragment}
      `,
    })
  }
  const extract=shader(`
    vec3 spot(vec2 uv){
      vec3 c=clamp(texture2D(source,uv).rgb,vec3(0.),vec3(5.6));
      float y=dot(c,vec3(.256,.63,.114));
      float w=smoothstep(.54,1.19,y);
      return c*w*.25;
    }
    void main(){
      vec3 b=spot(tex+delta)+spot(tex-delta)+spot(tex+vec2(-delta.x,delta.y))+spot(tex+vec2(delta.x,-delta.y));
      gl_FragColor=vec4(b,1.);
    }
  `)
  const blur=shader(`
    void main(){
      vec3 result=texture2D(source,tex).rgb*.227027;
      result+=.316216*(texture2D(source,tex+delta*1.384615).rgb+texture2D(source,tex-delta*1.384615).rgb);
      result+=.070270*(texture2D(source,tex+delta*3.230769).rgb+texture2D(source,tex-delta*3.230769).rgb);
      gl_FragColor=vec4(result,1.);
    }
  `)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),extract)
  scene.add(quad)
  function draw(a,b,pass,x,y){
    source.value=a.texture
    step.value.set(x/a.width,y/a.height)
    quad.material=pass
    renderer.setRenderTarget(b)
    renderer.render(scene,camera)
  }
  return {
    uniforms:{halo:{value:small.texture},haze:{value:wide.texture}},
    resize(w,h){
      for(const t of [small,tmp])t.setSize(Math.ceil(w/4),Math.ceil(h/4))
      for(const t of [wide,glow])t.setSize(Math.ceil(w/12),Math.ceil(h/12))
    },
    render(){
      draw(input,small,extract,1,1)
      draw(small,tmp,blur,1.16,0)
      draw(tmp,small,blur,0,1.16)
      draw(small,glow,blur,4.151,0)
      draw(glow,wide,blur,0,1.45)
    },
  }
}
