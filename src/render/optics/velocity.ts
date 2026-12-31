import {Euler,Matrix3,Quaternion,Vector3,Vector4,type Object3D,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,dot,int,renderGroup,uniformArray,vec3} from 'three/tsl'
import {number} from '../gpu/nodes.js'

type List={element(i:Node<'int'>):Node<'vec4'>}
type Section={group:Object3D,length:number}
export type MovingCar={train:{sections:readonly Section[],halfWidth:number},dist:number,entry:{uid:string}}

type Kind='car'|'van'|'lorry'|'artic'|'bus'
/** Somebody on foot or on a bicycle. Riders move with their tram. */
export type Passer={id:number;x:number;y:number;z:number;pose?:string;aboard?:boolean}
export type RoadBody={id:number;type?:Kind;x:number;y:number;z:number;yaw:number;pitch?:number;d:number}
// Half length, half width and top of the moving body in metres. Stay below
// the bus destination board. A bent lorry uses the heading of the trailer.
type Size=readonly [number,number,number]
export const bounds:Record<Kind,Size>={
  car:[2.4,.96,1.65],van:[2.65,1.04,2.6],bus:[6,1.3,2.4],lorry:[4.8,1.3,3.8],artic:[8.2,1.3,3.8]
}

/** Of a person with an umbrella, and of a bicycle. */
const WALK:Size=[.45,.5,2.3],CYCLE:Size=[1,.45,2.1]

/** Metres above the ground from which a body moves with its box, so that the road under it stays. A bicycle stands on two thin tyres,
 * and what is left out of them smears over the road. */
const FLOOR=.16,TYRES=.04

// The own tram, one that passes it, the traffic around and the people close by. No extra colour attachment on
// the city render, and no velocity pass over the buildings or the street.
const LIMIT=20,ROWS=5
/** Metres within which a person has a box. Farther off, a step moves them by a point or two of the picture. */
const CLOSE=14
/** Metres above the rail that belong to a tram. The display above its side windows moves with it. */
const ROOF=3.9
export function carMotion(){
  const rows=Array.from({length:LIMIT*ROWS},()=>new Vector4())
  const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as List
  const count=number(),rotation=new Matrix3(),axis=new Vector3(),centre=new Vector3(),delta=new Vector3(),spin=new Quaternion()
  const previous=new WeakMap<Object3D,{at:Vector3,turn:Quaternion,frame:number,uid:string}>()
  const angles=new Euler(),turn=new Quaternion(),was=new Quaternion(),spot=new Vector3()
  let road=new Map<number,RoadBody>(),spare=new Map<number,RoadBody>()
  let seen=new Map<number,Vector3>()
  /** `delta` leads back to where the body was, and `before` is how it was turned there. */
  function box(camera:PerspectiveCamera,position:Vector3,quaternion:Quaternion,before:Quaternion,half:number,width:number,top:number,dt:number,floor=FLOOR){
    if(dt<=0||delta.lengthSq()<1e-7||delta.lengthSq()>(60*dt)**2||count.value>=LIMIT)return
    centre.copy(position).applyMatrix4(camera.matrixWorldInverse)
    // The eye may sit in the very nose of its own tram.
    if(centre.z>half+1)return
    const i=count.value++*ROWS
    rows[i].set(centre.x,centre.y,centre.z,half)
    axis.set(0,0,1).applyQuaternion(quaternion).applyMatrix3(rotation)
    rows[i+1].set(axis.x,axis.y,axis.z,width)
    axis.set(1,0,0).applyQuaternion(quaternion).applyMatrix3(rotation)
    rows[i+2].set(axis.x,axis.y,axis.z,top)
    delta.applyMatrix3(rotation)
    rows[i+3].set(delta.x,delta.y,delta.z,floor)
    // A bend or the top of a hill turns the far end of a long body by several centimetres a picture.
    spin.copy(quaternion).invert().premultiply(before)
    axis.set(spin.x,spin.y,spin.z).multiplyScalar(spin.w<0?-2:2).applyMatrix3(rotation)
    rows[i+4].set(axis.x,axis.y,axis.z,0)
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
    // Traffic supplies new interpolated poses each frame, nearest first.
    // The old pose is valid for one frame only.
    spare.clear()
    for(const a of users??[]){
      if(!a.type||a.d>100**2)continue
      spare.set(a.id,a)
      const last=road.get(a.id)
      if(!last||last.type!==a.type||count.value>=LIMIT)continue
      spot.set(a.x,a.y,a.z)
      delta.set(last.x,last.y,last.z).sub(spot)
      turn.setFromEuler(angles.set(a.pitch??0,a.yaw,0,'YXZ'))
      was.setFromEuler(angles.set(last.pitch??0,last.yaw,0,'YXZ'))
      box(camera,spot,turn,was,...bounds[a.type],dt)
    }
    const old=road
    road=spare
    spare=old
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
      if(a.pose==='cycle')box(camera,spot,turn,turn,...CYCLE,dt,TYRES)
      else box(camera,spot,turn,turn,...WALK,dt)
    }
  }
  // The current depth supplies the surface. Keep foreground posts and the
  // pavement out of the moving box, including when a tram climbs a hill.
  const before=Fn(([p]:[Node<'vec3'>])=>{
    const point=vec3(0).toVar()
    point.assign(p)
    Loop({start:int(0),end:int(count),type:'int'},({i}:{i:Node<'int'>})=>{
      const j=i.mul(ROWS),at=boxes.element(j),along=boxes.element(j.add(1)),side=boxes.element(j.add(2))
      const q=p.sub(at.xyz).toVar(),y=dot(q,along.xyz.cross(side.xyz))
      If(abs(dot(q,along.xyz)).lessThan(at.w).and(abs(dot(q,side.xyz)).lessThan(along.w))
        .and(y.greaterThan(boxes.element(j.add(3)).w)).and(y.lessThan(side.w)),()=>{
        point.addAssign(boxes.element(j.add(3)).xyz.add(boxes.element(j.add(4)).xyz.cross(q)))
        Break()
      })
    })
    return point
  })
  return {update,before,count,rows}
}
