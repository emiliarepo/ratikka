import {LinearMipmapLinearFilter,RepeatWrapping,type Texture} from 'three'
import type {Node,NodeBuilder} from 'three/webgpu'
import {Fn,If,dot,equirectDirection,equirectUV,float,max,mix,positionWorld,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {Pass,passPicture,place} from './gpu/passes.js'
import {initialLevel} from './levels.js'
import {openSky} from './gpu/lit.js'
import {cloudsOver,createAir} from './sky.js'
import type {SkyUniforms} from './weather.js'

/** One linear, half-float panorama for every finish in the street. The sharp sun
 * is already a directional light. Only its halo belongs in the picture. */
export function skyLight(display:Display,u:SkyUniforms,grains:Texture){
  const map=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter,wrapS:RepeatWrapping})
  // Only a broad gradient and halo go into the panorama. The sun
  // itself stays sharp even on the smaller compact map.
  const height=initialLevel.compact?64:128
  map.setSize(2*height,height)
  const {gradient,glow}=createAir(u,grains)
  const draw=new Pass('Sky in the street',Fn(()=>{
    const d=equirectDirection(place).toVar()
    const over=cloudsOver(u,d,gradient(d)),sky=over.rgb.add(glow(max(0,float(1).sub(dot(d,u.sunDir)))).mul(over.a.mul(.47).add(.53)))
    const ground=u.horizon.mul(mix(.13,.4,u.snow))
    return vec4(mix(ground,sky,smoothstep(-.05,.14,d.y)),1)
  })())
  const environment=Fn((_:[],builder:NodeBuilder)=>{
    const context=builder.context as unknown as {getUV():Node<'vec3'>;getTextureLevel():Node<'float'>}
    const rough=context.getTextureLevel()
    // Three asks separately for the diffuse hemisphere. The city probes already supply it.
    if('isConstNode' in rough)return vec3(0)
    const way=context.getUV().toVar(),uv=equirectUV(way)
    // Match angular blur across map sizes. One level halves both axes.
    const level=height===64?max(0,rough.mul(7).sub(1)):rough.mul(7)
    const colour=texture(map.texture,vec2(uv.x,uv.y.oneMinus())).level(level).rgb.mul(openSky).toVar()
    const around=display.surroundings
    if(around){
      // A dull surface mirrors a wide part of what stands before it. In a street that is houses and paving, not the open sky.
      const share=smoothstep(.12,.42,rough).mul(around.share).toVar()
      If(share.greaterThan(0),()=>{
        const seen=around.at(positionWorld,way)
        colour.assign(mix(colour,colour.mul(seen.w.oneMinus()).add(seen.rgb.div(Math.PI)),share))
      })
    }
    return colour
  })()
  function update(){
    const saved=display.getRenderTarget()
    try{draw.draw(display,map)}
    finally{display.setRenderTarget(saved)}
  }
  return {environment,update,dispose(){map.dispose();draw.dispose()}}
}
