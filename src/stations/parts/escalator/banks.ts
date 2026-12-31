import {Vector3,type Object3D} from 'three'

/** A flight of moving steps in its own frame: it climbs along x from the foot, and z goes across. */
export interface Bank {group:Object3D;run:number;rise:number;half:number}
export interface Flight {foot:Vector3;/** Of one metre along the floor. */along:Vector3;run:number;rise:number;half:number}

const banks=new Map<Bank,Flight|undefined>(),head=new Vector3(),point=new Vector3()
let turn=0
/** Every flight that stands, so that whoever is on one can have the light of its lamps. Returns how to take it away. */
export function standing(bank:Bank){
  banks.set(bank,undefined)
  return ()=>{banks.delete(bank)}
}
function flight({group,run,rise,half}:Bank):Flight{
  group.updateWorldMatrix(true,false)
  const foot=group.localToWorld(new Vector3())
  group.localToWorld(head.set(run,rise,0))
  const along=new Vector3(head.x-foot.x,0,head.z-foot.z).normalize()
  return {foot,along,run,rise:head.y-foot.y,half}
}
/** The flight closest to a place, within `reach` metres. */
export function flightNear(eye:Vector3,reach=60){
  // A station is built away from its place and moved there once.
  const fresh=turn++%60===0
  let best:Flight|undefined,least=reach
  for(const [bank,known] of banks){
    const f=known&&!fresh?known:flight(bank)
    if(f!==known)banks.set(bank,f)
    point.copy(eye).sub(f.foot)
    const s=Math.max(0,Math.min(f.run,point.x*f.along.x+point.z*f.along.z))
    const d=Math.hypot(point.x-f.along.x*s,point.y-f.rise*s/f.run,point.z-f.along.z*s)
    if(d<least){least=d;best=f}
  }
  return best
}
