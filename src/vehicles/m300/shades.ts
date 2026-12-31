import {PANE,mirror,place,seatInk,sight,wall} from '../saloon/glass.js'
import {lampCover} from '../saloon/beams.js'
import {cabGlass,glazed} from '../saloon/cab-glass.js'
import {evenRows,windowFrom} from '../saloon/window.js'
import {sunBeam} from '../saloon/sunlight.js'
import {initialLevel} from '../../render/levels.js'
import {ceiling as panels,heater,moulding,brushing,scratched,scuffs,tread,paneLight} from '../saloon/wear.js'
import type {Material} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,diffuseColor,dot,float,materialColor,materialOpacity,max,mix,modelWorldMatrixInverse,normalView,normalWorld,positionGeometry,
  positionViewDirection,reflect,select,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import {grain} from '../../render/gpu/grain.js'
import {ownNumber,pair} from '../../render/gpu/nodes.js'
import {seen,tunnelled} from '../../render/gpu/lit.js'
import {ink,painted} from '../../render/dress.js'

type Paint=Node<'vec3'>
const at=positionGeometry,facing=attribute<'vec3'>('normal','vec3')
const localEye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz

/** Metres along the line of the car with the eye in its saloon, and how dark it is around that car. */
export const tunnel=pair()

// From a pane on the outside of the car to an eye out there, else nothing.
const outside=at.x.abs().greaterThan(1.49).and(localEye.x.mul(at.x.sign()).greaterThan(1.6))
  .or(at.z.abs().greaterThan(10.25).and(localEye.z.mul(at.z.sign()).greaterThan(10.78)))
const paneView=varying(select(outside,localEye.sub(at),vec3(0)))
const fromOutside=dot(paneView,paneView).greaterThan(.001)
const grazing=dot(normalView,positionViewDirection).abs().oneMinus()

const stationLamps=ownNumber<Material>(m=>(m.userData.stationLamps as {value:number}|undefined)?.value??0)
const stationRoof=ownNumber<Material>(m=>(m.userData.stationLamps as {roof:number}|undefined)?.roof??0)
/** The least light that the lamps of a platform give the train beside it. Each train has its own share. */
export const stationLit=tunnelled(light=>{
  // The whole sky would turn the orange of a train beside a covered platform into pink.
  if(initialLevel.passes===3)light.indirectDiffuse.assign(mix(light.indirectDiffuse,light.indirectDiffuse.min(diffuseColor.rgb.mul(normalWorld.y.mul(.16).add(.44))),stationRoof))
  if(initialLevel.passes===3)light.indirectSpecular.mulAssign(stationRoof.mul(-.75).add(1))
  light.indirectDiffuse.assign(max(light.indirectDiffuse,diffuseColor.rgb.mul(stationLamps).mul(normalWorld.y.mul(.14).add(initialLevel.passes===3?.58:.45))))
})

/** Even the orange of a Metro train throws back only a part of the light. Pure orange would burn out to pink in the open air. */
export const coat=(()=>{
  const orange=smoothstep(.3,.6,ink.r.sub(ink.g))
  return ink.mul(mix(vec3(1),vec3(.74,.55,.4),orange))
})()

/** Dark from outside and clear from the saloon. */
export const paneColour=vec4(painted,select(fromOutside,grazing.mul(.28).add(.67).div(materialOpacity),float(1)))
const outer=seen(sum=>{
  const rise=paneView.div(dot(paneView,paneView).max(.001).sqrt()).y
  const skyline=vec3(.022,.032,.046).mul(smoothstep(0,.038,rise.add(.061).abs()).oneMinus())
  sum.assign(select(fromOutside,sum.mul(smoothstep(-.06,.02,rise.negate()).add(.5)).add(skyline),sum.add(paneLight)))
})

const sill=float(1.85)
const inner=seen(sum=>{
  If(fromOutside.not().and(place.x.abs().greaterThan(1.49)),()=>{
    const film=windowFrom({...mirror,place,sight,sill,lintel:float(2.8),wall,dark:tunnel.y,clear:vec4(sum.mul(diffuseColor.a),diffuseColor.a),
      seats:evenRows(vec3(1.62,.24,.16),seatInk,.95,sill)}).toVar()
    sum.assign(film.xyz)
    diffuseColor.a.assign(film.w)
  })
})

/** The lamps of a platform fall into the cab too. */
const cab=seen((sum,light)=>{
  sum.assign(cabGlass(light.indirectDiffuse.div(max(diffuseColor.rgb,vec3(.001))),vec3(.5,.48,.43).mul(tunnel.y.max(stationLamps).max(.12))))
})
export const glassShape=tunnelled(light=>{
  stationLit(light)
  glazed(()=>{
    cab(light)
    diffuseColor.a.assign(1)
  },()=>{
    outer(light)
    inner(light)
  })
})
/** The light model has its panes in the paint. */
export const farShape=tunnelled(light=>{
  stationLit(light)
  glazed(()=>cab(light),()=>{},attribute<'float'>('surfaceId','float').greaterThan(PANE-.5))
})

const saloonShade=(()=>{
  const ambient=facing.y.mul(.13).add(.81).add(facing.x.mul(.08)),pool=at.z.mul(1.8).cos().mul(.08).add(.92)
  const lamp=at.y.greaterThan(3.15).or(at.y.lessThan(1.65).and(at.z.abs().greaterThan(10.67)))
  return select(lamp,float(1),ambient.mul(pool).mul(smoothstep(1.1,2.45,at.y).mul(.24).add(.76)))
})()
const spot=varying(at)
const path=float(2.09).div(localEye.y.sub(1.1).max(.3))
const mirroredStrip=varying(at.x.add(at.x.sub(localEye.x).mul(path)))
const reflected=varying(reflect(at.sub(localEye).normalize(),facing))

/** What the lining, the seats and the poles mirror of the two ceiling strips. */
const lining=(vertex:Paint,sun?:Paint)=>Fn(()=>{
  const base=varying(vertex).mul((materialColor as unknown as Node<'vec4'>).rgb)
  const x=spot.x.abs(),y=spot.y,lamp=spot.z.mul(1.9).cos().mul(.06).add(.94)
  const open=smoothstep(.26,.8,x).oneMinus()
  const highlight=smoothstep(.01,.59,mirroredStrip.abs().sub(1.01).abs()).oneMinus()
  const floor=base.mul(tread).mul(open.mul(.51).add(.33)).add(vec3(.092,.083,.066).mul(open).mul(highlight).mul(lamp))
  const ceiling=base.mul(x.mul(.26).add(.48)).mul(panels(float(3.2),1.46))
    .add(vec3(.36,.34,.3).mul(lamp).mul(smoothstep(0,.076,x.sub(.46).abs()).oneMinus()))
  const wall=base.mul(lamp.mul(smoothstep(1.15,2.25,y).mul(.3).add(.7))).mul(scuffs(float(1.1),.6)).mul(panels(float(3.2),1.46))
  const seat=smoothstep(.34,.52,wall.r.sub(wall.g)),steel=smoothstep(.18,.36,wall.g).mul(step(wall.r,wall.b))
  const stripX=spot.x.add(reflected.x.mul(y.sub(3.19).negate()).div(reflected.y.max(.035)))
  const strip=stripX.abs().sub(1.01).abs(),light=smoothstep(.02,.23,strip).oneMinus()
  const edge=smoothstep(.015,.22,reflected.z.sub(.54).abs()).oneMinus()
  const metal=wall.mul(select(steel.greaterThan(.1),brushing,1)).add(lamp.mul(light).mul(.33).add(edge.mul(.19)).mul(steel))
    .mul(steel.mul(.37).mul(smoothstep(.25,.68,reflected.x.abs())).oneMinus())
  // Years of coats have dulled the shells. A lamp is only a haze on them, scratches show pale, and the edges have worn down.
  const haze=lamp.mul(smoothstep(0,.62,strip).oneMinus()).mul(.085)
  const cloudy=grain(vec2(spot.z.add(spot.x).mul(5.3),y.mul(7.1))),chafed=grain(vec2(spot.z.add(spot.x).mul(31),y.mul(43)))
  const edges=smoothstep(2.112,2.15,y).max(smoothstep(.535,.565,x).oneMinus().mul(facing.x.abs().oneMinus())).mul(chafed.mul(.9).add(.35)).clamp(0,1)
  const pale=scratched.mul(.2).add(cloudy.mul(.06)).add(edges.mul(.42))
  const shell=mix(wall.mul(moulding),vec3(.86,.44,.31).mul(wall.r),pale).add(haze).add(edge.mul(.03))
  const polished=mix(metal,shell,seat)
  const colour=select(y.sub(1.1).abs().lessThan(.002),floor,
    select(y.sub(3.251).abs().lessThan(.002).and(x.lessThan(.58)),ceiling,
      select(y.greaterThan(1.15).and(y.lessThan(3.175)).and(spot.z.abs().lessThan(10.67)),polished,base.mul(select(y.greaterThan(3.177).and(y.lessThan(3.212)),lampCover(vec3(1.01,.125,99)),1))))).toVar()
  If(x.sub(1.454).abs().lessThan(.002).and(y.lessThan(1.79)),()=>{
    colour.mulAssign(heater(1.105,.679,1.4))
  })
  // A white wall in the sun keeps its joints.
  if(sun){
    const lit=base.mul(sun).toVar()
    colour.addAssign(lit.div(lit.mul(.3).add(1)))
  }
  return colour
})() as Paint
export const liningColour=lining(ink.mul(saloonShade),initialLevel.compact?undefined:sunBeam)

/** The lining as the lamps of the bore go by. They alternate sides every 18 m, and fade well before the next one. */
export const litLining=(()=>{
  const s=tunnel.x.sub(at.z),bay=s.div(18).add(.5).floor(),side=bay.mod(2).mul(2).oneMinus()
  const spill=smoothstep(0,6,s.sub(bay.mul(18)).abs()).oneMinus().mul(smoothstep(-1.6,1.6,side.mul(at.x)))
  const inside=at.y.greaterThan(1.3).and(at.y.lessThan(3.15)).and(at.z.greaterThan(-8.1)).and(at.z.lessThan(10.6))
  const shaded=ink.mul(saloonShade)
  const glow=shaded.add(.13).mul(vec3(.38,.24,.12)).mul(tunnel.y.mul(spill))
  return lining(select(inside,shaded.add(glow),shaded))
})()
