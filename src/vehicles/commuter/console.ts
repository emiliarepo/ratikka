import type {TrainStock} from '../train-type.js'
import {cabKit,CLOTH,GRAINED,SMOOTH,STEEL,type Point} from '../desk/kit.js'
import {LEAN,bench,flanks,header,panel,pillars,seat,type Finish,type Nose,type Panel} from '../desk/console.js'
import {BLACK,METAL,handset,key,knob,lever,mushroom,round,slip} from '../desk/fittings.js'
import {legend} from '../desk/legends.js'
import {cabMesh} from '../desk/trim.js'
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
  const cos=Math.cos(LEAN),sin=Math.sin(LEAN)
  const press:Point=[0,-.0022*sin,-.0022*cos]
  const push=(action:'doors'|'bell'|'reverse',x:number,v:number,draw:()=>void)=>kit.control(action,{travel:press},()=>desk.on(x,v,draw))
  const white=0xb9bdb6,dark=0x26292b
  const plate=(x:number,w:number)=>desk.on(x,.48,()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(w,.118,.007,[[0,-.002,.4],[0,.0008],[.0009,.0016]])
  })
  // The left wing has the doors, the lights and the radio.
  plate(-.672,.2)
  push('doors',-.595,.7,()=>key(kit,0x2f9a5e,legend.open,.027))
  push('doors',-.633,.7,()=>key(kit,white,legend.shut,.027))
  push('bell',-.595,.26,()=>key(kit,dark,legend.bell,.027))
  for(const [x,v,sign] of [[-.633,.26,legend.warn],[-.672,.7,legend.speak],[-.672,.26,legend.light],[-.711,.7,legend.heat],[-.711,.26,legend.lamp],[-.75,.7,legend.sand],[-.75,.26,legend.wiper]] as const)
    desk.on(x,v,()=>key(kit,dark,sign,.027))
  desk.on(-.835,.7,()=>knob(kit,.5))
  desk.on(-.835,.22,()=>knob(kit,-.7))
  desk.on(-.95,.5,()=>handset(kit,[-.05,-.05,-.02]))
  // The right wing has the controller, the direction and the emergency brake.
  const at=desk.place(.65,.42)
  kit.control('lever',{pivot:[at[0],at[1]-.05,at[2]-.02],swing:-.35},()=>kit.on(at,-LEAN*.94,()=>lever(kit,.13),-.1))
  desk.on(.59,.5,()=>{
    kit.use(BLACK,GRAINED)
    kit.print(0,0,.032,.1,.0006,legend.scale)
  })
  plate(.728,.043)
  push('reverse',.728,.7,()=>key(kit,dark,legend.turn,.027))
  push('bell',.728,.26,()=>key(kit,dark,legend.bell,.027))
  kit.control('emergency',{travel:[0,-.004*sin,-.004*cos]},()=>desk.on(.81,.5,()=>mushroom(kit)))
  desk.on(.89,.7,()=>round(kit,0xc98a22,.0105))
  desk.on(.89,.3,()=>round(kit,0x2f9a5e,.0105))
  desk.on(1,.55,()=>slip(kit,.062,.037,legend.slip))
  // The timetable is clipped to the ledge below the screens.
  kit.on([.02,1.3425,.907],-Math.PI/2+.1,()=>{
    kit.use(0xe9e5d6,CLOTH)
    kit.print(0,0,.09,.066,.001,legend.card)
    kit.use(METAL,STEEL)
    kit.on([0,.03,.0015],0,()=>kit.block(.026,.007,.0022,.0007))
  })
  return cabMesh(kit,{rake:.3,bow:.14,width:nose.at(nose.panes[0],nose.foot+.3)[0],foot:nose.foot,top:nose.top,side:nose.side,hood:[desk.cheek,1.57,.77]})
}
