import {approach} from '../../core/route.js'
import {walkSpeed} from '../../core/stride.js'
import {aisleFloor,type Rider} from '../../interior/index.js'
import {M300_DOORS,M300_WIDTH,m300CarCentres,m300Side,type M300Side} from './geometry.js'
import {m300CabLayout as cab,nativeWalkEyeHeight} from './cab-layout.js'

const car=m300CarCentres[3]
const limit=car-cab.partitionZ-cab.radius-.06
const vestibule=(z:number)=>M300_DOORS.some(d=>Math.abs(d+z)<.57)
export const saloonFloor=aisleFloor(limit,.26,1.14,vestibule)
export function saloonFoot(v:unknown):v is Rider{
  if(!v||typeof v!=='object')return false
  const p=v as Partial<Rider>
  return [p.x,p.z,p.bearing,p.pitch].every(Number.isFinite)&&Math.abs(p.pitch!)<=1.35&&
    Math.abs(p.z!)<=limit&&Math.abs(p.x!)<=(vestibule(p.z!)?1.14:.26)
}
export const leadingDoor=M300_DOORS.at(-1)!
export const atDrivingEnd=(p:Rider)=>p.z<=-leadingDoor+1
export const besideDoor=(p:Rider)=>M300_DOORS.find(d=>Math.abs(p.z+d)<=.4)

type Step={x:number;z:number;eye:number;angle:number}
function step(x:number,z:number,angle=0,eye=nativeWalkEyeHeight):Step{return {x,z,eye,angle}}
const seat=step(cab.cabX,cab.cabZ-car,0,cab.cabY-cab.floor)
const handle=step(.075,-8.5-car)
const fromSeat=[
  seat,step(cab.standX,seat.z),step(.61,-8.53-car),handle,
  {...handle,angle:cab.fullOpen},step(.075,-7.78-car,cab.fullOpen),
  step(.22,-7.45-car,cab.fullOpen),step(0,-6.86-car,cab.fullOpen),
  step(0,-leadingDoor,cab.fullOpen),step(0,-leadingDoor),
]

export function stepIntoTrain(p:Rider,side:M300Side){
  return crossing(p,[step(.94*m300Side(side),p.z)])
}
export function enterSaloon(p:Rider){
  return crossing(p,fromSeat.slice(1),true)
}
export function reachControls(p:Rider){
  return crossing(p,[step(0,p.z),...fromSeat.slice().reverse()])
}
export function leaveControls(bearing:number,pitch:number){
  return {x:seat.x,z:seat.z,bearing,pitch}
}
export function stepOutside(p:Rider,driving:boolean,side:M300Side,out:number){
  const z=driving?-leadingDoor:p.z
  const path=driving?fromSeat.slice(1):[]
  path.push(step(m300Side(side)*(M300_WIDTH/2+out),z))
  return crossing(p,path,driving)
}

function crossing(p:Rider,steps:Step[],seated=false){
  let i=0,angle=0,eye=seated?seat.eye:nativeWalkEyeHeight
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
