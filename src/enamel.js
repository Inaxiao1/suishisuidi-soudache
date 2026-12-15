// Age exposed vehicle panels and coated metal in world space. Fine vertical
// runs stay aligned across the instanced door, ribs and window frames.
export function enamel(paints,noise){
  const result=new Map()
  for(const name of ['pearl','sunset','paint','forest','aluminum','rubber','canvas','glass','teal','black','cream','steel','bronze','safety']){
    const material=paints[name],coat=material.clone()
    const window=name==='glass'
    const cab=['pearl','paint','sunset','forest','canvas'].includes(name)
    coat.customProgramCacheKey=()=> 'weathered-'+(window?'glass':cab?'body':'metal')
    coat.onBeforeCompile=shader=>{
      shader.uniforms.erosion={value:noise}
      shader.vertexShader='varying vec3 yardCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        yardCoord=(instanceMatrix*vec4(position,1.)).xyz;
      `)
      shader.fragmentShader='varying vec3 yardCoord; uniform sampler2D erosion;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 layer=vec2(yardCoord.x+.654*yardCoord.z,yardCoord.z*.206+yardCoord.y);
        float fine=texture2D(erosion,layer*2.247).r;
        float stain=texture2D(erosion,layer*.174).r;
        float drip=texture2D(erosion,vec2(layer.x*.94,yardCoord.y*.058)).r;
        float weathering=clamp((drip-.489)*1.94+(stain-.506)*1.34+(fine-.5)*.778,-.58,.51);
        float mud=(1.-smoothstep(.19,.95+1.22*stain,yardCoord.y))*smoothstep(.312,.66,fine-.21*drip+.13);
        diffuseColor.rgb*=clamp(.965+weathering*${cab?'.393':'.39'},.54,1.16);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.271+vec3(.09,.069,.041),mud*.85);
        ${cab?`
          float scratch=smoothstep(.73,.86,fine+.52*(stain-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.073,.069,.056),scratch*.8);
          diffuseColor.rgb*=1.-.15*abs(sin(yardCoord.y*5.81))*(.53+.74*drip);
        `:''}
      `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.27*mud+.264*abs(weathering),.16,.94);
      `)
      if(window)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=reflect(normalize(yardCoord-cameraPosition),inverseTransformDirection(normal,viewMatrix));
        float border=.109+.052*sin(17.*ray.x)+.043*cos(13.*ray.z)+.13*(stain-.5);
        vec3 skylight=mix(vec3(.012,.025,.034),vec3(.234,.367,.494),smoothstep(border-.14,border+.132,ray.y));
        skylight+=vec3(.051,.057,.072)*smoothstep(.41,.68,drip+stain*.1);
        outgoingLight=outgoingLight*.66+skylight*(.218+.223*smoothstep(-.3,.34,ray.y));
        #include <opaque_fragment>
      `)
    }
    result.set(material,coat)
  }
  return result
}
