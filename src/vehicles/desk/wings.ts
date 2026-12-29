import {CLOTH,GRAINED,SMOOTH,STEEL,type CabKit} from './kit.js'
import {LEAN,type Bench} from './console.js'
import {BLACK,METAL,handset,key,knob,lever,mushroom,round,slip} from './fittings.js'
import {legend} from './legends.js'

/** The controls of a train, on both wings of its desk. */
export function wings(kit:CabKit,{on,place,aside,width}:Bench){
  const push=(action:'doors'|'bell'|'reverse',x:number,v:number,draw:()=>void)=>on(x,v,()=>kit.control(action,{travel:[0,0,-.0022]},draw))
  const white=0xb9bdb6,dark=0x26292b
  const plate=(x:number,w:number)=>on(x,.48,()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(w,.118,.007,[[0,-.002,.4],[0,.0008],[.0009,.0016]])
  })
  // The left wing has the doors, the lights and the radio.
  plate(-.672,.2)
  push('doors',-.595,.7,()=>key(kit,0x2f9a5e,legend.open,.027))
  push('doors',-.633,.7,()=>key(kit,white,legend.shut,.027))
  push('bell',-.595,.26,()=>key(kit,dark,legend.bell,.027))
  for(const [x,v,sign] of [[-.633,.26,legend.warn],[-.672,.7,legend.speak],[-.672,.26,legend.light],[-.711,.7,legend.heat],[-.711,.26,legend.lamp],[-.75,.7,legend.sand],[-.75,.26,legend.wiper]] as const)
    on(x,v,()=>key(kit,dark,sign,.027))
  on(-.835,.7,()=>knob(kit,.5))
  on(-.835,.22,()=>knob(kit,-.7))
  if(width>1.05)on(-.95,.5,()=>handset(kit,[-.05,-.05,-.02]))
  // The right wing has the controller, the direction and the emergency brake.
  kit.on(place(.65,.42),-LEAN*.94,()=>kit.control('lever',{pivot:[0,0,-.05],swing:-.35},()=>lever(kit,.13)),-.1)
  on(.59,.5,()=>{
    kit.use(BLACK,GRAINED)
    kit.print(0,0,.032,.1,.0006,legend.scale)
  })
  plate(.728,.043)
  push('reverse',.728,.7,()=>key(kit,dark,legend.turn,.027))
  push('bell',.728,.26,()=>key(kit,dark,legend.bell,.027))
  on(.81,.5,()=>kit.control('emergency',{travel:[0,0,-.004]},()=>mushroom(kit)))
  on(.89,.7,()=>round(kit,0xc98a22,.0105))
  on(.89,.3,()=>round(kit,0x2f9a5e,.0105))
  on(1,.55,()=>slip(kit,.062,.037,legend.slip))
  // The timetable is clipped to the ledge below the screens.
  kit.on([aside+.02,1.3425,.907],-Math.PI/2+.1,()=>{
    kit.use(0xe9e5d6,CLOTH)
    kit.print(0,0,.09,.066,.001,legend.card)
    kit.use(METAL,STEEL)
    kit.on([0,.03,.0015],0,()=>kit.block(.026,.007,.0022,.0007))
  })
}
