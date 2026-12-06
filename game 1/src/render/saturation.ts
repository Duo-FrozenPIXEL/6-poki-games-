import * as THREE from 'three';

/** Farbsättigung aller Objekte (1 = unverändert, 1.4 = +40 %). Gras ist ausgenommen (define NO_SATURATE). */
export const SCENE_SATURATION = 1.4;

THREE.ShaderChunk.tonemapping_fragment =
  THREE.ShaderChunk.tonemapping_fragment +
  /* glsl */ `
#ifndef NO_SATURATE
{
  float gSatL = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.rgb = max(vec3(0.0), mix(vec3(gSatL), gl_FragColor.rgb, ${SCENE_SATURATION.toFixed(2)}));
}
#endif
`;
