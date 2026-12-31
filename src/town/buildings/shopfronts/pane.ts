import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,dot,exp,float,floor,fract,fwidth,length,materialEmissive,max,mix,mod,normalWorldGeometry,positionWorld,property,select,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import {shopGlazing,tones} from '../../../render/rainlight/shaders.js'
import {trueMirror} from '../../../render/rainlight/trace.js'
import {LONE,PLANS,isOpen,type Hours} from '../../../render/shop-hours.js'
import type {SkyUniforms} from '../../../render/weather.js'
import {grain,speck} from '../../../render/gpu/grain.js'
import {initialLevel} from '../../../render/levels.js'
import {comesBack} from '../after-dark.js'
import {SHOP,facing,grime,lampShare,lean,throughGlass,thrown,twoPanes} from '../glass.js'
import {shopRoom} from './room.js'
import {LIGHTS} from './looks.js'

type V3=Node<'vec3'>
const one=float(1)
/** Metres between the panes of a shop in the third part of `room`, beside its width. */
export const NEXT=64
/** Stands in the fourth part for a notice on the inside of the glass. */
export const TAPED=-2
// Where a pane lies in its shop: metres along it and above its floor, its width, and what it sells. Panes without a room hold -1.
const place=varying(attribute<'vec4'>('room','vec4')) as unknown as Node<'vec4'>
const day=property('vec3','shopDay'),lamps=property('vec3','shopLamps')

/** What a pane at street level mirrors along `ray`. Near the camera that is the street as it is. */
export const shopMirror=(ray:V3,n:V3,bend:ReturnType<typeof lean>)=>
  trueMirror(positionWorld.distance(cameraPosition).lessThan(90),positionWorld.add(n.mul(.2)),ray,()=>shopGlazing(ray,positionWorld,n,bend))

/** The glass of a fitted shop front. With `real` at 1 there are real panes in front, and this is only the room behind. `drawing` is the painted room that takes over far off, `hours` what burns in each shop. */
export function shopPane(drawing:V3,ink:Node<'float'>,hours:Hours,sky?:SkyUniforms,real?:Node<'float'>){
  // `plan` is that of its shop, and as many more as there are plans for each number of its light.
  const both=attribute<'float'>('plan','float'),light=floor(both.add(.01).div(PLANS)),own=both.sub(light.mul(PLANS)),plan=floor(own.add(1e-4))
  // Where one lamp is left it hangs so many metres along the panes. A notice has no place, and `width` is not known yet.
  const night=hours.at(plan),hangs=own.sub(plan).sub(.5).mul(LONE).add(mod(place.z,NEXT).mul(.5))
  const row=varying(vec4(night.xyz,select(night.w.greaterThan(1.5).and(own.sub(plan).greaterThan(1e-3)),hangs,-1))) as unknown as Node<'vec4'>
  const tint=varying(LIGHTS.slice(1).reduce<V3>((out,rgb,i)=>select(light.equal(i+1),vec3(rgb[0]/LIGHTS[0][0],rgb[1]/LIGHTS[0][1],rgb[2]/LIGHTS[0][2]),out),vec3(1)))
  const code=floor(place.w.add(.001)),width=mod(place.z,NEXT),number=floor(place.z.div(NEXT)).add(floor(fract(place.w).mul(97)).mul(13))
  const n=normalWorldGeometry,taped=place.w.lessThan(-1.5),glazed=step(.5,abs(place.w.add(1)))
  const eye=()=>cameraPosition.sub(positionWorld).normalize()
  // A shop with a real front has its glass there, and this is only the room behind.
  const glass=real?one.sub(real):one,gloss=twoPanes(facing(eye(),n)).mul(glass),clear=one.sub(gloss).mul(real?mix(.88,1,real):.88)
  const colour=Fn(()=>{
    const wide=fwidth(place.xy).toVar(),pixel=max(wide.x,wide.y).toVar(),v=eye().toVar()
    const reach=sky?mix(.13,.4,sky.film):float(.13)
    // The painted room holds a reflection of its own.
    day.assign(drawing.mul(select(taped,.7,.1)))
    lamps.assign(drawing.mul(select(taped,.3,1)))
    If(code.greaterThanEqual(0).and(pixel.lessThan(reach)),()=>{
      const slope=vec2(dot(v,vec3(n.z,0,n.x.negate())),v.y).div(max(.12,dot(v,n))).negate().toVar()
      const room=shopRoom({at:place.xy,width,height:float(2.95),slope,trade:code,seed:fract(place.w),pixel,open:isOpen(row),time:sky?.t??float(0)})
      const rim=max(abs(place.y.sub(1.52)).sub(1.04),abs(place.x.sub(width.mul(.5))).sub(width.mul(.5).sub(.21)))
      const reveal=smoothstep(0,.15,rim).mul(-.48).add(1),far=smoothstep(reach.mul(.4),reach,pixel).toVar()
      day.assign(mix(room.day.mul(reveal),day,far))
      lamps.assign(mix(room.lamps.mul(reveal),lamps,far))
    })
    const [dirt,run]=initialLevel.compact?[speck(floor(place.xy.mul(9))),speck(vec2(floor(place.x.mul(23)),number))]
      :[grain(place.xy.mul(vec2(6.1,9.7)).add(number)),grain(vec2(place.x.mul(17),place.y.mul(.8).add(number)))]
    const dust=grime(vec2(0,place.y.sub(1.52).div(1.19)),dirt,run).mul(glazed).mul(glass)
    return day.mul(clear).add(vec3(.52,.49,.43).mul(dust))
  })()
  // The cone of a single lamp is as bright in its middle as a whole window that stays lit.
  const cone=initialLevel.compact?one:select(row.w.greaterThan(-.5),exp(place.x.sub(row.w).div(.95).pow2().negate()).mul(3.4),1)
  // The lamps burn all day. Beside a sunny street they hardly count, and at night their dark corners stay dark.
  const burning=(materialEmissive as unknown as V3).mul(lamps.mul(lamps.mul(2).add(.25))).mul(tint).mul(clear).mul(row.z).mul(cone).mul(lampShare(sky??{sunDir:tones.sunDir,cloud:float(0)},SHOP)).mul(comesBack(fract(number.mul(.618)),positionWorld.xz))
  const mirror=Fn(()=>{
    const share=gloss.mul(glazed).toVar()
    const metres=vec2(dot(positionWorld.xz,vec2(n.z,n.x.negate())),positionWorld.y)
    const by=lean({at:vec2(0,place.y.sub(1.52).div(1.19)),own:vec3(speck(vec2(number,3)),speck(vec2(number,19)),speck(vec2(number,41))),old:float(.12),metres}).toVar()
    const street=()=>throughGlass(shopMirror(thrown(eye(),n,by).toVar(),n,by.mul(1.3))).mul(share)
    if(initialLevel.compact)return street()
    // Behind a real front, and on doors, nobody sees it. It is one of the dearest things on a wall.
    const image=vec3(0).toVar()
    If(share.greaterThan(0),()=>{image.assign(street())})
    return image
  })()
  return {colour,glow:burning.add(initialLevel.passes===3||initialLevel.compact?mirror:mirror.mul(one.sub(row.z.oneMinus().mul(sky?.night??float(0)).mul(.8)))),there:taped.not().or(ink.greaterThan(.5)),window:glazed.greaterThan(.5)}
}
