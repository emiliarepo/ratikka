import {stockGeometry,type MetroStock} from '../metro-stock.js'
import {cabKit} from '../desk/kit.js'
import {bench,cabinet,driverSeat,flanks,header,panel,pillars,seat,type Finish,type Nose,type Panel} from '../desk/console.js'
import {chrome} from '../desk/dials.js'
import {cabMesh} from '../desk/trim.js'
import {wings} from '../desk/wings.js'

/** How much higher the desk stands than in a tram, over the rail. */
export const RAISED=.62
export const metroPanel:Panel={...panel,w:.29,h:.139,step:.32}
interface Front extends Finish {
  /** The windscreen: where it is at the height of 1.72 m and how it leans, half its width, its lower and upper edge, and where the front corner ends. */
  glass:number;slope:number;half:number;foot:number;top:number;corner:number
  /** Where the side window begins and ends. */
  window:readonly [number,number]
}
const fronts:Record<MetroStock,Front>={
  M100:{desk:0x37322c,lining:0x6b6557,width:.9,glass:-10.7,slope:.094,half:1.34,foot:2.07,top:3.02,corner:-10.35,window:[-10.1,-8.9]},
  M200:{desk:0x33383b,lining:0x666b6c,width:1.2,glass:-10.85,slope:.052,half:1.35,foot:2,top:2.81,corner:-10.37,window:[-10.12,-8.9]},
  M300:{desk:0x2f3335,lining:0x72787a,width:1.24,glass:-11.01,slope:.154,half:1.27,foot:2,top:3.19,corner:-10.08,window:[-9.87,-8.5]}
}
const SIDE=1.45
/** Where the point is that the desk of a train is measured from, in its leading car. */
export const metroTip=(stock:MetroStock)=>stockGeometry(stock).cab.cabZ-driverSeat.z
export function metroCab(stock:MetroStock){
  const {glass,slope,half,foot,top,corner,window,...finish}=fronts[stock],{cab}=stockGeometry(stock)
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
  const kit=cabKit(),desk=bench(kit,nose,metroPanel,{...finish,aside:cab.cabX})
  pillars(kit,nose,finish.lining)
  flanks(kit,nose,back,finish.lining)
  header(kit,nose,back,finish.lining,(stock==='M100'?3:3.3)-RAISED)
  // The driver of the oldest trains sits to the left, beside a long cabinet.
  if(cab.cabX)cabinet(kit,cab.cabX+finish.width-.03,SIDE,nose.floor,finish.desk)
  kit.on([cab.cabX,0,(cab.seatZ0+cab.seatZ1)/2-tip-1.5],0,()=>seat(kit,nose.floor))
  if(stock==='M100')kit.on([cab.cabX,0,0],0,()=>chrome(kit,metroPanel))
  wings(kit,desk)
  return cabMesh(kit,{rake:slope,bow:0,width:half,foot:nose.foot,top:nose.top,side:nose.side,hood:[desk.cheek+Math.abs(cab.cabX),1.57,.77]})
}
