import {Vector3,Vector4,type Object3D} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,clamp,dot,exp,int,max,renderGroup,sin,smoothstep,sqrt,uniformArray,vec3} from 'three/tsl'
import {clamp as held,smooth} from '../../../core/route.js'
import {pair} from '../../../render/gpu/nodes.js'
import {shoeOf} from '../../../vehicles/shoe.js'

/* What a tram does to the wires above it. The pantograph lifts the contact wire, waves run ahead of it, and what it has let go of trembles for
 * some seconds. It is one field over the whole street: `lift` tells a shader how far a point of any wire has moved, and `liftAt` tells the
 * same in plain numbers.
 *
 * The capital region's guide for tramways asks for a wire of 120 mm², which weighs 1.07 kg a metre, under 6 to 10 kN. Waves run along it at
 * √(8000 N / 1.07 kg/m) = 86 m/s, and a span of 25 m swings 1.7 times a second. A shoe that presses with 100 N lifts the middle of such a span, whose
 * messenger carries half of it, by 100 × 25 / (4 × 16 000) = 4 cm. */
type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Metres that a pantograph lifts the wire, and along the wire to where a third of that is left. */
const UP=.042,ALONG=5
const SPEED=86,BEATS=1.7,WAVE=Math.PI*2*BEATS/SPEED
/** Metres that the waves ahead and the trembling behind move the wire up or down, and how far ahead a third of a wave is left. */
const AHEAD=.013,BEHIND=.022,REACH=34
/** Seconds after which a third of the trembling is left. */
const CALMS=3.2
/** Metres above the shoe where nothing moves any more: the hangers give way, the poles do not. */
const STILL=2.2
/** Trams whose wires move at the same time, and metres from the eye at which that begins to end and has ended. */
const TRAMS=6,FAR=[105,145] as const
const EDGE=.447

const places=Array.from({length:TRAMS},()=>new Vector4()),ways=Array.from({length:TRAMS},()=>new Vector4(1,0,8,0))
const list=(values:Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
/** Where each shoe is, with how hard it presses, and where it goes, with the metres that its wake is long and how much the wire moves. */
const at=list(places),way=list(ways)
/** How far the two notes of a wire have gone, in radians. */
const beat=pair()

/** How far a pantograph lifts a wire that hangs so many metres above the rail. Under a low roof it is held every few metres. */
export const pressed=(height:number)=>UP*(.25+.75*smooth((height-4.7)/.6))

/** How far a point of a wire has moved. */
export const lift=Fn(([p]:[V3])=>{
  const out=vec3(0).toVar()
  Loop(TRAMS,({i}:{i:Node<'int'>})=>{
    const one=at.element(int(i)).toVar(),go=way.element(int(i)).toVar(),from=p.sub(one.xyz).toVar()
    const along=dot(from.xz,go.xy).toVar(),side=abs(from.x.mul(go.y).sub(from.z.mul(go.x)))
    // A curve leads the wire away from the line of the tram, and the wire of the other track stays outside.
    const near=smoothstep(.8,1.6,side.div(along.mul(along).mul(.012).add(1.1))).oneMinus()
      .mul(clamp(from.y.div(STILL).oneMinus(),0,1)).mul(smoothstep(-1.2,-.4,from.y)).mul(one.w).toVar()
    If(near.greaterThan(.001),()=>{
      const press=exp(sqrt(along.mul(along).add(EDGE*EDGE)).sub(EDGE).div(-ALONG)).mul(UP),ahead=max(along,0),behind=max(along.negate(),0)
      const run=sin(beat.x.sub(ahead.mul(WAVE))).mul(exp(ahead.div(-REACH))).mul(smoothstep(0,4,ahead)).mul(AHEAD)
      const tail=sin(beat.x.add(behind.mul(WAVE))).mul(.7).add(sin(beat.y.add(behind.mul(.8))).mul(.3)).mul(exp(behind.div(go.z).negate())).mul(smoothstep(0,4,behind)).mul(BEHIND)
      const shakes=tail.mul(go.w).mul(near).mul(.6).toVar()
      out.addAssign(vec3(go.y.negate().mul(shakes),press.add(run.add(tail).mul(go.w)).mul(near),go.x.mul(shakes)))
    })
  })
  return out
}) as unknown as (p:V3)=>V3

/** The same upwards only, in metres. Without a height it is that of the contact wire there. */
export function liftAt(x:number,y:number|undefined,z:number){
  let sum=0
  for(let i=0;i<TRAMS;i++){
    const {x:sx,y:sy,z:sz,w:hard}=places[i],{x:ex,y:ez,z:trail,w:moves}=ways[i]
    if(!hard)continue
    const a=(x-sx)*ex+(z-sz)*ez,side=Math.abs((x-sx)*ez-(z-sz)*ex),high=y===undefined?0:y-sy
    const near=(1-smooth((side/(a*a*.012+1.1)-.8)/.8))*held(1-high/STILL,0,1)*smooth((high+1.2)/.8)*hard
    if(near<=.001)continue
    const ahead=Math.max(a,0),behind=Math.max(-a,0)
    const run=Math.sin(beat.value.x-ahead*WAVE)*Math.exp(-ahead/REACH)*smooth(ahead/4)*AHEAD
    const tail=(Math.sin(beat.value.x+behind*WAVE)*.7+Math.sin(beat.value.y+behind*.8)*.3)*Math.exp(-behind/trail)*smooth(behind/4)*BEHIND
    sum+=near*(UP*Math.exp((EDGE-Math.sqrt(a*a+EDGE*EDGE))/ALONG)+(run+tail)*moves)
  }
  return sum
}

export interface Presses {uid:string|number;train:{group:Object3D};speed:number}
interface Shoe {x:number;y:number;z:number;east:number;south:number;moves:number;trail:number;far:number}
const spot=new Vector3(),ahead=new Vector3()
let known=new Map<Presses['uid'],Shoe>()

/** Once a picture, after the trams have moved. `step` is the time since the last one, in seconds. */
export function pressWires(step:number,eye:{x:number;z:number},trams:Iterable<Presses>){
  const here=new Map<Presses['uid'],Shoe>(),dt=held(step,0,.1)
  beat.value.set((beat.value.x+Math.PI*2*BEATS*dt)%(Math.PI*2),(beat.value.y+Math.PI*2*BEATS*1.86*dt)%(Math.PI*2))
  for(const {uid,train,speed} of trams){
    const {x,y,z}=shoeOf(train,spot),far=Math.hypot(x-eye.x,z-eye.z)
    if(far>FAR[1])continue
    const was=known.get(uid),east=was?x-was.x:0,south=was?z-was.z:0,gone=Math.hypot(east,south)
    let one=was
    if(!one||gone>12){
      const {x:ex,z:ez}=ahead.set(0,0,-1).transformDirection(train.group.matrixWorld),long=Math.hypot(ex,ez)||1
      one={x,y,z,east:ex/long,south:ez/long,moves:0,trail:8,far}
    }else if(gone>.01)Object.assign(one,{east:east/gone,south:south/gone})
    // It takes a moment until the wire swings, and some more until it rests after a stop.
    const fast=Math.abs(speed),wish=smooth(fast/7),ease=1-Math.exp(-dt/(wish>one.moves?.7:CALMS))
    one.moves+=(wish-one.moves)*ease
    one.trail+=(Math.max(8,fast*CALMS)-one.trail)*ease
    Object.assign(one,{x,y,z,far})
    here.set(uid,one)
  }
  known=here
  const near=[...here.values()].sort((a,b)=>a.far-b.far)
  for(let i=0;i<TRAMS;i++){
    const one=near[i]
    if(!one){places[i].w=0;continue}
    places[i].set(one.x,one.y,one.z,1-smooth((one.far-FAR[0])/(FAR[1]-FAR[0])))
    ways[i].set(one.east,one.south,one.trail,one.moves)
  }
}
/** The shoes near the eye: where they are, which way they go and how much their wire moves. */
export const shoes=():Iterable<Readonly<Shoe>>=>known.values()
export function restWires(){
  known.clear()
  for(const place of places)place.w=0
}
