import type {Node} from 'three/webgpu'
import type {MeshLambertMaterial} from 'three'
import {Fn,abs,bool,cameraPosition,cos,dot,exp,float,floor,fract,length,luminance,materialEmissive,max,min,mix,normalWorldGeometry,normalize,positionWorld,pow,reflect,select,sign,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {dress,ink} from '../../render/dress.js'
import {initialLevel} from '../../render/levels.js'
import {mainsAt} from '../../render/mains.js'
import {modelled} from '../../render/models.js'
import {houseView} from '../../render/rainlight/fronts.js'
import {skyAt,skySeen,tones} from '../../render/rainlight/shaders.js'
import {trueMirror} from '../../render/rainlight/trace.js'
import {withPane} from '../../render/gpu/marks.js'
import type {SkyUniforms} from '../../render/weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type Yes=Node<'bool'>
const one=float(1)

/** How many lux on the street drown a lamp indoors by half. A shop burns far brighter ones than a home. An office does not, or its rooms outshine
 * the wall on a grey day. */
export const HOME=300,SHOP=2200
/** On a grey day people light their rooms as if the street never had more than so many lux, as a power of ten. A home in four or five burns a lamp at noon
 * then, and every shop shines. */
const GREY=2.95
/** A camera that is set for a street of 2500 lux, as on a grey noon in January, sees little of a room with one lamp: the pane mirrors more than comes through.
 * The same power of ten for how bright such a lamp looks, and not for how many burn. */
export const DIM=3.4
/** What a lamp indoors is worth in a picture that is exposed for the street: all of it at night, almost nothing at noon.
 * The street has 80 000 lux in summer sun, 400 as the sun sets and 4 when its afterglow ends. A closed cloud takes four fifths. */
export function lampWorth({sunDir,cloud}:{readonly sunDir:V3;readonly cloud:F},lamps:number|F,grey=GREY){
  const up=max(0,sunDir.y),down=max(0,sunDir.y.negate())
  const magnitude=one.sub(exp(up.mul(-9))).mul(2.35).sub(down.mul(20)).add(2.6).sub(smoothstep(.45,1,cloud).mul(.7))
  const lux=initialLevel.sky?min(magnitude,mix(6,grey,smoothstep(.82,.93,cloud))):magnitude
  return one.div(pow(float(10),lux).div(lamps).add(1))
}
/** The same where the mains reach, so nothing of it where the current is off. */
export const lampShare=(u:{readonly sunDir:V3;readonly cloud:F},lamps:number|F,grey=GREY)=>lampWorth(u,lamps,grey).mul(mainsAt(positionWorld.xz)) as unknown as F
/** How bright the lamp of a room looks from the street, where `lampShare` says whether somebody lights it. */
export const roomLamp=(u:{readonly sunDir:V3;readonly cloud:F})=>lampShare(u,HOME,DIM)
/** Share of the street's light on something `metres` behind the glass. A room has a few hundredths of it. */
export const daylightAt=(metres:F|number)=>{
  const far=typeof metres==='number'?float(metres):metres
  return float(.42).div(far.mul(far).mul(1.9).add(1)).add(.018)
}

/** A room gets its share of what falls on the front, and `SKYLIT` of the sky besides. Of the sun `BOUNCED` times as much, as it lights the walls from
 * the floor: two square metres of sun on boards leave a room at a hundredth of the street, and the pane then shows the house opposite. Where it comes in through the window it lies on the wall itself (`homeRoom`). Far off nobody can tell the two apart, and `SUNLIT` is their
 * mean. Under a cloud a room is darker than its wall. */
export const SKYLIT=.35,BOUNCED=.4,SUNLIT=.9
/** A closed sky has no sun to send in, and most of its light falls from above and stays outside. */
export const roomShare=({lid}:{readonly lid:F})=>mix(1,.35,lid)

/** Two panes throw back light from four surfaces: a seventh of it straight on, all of it along the wall. */
export function twoPanes(facing:F){
  const edge=one.sub(facing.clamp(0,1)).toVar(),each=edge.mul(edge).toVar()
  const single=each.mul(each).mul(edge).mul(.957).add(.043)
  return single.mul(4).div(single.mul(3).add(1))
}
interface Sheet {
  /** From -1 to 1 across the pane and up it. */
  at:V2
  /** Three numbers from 0 to 1 of its own. */
  own:V3
  /** 1 for drawn glass, which has waves. */
  old:F
  /** Metres along and up the wall. */
  metres:V2
}
/** How a pane leans, in and up the wall. No pane hangs straight. The air between two sealed ones swells or
 * shrinks with the weather and bends them, and old glass was drawn by hand. A house 30 m away then bends in
 * the pane by a hand's width. Four times as much looks like a funfair. On Ultra it is about twice as much, as the picture in the pane is a true one,
 * and there no two windows of a front show the same piece of the sky. */
export function lean({at,own,old,metres}:Sheet):V2{
  const more=modelled()?2.1:1,tilt=own.xy.sub(.5).mul(vec2(.021*more,.026*more)),swell=at.mul(own.z.sub(.42)).mul(.0075*more).mul(one.sub(old.mul(.7)))
  const p=metres.add(own.yz.mul(7)).toVar()
  const waves=vec2(sin(p.x.mul(5.3).add(cos(p.y.mul(3.7)).mul(1.4))),cos(p.y.mul(7.9).add(sin(p.x.mul(4.1)).mul(1.7)))).mul(mix(.0002,.0015,old))
  return tilt.add(swell).add(waves)
}
/** Two sheets of glass take a little of the blue out of what they mirror and let through, and leave a little green. Whatever is not blue keeps its
 * colour. Windows that look up into a clear sky are blue, as in the traced picture and in the street. */
export function throughGlass(light:V3){
  if(!modelled())return light
  const blue=light.b.sub(max(light.r,light.g)).div(light.b.max(.0001))
  return mix(light,vec3(luminance(light)).mul(vec3(.93,1.03,.96)),smoothstep(0,.4,blue).mul(.25))
}
/** The ray that a pane facing `n` throws back, once it leans. */
export const thrown=(v:V3,n:V3,by:V2)=>reflect(v.negate(),normalize(n.add(vec3(n.z.mul(by.x),by.y,n.x.mul(by.x).negate())))) as unknown as V3
export const facing=(v:V3,n:V3)=>max(0,dot(v,n))

const behind=(lamps:V3)=>{
  const v=cameraPosition.sub(positionWorld).normalize(),n=normalWorldGeometry.mul(sign(dot(normalWorldGeometry,v))) as unknown as V3
  const metres=vec2(dot(positionWorld.xz,vec2(n.z,n.x.negate())),positionWorld.y),gloss=twoPanes(facing(v,n))
  const ray=thrown(v,n,lean({at:vec2(0),own:vec3(.5),old:float(.8),metres}))
  const street=Fn(()=>trueMirror(positionWorld.distance(cameraPosition).lessThan(90),positionWorld.add(n.mul(.2)),ray,()=>houseView(positionWorld,ray,skyAt(tones,ray),tones.sunDir)))()
  return {colorNode:ink.mul(.17).mul(gloss.oneMinus()),emissiveNode:lamps.add(throughGlass(street).mul(gloss)),...modelled()&&{outputNode:withPane(bool(true))}}
}
let plain:ReturnType<typeof behind>|undefined
/** Glass of a building with a model of its own: dark by day, with the street in it. Its lamps are the glow of the material, unless it says where they hang. */
export const cityGlass=<M extends MeshLambertMaterial>(material:M,lamps?:V3)=>
  // Whoever follows the light by itself leaves out the street drawn here, and has to know that a mirror belongs there.
  Object.assign(dress(material,lamps?behind(lamps):plain??=behind(materialEmissive as unknown as V3)),{glazed:float(1)})

/** Dust that rain leaves on a pane: a rim along the lower edge and the corners, and dried runs above it. */
export function grime(at:V2,dirt:F,run:F){
  const foot=exp(at.y.add(1).mul(-5.5)),side=exp(abs(abs(at.x).sub(1)).mul(-9)).mul(.35)
  return foot.mul(dirt.mul(.9).add(.35)).add(side.mul(dirt)).add(smoothstep(.56,.86,run).mul(.22).mul(at.y.mul(-.3).add(.7))).mul(.16)
}

interface Opening {
  /** Metres from the middle and above the sill. */
  at:V2
  /** Half the width, and the height. */
  half:F;high:F
  own:V3
  shop:Yes;office:Yes
  /** Metres to a pixel. */
  pixel:V2
}
/** The curtains and blinds of a street, where they have models. */
export const CLOTHS:readonly (readonly [r:number,g:number,b:number])[]=[[.72,.71,.67],[.62,.58,.5],[.27,.31,.29],[.34,.2,.14],[.17,.24,.32],[.5,.35,.13],[.29,.33,.19],[.55,.41,.36]]
export const clothOf=(glass:number)=>Math.floor(glass*13.3%1*CLOTHS.length)
/** The same for the shader of the wall. */
export const dyeOf=(glass:F)=>{
  const own=floor(fract(glass.mul(13.3)).mul(CLOTHS.length)).toVar()
  return CLOTHS.reduce<V3>((all,rgb,i)=>select(own.equal(i),vec3(...rgb),all) as unknown as V3,vec3(...CLOTHS[0]))
}
/** What hangs behind the glass and takes the daylight that never reaches the room: a net, two curtains, or a blind
 * let down some way. `through` is the share of a lamp in the room that it lets out. Shops have none. */
export function drapes({at,half,high,own,shop,office,pixel}:Opening){
  const kind=own.x,net=select(shop.or(office),0,step(kind,.14)).toVar(),cloth=select(shop.or(office),0,step(.14,kind).mul(step(kind,.46))).toVar()
  const blind=select(shop,0,step(select(office,.5,.7),kind)).toVar()
  const gathered=half.mul(own.y.mul(.42).add(.16)),aa=pixel.x.mul(.7).add(.002)
  const sides=one.sub(smoothstep(gathered.sub(aa),gathered.add(aa),half.sub(abs(at.x))))
  const hem=max(0,own.y.sub(.3)).mul(1.3).mul(high),by=pixel.y.mul(.7).add(.002)
  const down=smoothstep(hem.sub(by),hem.add(by),at.y)
  const folds=cos(at.x.mul(43).add(sin(at.y.mul(1.7).add(own.z.mul(9))).mul(.8))).mul(one.sub(smoothstep(.02,.07,pixel.x))).mul(.2).add(.8)
  const slats=cos(at.y.mul(6.2831853/.05)).mul(one.sub(smoothstep(.009,.026,pixel.y))).mul(.24).add(.74)
  const share=max(net.mul(.56),max(cloth.mul(sides).mul(.97),blind.mul(down).mul(.9)))
  const dyed=mix(vec3(.62,.58,.5),mix(vec3(.27,.31,.29),vec3(.34,.2,.14),step(.5,own.y)),step(.62,own.z))
  const paint=mix(mix(vec3(.72,.71,.67),dyed,cloth).mul(folds),mix(vec3(.7,.69,.65),vec3(.4,.41,.42),step(.8,own.z)).mul(slats),blind)
  return {share,paint,through:mix(mix(float(.8),float(.34),cloth),float(.42),blind)}
}

/** What stands across the street where nothing better is known: houses of five storeys and the sky above them.
 * `up` is how many metres above the street the pane hangs. */
export function opposite(u:SkyUniforms,ray:V3,n:V3,up:F){
  const rise=ray.y.div(max(.2,length(ray.xz))),roof=float(16).sub(up).div(18)
  const sun=max(0,dot(n,u.sunDir).negate()).mul(u.sunBright)
  const houses=tones.skyMid.mul(.34).add(u.sunlight.mul(sun).mul(.8)).mul(vec3(.5,.45,.38))
  return mix(houses,skySeen(u,ray),smoothstep(roof.sub(.09),roof.add(.17),rise))
}
