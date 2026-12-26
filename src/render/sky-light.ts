import {LinearMipmapLinearFilter,RepeatWrapping,type Texture} from 'three'
import type {Node,NodeBuilder} from 'three/webgpu'
import {Fn,dot,equirectDirection,equirectUV,float,max,mix,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {Pass,passPicture,place} from './gpu/passes.js'
import {number} from './gpu/nodes.js'
import {createAir} from './sky.js'
import type {SkyUniforms} from './weather.js'

/** One linear, half-float panorama for every finish in the street. The sharp sun
 * is already a directional light. Only its halo belongs in the picture. */
export function skyLight(display:Display,u:SkyUniforms,grains:Texture){
  const map=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter,wrapS:RepeatWrapping})
  map.setSize(256,128)
  const street=number(1)
  const {gradient,glow}=createAir(u,grains)
  const draw=new Pass('Sky in the street',Fn(()=>{
    const d=equirectDirection(place).toVar()
    const sky=gradient(d).add(glow(max(0,float(1).sub(dot(d,u.sunDir)))))
    const ground=u.horizon.mul(mix(.13,.4,u.snow))
    return vec4(mix(ground,sky,smoothstep(-.05,.14,d.y)),1)
  })())
  const environment=Fn((_:[],builder:NodeBuilder)=>{
    const context=builder.context as unknown as {getUV():Node<'vec3'>;getTextureLevel():Node<'float'>}
    const rough=context.getTextureLevel()
    // Three asks separately for the diffuse hemisphere. The city probes already supply it.
    if('isConstNode' in rough)return vec3(0)
    const uv=equirectUV(context.getUV())
    // At level seven each hemisphere has one texel. Keep a little reflected light under a canopy.
    const colour=texture(map.texture,vec2(uv.x,uv.y.oneMinus())).level(rough.mul(7)).rgb
    return colour.mul(street).mul(u.cover.mul(-.8).add(1))
  })()
  function update(below:number){
    street.value=1-below
    const saved=display.getRenderTarget()
    try{draw.draw(display,map)}
    finally{display.setRenderTarget(saved)}
  }
  return {environment,update,dispose(){map.dispose();draw.dispose()}}
}
