import {Color,Vector3} from 'three'
import {Fn,If,abs,float,floor,fract,fwidth,length,max,min,mix,modelViewMatrix,normalize,positionGeometry,positionView,select,sin,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {ownNumber,ownTriple} from '../../render/gpu/nodes.js'

/** What shows through the windows of the light model, which has no saloon of its own. */
export interface Behind {
  /** Colour of the headrests, and of the walls below and above the windows. */
  seat:number,wall:number
  /** Height of the headrests, of the lower and the upper edge of the windows, and how far
   * from the middle of a body its lamps reach, in metres. */
  heights:readonly [seat:number,sill:number,lintel:number,lamps:number]
}
/** Surface code of a window pane in the paint of a light model. */
export const PANE=6,WINDSCREEN=7

type V3=Node<'vec3'>
type F=Node<'float'>
export interface Room {seat:Vector3;wall:Vector3;heights:Vector3;lamps:number}
const triple=(hex:number)=>new Vector3(...new Color(hex).toArray())
export const roomOf=({seat,wall,heights:[a,b,c,lamps]}:Behind):Room=>({seat:triple(seat),wall:triple(wall),heights:new Vector3(a,b,c),lamps})
/** A material with panes has the room of its vehicle. */
interface Own {room:Room}
const seat=ownTriple<Own>(m=>m.room.seat),wall=ownTriple<Own>(m=>m.room.wall)
const heights=ownTriple<Own>(m=>m.room.heights),lamps=ownNumber<Own>(m=>m.room.lamps)
const place=varying(positionGeometry)
// The model is only moved and turned, so the way back needs no matrix of its own.
const sight=varying(vec4(positionView,0).mul(modelViewMatrix).xyz)

const row=(d:V3,x:F,far:F,light:V3)=>{
  const t=x.sub(place.x).div(d.x).toVar(),q=place.add(d.mul(t)).toVar()
  const n=floor(q.z.div(.8)).toVar(),u=abs(q.z.sub(n.mul(.8)).sub(.4)).toVar(),soft=fwidth(place.z).add(.008).toVar()
  const back=float(1).sub(smoothstep(float(.18).sub(soft),soft.add(.18),u))
  const top=float(1).sub(smoothstep(float(-.03).sub(soft),soft.add(.03),q.y.add(u.mul(u).mul(1.4)).sub(heights.x)))
  const taken=step(.36,fract(sin(n.mul(12.99).add(x.mul(7))).mul(43758.5)))
  // The headrest catches light at the top and the aisle side rolls into shadow.
  const roll=float(1).sub(smoothstep(.08,.19,u).mul(.65))
  const welt=smoothstep(-.12,-.04,q.y.sub(heights.x)).mul(.38).add(1)
  const ink=mix(vec3(.10,.12,.14),seat.mul(roll).mul(welt),smoothstep(-.5,-.34,q.y.sub(heights.x)))
  // The simplified tram has no passenger mesh. Place a seated profile
  // on the same depth plane as each occupied seat, behind its headrest.
  const seed=fract(sin(n.mul(7.31).add(x.mul(23))).mul(18561.3)).toVar()
  const y=q.y.sub(heights.x).sub(seed.mul(.15)).toVar()
  const z=q.z.sub(n.mul(.8)).sub(.4).add(seed.sub(.5).mul(.17)).toVar()
  const head=length(vec2(z.mul(.92),y.sub(.115).mul(.75)))
  const coat=length(vec2(z,y.add(.29).mul(.58)))
  const shape=(d:F,r:number)=>float(1).sub(smoothstep(float(r).sub(soft),soft.add(r),d))
  const hair=smoothstep(.12,.17,y.add(z.mul(.46)))
  const face=mix(vec3(.44,.232,.129).mul(seed.mul(.7).add(.5)),vec3(.039,.024,.017),hair)
  const jacket=mix(vec3(.026,.05,.077),vec3(.21,.057,.032),smoothstep(.55,.65,seed))
  const rider=max(shape(head,.113),shape(coat,.224)).mul(step(.29,seed))
  const colour=mix(ink,mix(jacket,face,shape(head,.115)),rider)
  return vec4(colour.mul(light),max(back.mul(top),rider).mul(taken).mul(step(0,t)).mul(step(t,far)))
}
/** The saloon that a ray from the eye meets behind the pane, in metres of the car body.
 * `sky` is the light that falls in from outside and `lamp` the light of the saloon. */
export const saloonBehind=(sky:V3,lamp:V3,mirror=false)=>Fn(()=>{
  // The return ray from a side window crosses the real saloon in reverse.
  const d=normalize(mirror?vec3(sight.x.negate(),sight.yz):sight).toVar()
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
  const seats=light.add(lamp.add(.4).mul(.3)).toVar(),edge=select(d.x.greaterThan(0),float(.7),float(-.7)).toVar()
  const distant=row(d,edge,far,seats).toVar()
  room.assign(mix(room,distant.rgb,distant.a))
  const near=row(d,edge.negate(),far,seats).toVar()
  return mix(room,near.rgb,near.a)
})()
