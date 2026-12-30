import {cabKit,GRAINED,LAMP,RUBBER,SMOOTH,type CabKit} from '../desk/kit.js'
import {LEAN,bench,driverSeat,flanks,header,monitor,panel,pillars,seat,type Nose,type Panel} from '../desk/console.js'
import {BLACK,GREY,handset,ignition,key,knob,lever,mushroom,round,runningSheet,slip,tape} from '../desk/fittings.js'
import {coat,extinguisher,lanyard} from '../desk/belongings.js'
import {coffee,paperCup} from '../desk/cup.js'
import {consoles} from '../desk/knees.js'
import {initialLevel} from '../../render/levels.js'
import {legend,type Word} from '../desk/legends.js'
import {tile} from '../desk/switches.js'
import {cabMesh} from '../desk/trim.js'
import type {Opening} from '../desk/light.js'

/** Between the screens there is room for a column of keys. */
export const articPanel:Panel={...panel,step:.332}
const white=0xb9bdb6,green=0x2f9a5e,amber=0xc98a22,red=0xa5281c
/** The five keys beside a screen: more, less, pause, and the doors shut and open. */
function column(kit:CabKit){
  const bar=(w:number,h:number,x=0)=>kit.on([x,0,.0082],0,()=>{
    kit.use(BLACK,SMOOTH)
    kit.block(w,h,.0013,.0003)
  })
  for(const [i,colour] of [white,0x646b6d,amber,0x646b6d,green].entries())kit.on([0,.0525-i*.02625,0],0,()=>{
    tile(kit,colour,undefined,.02,.019,i%2?.25:.55)
    if(i<2)bar(.01,.0022)
    if(i===0)bar(.0022,.01)
    if(i===2)for(const s of [-1,1])bar(.0024,.01,s*.003)
    if(i>2){
      kit.use(colour,LAMP,.5)
      kit.print(0,0,.0165,.0165,.0094,i===3?legend.shut:legend.open)
    }
  })
}

/** The cab of an Artic or an X34. It ends at `back`, in metres from the tip. The two have the same desk, and `posts` of their own beside the windscreen. */
export function articCab(nose:Nose,opening:Omit<Opening,'foot'|'top'|'side'|'hood'>,back:number,posts:'posts-x54'|'posts-x34'){
  const kit=cabKit(),desk=bench(kit,nose,articPanel,{desk:GREY,lining:GREY,width:1.05})
  const covers=pillars(kit,nose),walls=flanks(kit,nose,back)
  header(kit,nose,back)
  const [x0,,z0]=nose.at(nose.panes[0],1.72)
  monitor(kit,x0-.085,1.72,z0+.1,driverSeat.z)
  seat(kit,nose.floor)
  walls.on(.7,nose.floor+.36,()=>extinguisher(kit))
  kit.mirror(()=>{
    covers.hang(()=>lanyard(kit),[1.84,.2])
    walls.door(2.12,()=>coat(kit,0x1b2433))
  })
  const push=(action:'doors'|'bell'|'reverse',x:number,v:number,draw:()=>void)=>desk.on(x,v,()=>kit.control(action,{travel:[0,0,-.0022]},draw))
  for(const x of [-1,1])kit.on([x*articPanel.step/2,panel.y,panel.z],-panel.lean,()=>column(kit))
  const plate=(x:number,v:number,w:number,h:number)=>desk.on(x,v,()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(w,h,.007,[[0,-.002,.4],[0,.0008],[.0009,.0016]])
  })
  // The doors of each side have their round buttons, and two knobs beside them. On the right the hand on the buttons is in sight, on the left the lever is in the way.
  for(const [side,near,doors,knobs] of [[1,.562,.72,.25],[-1,.722,.27,.75]] as const){
    push('doors',side*near,doors,()=>round(kit,green,.0135,legend.open))
    desk.on(side*(near+.043),doors,()=>{
      round(kit,amber,.0135)
      kit.use(BLACK,SMOOTH)
      kit.on([0,0,.0078],0,()=>kit.block(.013,.0028,.0022,.0004))
    })
    push('doors',side*(near+.086),doors,()=>round(kit,red,.0135,legend.shut))
    for(const [i,turn] of [0,.5].entries())desk.on(side*(near-.005+i*.052),knobs,()=>{
      if(side>0&&!i)kit.control('wiper',{pivot:[0,0,0],axis:[0,0,1],swing:1},()=>knob(kit,0))
      else knob(kit,side*(turn||-.6))
    })
  }
  desk.on(.688,.5,()=>kit.control('emergency',{travel:[0,0,-.004]},()=>mushroom(kit)))
  plate(.785,.25,.12,.08)
  push('bell',.747,.14,()=>key(kit,0x26292b,legend.bell,.027))
  for(const [x,v,sign] of [[.747,.36,legend.speak],[.785,.14,legend.warn],[.785,.36,legend.heat],[.823,.14,legend.light],[.823,.36,legend.sand]] as const)
    desk.on(x,v,()=>key(kit,0x26292b,sign,.027))
  // On Ultra the eye can read what the switches do.
  const LONG=.2165,named=(x:number,v:number,below:number,name:Word,w?:number)=>{if(initialLevel.deep)desk.on(x,v-below/LONG,()=>kit.on([0,0,.0019],0,()=>tape(kit,name,w)))}
  for(const [x,v,name] of [[.747,.14,'KELLO'],[.747,.36,'KUULUTUS'],[.785,.14,'TURVA'],[.785,.36,'LÄMMITYS'],[.823,.14,'OHJAAMO'],[.823,.36,'HIEKKA'],[-.537,.7,'SUUNTA'],[-.537,.26,'KELLO']] as const)named(x,v,.0212,name,.03)
  for(const [x,v,name] of [[.562,.72,'AUKI'],[.648,.72,'KIINNI'],[.557,.25,'PYYHIN'],[.609,.25,'VALOT'],[-.722,.27,'AUKI'],[-.808,.27,'KIINNI'],[-.717,.75,'VALOT'],[-.769,.75,'PESIN']] as const)named(x,v,.0262,name)
  desk.on(.872,.22,()=>ignition(kit))
  desk.on(.872,.74,()=>round(kit,amber,.0105))
  desk.on(.94,.5,()=>handset(kit,[.045,-.05,-.02]))
  plate(-.537,.48,.043,.118)
  push('reverse',-.537,.7,()=>key(kit,0x26292b,legend.turn,.027))
  push('bell',-.537,.26,()=>key(kit,0x26292b,legend.bell,.027))
  desk.on(-.88,.55,()=>slip(kit,.062,.037,legend.slip))
  const knees=consoles(kit,desk,GREY,nose.floor)
  kit.on(desk.place(-.644,.42),-LEAN*.94,()=>kit.control('lever',{pivot:[0,0,-.05],swing:-.35,grip:[0,0,.125],tall:knees.frame(-.345,1.06,.1,.06)},()=>lever(kit,.125),
    // The scale beside the slot of the lever.
    ()=>kit.on([.062,.017,initialLevel.deep?.0042:.0014],-.067,()=>{
      kit.use(BLACK,GRAINED)
      kit.print(0,0,.032,.1,.0006,legend.scale)
    },.237)),.1)
  // The arm lies on a pad on the left, behind a row of keys. On the right the keys for the stops are within reach of the hand.
  knees.on(-.34,1.165,()=>{
    kit.use(BLACK,RUBBER,.5)
    kit.block(.17,.28,.0035,.0012,.012)
  })
  for(const [i,sign] of [legend.warn,legend.heat,legend.speak].entries())knees.on(-.395+i*.055,.985,()=>key(kit,0x26292b,sign,.036))
  knees.on(.342,1.085,()=>{
    kit.use(BLACK,SMOOTH)
    kit.block(.178,.235,.003,.0008,.007)
    const reach=(i:number,j:number,draw:()=>void,action?:'doors'|'bell'|'reverse')=>kit.on([(i-1)*.055,(1.5-j)*.055,.003],0,()=>action?kit.control(action,{travel:[0,0,-.0022]},draw):draw())
    reach(0,0,()=>round(kit,green,.017,legend.open),'doors')
    reach(1,0,()=>round(kit,amber,.017))
    reach(2,0,()=>round(kit,red,.017,legend.shut),'doors')
    reach(0,1,()=>key(kit,0x26292b,legend.bell,.036),'bell')
    reach(1,1,()=>key(kit,0x26292b,legend.turn,.036),'reverse')
    reach(2,1,()=>key(kit,0x26292b,legend.sand,.036))
    reach(0,2,()=>kit.control('wiper',{pivot:[0,0,0],axis:[0,0,1],swing:1},()=>knob(kit,0,.0175)))
    reach(1,2,()=>knob(kit,.4,.0175))
    reach(2,2,()=>key(kit,0x26292b,legend.light,.036))
    for(const [i,colour] of [white,amber,white].entries())reach(i,3,()=>key(kit,colour,undefined,.034))
  })
  coffee(kit,paperCup,desk.spot(.706,.9),{at:[.085,1.3438,.907],slope:.1},.5)
  kit.on([.36,1.345,.95],-Math.PI/2+.05,()=>kit.rest('desk',.12))
  // The running sheet lies on a mat on the ledge below the screens.
  kit.on([0,1.3422,.907],-Math.PI/2+.1,()=>{
    kit.use(BLACK,RUBBER)
    kit.block(.62,.076,.0016,.0005,.004)
    kit.on([-.06,0,.0016],0,()=>runningSheet(kit))
  })
  return cabMesh(kit,{...opening,foot:nose.foot,top:nose.top,side:nose.side,hood:[desk.cheek,1.57,.77]},undefined,{name:'desk-artic',parts:['desk',posts]})
}
