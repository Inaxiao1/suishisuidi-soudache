import { studioGrain } from '../studioGrain.js'

// Keep this layer in the part's UV space so fine wear doesn't slide when
// the user orbits the camera. Use the weapon's existing grain field.
export function coatPart(shader) {
  shader.uniforms.partGrain = { value: studioGrain() }
  shader.fragmentShader =
    'uniform sampler2D partGrain;\n' +
    shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `
      #ifdef USE_MAP
        vec4 pCoat = texture2D(partGrain, vMapUv);
        float pLip = smoothstep(.08,.52,length(fwidth(normal)));
        float pRubber = 1. - smoothstep(.18,.42,metalnessFactor);
        // A brushed finish has a directional grain. Moulded parts pick
        // up the pebbled channel instead and wear to a softer satin.
        float grain = mix(pCoat.b, pCoat.g, pRubber) - .5;
        float pWear = (.38*pCoat.a + .19*pLip*smoothstep(.42,.79,pCoat.r)) * (1.-.84*pRubber);
        diffuseColor.rgb *= 1. + .38*(pCoat.r-.5) + (.26+.36*pRubber)*grain;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.18,.172,.164), pWear);
        roughnessFactor = clamp(roughnessFactor + .21*(pCoat.r-.5) + .22*grain - .27*pWear,.32,.94);
        normal = normalize(normal - vec3(dFdx(grain),dFdy(grain),0.)*(.052+.13*pRubber));
      #endif
      #include <lights_physical_fragment>
    `,
    )
  // Attenuate the blue studio fill on neutral finishes only.
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    float coolFill = max(0., outgoingLight.b - outgoingLight.r);
    outgoingLight += coolFill * vec3(.13, -.08, -.34);
    #ifdef USE_COLOR
      outgoingLight *= .52 + .48*vColor.r;
    #endif
    #include <opaque_fragment>`,
  )
}

// Studio lights reflected in coated glass. View-space incidence moves the
// reflection as the camera turns. The player's clear pane is left untouched.
export function coatLens(shader) {
  shader.vertexShader =
    'varying vec2 pane;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npane=uv*2.-1.;')
  shader.fragmentShader =
    'varying vec2 pane;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    float incidence=abs(dot(normalize(vViewPosition),normal));
    vec2 uvGlass=pane+.42*normal.xy;
    float rimGlass=smoothstep(.53,1.05,dot(pane,pane));
    float tiltGlass=uvGlass.y+.21*uvGlass.x;
    float boxGlass=1.-smoothstep(.022,.14,abs(tiltGlass-.40));
    vec2 falloff=uvGlass-vec2(-.38,.38);
    float bloomGlass=exp(-4.7*dot(falloff,falloff));
    vec3 sheen=mix(vec3(.054,.027,.046),vec3(.033,.047,.058),incidence);
    outgoingLight*=.50+.26*uvGlass.y;
    outgoingLight+=sheen*(.08+.91*bloomGlass+1.34*boxGlass*bloomGlass);
    outgoingLight*=1.-.73*rimGlass;
    #include <opaque_fragment>`,
    )
}
