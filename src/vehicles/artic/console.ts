import {cabKit,GRAINED,LAMP,RUBBER,SMOOTH,type CabKit} from '../desk/kit.js'
import {LEAN,bench,driverSeat,flanks,header,leftPaper,monitor,panel,pillars,seat,type Nose,type Panel} from '../desk/console.js'
import {BLACK,GREY,MOULDED,PLATE,handset,ignition,key,knob,lever,mushroom,round,runningSheet,slip,small,sticker,tape,toggle} from '../desk/fittings.js'
import {coat,extinguisher,lanyard} from '../desk/belongings.js'
import {coffee,paperCup} from '../desk/cup.js'
import {consoles} from '../desk/knees.js'
import {initialLevel} from '../../render/levels.js'
import {legend,pictogram,type Pictogram,type Word} from '../desk/legends.js'
import {tile} from '../desk/switches.js'
import {cabMesh} from '../desk/trim.js'
import type {Opening} from '../desk/light.js'

/** Between the screens there is room for a column of keys. */
export const articPanel:Panel={...panel,...initialLevel.deep&&{y:1.4795,z:.7851},step:.332}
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

type Desk=ReturnType<typeof bench>
type Push=(action:'doors'|'bell'|'reverse',x:number,v:number,draw:()=>void)=>void
/** Along the face of a wing, in metres. */
const LONG=.2165
/** The switches as they are on Ultra, as many and as small as on a real desk: rows of lit keys below the screens and on both wings, and round buttons,
 * knobs and toggles between them. All that a hand of the driver uses has the place that it has everywhere. */
function denseSwitches(kit:CabKit,desk:Desk,push:Push){
  const row=(names:readonly Pictogram[],colours:Readonly<Partial<Record<Pictogram,number>>>,step:number,draw:(i:number,key:()=>void)=>void,size?:number)=>{
    for(const [i,name] of names.entries())draw((i-(names.length-1)/2)*step,()=>small(kit,name,colours[name],size,colours[name]===undefined?.1:.4))
  }
  const named=(x:number,v:number,below:number,name:Word,w?:number)=>desk.on(x,v-below/LONG,()=>kit.on([0,0,.0005],0,()=>tape(kit,name,w)))
  // The plates below the screens.
  const below=(x:number,draw:()=>void)=>kit.on([x,articPanel.y,articPanel.z],-panel.lean,()=>kit.on([0,-.0918,.0074],0,draw))
  const {step}=articPanel
  below(-step,()=>row(['beam','low','fog','hazard','left','right','defrost','fan','heat','cold','seat'],{hazard:0xb23a26,beam:BLACK,low:BLACK,fog:BLACK},.0226,(x,key)=>kit.on([x,0,0],0,key),.0148))
  below(step,()=>row(['door1','door2','door3','door4','door5','shutAll','ramp','camera','saloon','talk','radio'],{shutAll:red,ramp:0x3b6fae,talk:BLACK,radio:BLACK,camera:BLACK},.0226,(x,key)=>kit.on([x,0,0],0,key),.0148))
  below(0,()=>{
    for(const [i,[colour,name]] of ([[white,'test'],[amber,'sand'],[green,'straight'],[0x5f8fc9,'cabin'],[white,'wash'],[amber,'horn'],[0xc0402c,'stop'],[white,'reset']] as const).entries())kit.on([(i-3.5)*.031,0,0],0,()=>round(kit,colour,.0068,pictogram(name,true)))
  })
  for(const x of [-step/2,step/2])below(x,()=>{for(const [i,lean] of [.95,-.95].entries())kit.on([(i-.5)*.0142,.001,-.0036],0,()=>toggle(kit,lean))})
  // The right wing, from its upper edge down.
  row(['up','down','couple','locked','reset'],{down:BLACK,up:BLACK},.0212,(x,key)=>desk.on(.6+x,.905,key))
  for(const [x,colour,sign,name] of [[.562,green,legend.open,'AUKI'],[.604,amber,undefined,'VARA'],[.646,red,legend.shut,'KIINNI']] as const){
    const draw=()=>round(kit,colour,.0112,sign)
    if(sign)push('doors',x,.71,draw)
    else desk.on(x,.71,draw)
    named(x,.71,.0205,name,.031)
  }
  desk.on(.562,.4,()=>kit.control('wiper',{pivot:[0,0,0],axis:[0,0,1],swing:1},()=>knob(kit,0,.0122)))
  desk.on(.604,.4,()=>knob(kit,.5,.0122))
  named(.562,.4,.0212,'PYYHIN',.031)
  named(.604,.4,.0212,'VALOT',.031)
  desk.on(.657,.4,()=>kit.control('emergency',{travel:[0,0,-.004]},()=>mushroom(kit)))
  row(['straight','bendLeft','bendRight','sand','horn','wash','test','park'],{sand:amber,park:0x3b6fae,horn:BLACK,wash:BLACK,test:BLACK},.0212,(x,key)=>desk.on(.628+x,.125,key))
  for(const [i,lean] of [.9,.9,-.9,.9].entries())desk.on(.79+i*.021,.86,()=>toggle(kit,lean))
  for(const [i,[sign,name]] of ([[legend.bell,'KELLO'],[legend.warn,'TURVA'],[legend.light,'OHJAAMO'],[legend.speak,'KUULUTUS'],[legend.heat,'LÄMMITYS'],[legend.sand,'HIEKKA']] as const).entries()){
    const x=.724+i%3*.034,v=i<3?.42:.62,draw=()=>key(kit,0x26292b,sign,.0205)
    if(i)desk.on(x,v,draw)
    else push('bell',x,v,draw)
    named(x,v,.0172,name,.0275)
  }
  row(['one','two','cabin','fire'],{fire:red},.0212,(x,key)=>desk.on(.778+x,.125,key))
  desk.on(.846,.44,()=>handset(kit,[.02,-.1,-.01]))
  desk.on(.93,.3,()=>ignition(kit))
  desk.on(.93,.7,()=>round(kit,amber,.0105))
  desk.on(.897,.82,()=>sticker(kit,0xc8a02a,legend.warn,.024,.022))
  // The left wing, where the hand on the lever leaves room.
  for(const [x,colour,sign,name] of [[-.722,green,legend.open,'AUKI'],[-.764,amber,undefined,'VARA'],[-.806,red,legend.shut,'KIINNI']] as const){
    const draw=()=>round(kit,colour,.0112,sign)
    if(sign)push('doors',x,.27,draw)
    else desk.on(x,.27,draw)
    named(x,.27,.0205,name,.031)
  }
  for(const [x,turn,name] of [[-.764,-.6,'PESIN'],[-.806,.5,'VALOT']] as const){
    desk.on(x,.62,()=>knob(kit,turn,.0122))
    named(x,.62,.0212,name,.031)
  }
  push('reverse',-.5425,.8,()=>key(kit,0x26292b,legend.turn,.0215))
  named(-.5425,.8,.0178,'SUUNTA',.028)
  for(const [i,name] of (['cabin','talk','horn'] as const).entries())desk.on(-.5425,.605-i*.108,()=>small(kit,name,i===1?0x2d62a8:undefined,.0175,i===1?.4:.1))
  push('bell',-.5425,.205,()=>key(kit,0x26292b,legend.bell,.0215))
  named(-.5425,.205,.0178,'KELLO',.028)
  desk.on(-.88,.55,()=>slip(kit,.062,.037,legend.slip))
}
/** The cab of an Artic or an X34. It ends at `back`, in metres from the tip. The two have the same desk, and `posts` of their own beside the windscreen. */
export function articCab(nose:Nose,opening:Omit<Opening,'foot'|'top'|'side'|'hood'>,back:number,posts:'posts-x54'|'posts-x34'){
  const {deep}=initialLevel,grey=deep?MOULDED:GREY,kit=cabKit(),desk=bench(kit,nose,articPanel,{desk:grey,lining:grey,width:1.05})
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
  const push:Push=(action,x,v,draw)=>desk.on(x,v,()=>kit.control(action,{travel:[0,0,-.0022]},draw))
  for(const x of [-1,1])kit.on([x*articPanel.step/2,articPanel.y,articPanel.z],-panel.lean,()=>column(kit))
  const plate=(x:number,v:number,w:number,h:number)=>desk.on(x,v,()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(w,h,.007,[[0,-.002,.4],[0,.0008],[.0009,.0016]])
  })
  if(deep)denseSwitches(kit,desk,push)
  else{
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
    desk.on(.872,.22,()=>ignition(kit))
    desk.on(.872,.74,()=>round(kit,amber,.0105))
    desk.on(.94,.5,()=>handset(kit,[.045,-.05,-.02]))
    plate(-.537,.48,.043,.118)
    push('reverse',-.537,.7,()=>key(kit,0x26292b,legend.turn,.027))
    push('bell',-.537,.26,()=>key(kit,0x26292b,legend.bell,.027))
    desk.on(-.88,.55,()=>slip(kit,.062,.037,legend.slip))
  }
  const knees=consoles(kit,desk,grey,nose.floor)
  kit.on(desk.place(-.644,.42),-LEAN*.94,()=>kit.control('lever',{pivot:[0,0,-.05],swing:-.35,grip:[0,0,.125],girth:.0205,tall:knees.frame(-.345,1.06,.1,.06)},()=>lever(kit,.125),
    // The scale beside the slot of the lever.
    ()=>kit.on([.062,.017,deep?.0045:.0014],deep?0:-.067,()=>{
      kit.use(deep?PLATE:BLACK,GRAINED)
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
  coffee(kit,paperCup,deep?desk.spot(.722,.895):desk.spot(.706,.9),{at:[.085,1.3438,.907],slope:.1},.5)
  kit.on([.36,1.345,.95],-Math.PI/2+.05,()=>kit.rest('desk',.12))
  // The running sheet lies on a mat on the ledge below the screens.
  kit.on([0,1.3422,.907],-Math.PI/2+.1,()=>{
    kit.use(BLACK,RUBBER)
    kit.block(.62,.076,.0016,.0005,.004)
    kit.on([-.06,0,.0016],0,()=>runningSheet(kit))
  })
  if(deep)leftPaper(kit)
  return cabMesh(kit,{...opening,foot:nose.foot,top:nose.top,side:nose.side,hood:[desk.cheek,1.57,.77],paper:deep},undefined,{name:'desk-artic',parts:['desk',posts],glass:nose})
}
