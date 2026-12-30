import {stockGeometry,type MetroStock} from '../metro-stock.js'
import {complete,type Work} from '../../core/works.js'
import {cabKit} from '../desk/kit.js'
import {coat,extinguisher,lanyard} from '../desk/belongings.js'
import {cabinet,driverSeat,flanks,header,monitor,panel,pillars,seat,type Nose,type Panel} from '../desk/console.js'
import {chrome} from '../desk/dials.js'
import {cabMeshSteps} from '../desk/trim.js'
import {well,type Well} from '../desk/well.js'
import {metroControlsSteps} from './controls.js'
import type {Cab} from '../desk/parts.js'

/** How much higher the desk stands than in a tram, over the rail. */
export const RAISED=.62
export const metroPanel:Panel={...panel,w:.285,h:.137,step:.31}
interface Front extends Omit<Well,'aside'> {
  lining:number
  /** The windscreen: where it is at the height of 1.72 m and how it leans, half its width, its lower and upper edge, and where the front corner ends. */
  pane:readonly [z:number,slope:number,half:number,foot:number,top:number];corner:number
  /** Where the side window begins and ends. */
  window:readonly [number,number]
}
const fronts:Record<MetroStock,Front>={
  M100:{cowl:0x2b2b2a,inside:0x232424,edge:0x3b3c3b,lining:0x6b6557,half:.87,shelf:1.392,reach:1.13,top:1.56,pane:[-10.7,.094,1.34,2.07,3.02],corner:-10.35,window:[-10.1,-8.9]},
  M200:{cowl:0x8d9599,inside:0x252d35,edge:0xa9b0b3,lining:0x666b6c,half:.87,shelf:1.392,reach:1.12,bow:.12,top:1.56,fold:.45,turn:.3,pane:[-10.85,.052,1.35,2,2.81],corner:-10.37,window:[-10.12,-8.9]},
  M300:{cowl:0x9a9e9c,inside:0x26282a,edge:0xa5a8a3,lining:0x72787a,half:.87,shelf:1.392,reach:1.13,top:1.56,pane:[-11.01,.154,1.27,2,3.19],corner:-10.08,window:[-9.87,-8.5]}
}
const SIDE=1.45
/** Where the point is that the desk of a train is measured from, in its leading car. */
export const metroTip=(stock:MetroStock)=>stockGeometry(stock).cab.cabZ-driverSeat.z
export function* metroCabSteps(stock:MetroStock):Work<Cab>{
  const {pane:[glass,slope,half,foot,top],corner,window,lining,...shape}=fronts[stock],{cab}=stockGeometry(stock)
  const tip=metroTip(stock),back=cab.partitionZ-tip-cab.bulkDepth,turn=corner-tip
  const front=(y:number)=>glass+(Math.max(y+RAISED,foot-.1)-1.72)*slope-tip,along=(z:number)=>2+(z-tip-turn)/(back-turn)
  const nose:Nose={
    foot:foot-RAISED,side:1.9-RAISED,top:top-RAISED,floor:cab.floor-RAISED,
    panes:[1,along(window[0]),along(window[1])],
    at(t,y){
      const s=Math.sign(t),u=Math.abs(t)
      if(u<=1)return [t*half,y,front(y)]
      if(u>2)return [s*SIDE,y,turn+(u-2)*(back-turn)]
      const a=(u-1)*Math.PI/2
      return [s*(half+(SIDE-half)*Math.sin(a)),y,turn+(front(y)-turn)*Math.cos(a)]
    }
  }
  const kit=cabKit(),desk=well(kit,nose,{...shape,aside:cab.cabX})
  yield
  const posts=pillars(kit,nose,lining),walls=flanks(kit,nose,back,lining)
  yield
  posts.hang(()=>lanyard(kit))
  walls.door(2.12,()=>coat(kit,0xb7c21e,true))
  kit.mirror(()=>walls.on(.75,nose.floor+.36,()=>extinguisher(kit)))
  yield
  header(kit,nose,back,lining,(stock==='M100'?3:3.3)-RAISED)
  // Cabinets stand between the desk and the walls. The driver of the oldest trains sits to the left, beside a long one.
  cabinet(kit,cab.cabX+shape.half-.01,SIDE,nose.floor,shape.cowl)
  cabinet(kit,-SIDE,cab.cabX-shape.half+.01,nose.floor,shape.cowl)
  kit.on([cab.cabX,0,(cab.seatZ0+cab.seatZ1)/2-tip-1.5],0,()=>seat(kit,nose.floor))
  if(stock==='M100')kit.on([cab.cabX,0,0],0,()=>chrome(kit,metroPanel))
  yield
  yield* metroControlsSteps(stock,kit,desk,metroPanel)
  if(stock==='M300'){
    yield
    for(const s of [-1,1])monitor(kit,s*.93,1.8,.62,driverSeat.z,true)
  }
  yield
  return yield* cabMeshSteps(kit,{rake:slope,bow:0,width:half,foot:nose.foot,top:nose.top,side:nose.side,hood:desk.hood,aside:desk.aside})
}
export function metroCab(stock:MetroStock){
  return complete(metroCabSteps(stock))
}
