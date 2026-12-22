import {ShaderChunk} from 'three'

// Neutral subtracts the smallest channel near black. That deepens blue shade
// into navy and drops night streets to black. Roll each channel through a
// gentle toe and a long shoulder instead, so bright light bleeds to white.
export const filmCurve=`
vec3 filmCurve(vec3 c){
  vec3 toe = c*pow(clamp(c*3.2,0.,1.),vec3(.27));
  vec3 over = max(vec3(0.),c-.46);
  // Half exponential, half hyperbolic: whites arrive early but the sun's
  // disc still reads against its own glow.
  vec3 shoulder = .46+.27*(1.-exp(-over/.54))+.29*over/(over+.54);
  return mix(toe,shoulder,step(.46,c));
}
`

/** A phone has no room for the light pass and its buffers. Give the shaders
 * that draw straight to the screen the same curve. */
export function installFilm(){
  const plain='vec3 CustomToneMapping( vec3 color ) { return color; }'
  ShaderChunk.tonemapping_pars_fragment=ShaderChunk.tonemapping_pars_fragment.replace(plain,`${filmCurve}
vec3 CustomToneMapping(vec3 color){
  color*=toneMappingExposure;
  return filmCurve(mix(color,vec3(dot(color,vec3(.2126,.7152,.0722))),.07));
}`)
}
