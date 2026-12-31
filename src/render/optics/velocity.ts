import {Euler,Matrix3,Quaternion,Vector3,Vector4,type Object3D,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,cos,dot,int,renderGroup,float,select,sin,step,uniformArray,vec3,vec4} from 'three/tsl'
import {number} from '../gpu/nodes.js'

type List={element(i:Node<'int'>):Node<'vec4'>}
type Section={group:Object3D,length:number}
export type MovingCar={train:{sections:readonly Section[],halfWidth:number;readonly stock?:string},dist:number,entry:{uid:string}}

type Kind='car'|'van'|'lorry'|'artic'|'bus'
/** Somebody on foot or on a bicycle. Riders move with their tram. */
export type Passer={id:number;x:number;y:number;z:number;pose?:string;aboard?:boolean}
export type RoadBody={id:number;type?:Kind;x:number;y:number;z:number;yaw:number;pitch?:number;d:number
  /** How far a lorry is turned from its trailer. */
  bend?:number
  /** The slope and the lean of the body as it is drawn, on its springs. */
  tilt?:number;lean?:number;bob?:number}
// Half length, half width and top of the moving body in metres. Stay below
// the bus destination board. A bent lorry uses the heading of the trailer.
type Size=readonly [number,number,number]
export const bounds:Record<Kind,Size>={
  car:[2.4,.96,1.65],van:[2.65,1.04,2.6],bus:[6,1.3,2.4],lorry:[4.8,1.3,3.8],artic:[8.2,1.3,3.8]
}

// What moves with a body on the road: half length, half width, top, and how far its middle lies ahead of its place. The mirrors
// and the roof count, unlike above, because whatever stays outside has edges that jump.
/** Metres from the middle of a lorry with a trailer to the pin between them, as in `life/traffic/hitch.ts`. */
export const PIN=4.6
type Part=readonly [half:number,width:number,top:number,ahead:number]
export const parts:Record<Kind,readonly Part[]>={
  car:[[2.42,1.12,2.05,0]],van:[[2.8,1.24,2.2,0]],bus:[[6.1,1.6,3.25,0]],lorry:[[4.85,1.55,3.65,0]],
  // The trailer, and the tractor from its pin.
  artic:[[6.9,1.35,4.02,-1.42],[2.52,1.55,3.95,1.23]]
}

/** Of a person with an umbrella, and of a bicycle. */
const WALK:Size=[.45,.5,2.3],CYCLE:Size=[1,.45,2.1]

// The own tram, one that passes it, the traffic around and the people close by. No extra colour attachment on
// the city render, and no velocity pass over the buildings or the street.
const LIMIT=32,ROWS=5
/** Half the width of the narrowest vehicle with paint and glass, in metres. People and bicycles are narrower. */
export const WIDE=.8
/** Places in the table that traffic leaves to the people. */
const KEPT=8
/** Metres within which a person has a box. Farther off, a step moves them by a point or two of the picture. */
const CLOSE=22
/** Metres within which traffic has boxes. */
const FAR=100
/** Metres above the rail that belong to a tram. The display above its side windows moves with it. */
const ROOF=3.9
/** Metres above the ground where a body begins. A kerb or a platform reaches into the box of a tram or a person, but not of a car.
 * A bicycle stands on two thin tyres, and what is left out of them smears over the road. */
const FLOOR=.16,TYRE=.07
/** The wheels of a bicycle: metres from its middle back to the rear hub and ahead to the front one, the radius, how far the spokes reach, and half
 * of what a wheel is wide. Lower than the pedals only the wheels and the feet belong to it, and beside them the road shows. */
const HUBS=[.57,.54] as const,WHEEL=.344,RIM=.285,SPOKES=.036,PEDALS=.2,FEET=.32
export function carMotion(){
  const rows=Array.from({length:LIMIT*ROWS},()=>new Vector4())
  const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as List
  const count=number(),rotation=new Matrix3(),axis=new Vector3(),centre=new Vector3(),delta=new Vector3(),spin=new Quaternion()
  const previous=new WeakMap<Object3D,{at:Vector3,turn:Quaternion,frame:number,uid:string}>()
  const angles=new Euler(),turn=new Quaternion(),was=new Quaternion(),spot=new Vector3()
  // Traffic fills the same rows again for each picture, so their places are copied here.
  const road=new Map<number,{type:Kind;frame:number;parts:{at:Vector3;turn:Quaternion}[]}>()
  let seen=new Map<number,Vector3>()
  /** Whether a ball around `centre` lies beside the picture. */
  function outside({projectionMatrix:{elements:e}}:PerspectiveCamera,radius:number){
    const {x,y,z}=centre
    return [[e[0],x,e[8]],[e[5],y,e[9]]].some(([k,v,o])=>
      -k*v-(o+1)*z<-radius*Math.hypot(k,o+1)||k*v+(o-1)*z<-radius*Math.hypot(k,o-1))
  }
  /** `delta` leads back to where the body was, and `before` is how it was turned there. */
  function box(camera:PerspectiveCamera,position:Vector3,quaternion:Quaternion,before:Quaternion,half:number,width:number,top:number,dt:number,floor=FLOOR,limit=LIMIT,wheels=false){
    if(dt<=0||delta.lengthSq()<1e-7||delta.lengthSq()>(60*dt)**2||count.value>=limit)return
    centre.copy(position).applyMatrix4(camera.matrixWorldInverse)
    // The eye may sit in the very nose of its own tram.
    if(centre.z>half+1||outside(camera,Math.hypot(half,width,top)))return
    const i=count.value++*ROWS
    rows[i].set(centre.x,centre.y,centre.z,half)
    axis.set(0,0,1).applyQuaternion(quaternion).applyMatrix3(rotation)
    rows[i+1].set(axis.x,axis.y,axis.z,width)
    axis.set(1,0,0).applyQuaternion(quaternion).applyMatrix3(rotation)
    rows[i+2].set(axis.x,axis.y,axis.z,top)
    delta.applyMatrix3(rotation)
    rows[i+3].set(delta.x,delta.y,delta.z,wheels?Math.min(delta.length()/WHEEL,1):0)
    // A bend or the top of a hill turns the far end of a long body by several centimetres a picture.
    spin.copy(quaternion).invert().premultiply(before)
    axis.set(spin.x,spin.y,spin.z).multiplyScalar(spin.w<0?-2:2).applyMatrix3(rotation)
    rows[i+4].set(axis.x,axis.y,axis.z,floor)
  }
  let frame=0
  /** `own` is the tram that the player drives or rides. */
  function update(camera:PerspectiveCamera,cars:readonly MovingCar[]|undefined,dt:number,users?:readonly RoadBody[],own?:MovingCar['train'],people?:readonly Passer[]){
    frame++
    count.value=0
    if(!cars?.length&&!users?.length&&!own&&!people?.length){
      road.clear()
      seen.clear()
      return
    }
    rotation.setFromMatrix4(camera.matrixWorldInverse)
    const near=(cars??[]).filter(car=>car.dist<=100**2)
    for(const {train,entry} of own?[{train:own,entry:{uid:''}},...near]:near){
      for(const {group,length} of train.sections){
        const {position,quaternion}=group
        const last=previous.get(group)
        if(!last){previous.set(group,{at:position.clone(),turn:quaternion.clone(),frame,uid:entry.uid});continue}
        delta.subVectors(last.at,position)
        const valid=last.frame===frame-1&&last.uid===entry.uid
        was.copy(last.turn)
        last.at.copy(position)
        last.turn.copy(quaternion)
        last.frame=frame
        last.uid=entry.uid
        if(valid)box(camera,position,quaternion,was,length/2,train.halfWidth,ROOF,dt)
      }
    }
    // An old place is valid for one picture only. The nearest come first, since the table may be full.
    for(const a of (users??[]).filter(a=>a.type&&a.d<=FAR**2).sort((a,b)=>a.d-b.d)){
      const type=a.type!,own=parts[type]
      let last=road.get(a.id)
      const valid=last?.type===type&&last.frame===frame-1
      if(last?.type!==type)road.set(a.id,last={type,frame,parts:own.map(()=>({at:new Vector3(),turn:new Quaternion()}))})
      last.frame=frame
      spot.set(a.x,a.y+(a.bob??0),a.z)
      for(const [i,[half,width,top,ahead]] of own.entries()){
        const old=last.parts[i]
        turn.setFromEuler(angles.set(a.tilt??a.pitch??0,a.yaw+(i?a.bend??0:0),a.lean??0,'YXZ'))
        // The pin of a trailer carries the tractor.
        if(i)spot.set(a.x-Math.sin(a.yaw)*PIN,a.y+(a.bob??0)+Math.sin(a.pitch??0)*PIN,a.z-Math.cos(a.yaw)*PIN)
        spot.add(axis.set(0,0,-ahead).applyQuaternion(turn))
        delta.subVectors(old.at,spot)
        was.copy(old.turn)
        old.at.copy(spot)
        old.turn.copy(turn)
        if(valid)box(camera,spot,turn,was,half,width,top,dt,TYRE,LIMIT-KEPT)
      }
    }
    for(const [id,a] of road)if(a.frame<frame)road.delete(id)
    const {x,z}=camera.position,gap=(a:Passer)=>(a.x-x)**2+(a.z-z)**2,met=seen
    seen=new Map()
    for(const a of (people??[]).filter(a=>!a.aboard&&gap(a)<CLOSE**2).sort((a,b)=>gap(a)-gap(b))){
      const last=met.get(a.id)
      spot.set(a.x,a.y,a.z)
      seen.set(a.id,spot.clone())
      if(!last)continue
      delta.subVectors(last,spot)
      // They go where they look, and arms and legs swing too fast for any table.
      turn.setFromEuler(angles.set(0,Math.atan2(delta.x,delta.z),0,'YXZ'))
      if(a.pose==='cycle')box(camera,spot,turn,turn,...CYCLE,dt,TYRE,LIMIT,true)
      else box(camera,spot,turn,turn,...WALK,dt)
    }
  }
  // The current depth supplies the surface. Keep foreground posts and the
  // pavement out of the moving box, including when a tram climbs a hill.
  /** Where the surface at `p` was in the last picture. W is 1 on what has paint and glass, and 0 on people, bicycles and all that stands. */
  const passed=Fn(([p]:[Node<'vec3'>])=>{
    const point=vec3(0).toVar(),shiny=float(0).toVar()
    point.assign(p)
    Loop({start:int(0),end:int(count),type:'int'},({i}:{i:Node<'int'>})=>{
      const j=i.mul(ROWS),at=boxes.element(j),along=boxes.element(j.add(1)),side=boxes.element(j.add(2))
      const q=p.sub(at.xyz).toVar(),y=dot(q,along.xyz.cross(side.xyz)).toVar()
      const s=dot(q,along.xyz).toVar(),out=abs(dot(q,side.xyz)).toVar()
      If(abs(s).lessThan(at.w).and(out.lessThan(along.w)).and(y.lessThan(side.w)),()=>{
        const go=boxes.element(j.add(3)).toVar(),last=boxes.element(j.add(4)).toVar(),cycles=go.w.greaterThan(0)
        const back=s.sub(select(s.greaterThan(0),HUBS[0],-HUBS[1])).toVar(),up=y.sub(WHEEL).toVar(),far=back.mul(back).add(up.mul(up)).toVar()
        const wheel=cycles.and(out.lessThan(SPOKES)).and(far.lessThan((WHEEL+.01)**2)).toVar(),road=cycles.and(y.lessThan(PEDALS)).and(abs(s).greaterThan(FEET))
        If(wheel.or(y.greaterThan(last.w).and(road.not())),()=>{
          point.addAssign(go.xyz.add(last.xyz.cross(q)))
          shiny.assign(step(WIDE,along.w))
          // A rim looks the same however it is turned, and goes with the rider. The spokes roll: their tops run twice as fast, their feet rest.
          If(wheel.and(far.lessThan(RIM**2)),()=>{
            const c=cos(go.w).sub(1),n=sin(go.w)
            point.addAssign(along.xyz.mul(back.mul(c).add(up.mul(n))).add(along.xyz.cross(side.xyz).mul(up.mul(c).sub(back.mul(n)))))
          })
          Break()
        })
      })
    })
    return vec4(point,shiny)
  })
  const before=(p:Node<'vec3'>)=>passed(p).xyz
  return {update,before,passed,count,rows}
}
