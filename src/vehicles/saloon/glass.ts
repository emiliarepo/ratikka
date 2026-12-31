import {Color,Vector3} from 'three'
import {Fn,If,abs,diffuseColor,float,floor,fract,fwidth,int,ivec2,max,min,mix,mod,modelViewMatrix,normalize,positionGeometry,positionView,select,sin,smoothstep,step,texture,uniform,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {profiles,WIDTH,HEIGHT,CELL,ROW,PPM,BASE} from './portraits.js'
import {number,ownNumber,ownTriple} from '../../render/gpu/nodes.js'
import {initialLevel} from '../../render/levels.js'
import {skyIn} from '../../render/rainlight/shaders.js'
import type {Weave} from './fabric.js'
import {paneLight} from './wear.js'
import {mirrorOf,type Fittings,type Mirror,type Seats} from './window.js'

/** What shows through the windows of the light model, which has no saloon of its own, and what the windows of the full one mirror. */
export interface Behind {
  /** Colour of the headrests, and of the walls below and above the windows. */
  seat:number,wall:number
  /** Height of the headrests, of the lower and the upper edge of the windows, and how far
   * from the middle of a body its lamps reach, in metres. */
  heights:readonly [seat:number,sill:number,lintel:number,lamps:number]
  fittings:Fittings
  /** From the middle of the car to the middle of the two seats beside each other, and how they are covered. */
  row?:readonly [inner:number,outer:number,weave:Weave]
}
/** Surface codes of a window pane in the paint of a light model, of black glass, and of bare metal on the outside. */
export const PANE=6,WINDSCREEN=7,BLACK=8,METAL=9

type V3=Node<'vec3'>
type F=Node<'float'>
export interface Room {seat:Vector3;wall:Vector3;heights:Vector3;lamps:number;fleet:number;mirror:Mirror;row:Vector3}
const triple=(hex:number)=>new Vector3(...new Color(hex).toArray())
export const roomOf=({seat,wall,heights:[a,b,c,lamps],fittings,row=[0,0,0]}:Behind,fleet=0):Room=>({fleet,seat:triple(seat),wall:triple(wall),heights:new Vector3(a,b,c),lamps,mirror:mirrorOf(fittings),row:new Vector3(...row)})
/** A material with panes has the room of its vehicle. */
interface Own {room:Room}
/** The room as a shader reads it. */
export const mirror={shell:ownTriple<Own>(m=>m.room.mirror.shell),strip:ownTriple<Own>(m=>m.room.mirror.strip),
  rail:ownTriple<Own>(m=>m.room.mirror.rail),light:ownTriple<Own>(m=>m.room.mirror.light)}
export const seatInk=ownTriple<Own>(m=>m.room.seat)
export const wall=ownTriple<Own>(m=>m.room.wall)
const heights=ownTriple<Own>(m=>m.room.heights)
export const sill=heights.y,lintel=heights.z
const lamps=ownNumber<Own>(m=>m.room.lamps)
export const place=varying(positionGeometry)
// The model is only moved and turned, so the way back needs no matrix of its own.
/** The way from the eye to a point of the car body, in the frame of that body. */
export const sight=varying(vec4(positionView,0).mul(modelViewMatrix).xyz)

/** The back of a pane, as whoever is inside sees it by day. The sun does not light it like paint, so the street stays as clear as it is. */
export function fromInside(sum:{assign(light:V3):unknown}){
  sum.assign(mix(vec3(skyIn).mul(.15),vec3(.064,.103,.119),step(1,abs(place.x))).add(paneLight))
  diffuseColor.a.assign(.14)
}

const plan=uniform(0,'float').onObjectUpdate(({object})=>Number(object?.parent?.userData.seating??0))
const fleet=ownNumber<Own>(m=>m.room.fleet)
const atlas=texture(profiles)
export const saloonLoad=number(1)
/** The colour of a pane inside a vehicle, which shows no street. The shader knows it by its black. */
export const CLEAR=0x000000
/** The saloon is clearest straight on. At grazing angles the street takes over. */
export const saloonReflection=(rim:F)=>rim.mul(.54).add(.22)

const row=(d:V3,x:F,far:F,light:V3,who:'sitting'|'standing'|'empty'='sitting')=>{
  const standing=who==='standing'
  const t=x.sub(place.x).div(d.x).toVar(),q=place.add(d.mul(t)).toVar()
  // Resolve the actual seat at the ray crossing, even when the viewer is
  // looking through one window at the next bay.
  const pixel=q.z.mul(40).add(WIDTH/2).toVar()
  const data=atlas.load(ivec2(int(pixel.clamp(0,WIDTH-1)),int(plan.add(step(0,x))))).toVar()
  const dz=fract(pixel).add(128).sub(data.r.mul(255)).div(40).toVar()
  const centre=standing?floor(q.z.div(1.6)).mul(1.6).add(.8):floor(pixel).add(data.r.mul(255).round()).sub(WIDTH/2+128).div(40)
  const seed=fract(sin(centre.mul(7.31).add(x.mul(23)).add(plan).add(fleet.mul(.31))).mul(18561.3)).toVar()
  const z=standing?q.z.sub(centre):dz.mul(data.g.mul(2).sub(1))
  const floorY=standing?heights.y.sub(.81):data.b.mul(2.55)
  const u=z.mul(PPM).add(CELL/2),v=q.y.sub(floorY).sub(BASE).mul(PPM)
  // Adjacent seats get different people, independent of how full the tram is.
  const slot=data.a.mul(255).round()
  const person=standing?floor(seed.mul(87)).mod(8):mod(slot.add(fleet).add(plan).add(step(0,x).mul(4)),8)
  const profile=atlas.sample(vec2(person.mul(CELL).add(u.clamp(.5,CELL-.5)).div(WIDTH),
    v.clamp(.5,ROW-.5).add(standing?ROW:0).div(HEIGHT))).toVar()
  // The colour in the picture counts only as far as the person fills the point. Close by, the outline is drawn sharper than its points are wide.
  // A phone has no room for either in its shaders.
  const {compact}=initialLevel,skin=compact?profile.rgb:profile.rgb.div(max(profile.a,.004)),filled=compact?profile.a:profile.a.sub(.5).div(fwidth(place.z).mul(PPM).clamp(.3,1)).add(.5).clamp(0,1).toVar()
  const valid=step(0,t).mul(step(t,far)).mul(step(1,plan))
  if(standing)return vec4(skin.mul(light),filled.mul(valid).mul(step(.5,saloonLoad)).mul(step(seed,saloonLoad.mul(.36).sub(.21))))
  // A rounded seat back, behind the shoulder and lower than the face.
  const soft=fwidth(place.z).add(.008).toVar(),offset=abs(z.sub(.19)).toVar()
  const back=float(1).sub(smoothstep(float(.047).sub(soft),soft.add(.047),offset))
  const top=float(1).sub(smoothstep(float(1.15).sub(soft),soft.add(1.15),q.y.sub(floorY)))
  const ink=mix(vec3(.10,.12,.14),seatInk.mul(.65),smoothstep(.76,1.14,q.y.sub(floorY)))
  const rider=who==='empty'?float(0):filled.mul(step(seed,saloonLoad.mul(.33).add(.15))).toVar()
  if(compact)return vec4(mix(ink,skin,rider).mul(light),max(back.mul(top),rider).mul(valid).mul(step(.5,slot)))
  // The seat shows only where it is. Mixed in at the whole edge of a rider, its red ran around every head.
  const seat=back.mul(top).mul(rider.oneMinus()).toVar(),whole=seat.add(rider).toVar()
  return vec4(mix(ink,skin,rider.div(max(whole,.001))).mul(light),whole.mul(valid).mul(step(.5,slot)))
}
/** The saloon that a ray from the eye meets behind the pane, in metres of the car body.
 * `sky` is the light that falls in from outside and `lamp` the light of the saloon. */
export const saloonBehind=(sky:V3,lamp:V3)=>Fn(()=>{
  const d=normalize(sight).toVar()
  d.addAssign(step(vec3(0),d).mul(2).sub(1).mul(1e-4))
  const side=select(d.x.greaterThan(0),float(1.08),float(-1.08)).toVar(),over=select(d.y.greaterThan(0),heights.z.add(.2),float(.36))
  const across=max(0,side.sub(place.x).div(d.x)).toVar(),up=max(0,over.sub(place.y).div(d.y)).toVar(),far=min(across,up).toVar()
  const q=place.add(d.mul(far)).toVar(),lit=float(1).sub(smoothstep(lamps,lamps.add(.1),abs(q.z))).toVar()
  const light=sky.add(lamp.mul(lit)).toVar(),room=vec3(.09,.11,.14).mul(light).toVar()
  If(up.greaterThanEqual(across),()=>{
    // The windows on the other side show the street, and a little of the lamps.
    const pane=smoothstep(heights.y.sub(.03),heights.y.add(.03),q.y).mul(float(1).sub(smoothstep(heights.z.sub(.03),heights.z.add(.03),q.y)))
      .mul(smoothstep(.02,.035,abs(fract(q.z.div(1.5)).sub(.5)).mul(1.5)))
    room.assign(mix(wall.mul(light),sky.mul(.18).add(vec3(.007,.011,.013)),pane))
  }).ElseIf(d.y.greaterThan(0),()=>{
    const tube=float(1).sub(smoothstep(.05,.09,abs(abs(q.x).sub(.53))))
    room.assign(wall.mul(light).add(lamp.mul(lit).mul(tube)))
  })
  const seats=light.mul(1.16).add(lamp.add(.67).mul(.34)).toVar(),edge=select(d.x.greaterThan(0),float(.7),float(-.7)).toVar()
  const distant=row(d,edge,far,seats).toVar()
  room.assign(mix(room,distant.rgb,distant.a))
  const aisle=row(d,float(0),far,seats,'standing').toVar()
  room.assign(mix(room,aisle.rgb,aisle.a))
  const near=row(d,edge.negate(),far,seats).toVar()
  return mix(room,near.rgb,near.a)
})()
/** The seats that a window mirrors. Those by the window across the aisle are the farthest. Nobody sits there: the people
 * are drawn for a glance from the street, and an arm's length away they are blocks with their hair missing. */
export const backs:Seats=(room,_,d,light)=>{
  const out=room.toVar(),lit=light.mul(1.9),edge=select(d.x.greaterThan(0),float(.7),float(-.7)).toVar()
  for(const x of [edge,edge.negate()]){
    const met=row(d,x,float(12),lit,'empty').toVar()
    out.assign(mix(out,met.rgb,met.a))
  }
  return out
}
