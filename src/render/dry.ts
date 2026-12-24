import * as T from 'three'
import type {Cabin} from './optics/cinema.js'

/** Vehicles whose insides are kept dry at once, nearest first. */
export const MOST_BODIES=16
/** Metres of a joint or a nose past the end of a body. */
const JOINT=.35
interface Body {half:number;wide:number;top:number}
const bodies=new WeakMap<T.Object3D,Body>()

/** Say that this group is the body of a vehicle, along its own z axis with the floor near its origin. Rain stays out of
 * it. The map of roofs only holds what stands still. */
export function keepDry(group:T.Object3D,length:number,wide:number,top=wide>2.8?4.3:3.6){
  bodies.set(group,{half:length/2+JOINT,wide:wide/2,top})
}

/** The insides of the vehicles around the eye, two vectors each. `a` is the middle of the floor and the height above it.
 * `b.xz` is the way along the body divided by half its length, `b.y` how far the floor rises to that end, and `b.w` half
 * the width in the same measure. */
export function dryRooms(){
  const a=Array.from({length:MOST_BODIES},()=>new T.Vector4()),b=Array.from({length:MOST_BODIES},()=>new T.Vector4())
  const near:{group:T.Object3D;body:Body;distance:number}[]=[],at=new T.Vector3()
  /** A body is at most three groups below its root: root, train, car. */
  function look(group:T.Object3D,eye:T.Vector3,reach:number,depth:number){
    if(!group.visible)return
    const body=bodies.get(group)
    if(body){
      const distance=at.setFromMatrixPosition(group.matrixWorld).distanceTo(eye)-body.half
      if(distance<reach)near.push({group,body,distance})
    }else if(depth)for(const child of group.children)look(child,eye,reach,depth-1)
  }
  return {a,b,
    /** Returns how many there are. The `cabin` that the eye sits in comes first. */
    collect(roots:Iterable<T.Object3D>,eye:T.Vector3,reach:number,cabin?:Cabin|null){
      near.length=0
      for(const root of roots)look(root,eye,reach,3)
      near.sort((p,q)=>p.distance-q.distance)
      let count=0
      if(cabin){
        const half=cabin.front?3.5:30
        a[0].set(cabin.x,cabin.y,cabin.z,3.7)
        b[0].set(cabin.tx/half,0,cabin.tz/half,1.35/half)
        count=1
      }
      for(const {group,body:{half,wide,top}} of near){
        if(count===MOST_BODIES)break
        group.updateWorldMatrix(true,false)
        const m=group.matrixWorld.elements
        a[count].set(m[12],m[13],m[14],top)
        b[count++].set(m[8]/half,m[9]*half,m[10]/half,wide/half)
      }
      return count
    }
  }
}
