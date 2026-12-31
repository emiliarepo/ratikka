import {DataTexture,DataUtils,HalfFloatType,RGBAFormat,Vector3,type Object3D} from 'three'
import {BATTERY,mains,wired} from '../../render/mains.js'
import {Fn,If,abs,diffuseColor,dot,exp,faceDirection,float,floor,fract,int,ivec2,max,min,mix,mod,modelWorldMatrix,normalWorldGeometry,positionGeometry,positionWorld,sign,smoothstep,step,texture,uniform,varying,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {cabinSun} from '../../render/cabin-sun.js'
import {openSky} from '../../render/gpu/lit.js'
import {four,matrix} from '../../render/gpu/nodes.js'
import {initialLevel} from '../../render/levels.js'
import {sunReaches,tones,windowSun} from '../../render/rainlight/shaders.js'
import {inCar,pixel} from './wear.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** A window in the side of a car body, which is -1 or 1, in metres of that body. */
export interface Opening {side:number;left:number;right:number;base:number;top:number}

// Two lines for each body, for its left and its right side. A texel knows the window nearest to its 10 cm of the car: its ends
// from there, and its lower and upper edge.
const WIDE=320,HIGH=96,CELL=.1
const cells=new Uint16Array(WIDE*HIGH*4)
export const sheet=new DataTexture(cells,WIDE,HIGH,RGBAFormat,HalfFloatType)
const lines=new Map<string,number>()
const middle=(i:number)=>(i+.5-WIDE/2)*CELL

/** The sun comes into this body through these windows and nowhere else. Their glass is `half` metres from the middle.
 * A cab, which begins at `cab` and lies further out, has more windows than those and keeps the shadows of the street.
 * Phones have no room for this and keep simpler light. */
export function letIn(body:Object3D,half:number,openings:readonly Opening[],cab=0){
  if(initialLevel.compact)return
  const key=JSON.stringify(openings)
  let line=lines.get(key)
  if(line===undefined){
    line=lines.size*2
    if(line+1>=HIGH)throw Error('No room for the windows of another car')
    lines.set(key,line)
    for(const side of [0,1]){
      const own=openings.filter(o=>o.side>0===!!side)
      for(let i=0;i<WIDE;i++){
        const z=middle(i),far=(o:Opening)=>Math.max(o.left-z,z-o.right)
        const {left,right,base,top}=own.length?own.reduce((a,b)=>far(b)<far(a)?b:a):{left:z,right:z,base:0,top:0}
        cells.set([left-z,right-z,base,top].map(DataUtils.toHalfFloat),((line+side)*WIDE+i)*4)
      }
    }
    sheet.needsUpdate=true
  }
  body.userData.sunPlan=new Vector3(line,half,cab)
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

/** Line of the windows, the way from the middle to the glass, and where a cab begins. */
const plan=uniform(nowhere,'vec3').onObjectUpdate(({object})=>planOf(object))

const place=inCar
/** The way to the sun in the frame of the car. */
export const toSun=varying(vec4(tones.sunDir,0).mul(modelWorldMatrix).xyz)
const windows=(at:V3,way:V3,line:F)=>{
  const cell=floor(at.x.div(CELL)).add(WIDE/2).clamp(0,WIDE-1).toVar(),z=cell.add(.5-WIDE/2).mul(CELL)
  const {x,y,z:base,w:top}=texture(sheet).load(ivec2(int(cell),int(line.add(step(0,way.x)))))
  return vec4(x.add(z),y.add(z),base,top)
}
/** The window nearest to where a ray leaves the car on its way along `way`. */
export const paneAt=(at:V3,way:V3)=>windows(at,way,plan.x)
const inCab=(z:F,cab:F)=>step(.01,abs(cab)).mul(step(abs(cab),z.mul(sign(cab))))
/** Whether these windows are all that lets the sun in here. */
export const roofed=step(0,plan.x).mul(inCab(place.z,plan.z).oneMinus())
/** How far the visible side of a face looks towards the sun. Seats are mirrored, so their normals may point either way. */
const facing=dot(normalWorldGeometry,tones.sunDir).mul(faceDirection)
/** The share of the sun that falls in here through the windows of the car, past whatever stands in the street. */
export const sunPatch=Fn(()=>{
  const share=float(0).toVar(),blur=pixel.mul(.7).toVar()
  If(windowSun.mul(openSky).mul(roofed).greaterThan(.01).and(facing.greaterThan(-.05)),()=>{
    const way=toSun.toVar(),at=leaving(place,way,plan.y).toVar()
    share.assign(patch(at,windows(at,way,plan.x),blur))
    // Outside of the car its own roof is out of the way.
    If(share.greaterThan(0),()=>{
      const out=at.z.add(float(.3).div(max(abs(way.x),.1)))
      share.mulAssign(sunReaches(positionWorld.add(vec3(tones.sunDir).mul(out))))
      if(initialLevel.passes===3)share.mulAssign(cabinSun(positionWorld,normalWorldGeometry.mul(faceDirection)))
    })
  })
  return share
})()
/** What that gives a face which has the shadows of the street already and would lose the sun at every edge of its coarse map. On
 * Ultra a seat in the sun is several times as bright as one in the shade, as it is to a camera. */
export const sunBeam=vec3(2.9,2.38,1.64).mul(initialLevel.passes===3?2.1:1).mul(sunPatch).mul(facing.clamp(0,1)).mul(windowSun).mul(openSky)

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
/** The colour of the lamps along the ceiling. */
export const WARM=vec3(1,.83,.57)
export const LAMPS=wired(WARM)
/** One cover of so many keeps its light on the battery. */
const FEW=4
const live=mains.wire.sub(BATTERY).div(1-BATTERY).clamp(0,1)
/** What is left of the light of a cover `z` metres along the car, where covers are `long` metres. The shaders of phones say nothing of it. */
export const coverAt=<T extends 'float'|'vec3'>(light:Node<T>,z:F,long:F|number):Node<T>=>initialLevel.detail<2?light:(light as unknown as Node<'vec3'>).mul(mix(mod(floor(z.div(long)),FEW).lessThan(.5).select(.5,0),1,live) as unknown as F) as unknown as Node<T>
/** What is left of the light of all of them in the room `z` metres along the car. */
export const lampsAlong=(light:Node<'vec3'>,z:F,long:F|number):Node<'vec3'>=>{
  if(initialLevel.detail<2)return light
  const every=(typeof long==='number'?float(long):long).mul(FEW),far=abs(fract(z.div(every).add(.5-.5/FEW)).sub(.5)).mul(every)
  return light.mul(mix(exp(far.div(1.25).pow2().negate()).mul(.3).add(.02),1,live) as unknown as F)
}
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
