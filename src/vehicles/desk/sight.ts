import {clamp} from '../../core/route.js'
import type {Stock} from '../stock.js'
import type {MetroStock} from '../metro-stock.js'
import {initialLevel} from '../../render/levels.js'
import {driverSeat,panel} from './console.js'

/** What the driver sees: half the width of the instruments, how high the upper edge of the windscreen is over the eye and how far ahead. In a wide picture
 * the eye looks down to the desk by `look` more, and leans to a small window by `lean`. A picture as long as a phone held sideways also has the posts beside
 * the windscreen in it, so there it leans nearer. `rise` lifts the eye, or lowers it. A driver who sits lower and nearer has more of the
 * desk in the picture, and the hood still hides no more of the street than the lower edge of the windscreen does. All in metres and radians. */
export type Sight=readonly [half:number,up:number,glass:number,look?:number,lean?:number,long?:readonly [look:number,lean:number],rise?:number]
export const sights:Record<Stock|MetroStock,Sight>={
  x54:initialLevel.compact?[.482,.67,.98,0,0,[.01,.05]]:[.482,.67,.98,.038,.1,[.038,.1],-.04],x34:[.482,.74,1.02,.075,.1,[.19,.32]],valmet:[.35,.47,.8],sparakoff:[.41,.54,1.4,.15,.2],
  sm2:[.41,.47,1.37,.26,.16,[.245,.44]],sm4:[.54,.66,.52,.27],sm5:[.5,.74,.84,.27,0,[.23,.08]],sm7:[.5,.76,.84,.27,0,[.23,.08]],
  M100:[.49,.5,.93,.16,.1,[.15,.12]],M200:[.49,.29,1.14,.27],M300:[.49,.67,.87,.27]
}
const below=driverSeat.y-panel.y,ahead=driverSeat.z-panel.z,degrees=180/Math.PI
/** Whether the picture is that of a phone held upright, which ends beside the driver's knees. */
export const heldUpright=(aspect:number)=>aspect<.64
/** The view from a cab. In a picture taller than wide the eye rises, moves back over the headrest
 * and looks down, all instruments fit the width, and the picture ends at the upper edge of the windscreen. `fov` is the least height of the view in degrees. */
export function driverView(aspect:number,fov:number,[half,up,glass,down=0,lean=0,long=[down,lean],rise=0]:Sight){
  const tall=clamp((.82-aspect)/.36,0,1),far=clamp((aspect-1.6)/.5,0,1),look=down+(long[0]-down)*far,closer=lean+(long[1]-lean)*far
  const lift=tall*clamp(up-.37,0,.28)+(1-tall)*rise,back=tall*.12-(1-tall)*closer,tilt=tall*.55+(1-tall)*look,pitch=tilt-driverSeat.pitch
  const away=(below+lift)*Math.sin(pitch)+(ahead+back)*Math.cos(pitch),wide=Math.max(Math.tan(fov/2/degrees),half/away/aspect)
  const edge=Math.tan(Math.atan((up-lift)/(glass+back))+pitch-.03)
  return {lift,back,tilt,fov:2*Math.atan(wide)*degrees,shift:clamp((1-edge/wide)/2,-.31*tall,Math.min(.135,.3*tall))}
}
