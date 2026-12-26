import {DepthTexture,FloatType,UnsignedIntType,Vector2} from 'three'
import {Fn,abs,clamp,dot,float,floor,max,min,mix,mod,smoothstep,sqrt,uniform,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {depthOf,look,metresOf,Pass,pictureNode,place,scenePicture} from '../../render/gpu/passes.js'
import type {Stage} from '../../scene/stage.js'
import type {Host,Part} from '../part.js'
import {createRide} from './index.js'

type Look='miniature'|'retro'
type V2=Node<'vec2'>
const grey=(c:Node<'vec3'>)=>dot(c,vec3(.21,.72,.07))
// The console study's four-by-four ordered dither, anchored to the texels.
function order(cell:V2){
  const x=mod(cell.x,4).toVar(),y=mod(cell.y,4).toVar()
  const two=(a:Node<'float'>,b:Node<'float'>)=>mod(a.mul(2).add(b.mul(3)),4)
  return two(mod(x,2),mod(y,2)).mul(4).add(two(floor(x.div(2)),floor(y.div(2)))).add(.5).div(16)
}

/** Develop the ride's own scene picture, including the underground part of a trip. */
export function createLook({display,camera}:Pick<Stage,'display'|'camera'>,style:Look){
  const scene=scenePicture(1,1,{depthTexture:new DepthTexture(1,1,display.reversedDepthBuffer?FloatType:UnsignedIntType)})
  const image=pictureNode(scene.texture),depth=depthOf(scene),size=uniform(new Vector2()),projection=uniform(new Vector2())
  const sample=(at:V2)=>look(image,at).rgb
  const metres=(at:V2)=>projection.x.div(look(depth,at).r.add(projection.y)).abs()
  const miniature=Fn(()=>{
    // Focus on the subject in the centre. The tilted focus plane leaves a narrow strip sharp.
    const z=metres(place).toVar(),focus=clamp(metres(vec2(.5,.46)),4,80).toVar()
    const away=abs(z.sub(focus)).div(z.add(focus))
    const blur=smoothstep(.08,.57,away.mul(.42).add(abs(place.y.sub(.46)))).toVar()
    const radius=blur.mul(min(size.x,size.y)).mul(.015).div(size).toVar()
    const paint=sample(place).toVar()
    for(let i=0;i<16;i++){
      const a=i*2.4,r=Math.sqrt((i+.5)/16)
      paint.addAssign(sample(place.add(radius.mul(vec2(Math.cos(a)*r,Math.sin(a)*r)))))
    }
    paint.divAssign(17)
    const lamp=place.sub(vec2(.42,.64)).toVar()
    const warm=vec3(1.25,1.08,.88).mul(float(1.1).sub(dot(lamp,lamp).mul(.65)))
    const colour=mix(vec3(grey(paint)),paint,1.25).mul(warm).add(vec3(.026,.017,.013))
    return vec4(max(colour,0),1)
  })
  const retro=Fn(()=>{
    // Keep silhouettes at screen resolution. Only the paint and clouds use square texels.
    const pixel=place.mul(size).toVar(),z=metres(place).toVar()
    const block=mix(3,8,smoothstep(500,1800,z)),cell=floor(pixel.div(block)).toVar()
    const at=cell.add(.5).mul(block).div(size).toVar()
    const same=float(1).sub(smoothstep(.015,.07,abs(metres(at).sub(z)).div(max(z,1))))
    const ink=mix(sample(place),sample(at),same.mul(.83)).toVar()
    const light=grey(ink).toVar()
    const sky=smoothstep(550,1800,z)
    const haze=mix(vec3(.17,.13,.29),vec3(.15,.55,.72),smoothstep(.05,.65,light))
    const fog=smoothstep(30,350,z).mul(float(1).sub(sky)).mul(.54)
    const colour=mix(mix(vec3(light),ink,1.35),haze,fog).toVar()
    const stepped=floor(sqrt(max(colour,0)).mul(24).add(order(cell))).div(24).toVar()
    colour.assign(stepped.mul(stepped))
    // Bright point lights throw a cross. Broad reflections on wet streets stay subdued.
    const flare=vec3(0).toVar()
    for(const n of [2,5,9])for(const [x,y] of [[n,0],[-n,0],[0,n],[0,-n]]){
      const c=sample(place.add(vec2(x,y).div(size))).toVar()
      flare.addAssign(min(c,4).mul(smoothstep(1.7,4,grey(c))).mul(.07*(1-n/12)))
    }
    return vec4(colour.add(flare.mul(float(1).sub(sky))).add(vec3(.009,.007,.021)),1)
  })
  const pass=new Pass(style,style==='miniature'?miniature():retro())
  return {
    draw(frame:()=>void){
      display.getDrawingBufferSize(size.value)
      scene.setSize(size.value.x,size.value.y)
      const before=display.getRenderTarget()
      try{
        display.setRenderTarget(scene)
        frame()
        metresOf(camera,projection.value)
        pass.draw(display,before)
      }finally{display.setRenderTarget(before)}
    },
    dispose(){pass.dispose();scene.dispose()},
  }
}

export function styledRide(host:Host,style:Look):Part{
  const look=createLook(host.stage,style)
  try{return createRide(host,look)}
  catch(error){look.dispose();throw error}
}
