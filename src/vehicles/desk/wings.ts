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
  for(const [x,v,sign] of [[-.633,.26,legend.warn],[-.672,.7,legend.speak],[-.672,.26,legend.light],[-.711,.7,legend.heat],[-.711,.26,legend.lamp],[-.75,.7,legend.sand]] as const)
    on(x,v,()=>key(kit,dark,sign,.027))
  push('reverse',-.75,.26,()=>key(kit,dark,legend.turn,.027))
  on(-.835,.7,()=>knob(kit,.5))
  on(-.835,.22,()=>knob(kit,-.7))
  if(width>1.05)on(-.95,.5,()=>handset(kit,[-.05,-.05,-.02]))
  // The right wing has the controller, the direction and the emergency brake.
  kit.on(place(.65,.42),-LEAN*.94,()=>kit.control('lever',{pivot:[0,0,-.05],swing:-.35,grip:[0,0,.13]},()=>lever(kit,.13)),-.1)
  on(.59,.5,()=>{
    kit.use(BLACK,GRAINED)
    kit.print(0,0,.032,.1,.0006,legend.scale)
  })
  plate(.728,.043)
  on(.728,.7,()=>key(kit,dark,legend.wiper,.027))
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

/** The wheel of the power controller, with its spinner. */
function wheel(kit:CabKit){
  kit.use(METAL,STEEL,.6)
  kit.turned([[.034,0,.5],[.034,.012],[.022,.018,.6],[.014,.022],[.014,.05]])
  kit.control('lever',{pivot:[0,0,0],axis:[0,0,1],swing:-1.52},()=>kit.on([0,0,.052],0,()=>{
    const r=.098,thick=.0105,n=40
    kit.use(BLACK,SMOOTH,.8)
    kit.sheet(11,n+1,(i,j)=>{
      const a=j*2*Math.PI/n,b=-i*Math.PI/5,far=r+thick*Math.cos(b)
      return [far*Math.cos(a),far*Math.sin(a),thick*Math.sin(b)]
    })
    for(const a of [.5,.5+Math.PI*2/3,.5+Math.PI*4/3])kit.tube([[0,0,0],[.09*Math.cos(a),.09*Math.sin(a),0]],.007,10)
    kit.turned([[.021,-.008,.5],[.021,.006],[.018,.0095],[.0003,.0105]])
    kit.on([.092*Math.cos(1.2),.092*Math.sin(1.2),.008],0,()=>kit.turned([[.008,0,.5],[.008,.006],[.0135,.014],[.0148,.03],[.0132,.042],[.008,.0475],[.0003,.049]],16))
  }))
}
/** The controls of the oldest vehicles, with the wheel on the left. */
export function oldWings(kit:CabKit,{on}:Bench){
  on(-.62,.5,()=>wheel(kit))
  const press=[0,0,-.0035] as const
  on(.485,.7,()=>kit.control('doors',{travel:press},()=>round(kit,0x4d8f63,.0135)))
  on(.535,.7,()=>kit.control('doors',{travel:press},()=>round(kit,0xb9bdb6,.0135)))
  on(.485,.26,()=>kit.control('bell',{travel:press},()=>round(kit,0xc9b56a,.0135)))
  on(.535,.26,()=>kit.control('reverse',{pivot:[0,0,0],axis:[0,0,1],swing:-1},()=>knob(kit,0,.017)))
  on(.605,.5,()=>kit.control('emergency',{travel:[0,0,-.005]},()=>mushroom(kit)))
  on(.7,.5,()=>handset(kit,[.045,-.05,-.02]))
}
