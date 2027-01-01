import {coachworks,parkedLook,sculptOf,shapeOf} from '../../vehicles/cars/coachwork.js'
import {localSurface,type Tile} from '../ground/spatial.js'

const hash=(id:string|number)=>{
  let h=0
  for(const c of String(id))h=(Math.imul(h,31)+c.charCodeAt(0))>>>0
  h=Math.imul(h^h>>>15,0x45d9f3b)>>>0
  h=Math.imul(h^h>>>16,0x45d9f3b)>>>0
  return (h^h>>>16)>>>0
}

/** The car that stands in a bay of the city data: which one it is, and where exactly. The front points along (tx, tz), and `yaw` turns the model there. */
export function carInBay(tile:Tile,[,cx,y,cz,along,,id]:Tile['props'][number]){
  const h=hash(id),look=parkedLook(cx,cz,h),sculpt=sculptOf(look.shape,h),shape=shapeOf(sculpt),{w,l,axles}=coachworks[shape]
  // Fit the turned body inside the surveyed 4.86 × 1.90 m bay.
  // Only the distance along its centreline varies, never the offset towards the tracks.
  const halfWidth=w+.045 // arch flare and handles
  const spare=2.43-l-.035 // number plates
  const turn=((h>>>16)/65535*2-1)*Math.min(.035,(.95-halfWidth)/2.43,spare/halfWidth)
  const slide=(((h>>>8)&255)/255*2-1)*Math.min(.36,spare-halfWidth*Math.abs(turn))
  const x=cx+Math.cos(along)*slide,z=cz+Math.sin(along)*slide
  const tx=Math.cos(along+turn),tz=Math.sin(along+turn)
  // Fit the body to both wheel tracks. A wall beside the bay is no slope.
  const half=w-.11,[front,rear]=axles
  const contact=(side:number,axle:number)=>localSurface(tile,x-tx*axle-tz*side,z-tz*axle+tx*side).y
  const a=contact(-half,front),b=contact(half,front),c=contact(-half,rear),d=contact(half,rear)
  const level=Math.max(Math.abs(a-y),Math.abs(b-y),Math.abs(c-y),Math.abs(d-y))>.45
  // Old springs and full boots: no two stand quite level.
  const grade=(level?0:(a+b-c-d)/(2*(rear-front)))+(((h>>>5)&31)/31-.5)*.005
  const roll=(level?0:Math.atan2(b+d-a-c,4*half))+(((h>>>11)&31)/31-.5)*.009
  return {h,sculpt,shape,paint:look.paint,x,y:level?y:(a+b)/2+grade*front,z,tx,tz,yaw:Math.atan2(-tx,-tz),pitch:Math.atan(grade),roll}
}
