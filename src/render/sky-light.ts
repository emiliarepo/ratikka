import {LinearMipmapLinearFilter,RepeatWrapping,type Texture} from 'three'
import type {Node,NodeBuilder} from 'three/webgpu'
import {Fn,If,dot,equirectDirection,equirectUV,exp,float,luminance,max,mix,positionWorld,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {Pass,passPicture,place} from './gpu/passes.js'
import {initialLevel} from './levels.js'
import {openSky} from './gpu/lit.js'
import {shownAt} from './overcast.js'
import {cloudsOver,createAir} from './sky.js'
import type {SkyUniforms} from './weather.js'

/** One linear, half-float panorama for every finish in the street. The sharp sun
 * is already a directional light. Only its halo belongs in the picture. */
export function skyLight(display:Display,u:SkyUniforms,grains:Texture){
  const map=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter,wrapS:RepeatWrapping})
  // Window panes show the clouds in it. The sun itself stays sharp even on the smaller compact map.
  const height=initialLevel.compact?64:256
  map.setSize(2*height,height)
  const {gradient,glow}=createAir(u,grains)
  const draw=new Pass('Sky in the street',Fn(()=>{
    const d=equirectDirection(place).toVar()
    // The filter before the lens darkens the upper sky in the picture, not the light that falls on the street.
    const held=mix(vec3(1),u.held,float(1).sub(exp(max(0,d.y).mul(-5.7))))
    const over=cloudsOver(u,d,gradient(d).div(held)),sky=over.rgb.add(glow(max(0,float(1).sub(dot(d,u.sunDir)))).mul(over.a.mul(.47).add(.53)))
    const ground=u.horizon.mul(mix(.13,.4,u.snow))
    return vec4(mix(ground,sky,smoothstep(-.05,.14,d.y)),1)
  })())
  const at=(way:Node<'vec3'>,level:Node<'float'>)=>{const uv=equirectUV(way);return texture(map.texture,vec2(uv.x,uv.y.oneMinus())).level(level).rgb}
  /** The share of a closed sky that a mirror shows. The dome shows the lid darker than the light it sends, so with all of that light in them wet roofs,
   * sills and cars were whiter than the sky they mirror. The picture keeps it all, for whoever lights the street by it. */
  const held=(way:Node<'vec3'>)=>initialLevel.compact?float(1):mix(1,shownAt(u,way),u.lid)
  /** The sky with its clouds in a pane or a puddle. Lower down the picture turns into the ground, which such a mirror knows better. */
  const mirrored=(ray:Node<'vec3'>)=>{const way=vec3(ray.x,max(ray.y,.15),ray.z);return at(way,float(0)).mul(held(way))}
  const environment=Fn((_:[],builder:NodeBuilder)=>{
    const context=builder.context as unknown as {getUV():Node<'vec3'>;getTextureLevel():Node<'float'>}
    const rough=context.getTextureLevel()
    // Three asks separately for the diffuse hemisphere. The city probes already supply it.
    if('isConstNode' in rough)return vec3(0)
    const way=context.getUV().toVar()
    // Match angular blur across map sizes. One level halves both axes.
    const level=max(0,rough.mul(7).add(Math.log2(height/128)))
    const colour=at(way,level).mul(held(way)).mul(openSky).toVar()
    const around=display.surroundings
    if(around){
      // A dull surface mirrors a wide part of what stands before it. In a street that is houses and paving, not the open sky.
      // On High only a clear sky is bright and blue enough to need it. Below a white one, wet sills and ledges shone like snow, as if they stood in a field.
      // By night no sky is, and nobody need ask the grid for each wet stone in the rain.
      const share=smoothstep(.12,.42,rough).mul(around.share).mul(initialLevel.passes===3?max(u.clearDay,u.lid.mul(u.night.oneMinus())):u.clearDay).toVar()
      If(share.greaterThan(0),()=>{
        const seen=around.at(positionWorld,way)
        colour.assign(mix(colour,colour.mul(seen.w.oneMinus()).add(seen.rgb.div(Math.PI)),share))
      })
    // Without the grid nobody knows what stands there, only that it is not as blue as the open sky.
    }else colour.assign(mix(colour,vec3(luminance(colour)),smoothstep(.12,.42,rough).mul(u.unaided).mul(.7)))
    return colour
  })()
  function update(){
    const saved=display.getRenderTarget()
    try{draw.draw(display,map)}
    finally{display.setRenderTarget(saved)}
  }
  return {environment,mirrored,update,/** The picture itself, for whoever follows the light of the whole sky. */picture:map.texture,dispose(){map.dispose();draw.dispose()}}
}
