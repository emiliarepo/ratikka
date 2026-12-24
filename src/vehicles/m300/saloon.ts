import {clamp,mix,smooth} from '../../core/route.js'
import {walkSpeed} from '../../core/stride.js'
import {hurry} from '../../core/glide.js'
import {createAisle,type Rider} from '../saloon/index.js'
import {M300_DOOR_WIDTH,M300_WIDTH,m300Side,type M300Side} from './geometry.js'
import {nativeWalkEyeHeight} from './cab-layout.js'
import {doorSeconds,stockGeometry,type MetroStock} from '../metro-stock.js'

const step=(x:number,z:number,angle=0,eye=nativeWalkEyeHeight):Step=>({x,z,eye,angle})
// Doors stand at a distance along the rails. The shared saloon counts z the other way, from the leading cab.
function saloon(stock:MetroStock){
  const {centres,doors,cab}=stockGeometry(stock)
  const car=centres[3]
  const limit=car-cab.partitionZ-cab.radius-.06
  const gap=centres[2]+cab.partitionZ+cab.radius+.06
  // Every M100 car is closed. Two M200 cars share a saloon, and an M300 is open from end to end.
  const half:readonly (readonly [number,number])[]=stock==='M100'?[[gap,centres[2]+9.57],[car-9.57,limit]]:[[gap,limit]]
  const vestibule=(z:number)=>doors.some(d=>Math.abs(d+z)<.57)
  const aisle=createAisle({
    centres:centres.map(c=>-c).reverse(),joint:.4,reach:[-limit,limit],level:true,doorTimes:{open:doorSeconds,close:doorSeconds},
    // From one car middle to the next.
    lengths:[3,2,1,1].map(i=>centres[i]-centres[i-1]),
    rooms:stock==='M300'?undefined:[...half.map(([a,b])=>[-b,-a] as const).reverse(),...half],
    doors:doors.map((d,i)=>({section:3-Math.floor(i/3),side:1,z:-d,width:M300_DOOR_WIDTH})),
    opening:d=>[d.z-.4,d.z+.4],
    bounds:z=>vestibule(z)?[-1.14,1.14]:[-.26,.26],
    eyeHeight:()=>cab.floor+nativeWalkEyeHeight,
  })
  const {roomAt,bounds}=aisle
  function valid(v:unknown):v is Rider{
    if(!v||typeof v!=='object')return false
    const p=v as Partial<Rider>
    if(![p.x,p.z,p.bearing,p.pitch].every(Number.isFinite)||Math.abs(p.pitch!)>1.35)return false
    const z=p.z!,[a,b]=roomAt(z)
    return z>=a&&z<=b&&Math.abs(p.x!)<=bounds(z,0)[1]
  }
  const leadingDoor=doors.at(-1)!
  const connectedToCab=(p:Rider)=>roomAt(p.z)[0]===-limit
  const atDrivingEnd=(p:Rider)=>p.z<=-leadingDoor+1
  function besideDoor(p:Rider){
    const door=aisle.beside(p)
    return door&&-door.z
  }
  const nearestDoor=(p:Rider)=>doors.reduce((a,b)=>Math.abs(p.z+b)<Math.abs(p.z+a)?b:a)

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

  return {...aisle,walkEye:nativeWalkEyeHeight,valid,connectedToCab,atDrivingEnd,besideDoor,nearestDoor,leadingDoor,enterSaloon,leaveControls,reachControls,stepIntoTrain,stepOutside}
}
const saloons={M100:saloon('M100'),M200:saloon('M200'),M300:saloon('M300')}
export function saloonFor(stock:MetroStock='M300'){return saloons[stock]}

type Step={x:number;z:number;eye:number;angle:number}
// Real walking pace for a step through the door. A longer way to or from the
// desk speeds up as a whole, so the cab door still opens ahead of the driver.
function crossing(p:Rider,steps:Step[],from=nativeWalkEyeHeight){
  const path=[step(p.x,p.z,0,from),...steps],times=[0]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    const pace=a.eye!==nativeWalkEyeHeight||b.eye!==nativeWalkEyeHeight?.83:walkSpeed
    times.push(times[i-1]+Math.max(Math.hypot(b.x-a.x,b.z-a.z)/pace,Math.abs(b.angle-a.angle)/2.1))
  }
  const total=times.at(-1)!,time=total/hurry(total)
  let elapsed=0,eye=from,angle=0
  return {
    get angle(){return angle},
    get eye(){return eye},
    /** Share of the move still to come. */
    get left(){return time?1-smooth(elapsed/time):0},
    advance(dt:number){
      elapsed=Math.min(time,elapsed+dt)
      const at=time?total*smooth(elapsed/time):total
      const i=Math.max(1,times.findIndex(t=>t>=at-1e-9)),a=path[i-1],b=path[i]
      const f=times[i]>times[i-1]?clamp((at-times[i-1])/(times[i]-times[i-1]),0,1):1
      p.x=mix(a.x,b.x,f);p.z=mix(a.z,b.z,f)
      eye=mix(a.eye,b.eye,f);angle=mix(a.angle,b.angle,f)
      return elapsed>=time
    },
  }
}
export type Crossing=ReturnType<typeof crossing>
