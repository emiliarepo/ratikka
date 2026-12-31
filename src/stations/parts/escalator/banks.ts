import {Vector3,type Object3D} from 'three'

/** A flight of moving steps in its own frame: it climbs along x from the foot, and z goes across. */
export interface Bank {group:Object3D;run:number;rise:number;half:number;/** The middle of each lane, across. */lanes:readonly number[];/** Of the steps over the foot. */height:(along:number)=>number}
export interface Flight {foot:Vector3;/** Of one metre along the floor. */along:Vector3;run:number;rise:number;half:number}
/** Half the width of one lane of steps. */
const LANE=.55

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
/** The height of the moving steps below somebody who walks near `y`, or nothing where there are none. */
export function stepsUnder(x:number,y:number,z:number){
  for(const [bank,known] of banks){
    const f=known??flight(bank),dx=x-f.foot.x,dz=z-f.foot.z,s=dx*f.along.x+dz*f.along.z
    if(!known)banks.set(bank,f)
    if(s<0||s>f.run||y<f.foot.y-.5||y>f.foot.y+f.rise+.5)continue
    const across=dz*f.along.x-dx*f.along.z,steps=f.foot.y+bank.height(s)
    if(Math.abs(steps-y)<1.8&&bank.lanes.some(lane=>Math.abs(lane-across)<LANE))return steps
  }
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
