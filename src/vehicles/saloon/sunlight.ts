import {DataTexture,DataUtils,HalfFloatType,RGBAFormat,Vector2,Vector3,Vector4,type Object3D} from 'three'
import {Fn,If,Loop,abs,diffuseColor,dot,exp,faceDirection,float,floor,int,ivec2,length,max,min,mix,modelWorldMatrix,normalWorldGeometry,positionGeometry,positionWorld,select,sign,smoothstep,step,texture,uniform,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {cabinSun} from '../../render/cabin-sun.js'
import {openSky} from '../../render/gpu/lit.js'
import {four,matrix} from '../../render/gpu/nodes.js'
import {initialLevel} from '../../render/levels.js'
import {sunReaches,tones,windowSun} from '../../render/rainlight/shaders.js'
import {pixel} from './wear.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** A window in the side of a car body, which is -1 or 1, in metres of that body. */
export interface Opening {side:number;left:number;right:number;base:number;top:number}

// Two lines for each body, for its left and its right side. A texel knows the window nearest to its 10 cm of the car: its ends
// from there, and its lower and upper edge. Bodies with seats have four lines more, and so has each body of the player's car for
// whoever is aboard: beside each side and beside the aisle, the nearest place, how far it is from the middle, and its floor.
const WIDE=320,CREW=156,MOST=5,LANES=4,HIGH=CREW+MOST*LANES,CELL=.1
const cells=new Uint16Array(WIDE*HIGH*4)
export const sheet=new DataTexture(cells,WIDE,HIGH,RGBAFormat,HalfFloatType)
const lines=new Map<string,number>()
let used=0
const middle=(i:number)=>(i+.5-WIDE/2)*CELL
const write=(line:number,i:number,texel:readonly number[])=>cells.set(texel.map(DataUtils.toHalfFloat),(line*WIDE+i)*4)
/** The first of `count` lines for a layout. Cars of one kind share theirs. */
function claim(layout:object,count:number,fill:(line:number)=>void){
  const key=JSON.stringify(layout)
  let line=lines.get(key)
  if(line===undefined){
    line=used
    used+=count
    if(used>CREW)throw Error('No room for the windows and seats of another car')
    lines.set(key,line)
    fill(line)
    sheet.needsUpdate=true
  }
  return line
}

/** The sun comes into this body through these windows and nowhere else. Their glass is `half` metres from the middle.
 * A cab, which begins at `cab` and lies further out, has more windows than those and keeps the shadows of the street.
 * Phones have no room for this and keep simpler light. */
export function letIn(body:Object3D,half:number,openings:readonly Opening[],cab=0){
  if(initialLevel.compact)return
  const line=claim(openings,2,line=>{
    for(const side of [0,1]){
      const own=openings.filter(o=>o.side>0===!!side)
      for(let i=0;i<WIDE;i++){
        const z=middle(i),far=(o:Opening)=>Math.max(o.left-z,z-o.right)
        const {left,right,base,top}=own.length?own.reduce((a,b)=>far(b)<far(a)?b:a):{left:z,right:z,base:0,top:0}
        write(line+side,i,[left-z,right-z,base,top])
      }
    }
  })
  body.userData.sunPlan=new Vector3(line,half,cab)
}

/** A seat in the frame of its car body. Whoever sits there looks towards negative z when `facing` is 1. */
export interface Place {x:number;localZ:number;facing:number;floor:number}
/** What shades of a seat, a little inside of its cover, in metres above its floor and behind its middle: half its width, the box
 * from `base` to `pan` that is `deep` to each side, and a back up to `top`. Some stand on a box, `foot` to each side of their middle. */
export interface Bench {half:number;base:number;pan:number;deep:number;top:number;back:readonly [front:number,rear:number];foot?:readonly [across:number,along:number]}
const SITS=1,STANDS=2
/** Whether seats and riders keep the sun out by this table. On Ultra the player's car has a map of the sun for that, see render/cabin-sun.ts. */
export const tabled=()=>initialLevel.detail===2&&initialLevel.passes!==3
/** Two on each side of the aisle. No car has seats this far from its middle. */
const between=.57
export const laneOf=(x:number)=>x<-between?0:x<0?1:x<between?2:3
function places(line:number,all:readonly (Place & {kind:number})[]){
  for(let lane=0;lane<LANES;lane++){
    const own=all.filter(({x})=>laneOf(x)===lane)
    for(let i=0;i<WIDE;i++){
      const z=middle(i)
      if(!own.length){write(line+lane,i,[0,0,0,0]);continue}
      const {x,localZ,facing,floor,kind}=own.reduce((a,b)=>Math.abs(b.localZ-z)<Math.abs(a.localZ-z)?b:a)
      write(line+lane,i,[localZ-z,x,facing*Math.max(.01,floor),kind])
    }
  }
}
/** X of `lines` is where the seats of a body are, and Y where its people are, or -1. */
interface Furniture {lines:Vector2;pan:Vector4;back:Vector4;foot:Vector2}
/** These seats keep the light of the lamps from the floor below them, and on High the sun from what is behind them. */
export function furnish(body:Object3D,seats:readonly Place[],{half,base,pan,deep,top,back:[front,rear],foot=[0,0]}:Bench){
  if(initialLevel.compact||!seats.length)return
  const line=claim(seats.map(({x,localZ,facing,floor})=>[x,localZ,facing,floor]),LANES,line=>{places(line,seats.map(seat=>({...seat,kind:SITS})))})
  body.userData.furniture={lines:new Vector2(line,-1),pan:new Vector4(half,base,pan,deep),back:new Vector4(top,front,rear,0),foot:new Vector2(...foot)} satisfies Furniture
}
const bare:Furniture={lines:new Vector2(-1,-1),pan:new Vector4(),back:new Vector4(),foot:new Vector2()}
const furnitureOf=(o:Object3D|null|undefined):Furniture=>{
  for(;o;o=o.parent)if(o.userData.furniture)return o.userData.furniture as Furniture
  return bare
}
/** Somebody aboard, in the frame of a section of the car. */
export interface Aboard {section:number;x:number;y:number;z:number;facing:number;standing:boolean}
const manned=new Set<Furniture>(),seat=new Vector3()
/** Whoever is aboard this car shades the sun too. Call it when somebody gets on, off or up. */
export function crewIn(sections:readonly {group:Object3D}[],people:readonly Aboard[]){
  if(!tabled())return
  for(const other of manned)other.lines.y=-1
  manned.clear()
  for(const [i,{group}] of sections.slice(0,MOST).entries()){
    const body=[group,...group.children].find(o=>o.userData.furniture)
    if(!body)continue
    const own=furnitureOf(body),line=CREW+i*LANES,turned=body===group?1:Math.sign(Math.cos(body.rotation.y))
    places(line,people.filter(({section})=>section===i).map(({x,y,z,facing,standing})=>{
      seat.set(x,y,z)
      if(body!==group)seat.sub(body.position).applyAxisAngle(body.up,-body.rotation.y)
      return {x:seat.x,localZ:seat.z,facing:facing*turned,floor:seat.y,kind:standing?STANDS:SITS}
    }))
    own.lines.y=line
    manned.add(own)
  }
  sheet.needsUpdate=true
}
const nowhere=new Vector3(-1,1,0)
const planOf=(o:Object3D|null|undefined):Vector3=>{
  for(;o;o=o.parent)if(o.userData.sunPlan instanceof Vector3)return o.userData.sunPlan
  return nowhere
}

/** Where a ray from a point in a car leaves it at the side `half` metres from the middle: along the car, how high, and how far away. */
export const leaving=(from:V3,way:V3,half:F)=>{
  const far=half.sub(from.x.mul(sign(way.x))).div(max(abs(way.x),.02))
  return vec3(from.z.add(way.z.mul(far)),from.y.add(way.y.mul(far)),far)
}
/** How far that is inside a window, in metres, and less than nothing where the wall is. */
export const clearance=(at:V3,{x:left,y:right,z:base,w:top}:V4)=>min(min(at.x.sub(left),right.sub(at.x)),min(at.y.sub(base),top.sub(at.y)))
/** The sun is half a degree wide, so the edge of its patch is soft and gets softer with the distance. */
export const patch=(at:V3,opening:V4,blur:F)=>{
  const soft=at.z.mul(.0055).add(.003).add(blur)
  return smoothstep(soft.negate(),soft,clearance(at,opening))
}

const place=varying(positionGeometry)
/** The way to the sun in the frame of the car. */
const toSun=varying(vec4(tones.sunDir,0).mul(modelWorldMatrix).xyz)
const cellOf=(z:F)=>floor(z.div(CELL)).add(WIDE/2).clamp(0,WIDE-1).toVar()
const middleOf=(cell:F)=>cell.add(.5-WIDE/2).mul(CELL)
const windows=(at:V3,way:V3,line:F)=>{
  const cell=cellOf(at.x),z=middleOf(cell)
  const {x,y,z:base,w:top}=texture(sheet).load(ivec2(int(cell),int(line.add(step(0,way.x)))))
  return vec4(x.add(z),y.add(z),base,top)
}
const inCab=(z:F,cab:F)=>step(.01,abs(cab)).mul(step(abs(cab),z.mul(sign(cab))))
/** Line of the windows, the way from the middle to the glass, and where a cab begins. */
const plan=uniform(nowhere,'vec3').onObjectUpdate(({object})=>planOf(object))
/** Whether these windows are all that lets the sun in here. */
export const roofed=step(0,plan.x).mul(inCab(place.z,plan.z).oneMinus())
/** How far the visible side of a face looks towards the sun. Seats are mirrored, so their normals may point either way. */
const facing=dot(normalWorldGeometry,tones.sunDir).mul(faceDirection)

const benches=uniform(new Vector2(-1,-1),'vec2').onObjectUpdate(({object})=>furnitureOf(object).lines)
const pan=uniform(new Vector4(),'vec4').onObjectUpdate(({object})=>furnitureOf(object).pan)
const back=uniform(new Vector4(),'vec4').onObjectUpdate(({object})=>furnitureOf(object).back)
const foot=uniform(new Vector2(),'vec2').onObjectUpdate(({object})=>furnitureOf(object).foot)
/** The nearest place in one of the four lanes: X is along the car, Y across, Z its floor with the sign of its facing, and W who is there. */
const placeAt=(line:F,z:F)=>{
  const cell=cellOf(z),{x,y,z:floor,w}=texture(sheet).load(ivec2(int(cell),int(line)))
  return vec4(x.add(middleOf(cell)),y,floor,w).toVar()
}
/** How much of the sun a box hides from `from`. The edge is `soft` metres wide to each side. */
export const boxed=(from:V3,way:V3,centre:V3,half:V3,soft:F)=>{
  const o=from.sub(centre).toVar(),reach=half.add(soft).mul(sign(way)).toVar()
  const near=o.add(reach).div(way).negate().toVar(),far=reach.sub(o).div(way).toVar()
  const first=max(max(near.x,near.y),max(near.z,.02)).toVar(),last=min(far.x,min(far.y,far.z)).toVar()
  // In the middle of its way through the box a ray is deepest, or passes the edge.
  const q=abs(o.add(way.mul(first.add(last).mul(.5)))).sub(half)
  return smoothstep(soft.negate(),soft,max(q.x,max(q.y,q.z))).oneMinus().mul(step(first,last))
}
/** The same for something round. */
export const rounded=(from:V3,way:V3,centre:V3,size:V3)=>{
  const o=from.sub(centre).div(size).toVar(),w=way.div(size).toVar()
  return smoothstep(.84,1.14,length(o.add(w.mul(dot(o,w).negate().div(dot(w,w)).max(0))))).oneMinus()
}
/** What seats and people leave of the sun. The way to the window crosses at most the two rows of places on each side. */
const past=(from:V3,way:V3)=>{
  const left=float(1).toVar()
  Loop(LANES,({i})=>{
    const lane=float(i).sub(1.5),x=sign(lane).mul(abs(lane).mul(.43).add(.255)),far=x.sub(from.x).div(way.x).toVar()
    If(far.greaterThan(float(-.24).div(abs(way.x))),()=>{
      const z=from.z.add(way.z.mul(far.max(0))).toVar(),at=placeAt(benches.x.add(float(i)),z),soft=far.max(0).mul(.0047).add(.006).add(pixel.mul(.5)).min(.04).toVar()
      // Seen from behind, so that the back is always on the far side.
      const own=(p:V4)=>{
        const turn=sign(p.z)
        return {o:vec3(from.x.sub(p.y),from.y.sub(abs(p.z)),from.z.sub(p.x).mul(turn)).toVar(),w:vec3(way.xy,way.z.mul(turn)).toVar()}
      }
      If(at.w.greaterThan(.5),()=>{
        const {o,w}=own(at)
        left.mulAssign(boxed(o,w,vec3(0,pan.y.add(pan.z).mul(.5),0),vec3(pan.x,pan.z.sub(pan.y).mul(.5),pan.w),soft).oneMinus())
        // Backs lean by a tenth of their height.
        o.z.subAssign(o.y.sub(pan.z).mul(.095))
        w.z.subAssign(w.y.mul(.095))
        left.mulAssign(boxed(o,w,vec3(0,back.x.add(pan.z).mul(.5),back.y.add(back.z).mul(.5)),vec3(pan.x,back.x.sub(pan.z).mul(.5),back.z.sub(back.y).mul(.5)),soft).oneMinus())
      })
      If(benches.y.greaterThan(-.5),()=>{
        const who=placeAt(benches.y.add(float(i)),z)
        If(who.w.greaterThan(.5),()=>{
          const {o,w}=own(who),stands=who.w.greaterThan(1.5)
          left.mulAssign(rounded(o,w,select(stands,vec3(0,1.18,0),vec3(0,.78,.07)),vec3(.2,.34,.15)).oneMinus())
          left.mulAssign(rounded(o,w,select(stands,vec3(0,1.6,0),vec3(0,1.2,.03)),vec3(.088,.13,.1)).oneMinus())
          left.mulAssign(rounded(o,w,select(stands,vec3(0,.45,0),vec3(0,.52,-.17)),select(stands,vec3(.16,.5,.12),vec3(.19,.1,.28))).oneMinus())
        })
      })
    })
  })
  return left
}

/** The share of the sun that falls in here through the windows of the car, past whatever stands in the street. */
const patchOf=(furnished:boolean)=>Fn(()=>{
  const share=float(0).toVar(),blur=pixel.mul(.7).toVar()
  If(windowSun.mul(openSky).mul(roofed).greaterThan(.01).and(facing.greaterThan(-.05)),()=>{
    const way=toSun.toVar(),at=leaving(place,way,plan.y).toVar()
    share.assign(patch(at,windows(at,way,plan.x),blur))
    // An exact zero has no other side to meet.
    if(furnished)If(share.greaterThan(0).and(benches.x.greaterThan(-.5)),()=>{share.mulAssign(past(place,way.add(step(vec3(0),way).mul(2).sub(1).mul(1e-4)).toVar()))})
    // Outside of the car its own roof is out of the way.
    If(share.greaterThan(0),()=>{
      const out=at.z.add(float(.3).div(max(abs(way.x),.1)))
      share.mulAssign(sunReaches(positionWorld.add(vec3(tones.sunDir).mul(out))))
      if(initialLevel.passes===3)share.mulAssign(cabinSun(positionWorld,normalWorldGeometry.mul(faceDirection)))
    })
  })
  return share
})()
/** On Ultra a seat in the sun is several times as bright as one in the shade, as it is to a camera. */
const beamOf=(share:F)=>vec3(2.9,2.38,1.64).mul(initialLevel.passes===3?2.1:1).mul(share).mul(facing.clamp(0,1)).mul(windowSun).mul(openSky)
export const sunPatch=patchOf(false)
/** What that gives a face which has the shadows of the street already and would lose the sun at every edge of its coarse map. */
export const sunBeam=beamOf(sunPatch)
/** The same in a car that knows its seats. */
export const sunPastSeats=tabled()?beamOf(patchOf(true)):sunBeam

/** Whether the seats of this car stand on boxes. */
export const footed=foot.x.greaterThan(0)
/** How much of the light of the lamps those boxes and the walls keep from the floor: most of it at their foot, and little a step away. */
export const footShade=Fn(()=>{
  const side=step(0,place.x).mul(2),dark=float(0).toVar()
  for(const lane of [0,1]){
    const at=placeAt(benches.x.add(side).add(lane),place.z)
    const away=length(max(abs(vec2(place.x.sub(at.y),place.z.sub(at.x))).sub(foot),0)).toVar()
    dark.assign(max(dark,exp(away.mul(-13)).mul(.6).add(exp(away.mul(-3.6)).mul(.34)).mul(step(.5,at.w))))
  }
  return max(dark,exp(plan.y.sub(.085).sub(abs(place.x)).max(0).mul(-11)).mul(.55))
})
/** 1 on the floor in front of a door, whose glass begins below `low`, and nothing in the middle of the car. */
export const doorway=(low:F)=>{
  const {x:left,y:right,z:base,w:top}=windows(vec3(place.z,0,0),vec3(sign(place.x),0,0),plan.x)
  return step(base,low).mul(step(.1,top)).mul(smoothstep(-.12,.2,min(place.z.sub(left),right.sub(place.z)))).mul(smoothstep(.1,.62,abs(place.x)))
}

// The patches of the sun light up the room around them. Whatever lies beside a pane sees the most of the sky, above all from below.
const upward=normalWorldGeometry.y.mul(faceDirection).clamp(0,1)
const beside=smoothstep(plan.y.sub(.5),plan.y.sub(.06),abs(place.x)).mul(smoothstep(.95,1.35,place.y)).mul(upward.mul(.85).add(.22))
const bounce=windowSun.mul(openSky).mul(initialLevel.passes===3?.1:.35).add(1).mul(beside.add(1))
/** A room sees the sky only through its windows, and past streets, walls and seats that take the blue out of it. */
export const indoors=(indirect:V3)=>{
  const ink=max(diffuseColor.rgb,vec3(.001)),reach=indirect.div(ink).toVar()
  return mix(vec3(dot(reach,vec3(.2126,.7152,.0722))),reach,.3).mul(vec3(1.03,1,.93)).mul(ink).mul(bounce)
}

/** On a sunny day an eye that sees the street sees the saloon dark, but for what the sun reaches. On Ultra this is the share that is
 * left of the light from around: most for what faces a pane or lies beside one, and least for the back of a seat. Floor and ceiling
 * get some of what the other throws back. */
export const dim=Fn(()=>{
  const n=vec4(normalWorldGeometry,0).mul(modelWorldMatrix).xyz.toVar(),aside=smoothstep(.15,1.1,abs(place.x))
  const share=abs(n.x).mul(.12).add(abs(n.y).mul(.2)).add(aside.mul(aside).mul(.3)).add(.3)
  return mix(1,share,windowSun.mul(openSky).mul(roofed))
})()

/** What the lamps along the ceiling give a surface that looks at them by `facing`, from 0 to 1, `far` metres away, squared.
 * What lies right under a lamp takes most of its light from others. */
export const underLamps=(facing:F,far:F)=>{
  const near=facing.add(.115).div(far.mul(.86).add(.74)).toVar()
  return near.div(near.mul(1.7).add(1))
}
export const LAMPS=vec3(1,.83,.57)
/** How brightly the lamps of a saloon at night light it. */
export const LIT=2.1

const bodies=Array.from({length:5},()=>({back:matrix(),room:four(-1,1,0,0)}))
/** Everybody in this car sits behind its windows too. */
export function passengersIn(sections:readonly {group:Object3D;length:number}[]){
  for(const [i,{back,room}] of bodies.entries()){
    const group=sections[i]?.group,body=group&&[group,...group.children].find(o=>o.userData.sunPlan instanceof Vector3)
    room.value.x=-1
    if(!body)continue
    const {x,y,z}=planOf(body)
    room.value.set(x,y,z,sections[i].length/2)
    back.value.copy(body.matrixWorld).invert()
  }
}
/** The share of the sun that people get, at each corner of their mesh. In other cars they have the coarse shadows of the street. */
export const sunOnPeople=varying(Fn(()=>{
  const share=float(.46).toVar()
  If(windowSun.mul(openSky).greaterThan(.01),()=>{
    for(const {back,room} of bodies)If(room.x.greaterThanEqual(0),()=>{
      const from=back.mul(vec4(positionWorld,1)).xyz.toVar()
      If(abs(from.z).lessThan(room.w).and(abs(from.x).lessThan(room.y)).and(inCab(from.z,room.z).lessThan(.5)),()=>{
        const way=back.mul(vec4(tones.sunDir,0)).xyz.toVar(),at=leaving(from,way,room.y).toVar()
        share.assign(patch(at,windows(at,way,room.x),float(.012)).mul(.85))
      })
    })
  })
  return share
})())
