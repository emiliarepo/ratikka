import type {PerspectiveCamera,Quaternion,Vector3} from 'three'

type Eye=Pick<PerspectiveCamera,'position'|'quaternion'>
const duration=.92
const physicalEyeSpan=3.72

/** A short, world-space head movement through the open car door. It cannot
 * lerp across carriages or from an explicitly selected external view. */
export function startNativeDoorEye(eye:Eye,target:Eye){
  if(eye.position.distanceTo(target.position)>physicalEyeSpan)return
  return new NativeDoorEye(eye.position.clone(),eye.quaternion.clone())
}

class NativeDoorEye {
  private elapsed=0
  constructor(private readonly feet:Vector3,private readonly look:Quaternion){}
  step(eye:Eye,dt:number){
    this.elapsed=Math.min(duration,this.elapsed+(Number.isFinite(dt)?Math.max(0,Math.min(.067,dt)):0))
    const t=this.elapsed/duration,ease=t*t*(3-2*t)
    eye.position.lerp(this.feet,1-ease)
    eye.quaternion.slerp(this.look,1-ease)
    return t===1
  }
}
