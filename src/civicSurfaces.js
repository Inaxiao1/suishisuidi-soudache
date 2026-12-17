// The two wings share the existing concrete albedo, normal and noise maps.
// Project in metres so rain runs and masonry courses cross individual mesh seams.
export function civicSurfaces(palette) {
  function coat(tint, gain, masonry = false) {
    const m = palette.ivory.clone()
    m.color.setHex(tint).multiplyScalar(gain)
    m.customProgramCacheKey = () => 'civic-wall-' + masonry
    m.onBeforeCompile = (shader) => {
      shader.uniforms.civicNoise = { value: palette.noise }
      shader.vertexShader =
        'varying vec3 civicPoint; varying vec2 sillCoord;\n' +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
        #include <uv_vertex>
        vec3 point = (instanceMatrix * vec4(position,1.)).xyz;
        vec3 axis = abs(normalize(mat3(instanceMatrix)*normal));
        civicPoint = vec3(axis.y > .65 ? point.xz : axis.x > .65 ? point.zy : point.xy, point.y);
        vec2 span = vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
        float sill = float(span.x>3. && span.y>.85 && span.y<1.81);
        sillCoord = vec2(abs(position.x)*span.x,(.5-position.y)*span.y+3.*(1.-sill));
        vMapUv = civicPoint.xy / 3.65;
        #ifdef USE_NORMALMAP
          vNormalMapUv = vMapUv;
        #endif
        `,
        )
      shader.fragmentShader =
        'varying vec3 civicPoint; varying vec2 sillCoord; uniform sampler2D civicNoise;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec2 wallUV = civicPoint.xy;
        float stain = texture2D(civicNoise,wallUV*vec2(.091,.061)).r;
        float runoff = texture2D(civicNoise,wallUV*vec2(.74,.044)).r;
        float pores = texture2D(civicNoise,wallUV*2.18).r;
        float damp = 1.-smoothstep(.16,.42+stain*1.8,civicPoint.z);
        float cap = smoothstep(10.5+stain*1.4,13.4,civicPoint.z);
        float drip = smoothstep(.51,.73,runoff+.14*(pores-.5));
        diffuseColor.rgb *= clamp(.95 + (stain-.5)*1.04 + (pores-.5)*.39,.6,1.23);
        float trail = smoothstep(.47,.68,texture2D(civicNoise,wallUV*vec2(1.38,.036)).r+.11*(pores-.5));
        float ledge = 1.-smoothstep(.0,.17+.49*drip+.34*stain,sillCoord.y);
        float width = mix(1.01,1.96,smoothstep(.67,.77,stain));
        ledge *= 1.-smoothstep(width-.17,width+.19,sillCoord.x);
        diffuseColor.rgb *= 1.-damp*(.24+.51*drip)-(.082+.33*cap)*drip;
        diffuseColor.rgb *= 1.-min(.48,ledge*(.095+.324*trail+.262*drip));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.19,.144,.102),
          clamp((damp+.31*cap)*smoothstep(.65,.81,pores+.32*(runoff-.51)),0.,.63));
        ${
          masonry
            ? `
          vec2 courses = wallUV / vec2(.346,.14);
          vec2 aa = max(fwidth(courses),vec2(.0005));
          courses.x += mod(floor(courses.y),2.)*.5;
          vec2 cell = floor(courses);
          vec2 edge = .5-abs(fract(courses)-.5);
          vec2 bed = smoothstep(vec2(.015,.043)-aa*.5,vec2(.015,.043)+aa*.5,edge);
          float sharp = 1.-smoothstep(.19,.83,max(aa.x,aa.y));
          float variation = fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
          diffuseColor.rgb *= 1.+(variation-.5)*.38*sharp;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.215,.177,.134)*(.55+stain),
                                 (1.-min(bed.x,bed.y))*sharp*.77);`
            : ''
        }
        `,
        )
    }
    return m
  }
  return {
    sandstoneRender: coat(0xfac598, 1.15),
    limestone: coat(0xffefdc, 1.63),
    firedBrick: coat(0xb9845e, 1.05, true),
    basalt: coat(0x807971, 1.08),
  }
}
