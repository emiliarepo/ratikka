import {cabKit,CLOTH,ENAMEL} from '../desk/kit.js'
import {bench,cabinet,panel,seat,surround,type Nose,type Panel,type Skin} from '../desk/console.js'
import {slip,visor} from '../desk/fittings.js'
import {chrome} from '../desk/dials.js'
import {legend} from '../desk/legends.js'
import {cabMesh} from '../desk/trim.js'
import {oldWings} from '../desk/wings.js'
import {FLOOR,RAISED} from './console.js'
import {sm2Interior} from './interior.js'
import {sm2Nose} from './sm2-face.js'

/** The driver sits behind the right-hand window, and closer to it than in a newer train. */
export const ASIDE=.62,BACK=-.13
export const dialPanel:Panel={...panel,w:.25,h:.12,step:.27}
const PAINT=0x7d7866,SHELF=0x474a44
const frame={paint:PAINT,sill:2.13-RAISED,lintel:3.05-RAISED},side=1.5,ceiling=2.68
/** The front is flat and turns round the corner only at its ends. */
const front:Skin=(x,y,inward)=>[x,y,.13*Math.min(1,Math.abs(x)/.95)**2+.093*(Math.max(0,Math.abs(x)-.95)/.445)**2+.022*(y+RAISED-1.6)**2-BACK+inward]
const wall:Skin=(z,y,inward)=>[side-inward,y,z]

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
  cabinet(kit,-side,ASIDE-.8,floor,SHELF)
  const nose:Nose={at:(x,y)=>front(x,y,.06),panes:[side-.02,side,side],foot:frame.sill+.02,side:frame.sill,top:frame.lintel,floor}
  const desk=bench(kit,nose,dialPanel,{desk:SHELF,lining:PAINT,width:.84,aside:ASIDE})
  kit.on([ASIDE,0,0],0,()=>{
    seat(kit,floor)
    chrome(kit,dialPanel)
    const z=front(1.04,2.36,.09)[2]
    kit.on([0,2.43,z],0,()=>visor(kit,.42))
    kit.on([-.28,1.3425,.907],-Math.PI/2+.1,()=>{
      kit.use(0xe9e5d6,CLOTH)
      kit.print(0,0,.09,.066,.001,legend.card)
    })
    kit.on([-.4,1.75,front(.22,1.75,.058)[2]],0,()=>slip(kit,.062,.037,legend.slip))
  })
  oldWings(kit,desk)
  return cabMesh(kit,{rake:.06,bow:.05,width:1.3,foot:frame.sill+.036,top:frame.lintel-.036,side:frame.sill+.036,hood:[desk.cheek,1.57,.77],aside:ASIDE})
}
