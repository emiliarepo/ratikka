import {cabKit,CLOTH,ENAMEL,RUBBER,SMOOTH,STEEL,type CabKit} from '../desk/kit.js'
import {bench,panel,seat,surround,type Nose,type Panel,type Skin} from '../desk/console.js'
import {BLACK,METAL,handset,knob,mushroom,rim,round,slip} from '../desk/fittings.js'
import {legend} from '../desk/legends.js'
import {HIGH,WIDE} from '../desk/screens.js'
import {cabMesh} from '../desk/trim.js'
import {FLOOR,RAISED} from './console.js'
import {sm2Interior} from './interior.js'
import {sm2Nose} from './sm2-face.js'

/** The driver sits behind the right-hand window, and closer to it than in a newer train. */
export const ASIDE=.62,BACK=-.13
export const dialPanel:Panel={...panel,w:.25,h:.12,step:.27}
/** The dials, by their middle and radius in the drawing. */
export const dials=[[108,96,82],[292,96,82],[600,96,90]] as const
const PAINT=0x7d7866,SHELF=0x474a44
const frame={paint:PAINT,sill:2.13-RAISED,lintel:3.05-RAISED},side=1.5,ceiling=2.68
/** The front is flat and turns round the corner only at its ends. */
const front:Skin=(x,y,inward)=>[x,y,.13*Math.min(1,Math.abs(x)/.95)**2+.093*(Math.max(0,Math.abs(x)-.95)/.445)**2+.022*(y+RAISED-1.6)**2-BACK+inward]
const wall:Skin=(z,y,inward)=>[side-inward,y,z]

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
export function sm2Cab(){
  const kit=cabKit(),floor=FLOOR-RAISED,back=sm2Interior.cabDepth-(sm2Interior.half-sm2Nose.tip)-BACK-.06
  surround(kit,frame,front,-.128,.128,[.095,.095,.1,.3])
  kit.both(()=>{
    surround(kit,frame,front,.312,1.39,[.095,.13,.1,.3])
    // The driver's window, in a wall that goes on to the partition.
    surround(kit,frame,wall,.98-BACK,1.78-BACK,[.76,back-1.78+BACK,frame.sill+.036-floor,.32])
  })
  kit.use(0x9b9684,ENAMEL)
  kit.sheet(2,2,(i,j)=>[(i*2-1)*(side+.02),ceiling,j?back:0,.8])
  // Beside the desk a painted cabinet runs along the wall, with a shelf of rubber.
  const rows=[[floor,.47,.35],[1.28,.47,.7],[1.296,.468,1,.8],[1.306,.455,1,.6],[1.31,.42],[1.33,.3,.5],[frame.sill+.02,.24,.4]] as const
  kit.use(SHELF,ENAMEL)
  kit.sheet(2,rows.length,(i,j)=>[i?-.18:-side,...rows[j]])
  kit.use(BLACK,RUBBER)
  kit.on([-.86,1.317,.3],-Math.PI/2-.04,()=>kit.block(1.1,.2,.004,.001,.02))
  const flat:Nose={at:(x,y)=>[x,y,front(x+ASIDE,y,.05)[2]],panes:[.83,.83,.83],foot:frame.sill+.02,side:frame.sill,top:frame.lintel,floor}
  let cheek=0
  kit.on([ASIDE,0,0],0,()=>{
    const desk=bench(kit,flat,dialPanel,{desk:SHELF,lining:PAINT,width:.84})
    ;({cheek}=desk)
    seat(kit,floor)
    // Chrome around the dials, and a visor of dark board on two pins.
    const scale=3*dialPanel.w/WIDE
    kit.on([0,dialPanel.y,dialPanel.z],-dialPanel.lean,()=>{
      for(const [x,y,r] of dials){
        const i=Math.floor(x*3/WIDE)
        kit.on([(i-1)*dialPanel.step+(x-(i+.5)*WIDE/3)*scale,(HIGH/2-y)*scale,.001],0,()=>rim(kit,r*scale))
      }
    })
    const z=front(1.04,2.36,.09)[2]
    kit.use(BLACK,CLOTH)
    kit.sheet(2,3,(i,j)=>[(i*2-1)*.42,[2.27,2.275,2.43][j],z+[.05,.045,0][j],[.6,.9,1][j]])
    kit.use(BLACK,SMOOTH)
    kit.tube([[-.42,2.27,z+.05],[.42,2.27,z+.05]],.006,8)
    desk.on(-.62,.5,()=>wheel(kit))
    const press=[0,0,-.0035] as const
    desk.on(.485,.7,()=>kit.control('doors',{travel:press},()=>round(kit,0x4d8f63,.0135)))
    desk.on(.535,.7,()=>kit.control('doors',{travel:press},()=>round(kit,0xb9bdb6,.0135)))
    desk.on(.485,.26,()=>kit.control('bell',{travel:press},()=>round(kit,0xc9b56a,.0135)))
    desk.on(.535,.26,()=>kit.control('reverse',{pivot:[0,0,0],axis:[0,0,1],swing:-1},()=>knob(kit,0,.017)))
    desk.on(.605,.5,()=>kit.control('emergency',{travel:[0,0,-.005]},()=>mushroom(kit)))
    desk.on(.7,.5,()=>handset(kit,[.045,-.05,-.02]))
    kit.on([-.28,1.3425,.907],-Math.PI/2+.1,()=>{
      kit.use(0xe9e5d6,CLOTH)
      kit.print(0,0,.09,.066,.001,legend.card)
    })
    kit.on([-.4,1.75,front(.22,1.75,.0535)[2]],0,()=>slip(kit,.062,.037,legend.slip))
  })
  return cabMesh(kit,{rake:.06,bow:.05,width:1.3,foot:frame.sill+.036,top:frame.lintel-.036,side:frame.sill+.036,hood:[cheek+ASIDE,1.57,.77]})
}
