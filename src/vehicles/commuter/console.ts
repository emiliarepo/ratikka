import type {TrainStock} from '../train-type.js'
import {cabKit} from '../desk/kit.js'
import {bench,flanks,header,panel,pillars,seat,type Finish,type Nose,type Panel} from '../desk/console.js'
import {cabMesh} from '../desk/trim.js'
import {wings} from '../desk/wings.js'
import {shell} from './cab.js'
import type {TrainType} from './type.js'

/** The desk stands this much higher and further back than in a tram, from the foremost point of the nose. */
export const RAISED=.64,BACK=.2
/** The floor of the cab, over the rail, and the back wall, from the nose. */
export const FLOOR=1.12
export const trainPanel:Panel={...panel,w:.3,h:.144,step:.335}
export type ModernStock=Exclude<TrainStock,'sm2'>
interface Cabin extends Finish {panes:Nose['panes'];foot:number;side:number;top:number}
// Heights over the rail. The panes follow the glass of each front.
const cabins:Record<ModernStock,Cabin>={
  sm5:{desk:0x3a3e41,lining:0x55595a,width:1.3,panes:[1.02,1.2,1.95],foot:2.02,side:2.02,top:3.28},
  sm4:{desk:0x34393c,lining:0x5d6263,width:1.24,panes:[1.08,1.25,1.91],foot:2.12,side:2.2,top:3.2},
  sm7:{desk:0x272d35,lining:0x4a5057,width:1.28,panes:[.98,1.2,1.88],foot:2.12,side:2.2,top:3.3}
}
export function trainCab(stock:ModernStock,{nose:shape,room}:Pick<TrainType,'nose'|'room'>){
  const {foot,side,top,...finish}=cabins[stock],{surface}=shell({quad(){}},shape,1,true)
  const nose:Nose={
    ...finish,foot:foot-RAISED,side:side-RAISED,top:top-RAISED,floor:FLOOR-RAISED,
    at(t,y,out){
      const [x,,z]=surface(t,y+RAISED,out)
      return [x,y,shape.tip+z-BACK]
    }
  }
  const back=room.cabDepth-(room.half-shape.tip)-BACK-.06
  const kit=cabKit(),desk=bench(kit,nose,trainPanel,finish)
  pillars(kit,nose,finish.lining)
  flanks(kit,nose,back,finish.lining)
  header(kit,nose,back,finish.lining)
  seat(kit,nose.floor)
  wings(kit,desk)
  return cabMesh(kit,{rake:.3,bow:.14,width:nose.at(nose.panes[0],nose.foot+.3)[0],foot:nose.foot,top:nose.top,side:nose.side,hood:[desk.cheek,1.57,.77]})
}
