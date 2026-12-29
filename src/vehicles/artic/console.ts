import {cabKit,CLOTH,GRAINED,SMOOTH,STEEL,type Point} from '../desk/kit.js'
import {LEAN,bench,driverSeat,flanks,header,monitor,panel,pillars,seat,type Nose} from '../desk/console.js'
import {BLACK,GREY,METAL,cup,handset,ignition,key,knob,lever,mushroom,round,slip} from '../desk/fittings.js'
import {legend} from '../desk/legends.js'
import {cabMesh,type Opening} from '../desk/trim.js'

/** The cab of an Artic. It ends at `back`, in metres from the tip. */
export function articCab(nose:Nose,opening:Omit<Opening,'foot'|'top'|'side'|'hood'>,back:number){
  const kit=cabKit(),desk=bench(kit,nose,panel,{desk:GREY,lining:GREY,width:1.05})
  pillars(kit,nose)
  flanks(kit,nose,back)
  header(kit,nose,back)
  const [x0,,z0]=nose.at(nose.panes[0],1.72)
  monitor(kit,x0-.085,1.72,z0+.1,driverSeat.z)
  seat(kit,nose.floor)
  const press:Point=[0,-.0022*Math.sin(LEAN),-.0022*Math.cos(LEAN)]
  const push=(action:'doors'|'bell'|'reverse',x:number,v:number,draw:()=>void)=>kit.control(action,{travel:press},()=>desk.on(x,v,draw))
  const white=0xb9bdb6,green=0x2f9a5e,amber=0xc98a22
  const plate=(x:number,w:number)=>desk.on(x,.48,()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(w,.118,.007,[[0,-.002,.4],[0,.0008],[.0009,.0016]])
  })
  plate(.578,.196)
  plate(-.505,.043)
  push('doors',.505,.7,()=>key(kit,green,legend.open,.027))
  push('doors',.543,.7,()=>key(kit,white,legend.shut,.027))
  push('bell',.505,.26,()=>key(kit,0x26292b,legend.bell,.027))
  for(const [x,v,colour,sign] of [[.543,.26,0x26292b,legend.warn],[.581,.7,0x26292b,legend.speak],[.581,.26,0x26292b,legend.light],[.619,.7,0x26292b,legend.heat],[.619,.26,0x26292b,legend.sand]] as const)
    desk.on(x,v,()=>key(kit,colour,sign,.027))
  desk.on(.668,.68,()=>knob(kit,-.6))
  desk.on(.668,.22,()=>ignition(kit))
  kit.control('emergency',{travel:[0,-.004*Math.sin(LEAN),-.004*Math.cos(LEAN)]},()=>desk.on(.735,.5,()=>mushroom(kit)))
  desk.on(.79,.24,()=>round(kit,amber,.0105))
  desk.on(.79,.55,()=>slip(kit,.062,.037,legend.slip))
  desk.on(.88,.5,()=>handset(kit,[.045,-.05,-.02]))
  push('reverse',-.505,.7,()=>key(kit,0x26292b,legend.turn,.027))
  push('bell',-.505,.26,()=>key(kit,0x26292b,legend.bell,.027))
  desk.on(-.7,.72,()=>knob(kit,.4))
  desk.on(-.7,.24,()=>round(kit,green,.0105))
  desk.on(-.75,.72,()=>knob(kit,-.9))
  // The scale beside the slot of the lever.
  desk.on(-.553,.5,()=>{
    kit.use(BLACK,GRAINED)
    kit.print(0,0,.032,.1,.0006,legend.scale)
  })
  const foot=desk.place(-.612,.42)
  kit.control('lever',{pivot:[foot[0],foot[1]-.05,foot[2]-.02],swing:-.35},()=>kit.on(foot,-LEAN*.94,()=>lever(kit,.125),.1))
  kit.on([-.88,1.36,.6],0,()=>cup(kit),.7)
  // The shift card lies on the ledge below the screens.
  kit.on([-.24,1.3425,.907],-Math.PI/2+.1,()=>{
    kit.use(0xe9e5d6,CLOTH)
    kit.print(0,0,.09,.066,.001,legend.card)
    kit.use(METAL,STEEL)
    kit.on([0,.03,.0015],0,()=>kit.block(.026,.007,.0022,.0007))
  })
  return cabMesh(kit,{...opening,foot:nose.foot,top:nose.top,side:nose.side,hood:[desk.cheek,1.57,.77]})
}
