import type {MetroStock} from '../metro-stock.js'
import {complete,type Work as StepWork} from '../../core/works.js'
import {coffee,mug,paperCup,type Vessel} from '../desk/cup.js'
import {BLACK,bezel,handset,key,mushroom,runningSheet,screw} from '../desk/fittings.js'
import {CLOTH,ENAMEL,GRAINED,SMOOTH,type CabKit} from '../desk/kit.js'
import {legend,type Word} from '../desk/legends.js'
import type {DeskAction} from '../desk/parts.js'
import {AMBER,BLUE,DARK,GREEN,IVORY,RED,WHITE,YELLOW,controller,gauge,gooseneck,lamps,lock,loop,outline,paddles,quadrant,ringed,selector,speaker,tablet,word} from '../desk/switches.js'
import type {Desk} from '../desk/well.js'

const press=[0,0,-.0035] as const
type Colours=readonly number[]
type Work=Partial<Record<string,DeskAction>>
/** A button with its name below it. What it does in the game, if anything, is `action`. */
function button(kit:CabKit,action:DeskAction|undefined,draw:()=>void){
  if(action)kit.control(action,{travel:press},draw)
  else draw()
}
const emergency=(kit:CabKit)=>kit.control('emergency',{travel:[0,0,-.004]},()=>mushroom(kit))
const PLATE=0x181a1c,THICK=.0026
/** A plate of its own on the panel, with a screw in every corner. */
function plate(kit:CabKit,desk:Desk,u:number,w:number){
  desk.on(u,desk.middle,()=>{
    kit.use(PLATE,SMOOTH,.25)
    kit.block(w,.17,THICK,.0008,.004)
    for(const s of [-1,1])for(const t of [-1,1])kit.on([s*(w/2-.007),t*.078,THICK],0,()=>screw(kit))
  })
}
/** A place on such a plate. */
const onPlate=(kit:CabKit,desk:Desk,u:number,h:number,draw:()=>void)=>desk.on(u,h,()=>kit.on([0,0,THICK],0,draw))
/** A name in the plate below a switch. */
function named(kit:CabKit,name:Word,w=.032){
  kit.use(PLATE,SMOOTH,.25)
  word(kit,0,-.0245,name,w)
}
/** Buttons above each other on a plate, by the height of the highest. */
function bank(kit:CabKit,desk:Desk,u:number,colours:Colours,names:readonly Word[],work:Work={}){
  for(const [i,colour] of colours.entries())onPlate(kit,desk,u,.15-i*.052,()=>{
    button(kit,work[i],()=>ringed(kit,colour,.0115))
    named(kit,names[i])
  })
}

/** The oldest trains, after a photograph: a black desk with paddles on steel plates, a field of small amber lamps, five ringed buttons and the controller on
 * its own grey box. The square keys, the gauges over the cabinet and the ivory grip are what the desk had in the game before. */
function* m100(kit:CabKit,desk:Desk):StepWork{
  const {aside}=desk,colours=[IVORY,0x24221f,GREEN,AMBER,RED]
  plate(kit,desk,.555,.115)
  bank(kit,desk,.53,[WHITE,DARK,GREEN],['AJOVALOT','OVET','KELLO'],{1:'doors',2:'bell'})
  bank(kit,desk,.58,[GREEN,RED,RED],['VALOT','SEIS','JARRU'])
  plate(kit,desk,.7,.15)
  for(let i=0;i<4;i++)onPlate(kit,desk,.7,.16-i*.024,()=>lamps(kit,[AMBER,AMBER,AMBER,AMBER],.028,i===1?.9:.12))
  onPlate(kit,desk,.675,.035,()=>selector(kit,.5))
  onPlate(kit,desk,.73,.035,()=>lock(kit))
  yield
  plate(kit,desk,-.555,.115)
  bank(kit,desk,-.53,[AMBER,IVORY,RED],['VETO','VIRTA','TURVA'])
  bank(kit,desk,-.58,[AMBER,DARK,GREEN],['HIEKKA','PYYHIN','RADIO'])
  desk.on(-.685,desk.middle,()=>speaker(kit,.11))
  yield
  // The shelf.
  for(let i=0;i<10;i++)for(let j=0;j<2;j++)desk.flat(-.29+i*.05,.9+j*.05,()=>{
    const work:Work={'5 0':'doors','6 0':'doors','4 0':'bell','3 0':'reverse'}
    button(kit,work[i+' '+j],()=>key(kit,colours[(j*2+i)%5],undefined,.026))
  })
  yield
  for(const [x,z,leans] of [[-.52,.92,[.3,-.3,.3]],[-.4,1.01,[-.3,.3]],[-.24,1.03,[.3,.3,-.3]],[-.03,1.03,[-.3,.3]],[.13,1.03,[.3,-.3]],[.62,.93,[.3,.3]]] as const)
    desk.flat(x,z,()=>paddles(kit,leans))
  desk.flat(-.5,1.03,()=>ringed(kit,RED,.012))
  desk.flat(.27,1.03,()=>lock(kit))
  desk.flat(.27,.9,()=>emergency(kit))
  desk.flat(.42,.985,()=>{
    kit.use(0x858b80,ENAMEL,.7)
    kit.block(.15,.27,.014,.004,.012)
    kit.on([0,0,.014],0,()=>{
      quadrant(kit,.09,.22)
      controller(kit,0xc2bbb2)
    })
  })
  desk.flat(.62,1.03,()=>{
    kit.use(0x74797a,GRAINED,.7)
    kit.block(.07,.055,.0026,.0006,.002)
    selector(kit,.8)
  })
  yield
  for(const x of [.24,.42])kit.on([aside+desk.half+x,1.55,.79],-.32,()=>gauge(kit,.078))
  kit.on([aside-.66,1.574,.72],-Math.PI/2,()=>gooseneck(kit,[.13,-.14,.19]))
  desk.flat(-.325,1.165,()=>kit.rest('desk'))
}

/** The horseshoe: round buttons in two rows that follow the edge, banks beside the screens, the controller on the right. No photograph of it was found. */
function* m200(kit:CabKit,desk:Desk):StepWork{
  const colours=[YELLOW,0xd8b63a,BLUE,DARK,RED]
  plate(kit,desk,-.52,.062)
  bank(kit,desk,-.52,[YELLOW,YELLOW,BLUE],['VETO','VIRTA','VARA'])
  plate(kit,desk,.555,.115)
  bank(kit,desk,.53,[YELLOW,BLUE,DARK],['OVET','PYYHIN','PESIN'],{0:'doors'})
  bank(kit,desk,.58,[BLUE,DARK,RED],['VALOT','LÄMMITYS','JARRU'])
  desk.on(-.65,desk.middle,()=>speaker(kit,.11))
  desk.on(.685,desk.middle+.03,()=>selector(kit,-.6,.014))
  desk.on(.685,desk.middle-.04,()=>lock(kit))
  yield
  const work:Work={'6 0':'doors','5 0':'doors','4 0':'bell','3 1':'reverse'}
  for(let i=0;i<10;i++){
    if(i===5)yield
    for(let j=0;j<2;j++){
      const a=(i-4.5)*.105
      desk.flat(1.06*Math.sin(a),.905+j*.058+.55*(1-Math.cos(a)),()=>button(kit,work[i+' '+j],()=>ringed(kit,colours[(j*2+i)%5],.0145)))
    }
  }
  yield
  desk.flat(.1,1.035,()=>emergency(kit))
  desk.flat(-.1,1.03,()=>runningSheet(kit,.14,.062))
  desk.flat(.36,1.03,()=>{
    quadrant(kit,.112,.2)
    controller(kit,0x9ebdce)
  })
  desk.flat(-.62,1.02,()=>handset(kit,[-.05,-.05,-.02]))
  desk.flat(-.3,1.11,()=>kit.rest('desk'))
}

/** After photographs of the real desk: the field with three groups of buttons, the controller with its ball between two cheeks, nine more buttons beside
 * the screens, and a tablet on the pale cowl. */
function* m300(kit:CabKit,desk:Desk):StepWork{
  desk.on(-.53,desk.middle,()=>speaker(kit,.1))
  desk.on(-.53,desk.middle+.068,()=>{
    kit.use(BLACK,SMOOTH)
    word(kit,0,0,'309-D',.04)
  })
  desk.on(-.685,desk.middle,()=>handset(kit,[-.05,-.05,-.02]))
  plate(kit,desk,.562,.17)
  const nine=[RED,YELLOW,YELLOW,RED,YELLOW,YELLOW,0,YELLOW,0],names:readonly Word[]=['HÄTÄSEIS','OVET','VALOT','SEIS','KULKU','VIRTA','VARA','TESTI','PESIN']
  for(const [i,colour] of nine.entries())onPlate(kit,desk,.51+i%3*.052,.15-Math.floor(i/3)*.052,()=>{
    if(!colour)selector(kit,.4-i*.1,.0115)
    else button(kit,i===1?'doors':undefined,()=>ringed(kit,colour,i?.0115:.0145))
    named(kit,names[i])
  })
  plate(kit,desk,.735,.16)
  onPlate(kit,desk,.735,.155,()=>lamps(kit,[0xe8ecdb,0x68b145,RED,YELLOW],.032))
  onPlate(kit,desk,.7,.08,()=>selector(kit,-.6,.014))
  onPlate(kit,desk,.775,.08,()=>emergency(kit))
  yield
  // The field on the shelf.
  const work:Work={'2 0':'bell','5 1':'reverse','4 2':'doors'}
  const field=[[GREEN,YELLOW,YELLOW,DARK,YELLOW,YELLOW,YELLOW,DARK],[YELLOW,YELLOW,YELLOW,0,YELLOW,0,0,BLUE],[RED,0,-1,-1,RED,-1,0]] as const
  const said:readonly (readonly Word[])[]=[['KUULUTUS','RADIO','OHJAAMO','VIRVE','ÄÄNIMERKKI','KELLO','VALOT','VIRVE'],['VALOT','AJOVALOT','PESIN','PYYHIN','LÄMMITYS','LÄMMITYS','OHJAAMO','TURVA'],['KISKOJARRU','OVET','VARA','VARA','KIINNI','VARA','OVET']]
  desk.flat(-.31,.978,()=>{
    kit.use(0x191b1d,SMOOTH,.4)
    kit.block(.62,.205,.003,.001,.005)
    for(const s of [-1,1])for(const t of [-1,1])kit.on([s*.298,t*.092,.003],0,()=>screw(kit))
    kit.on([-.162,.0635,.003],0,()=>outline(kit,.27,.062))
    kit.on([-.02,-.062,.003],0,()=>outline(kit,.4,.062))
  })
  for(const [j,row] of field.entries()){
    yield
    desk.flat(-.31,.978,()=>{
      for(const [i,colour] of row.entries())if(colour>=0)kit.on([-.262+i*.0745,.07-j*.0635,.003],0,()=>{
        button(kit,work[i+' '+j],()=>colour?ringed(kit,colour,.0135):selector(kit,i%2?.5:-.3,.0135))
        kit.use(0x191b1d,SMOOTH,.4)
        word(kit,0,-.028,said[j][i],.036)
      })
    })
  }
  yield
  desk.flat(.13,.985,()=>{
    kit.use(0x191b1d,SMOOTH,.4)
    kit.block(.2,.205,.003,.001,.005)
    kit.on([-.012,0,.003],0,()=>{
      quadrant(kit,.112,.2)
      kit.on([0,-.04,0],0,()=>controller(kit))
    })
    for(const [y,name] of [[.07,'VETO'],[-.07,'JARRU']] as const)word(kit,.074,y,name,.032)
  })
  desk.flat(.27,1.04,()=>lock(kit))
  desk.flat(.335,.985,()=>loop(kit,.12))
  desk.flat(.42,.93,()=>selector(kit,.9,.015))
  desk.flat(.52,.985,()=>{
    kit.use(BLACK,SMOOTH,.5)
    kit.block(.03,.09,.036,.004)
    kit.on([0,.03,.034],0,()=>kit.block(.076,.026,.018,.004))
  })
  desk.flat(.62,.985,()=>loop(kit,.12))
  // A yellow rail before the knees.
  kit.use(0xd99a1c,ENAMEL,.5)
  kit.tube([[-.6,1.345,1.11],[-.6,1.345,1.15],[-.57,1.345,1.165],[-.3,1.345,1.166],[-.03,1.345,1.165],[0,1.345,1.15],[0,1.345,1.11]],.0125,12)
  kit.on([-.33,1.345,1.166],-Math.PI/2+.1,()=>kit.rest('rail'))
  kit.on([-.14,1.602,.735],-.35,()=>tablet(kit,.19,.075))
}
type Place=readonly [x:number,z:number]
/** Where there is room for a cup between the switches. */
const cups:Record<MetroStock,readonly [vessel:Vessel,wide:Place,tall?:Place]>={M100:[mug,[-.41,.93],[-.128,1.04]],M200:[paperCup,[.21,1.05]],M300:[paperCup,[.265,.978]]}
const layouts:Record<MetroStock,(kit:CabKit,desk:Desk)=>StepWork>={M100:m100,M200:m200,M300:m300}
export function* metroControlsSteps(stock:MetroStock,kit:CabKit,desk:Desk,{w,h,step}:{w:number;h:number;step:number}):StepWork{
  for(const u of [-step,0,step])desk.on(u,desk.middle,()=>{
    bezel(kit,w,h)
    for(const s of [-1,1])kit.on([s*(w/2+.0065),-h/2-.0065,.0056],0,()=>screw(kit))
  })
  yield
  yield* layouts[stock](kit,desk)
  yield
  const [vessel,wide,tall]=cups[stock]
  coffee(kit,vessel,desk.spot(...wide),tall&&desk.spot(...tall),.7)
}
export function metroControls(stock:MetroStock,kit:CabKit,desk:Desk,panel:{w:number;h:number;step:number}){
  complete(metroControlsSteps(stock,kit,desk,panel))
}
