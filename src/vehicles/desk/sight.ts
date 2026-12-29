import {clamp} from '../../core/route.js'
import type {Stock} from '../stock.js'
import type {MetroStock} from '../metro-stock.js'
import {driverSeat,panel} from './console.js'

/** What the driver sees: half the width of the instruments, how high the upper edge of the windscreen is over the eye and how far ahead, and how far
 * the eye leans to a small window in a wide picture, in metres. */
export type Sight=readonly [half:number,up:number,glass:number,lean?:number]
export const sights:Record<Stock|MetroStock,Sight>={
  x54:[.45,.67,.98],x34:[.45,.74,1.02,.1],valmet:[.35,.47,.8],sparakoff:[.41,.54,1.4,.2],
  sm2:[.41,.47,1.37,.2],sm4:[.5,.66,.72],sm5:[.5,.74,1.04],sm7:[.5,.76,1.04],
  M100:[.48,.5,1.05,.2],M200:[.48,.29,1.34,.2],M300:[.48,.67,1.12,.2]
}
const down=driverSeat.y-panel.y,ahead=driverSeat.z-panel.z,degrees=180/Math.PI
/** The view from a cab. In a picture taller than wide the eye rises, moves back over the headrest
 * and looks down, all instruments fit the width, and the picture ends at the upper edge of the windscreen. `fov` is the least height of the view in degrees. */
export function driverView(aspect:number,fov:number,[half,up,glass,lean=0]:Sight){
  const tall=clamp((.82-aspect)/.36,0,1),lift=tall*clamp(up-.37,0,.28),back=tall*.12-(1-tall)*lean,tilt=tall*.55+(1-tall)*lean*.75,pitch=tilt-driverSeat.pitch
  const far=(down+lift)*Math.sin(pitch)+(ahead+back)*Math.cos(pitch),wide=Math.max(Math.tan(fov/2/degrees),half/far/aspect)
  const edge=Math.tan(Math.atan((up-lift)/(glass+back))+pitch-.03)
  return {lift,back,tilt,fov:2*Math.atan(wide)*degrees,shift:clamp((1-edge/wide)/2,-.31*tall,Math.min(.135,.3*tall))}
}
