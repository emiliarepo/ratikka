import type {Matrix4} from 'three'
import {CLOTH,GRAINED,SMOOTH,STEEL,type CabKit,type Point} from './kit.js'
import {LEAN,type Bench} from './console.js'
import {BLACK,METAL,handset,key,knob,lever,mushroom,round,slip} from './fittings.js'
import {consoles} from './knees.js'
import {legend} from './legends.js'
import {paddles} from './switches.js'

/** The wheel of the power controller, with its spinner. */
export function wheel(kit:CabKit,tall?:Matrix4){
  const spinner=2.15,grip:Point=[.092*Math.cos(spinner),.092*Math.sin(spinner),.052+.03]
  kit.control('lever',{pivot:[0,0,0],axis:[0,0,1],swing:-1.52,grip,tall},()=>kit.on([0,0,.052],0,()=>{
    const r=.098,thick=.0105,n=40
    kit.use(BLACK,SMOOTH,.8)
    kit.sheet(11,n+1,(i,j)=>{
      const a=j*2*Math.PI/n,b=-i*Math.PI/5,far=r+thick*Math.cos(b)
      return [far*Math.cos(a),far*Math.sin(a),thick*Math.sin(b)]
    })
    for(const a of [.5,.5+Math.PI*2/3,.5+Math.PI*4/3])kit.tube([[0,0,0],[.09*Math.cos(a),.09*Math.sin(a),0]],.007,10)
    kit.turned([[.021,-.008,.5],[.021,.006],[.018,.0095],[.0003,.0105]])
    kit.on([r*Math.cos(.35),r*Math.sin(.35),0],0,()=>kit.rest('wheel',-.55))
    kit.on([grip[0],grip[1],.008],0,()=>kit.turned([[.008,0,.5],[.008,.006],[.0135,.014],[.0148,.03],[.0132,.042],[.008,.0475],[.0003,.049]],16))
  }),()=>{
    kit.use(METAL,STEEL,.6)
    kit.turned([[.034,0,.5],[.034,.012],[.022,.018,.6],[.014,.022],[.014,.05]])
  })
}
/** The controls of the oldest vehicles, with the wheel on the left. */
export function oldWings(kit:CabKit,desk:Bench,colour:number,floor:number){
  const {on}=desk,knees=consoles(kit,desk,colour,floor)
  on(-.62,.5,()=>wheel(kit,knees.frame(-.362,1.085,.12)))
  knees.on(.342,1.085,()=>{
    kit.use(METAL,STEEL,.5)
    kit.block(.17,.2,.003,.0008,.006)
    for(const [i,[action,tone]] of ([['doors',0x4d8f63],['doors',0xb9bdb6],['bell',0xc9b56a]] as const).entries())
      kit.on([(i-1)*.054,.064,.003],0,()=>kit.control(action,{travel:[0,0,-.0035]},()=>round(kit,tone,.017)))
    kit.on([-.054,.004,.003],0,()=>kit.control('reverse',{pivot:[0,0,0],axis:[0,0,1],swing:-1},()=>knob(kit,0,.018)))
    kit.on([0,.004,.003],0,()=>kit.control('wiper',{pivot:[0,0,0],axis:[0,0,1],swing:1},()=>knob(kit,0,.018)))
    kit.on([.054,.004,.003],0,()=>knob(kit,.8,.018))
    kit.on([0,-.058,.003],0,()=>paddles(kit,[.3,-.3,.3,.3]))
  })
  const press=[0,0,-.0035] as const
  on(.485,.7,()=>kit.control('doors',{travel:press},()=>round(kit,0x4d8f63,.0135)))
  on(.535,.7,()=>kit.control('doors',{travel:press},()=>round(kit,0xb9bdb6,.0135)))
  on(.485,.26,()=>kit.control('bell',{travel:press},()=>round(kit,0xc9b56a,.0135)))
  on(.535,.26,()=>kit.control('reverse',{pivot:[0,0,0],axis:[0,0,1],swing:-1},()=>knob(kit,0,.017)))
  on(.51,.48,()=>kit.control('wiper',{pivot:[0,0,0],axis:[0,0,1],swing:1},()=>knob(kit,0,.0135)))
  on(.605,.5,()=>kit.control('emergency',{travel:[0,0,-.005]},()=>mushroom(kit)))
  on(.7,.5,()=>handset(kit,[.045,-.05,-.02]))
}
