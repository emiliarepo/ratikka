import type {MeshLambertMaterial,MeshPhongMaterial} from 'three'

/**
 * Light rooms below `top` evenly. Without this an underground hall takes the
 * sun and the shadows of the trees above it. Pass a uniform to move `top` later.
 * `shape` is how much more light comes from above than from below.
 */
export function roomLight<M extends MeshLambertMaterial|MeshPhongMaterial>(material:M,top:number|{value:number},level=.52,fade=3,shape=.2){
  const prepare=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'|room'+level+'/'+fade+'/'+shape
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    shader.uniforms.roomTop=typeof top==='number'?{value:top}:top
    shader.vertexShader='varying float roomHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nroomHeight=(modelMatrix*vec4(position,1.)).y;')
    shader.fragmentShader='varying float roomHeight;\nuniform float roomTop;\n'+shader.fragmentShader.replace(
      '#include <lights_fragment_end>',`#include <lights_fragment_end>
      float room=1.-smoothstep(roomTop-${fade.toFixed(1)},roomTop,roomHeight);
      float facing=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz);
      reflectedLight.directDiffuse*=1.-room;
      reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*(${level.toFixed(2)}+${shape.toFixed(2)}*facing),room);`)
  }
  return material
}

/** Surfaces that lamps inside a glass hall keep bright after dark. */
export function eveningLight<M extends MeshLambertMaterial>(material:M,night:{value:number},level=.42){
  const prepare=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'|evening'+level
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    shader.uniforms.eveningNight=night
    shader.fragmentShader='uniform float eveningNight;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.93,.8)*(eveningNight*${level.toFixed(2)});`)
  }
  return material
}
