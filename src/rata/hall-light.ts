import type {MeshLambertMaterial} from 'three'

/**
 * Light rooms below `top` evenly. Without this an underground hall takes the
 * sun and the shadows of the trees above it.
 */
export function roomLight(material:MeshLambertMaterial,top:number){
  const prepare=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'|room'
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    shader.uniforms.roomTop={value:top}
    shader.vertexShader='varying float roomHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nroomHeight=(modelMatrix*vec4(position,1.)).y;')
    shader.fragmentShader='varying float roomHeight;\nuniform float roomTop;\n'+shader.fragmentShader.replace(
      '#include <lights_fragment_end>',`#include <lights_fragment_end>
      float room=1.-smoothstep(roomTop-3.,roomTop,roomHeight);
      float facing=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz);
      reflectedLight.directDiffuse*=1.-room;
      reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*(.52+.2*facing),room);`)
  }
  return material
}
