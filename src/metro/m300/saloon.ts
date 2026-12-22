import {approach} from '../../core/route.js'
import {walkSpeed} from '../../core/stride.js'
import {aisleGround,type Rider} from '../../interior/index.js'
import {M300_WIDTH,m300Side,type M300Side} from './geometry.js'
import {nativeWalkEyeHeight} from './cab-layout.js'
import {stockGeometry,type MetroStock} from '../stock.js'

function saloon(stock:MetroStock){
  const {centres,doors,cab}=stockGeometry(stock)
  const car=centres[3]
  const limit=car-cab.partitionZ-cab.radius-.06
  const gap=centres[2]+cab.partitionZ+cab.radius+.06
  const vestibule=(z:number)=>doors.some(d=>Math.abs(d+z)<.57)
  function bounds(z:number):[number,number]{
    const sign=Math.sign(z)
    const inner=Math.abs(z)<(car+centres[2])/2
    const a=stock==='M100'&&!inner?car-9.57:gap
    const b=stock==='M100'&&inner?centres[2]+9.57:limit
    return sign>0?[a,b]:[-b,-a]
  }
  const reach=(z:number):[number,number]=>stock==='M300'?[-limit,limit]:bounds(z)
  const aisle=(z:number):[number,number]=>vestibule(z)?[-1.14,1.14]:[-.26,.26]
  const floor=aisleGround(p=>reach(p.z),aisle)
  function valid(v:unknown):v is Rider{
    if(!v||typeof v!=='object')return false
    const p=v as Partial<Rider>
    if(![p.x,p.z,p.bearing,p.pitch].every(Number.isFinite)||Math.abs(p.pitch!)>1.35)return false
    const z=p.z!,[a,b]=stock==='M300'?[-limit,limit]:bounds(z)
    return z>=a&&z<=b&&Math.abs(p.x!)<=(vestibule(z)?1.14:.26)
  }
  const leadingDoor=doors.at(-1)!
  const connectedToCab=(p:Rider)=>stock==='M300'||bounds(p.z)[0]===-limit
  const atDrivingEnd=(p:Rider)=>p.z<=-leadingDoor+1
  const besideDoor=(p:Rider)=>doors.find(d=>Math.abs(p.z+d)<=.4)
  const nearestDoor=(p:Rider)=>doors.reduce((a,b)=>Math.abs(p.z+b)<Math.abs(p.z+a)?b:a)

  function step(x:number,z:number,angle=0,eye=nativeWalkEyeHeight):Step{return {x,z,eye,angle}}
  const seat=step(cab.cabX,cab.cabZ-car,0,cab.cabY-cab.floor)
  const handle=step(.075,cab.partitionZ-.35-car)
  const fromSeat=[
    seat,step(cab.standX,seat.z),step(cab.standX,cab.partitionZ-.38-car),handle,
    {...handle,angle:cab.fullOpen},step(.075,cab.partitionZ+.37-car,cab.fullOpen),
    step(.12,cab.partitionZ+.7-car,cab.fullOpen),step(0,cab.partitionZ+1.29-car,cab.fullOpen),
    step(0,-leadingDoor,cab.fullOpen),step(0,-leadingDoor),
  ]

  function stepIntoTrain(p:Rider,side:M300Side){
    return crossing(p,[step(.94*m300Side(side),p.z)])
  }
  function enterSaloon(p:Rider){
    return crossing(p,fromSeat.slice(1),seat.eye)
  }
  function reachControls(p:Rider){
    return crossing(p,[step(0,p.z),...fromSeat.slice().reverse()])
  }
  function leaveControls(bearing:number,pitch:number){
    return {x:seat.x,z:seat.z,bearing,pitch}
  }
  // A passenger away from the doors walks along the aisle to the given door.
  function stepOutside(p:Rider,driving:boolean,side:M300Side,out:number,door?:number){
    const z=driving?-leadingDoor:door===undefined?p.z:-door
    const path=driving?fromSeat.slice(1):door===undefined?[]:[step(0,p.z),step(0,z)]
    path.push(step(m300Side(side)*(M300_WIDTH/2+out),z))
    return crossing(p,path,driving?seat.eye:nativeWalkEyeHeight)
  }

  return {floor,reach,aisle,valid,connectedToCab,atDrivingEnd,besideDoor,nearestDoor,leadingDoor,enterSaloon,leaveControls,reachControls,stepIntoTrain,stepOutside}
}
const saloons={M100:saloon('M100'),M200:saloon('M200'),M300:saloon('M300')}
export function saloonFor(stock:MetroStock='M300'){return saloons[stock]}

type Step={x:number;z:number;eye:number;angle:number}
function crossing(p:Rider,steps:Step[],eye=nativeWalkEyeHeight){
  let i=0,angle=0
  return {
    get angle(){return angle},
    get eye(){return eye},
    advance(dt:number){
      const q=steps[i]
      const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz)
      const speed=eye!==nativeWalkEyeHeight||q.eye!==nativeWalkEyeHeight?.83:walkSpeed
      const t=d>0?Math.min(1,speed*dt/d):1
      p.x+=t*dx;p.z+=t*dz;eye+=t*(q.eye-eye)
      angle=approach(angle,q.angle,2.1*dt)
      if(t===1&&angle===q.angle)i++
      return i===steps.length
    },
  }
}
export type Crossing=ReturnType<typeof crossing>
