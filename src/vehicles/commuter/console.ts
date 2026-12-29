import type {TrainStock} from '../train-type.js'
import {cabKit} from '../desk/kit.js'
import {coat,extinguisher,lanyard} from '../desk/belongings.js'
import {flanks,header,pillars,seat,type Nose} from '../desk/console.js'
import {cabMesh} from '../desk/trim.js'
import {well,type Well} from '../desk/well.js'
import {shell} from './cab.js'
import {trainControls} from './controls.js'
import type {TrainType} from './type.js'

/** The desk stands this much higher and further back than in a tram, from the foremost point of the nose. */
export const RAISED=.64,BACK=0
/** The floor of the cab, over the rail, and the back wall, from the nose. */
export const FLOOR=1.12
/** The shelf and the high panel of a train, whose sides turn towards the driver. */
export const trainWell={shelf:1.355,reach:1.12,top:1.615,turn:.45} as const
type ModernStock=Exclude<TrainStock,'sm2'>
interface Cabin extends Pick<Well,'half'|'fold'|'bow'|'cowl'|'inside'|'edge'> {lining:number;panes:Nose['panes'];rim:readonly [foot:number,side:number,top:number]}
// Heights over the rail. The panes follow the glass of each front.
const cabins:Record<ModernStock,Cabin>={
  sm5:{half:1.05,fold:.3,bow:.06,cowl:0x4c5052,inside:0x505557,edge:0x24282b,lining:0x55595a,panes:[1.02,1.2,1.95],rim:[2.02,2.02,3.28]},
  sm4:{half:1.02,fold:.363,bow:.06,cowl:0x33383b,inside:0x3b4043,edge:0x555b5e,lining:0x5d6263,panes:[1.08,1.25,1.91],rim:[2.12,2.2,3.2]},
  sm7:{half:1.03,fold:.29,bow:.14,cowl:0x23282f,inside:0x2c4468,edge:0x1d2a3f,lining:0x4a5057,panes:[.98,1.2,1.88],rim:[2.12,2.2,3.3]}
}
export function trainCab(stock:ModernStock,{nose:shape,room}:Pick<TrainType,'nose'|'room'>){
  const {rim:[foot,side,top],panes,lining,...own}=cabins[stock],{surface}=shell({quad(){}},shape,1,true)
  const nose:Nose={
    panes,foot:foot-RAISED,side:side-RAISED,top:top-RAISED,floor:FLOOR-RAISED,
    at(t,y,out){
      const [x,,z]=surface(t,y+RAISED,out)
      return [x,y,shape.tip+z-BACK]
    }
  }
  const back=room.cabDepth-(room.half-shape.tip)-BACK-.06
  const kit=cabKit(),desk=well(kit,nose,{...trainWell,...own})
  const posts=pillars(kit,nose,lining),walls=flanks(kit,nose,back,lining)
  posts.hang(()=>lanyard(kit),[1.86,.3])
  walls.door(2.12,()=>coat(kit,0xc2581a,true))
  kit.mirror(()=>walls.on(.75,nose.floor+.36,()=>extinguisher(kit)))
  header(kit,nose,back,lining)
  seat(kit,nose.floor)
  trainControls(stock,kit,desk)
  return {desk,cab:cabMesh(kit,{rake:.3,bow:.14,width:nose.at(nose.panes[0],nose.foot+.3)[0],foot:nose.foot,top:nose.top,side:nose.side,hood:desk.hood,aside:desk.aside})}
}
