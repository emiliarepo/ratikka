import {Matrix4,Vector3,Vector4,type Object3D,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,acos,clamp,cross,dot,float,int,max,mix,normalize,renderGroup,sign,smoothstep,uniformArray,vec3} from 'three/tsl'
import {number} from '../gpu/nodes.js'
import {bounds,type MovingCar,type RoadBody} from './velocity.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** A parked car: where it stands, and half its width and length in metres. */
export interface Parked {at:Matrix4;half:readonly [number,number]}
export interface Street {active:ReadonlyMap<string,{props?:Object3D|null}>;changed?:number}

/** Boxes at a time, nearest first, and how many metres away the last may be. */
const LIMIT=24,REACH=80
/** Metres between the ground and the underside, and the share of the height that a car fills with its cabin. */
const GAP=.24,CABIN=.8
/** A box is this much smaller than its body, so that no paint lies in its own shade. */
const SKIN=.05

/** The trams, cars and buses around the eye as boxes, moving or not. They hide the sky from the ground beside and below them,
 * also where the picture does not show them. The points of bounced light stand too far apart to know any of them. */
export function createBodies(city?:Street){
  const rows=Array.from({length:LIMIT*3},()=>new Vector4()),count=number()
  const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const near:{far:number;at:Matrix4;w:number;l:number;low:number;top:number}[]=[]
  const spare:Matrix4[]=[],spot=new Vector3(),along=new Vector3(),side=new Vector3(),one=new Vector3(1,1,1)
  let used=0,parked:Parked[]=[],from:Vector3|undefined,changed=-1
  const matrix=()=>spare[used++]??(spare[used-1]=new Matrix4())

  function add(eye:Vector3,at:Matrix4,w:number,l:number,top:number){
    const far=spot.setFromMatrixPosition(at).distanceTo(eye)-l
    if(far<REACH)near.push({far,at,w,l,low:GAP,top})
  }
  function gather(eye:Vector3){
    const now=city?.changed??0
    if(from&&from.distanceTo(eye)<8&&changed===now)return
    from=(from??new Vector3()).copy(eye)
    changed=now
    parked=[]
    for(const {props} of city?.active.values()??[]){
      const cars=props?.userData.parked as readonly Parked[]|undefined
      for(const car of cars??[])if(spot.setFromMatrixPosition(car.at).distanceTo(eye)<REACH+10)parked.push(car)
    }
  }
  function update(camera:PerspectiveCamera,cars:readonly MovingCar[]|undefined,road:readonly RoadBody[]|undefined){
    const eye=camera.position
    near.length=used=0
    gather(eye)
    for(const {train,dist} of cars??[])if(dist<(REACH+40)**2)for(const {group,length} of train.sections)
      add(eye,matrix().compose(group.position,group.quaternion,one),train.halfWidth,length/2,3.3)
    for(const {type,x,y,z,yaw,pitch} of road??[])if(type){
      const [l,w,top]=bounds[type],at=matrix().makeRotationY(yaw)
      if(pitch)at.multiply(matrix().makeRotationX(pitch))
      add(eye,at.setPosition(x,y,z),w,l,type==='car'?top*CABIN:top)
    }
    for(const {at,half:[w,l]} of parked)add(eye,at,w,l,1.32)
    near.sort((a,b)=>a.far-b.far)
    count.value=Math.min(near.length,LIMIT)
    for(let i=0;i<count.value;i++){
      const {at,w,l,low,top}=near[i],view=camera.matrixWorldInverse
      spot.set(0,(low+top)/2,0).applyMatrix4(at).applyMatrix4(view)
      along.setFromMatrixColumn(at,2).transformDirection(view)
      side.setFromMatrixColumn(at,0).transformDirection(view)
      rows[i*3].set(spot.x,spot.y,spot.z,l-SKIN)
      rows[i*3+1].set(along.x,along.y,along.z,w-SKIN)
      rows[i*3+2].set(side.x,side.y,side.z,(top-low)/2)
    }
  }

  /** The part of a box that a place sees, as a share of all light that comes from around it: the sum over the edges of each
   * face that is turned towards the place. */
  const hidden=(q:V3,m:V3,r:V3)=>{
    const sum=float(0).toVar(),away=abs(q).sub(r).toVar()
    const faces=[['x','y','z'],['y','z','x'],['z','x','y']] as const
    for(const [k,i,j] of faces)If(away[k].greaterThan(0),()=>{
      const s=sign(q[k]).toVar(),depth=s.mul(r[k]).sub(q[k]).toVar()
      const corner=(a:number,b:number)=>{
        const part={[k]:depth,[i]:r[i].mul(a).sub(q[i]),[j]:r[j].mul(b).sub(q[j])} as Record<'x'|'y'|'z',F>
        return normalize(vec3(part.x,part.y,part.z)).toVar()
      }
      const v=[corner(1,1),corner(-1,1),corner(-1,-1),corner(1,-1)],turn=float(0).toVar()
      v.forEach((a,e)=>{
        const b=v[(e+1)%4]
        turn.addAssign(dot(m,normalize(cross(a,b))).mul(acos(clamp(dot(a,b),-1,1))))
      })
      sum.subAssign(turn.mul(s))
    })
    return max(0,sum.div(2*Math.PI))
  }
  /** How open the sky and the street are to a surface at `p` that faces `n`, both as the camera sees them. */
  const open=Fn(([p,n]:[V3,V3])=>{
    const left=float(1).toVar()
    Loop({start:int(0),end:int(count),type:'int'},({i}:{i:Node<'int'>})=>{
      const j=i.mul(3),at=boxes.element(j).toVar(),d=p.sub(at.xyz).toVar(),up=boxes.element(j.add(2)).toVar(),reach=at.w.add(up.w.mul(4.5)).toVar()
      If(dot(d,d).lessThan(reach.mul(reach)),()=>{
        const ahead=boxes.element(j.add(1)).toVar(),rise=cross(ahead.xyz,up.xyz).toVar(),r=vec3(ahead.w,up.w,at.w).toVar()
        const q=vec3(dot(d,up.xyz),dot(d,rise),dot(d,ahead.xyz)).toVar(),m=vec3(dot(n,up.xyz),dot(n,rise),dot(n,ahead.xyz)).toVar()
        left.mulAssign(hidden(q,m,r).mul(.94).oneMinus())
        // The underside, the wheels and the frame get only what the dark ground below them sends up.
        const within=max(abs(q.x).sub(r.x),abs(q.z).sub(r.z)).negate(),low=smoothstep(.1,.45,q.y.add(r.y)).oneMinus()
        left.mulAssign(mix(1,.1,smoothstep(.02,.4,within).mul(low).mul(smoothstep(.5,.95,m.y).oneMinus())))
      })
    })
    return left
  })
  return {update,open,count}
}
export type Bodies=ReturnType<typeof createBodies>
