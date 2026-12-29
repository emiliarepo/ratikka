import {initialLevel} from '../../render/levels.js'
import type {TrainStock} from '../train-type.js'
import {coffee,mug,paperCup,type Vessel} from '../desk/cup.js'
import {BLACK,METAL,SEAL,bezel,handset,knob,mushroom,rim,screw,slip} from '../desk/fittings.js'
import {CLOTH,ENAMEL,GRAINED,LAMP,RUBBER,SMOOTH,STEEL,type CabKit} from '../desk/kit.js'
import {legend,type Mark} from '../desk/legends.js'
import type {DeskAction} from '../desk/parts.js'
import {AMBER,BLUE,DARK,GREEN,RED,WHITE,YELLOW,controller,gauge,gooseneck,keyBlock,lampField,lamps,lock,monitorFrame,paddles,quadrant,ringed,selector,sheet,slide,speaker,telephone,tile,word} from '../desk/switches.js'
import type {Desk} from '../desk/well.js'
import {wheel} from '../desk/wings.js'
import {instrumentsOf} from './displays.js'

const press=[0,0,-.0035] as const
const push=(kit:CabKit,action:DeskAction,draw:()=>void)=>kit.control(action,{travel:press},draw)
const emergency=(kit:CabKit)=>kit.control('emergency',{travel:[0,0,-.004]},()=>mushroom(kit))
const reverser=(kit:CabKit)=>kit.control('reverse',{pivot:[0,0,0],axis:[0,0,1],swing:-1},()=>knob(kit,0,.017))
/** The keys that open the doors, ring the bell, and hold and let go of the brake. */
function pair(kit:CabKit,desk:Desk,x:number,z:number,upper:readonly [DeskAction|undefined,number,Mark?],lower:readonly [DeskAction|undefined,number,Mark?]){
  for(const [i,[action,colour,mark]] of [upper,lower].entries())desk.flat(x,z+i*.052,()=>{
    const draw=()=>tile(kit,colour,mark,.045,.036)
    if(action)push(kit,action,draw)
    else draw()
  })
}
/** The black rests for the arms. */
function rests(kit:CabKit,desk:Desk,xs:readonly number[],z:number,w=.13,h=.1){
  for(const x of xs)desk.flat(x,z,()=>{
    kit.use(BLACK,RUBBER,.5)
    kit.block(w,h,.012,.004,.012)
  })
}

/** After a workshop photograph: a pale panel under a strip of signal lamps, fields of lamps at both sides, the wheel over a steel plate, a black
 * receiver, and paddles on the right. */
function sm2(kit:CabKit,desk:Desk){
  for(const s of [-1,1]){
    desk.on(s*.315,.15,()=>lampField(kit,6,3,s<0?[2]:[2,10]))
    for(const up of [1,0])desk.on(s*.198,.1+up*.095,()=>ringed(kit,s*up===1?RED:0x4a1712,.0125,s*up===1?.9:.2,METAL))
  }
  desk.flat(0,.985,()=>{
    kit.use(0x6f7c82,STEEL,.6)
    kit.block(.36,.24,.004,.001,.006)
    for(const s of [-1,1])for(const t of [-1,1])kit.on([s*.17,t*.11,.004],0,()=>screw(kit))
    kit.on([0,-.005,.004],0,()=>{
      kit.fit('lever')
      wheel(kit)
    })
  })
  desk.flat(-.34,.985,()=>handset(kit,[-.05,-.05,-.02]))
  pair(kit,desk,-.225,.875,['bell',AMBER,'I'],['doors',GREEN,'II'])
  desk.flat(-.24,1.02,()=>keyBlock(kit))
  desk.flat(.215,.93,()=>reverser(kit))
  pair(kit,desk,.27,.93,[undefined,WHITE,'I'],[undefined,RED,'I'])
  desk.flat(.345,.94,()=>emergency(kit))
  desk.flat(.345,1.04,()=>paddles(kit,[.3,-.3,.3]))
  desk.flat(.47,1.0,()=>paddles(kit,[-.3,.3,.3,-.3]))
  desk.flat(-.155,.87,()=>gooseneck(kit,[.015,-.09,.085]))
  desk.on(-.46,.155,()=>slip(kit,.062,.037,legend.slip))
}

/** After the photograph from the seat: two screens between amber keys, the round speedometer, a loudspeaker, two air gauges over two rows of buttons, a
 * telephone, three levers with green scales, the cradle of a tablet with its cable, and the controller on its own raised box. */
function sm4(kit:CabKit,desk:Desk){
  const {on,flat}=desk
  on(.152,.195,()=>speaker(kit,.078))
  on(.238,.195,()=>lamps(kit,[0x6a1610,0x6a1610],.03,.35))
  on(.15,.085,()=>{
    kit.use(0x0c0d0e,SMOOTH,.4)
    kit.block(.085,.072,.004,.001,.003)
    kit.use(RED,LAMP,1)
    kit.on([.012,-.008,.004],0,()=>kit.block(.009,.009,.001,.0003))
  })
  on(.243,.1,()=>gauge(kit,.026))
  on(.326,.13,()=>telephone(kit))
  // Broad pale rings above, plain lit buttons below them.
  for(const [i,colour] of [RED,RED,RED,AMBER].entries())on(.4+i*.054,.128,()=>ringed(kit,colour,.0105,.7))
  for(const [i,colour] of [AMBER,RED,GREEN,RED].entries())on(.385+i*.054,.075,()=>ringed(kit,colour,.0115,.75,BLACK))
  on(.625,.2,()=>knob(kit,.4,.012))
  on(.625,.07,()=>knob(kit,-.6,.012))
  on(.51,.025,()=>slip(kit,.062,.026,legend.slip))
  // The left console: three levers, small paddles and a lock on a dark plate.
  flat(-.4,.93,()=>{
    kit.use(0x24282b,GRAINED,.6)
    kit.block(.42,.19,.014,.003,.008)
    kit.on([0,0,.014],0,()=>{
      for(const [x,at] of [[-.07,.5],[.05,.8],[.145,.8]] as const)kit.on([x,.005,0],0,()=>slide(kit,at))
      for(let i=0;i<3;i++)kit.on([-.185+i*.03,-.06,0],0,()=>{
        kit.use(BLACK,SMOOTH,.5)
        kit.on([0,0,0],.3,()=>kit.block(.014,.02,.022,.002))
      })
      kit.on([-.125,.05,0],0,()=>lock(kit))
      kit.on([-.125,-.005,0],0,()=>selector(kit,.7,.012))
    })
  })
  for(const [i,colour] of [AMBER,RED,AMBER,YELLOW].entries())flat(-.53+i*.045,1.062,()=>{
    const draw=()=>tile(kit,colour,(['V','A','L','O'] as const)[i],.036,.034,.8)
    if(i===0)push(kit,'bell',draw)
    else draw()
  })
  flat(-.31,1.062,()=>push(kit,'doors',()=>tile(kit,GREEN,'II',.045,.034)))
  flat(-.115,.9,()=>{
    kit.use(BLACK,SMOOTH,.3)
    kit.block(.075,.075,.005,.0012,.005)
    for(const s of [-1,1])kit.on([s*.017,0,.005],s*.1,()=>{
      kit.fit('switch')
      kit.use(WHITE,SMOOTH,.5)
      kit.block(.021,.04,.0055,.0016)
    })
  })
  // The train protection unit, with a slip of paper behind it.
  flat(.075,.9,()=>kit.on([0,0,.012],.35,()=>{
    kit.use(0x9a9c98,STEEL,.6)
    kit.block(.29,.066,.012,.002,.004)
    kit.use(0x17191b,SMOOTH)
    kit.on([0,-.004,.012],0,()=>kit.block(.278,.05,.002,.0005))
    kit.on([-.1,-.004,.014],0,()=>{
      kit.use(0x7d8a88,SMOOTH)
      kit.block(.06,.032,.001,.0003)
    })
    for(const [i,colour] of [RED,0x64b545,WHITE,YELLOW].entries())kit.on([-.045+i*.024,.004,.014],0,()=>tile(kit,colour,undefined,.014,.009,.9))
    kit.use(0x17191b,SMOOTH)
    kit.print(.095,-.004,.05,.044,.0146,legend.keypad)
  }))
  on(-.06,.032,()=>{
    kit.use(0xe9e5d6,CLOTH)
    kit.print(.05,.012,.11,.05,.004,legend.card)
  })
  flat(.075,1.018,()=>{
    kit.fit('tablet')
    kit.use(0x1b1d1f,SMOOTH,.6)
    kit.block(.25,.15,.014,.003,.01)
    for(const s of [-1,1]){
      kit.on([s*.105,-.07,.014],0,()=>kit.block(.03,.018,.016,.002))
      kit.on([s*.05,.02,.014],0,()=>{
        kit.use(SEAL,SMOOTH)
        kit.block(.01,.008,.0008,.0002)
        kit.use(0x1b1d1f,SMOOTH,.6)
      })
    }
    kit.on([0,.068,.014],0,()=>kit.block(.06,.02,.018,.003))
    kit.use(SEAL,RUBBER)
    kit.tube([[-.125,.045,.006],[-.155,.035,.014],[-.178,-.005,.012],[-.18,-.05,.007],[-.165,-.072,.006]],.0042,8)
    kit.use(METAL,STEEL)
    kit.tube([[-.165,-.072,.006],[-.153,-.079,.006]],.003,7)
  })
  // The controller stands on a grey box with a green scale.
  flat(.355,.965,()=>{
    kit.use(0x565d62,GRAINED,.7)
    kit.slab(.21,.25,.012,[[0,0,.5],[0,.022,.8],[.004,.028],[.01,.03]])
    kit.on([0,0,.03],0,()=>{
      kit.use(0x2fae72,LAMP,.6)
      kit.on([-.055,.01,0],0,()=>kit.block(.003,.17,.0012,.0003))
      kit.on([-.02,.01,0],0,()=>kit.block(.003,.17,.0012,.0003))
      for(let i=-4;i<=4;i++)kit.on([-.064,.01+i*.02,0],0,()=>kit.block(i%2?.01:.018,.002,.0012,.0003))
      kit.use(RED,LAMP,.6)
      kit.on([-.037,-.085,0],0,()=>kit.block(.028,.004,.0012,.0003))
      kit.use(SEAL,RUBBER)
      kit.on([.03,0,0],0,()=>kit.block(.026,.2,.0022,.0008))
      kit.on([.03,0,0],0,()=>controller(kit))
      kit.on([.078,.04,0],0,()=>{
        kit.use(METAL,STEEL,.6)
        kit.turned([[.01,0,.5],[.01,.004],[.008,.006],[.008,.02],[.0065,.022],[.0003,.022]],14)
      })
    })
  })
  flat(.51,.9,()=>reverser(kit))
  flat(.505,.985,()=>emergency(kit))
  flat(.585,.92,()=>knob(kit,.2,.016))
  flat(.585,.98,()=>knob(kit,-.5,.016))
  pair(kit,desk,.51,1.05,[undefined,WHITE,'I'],[undefined,RED,'I'])
  flat(-.3,.845,()=>gooseneck(kit,[-.012,-.03,.13]))
  flat(-.205,1.09,()=>kit.rest('desk'))
}

/** Lit keys side by side on a black plate, a row at a time. */
function field(kit:CabKit,rows:readonly (readonly (readonly [colour:number,mark?:Mark])[])[]){
  const across=rows[0].length,down=rows.length
  kit.use(BLACK,SMOOTH,.3)
  kit.block(across*.036+.008,down*.033+.008,.003,.001,.004)
  for(const [j,row] of rows.entries())for(const [i,[colour,mark]] of row.entries())
    kit.on([(i-(across-1)/2)*.036,((down-1)/2-j)*.033,.003],0,()=>tile(kit,colour,mark,.028,.024,.45))
}
/** The broad padded rest for the arm. */
function cushion(kit:CabKit,w:number,h:number){
  kit.use(BLACK,RUBBER,.6)
  kit.slab(w,h,.045,[[0,0,.5],[0,.012,.9],[.004,.021],[.013,.027]])
}

/** After two photographs of the desk: a red readout between small keys, lit keys on both sides of the speedometer, two air gauges over two narrow meters, a
 * screen beside two fields of keys, and the controller in a broad padded rest with its keys behind it. */
function sm5(kit:CabKit,desk:Desk){
  const {on,flat}=desk
  for(const [i,mark] of (['OVET','SEIS','AJO','R'] as const).entries())on(-.206,.212-i*.041,()=>tile(kit,i<3?RED:AMBER,mark,.034,.022,i===2?.9:.4))
  for(const [i,mark] of (['!','△','MG','P'] as const).entries())on(.018,.212-i*.041,()=>tile(kit,i%3?RED:AMBER,mark,.034,.022,i===3?.9:.4))
  // The keys of the train protection unit, beside its readout.
  on(.006,.034,()=>{
    kit.use(BLACK,SMOOTH)
    kit.block(.112,.044,.005,.0014,.004)
    for(const [i,colour] of [RED,GREEN,WHITE,AMBER].entries())kit.on([-.043+i%2*.018,.009-Math.floor(i/2)*.018,.005],0,()=>tile(kit,colour,undefined,.013,.011,.7))
    kit.use(BLACK,SMOOTH)
    kit.print(.022,0,.058,.038,.0056,legend.keypad)
  })
  on(-.47,.055,()=>tile(kit,RED,'SOS',.036,.024,.6))
  on(-.42,.055,()=>tile(kit,WHITE,'R',.036,.024))
  on(-.36,.055,()=>speaker(kit,.05))
  on(.652,.183,()=>field(kit,[[[AMBER,'P'],[AMBER,'V'],[AMBER,'!']],[[WHITE,'O'],[AMBER,'A'],[WHITE,'L']],[[GREEN,'S'],[RED,'T'],[WHITE,'K']]]))
  on(.634,.065,()=>field(kit,[[[AMBER,'△'],[WHITE,'M']],[[AMBER,'MG'],[AMBER,'1']],[[RED,'↔'],[AMBER,'2']]]))
  on(.75,.21,()=>tile(kit,GREEN,'3',.028,.024,.7))
  on(.75,.13,()=>selector(kit,.4,.019))
  for(const [u,turn] of [[.722,-.5],[.778,.3]] as const)on(u,.06,()=>selector(kit,turn,.0125))
  // The left half of the shelf: the receiver, the keys, a rest, and a plate with a knob over four keys.
  flat(-.53,.965,()=>handset(kit,[-.05,-.05,-.02]))
  flat(-.375,.95,()=>keyBlock(kit))
  pair(kit,desk,-.262,.915,['bell',AMBER,'I'],['doors',GREEN,'II'])
  flat(-.205,.865,()=>gooseneck(kit,[.03,-.1,.085]))
  flat(-.385,1.057,()=>{
    cushion(kit,.2,.1)
    kit.on([0,-.045,.03],0,()=>kit.rest('desk',-.1))
  })
  flat(-.18,1.01,()=>{
    kit.use(0x35393b,GRAINED,.4)
    kit.block(.1,.15,.003,.001,.006)
    kit.on([0,.04,.003],0,()=>knob(kit,-.5,.018))
    for(const [i,colour] of [GREEN,RED,RED,WHITE].entries())kit.on([-.02+i%2*.04,-.015-Math.floor(i/2)*.032,.003],0,()=>tile(kit,colour,undefined,.03,.024))
  })
  flat(-.025,.985,()=>sheet(kit,.14,.17))
  // The right half: the controller, and behind it the reverser, a small lever, the lock with its blue tag, three keys and the emergency button.
  flat(.33,1.035,()=>{
    cushion(kit,.25,.16)
    kit.on([0,0,.027],0,()=>{
      kit.use(SEAL,RUBBER)
      kit.block(.024,.13,.0016,.0006,.008)
      kit.use(WHITE,SMOOTH)
      kit.on([.024,.008,0],0,()=>kit.block(.012,.105,.0014,.0004))
      kit.use(RED,LAMP,.4)
      kit.on([.024,-.053,0],0,()=>kit.block(.012,.014,.0016,.0004))
      kit.on([0,-.02,0],0,()=>controller(kit))
    })
  })
  flat(.125,1.052,()=>reverser(kit))
  flat(.215,.9,()=>paddles(kit,[-.3]))
  flat(.275,.9,()=>{
    lock(kit)
    kit.use(BLUE,SMOOTH)
    kit.on([.012,-.016,0],0,()=>kit.block(.026,.016,.004,.001,.003))
  })
  for(const [i,colour] of [DARK,YELLOW,RED].entries())flat(.345+i*.05,.91+i*.018,()=>tile(kit,colour,undefined,.034,.026,.6))
  flat(.505,.995,()=>emergency(kit))
}

/** After the maker's photographs of the same cab for other railways: monitors in black frames with keys, and round lit buttons in steel rings on the
 * shelf. The blue shelf and the number of the screens are the game's own. */
function sm7(kit:CabKit,desk:Desk){
  const {on,flat}=desk
  on(.72,.135,()=>{
    kit.use(BLACK,SMOOTH,.3)
    kit.block(.05,.2,.004,.001,.004)
    for(const [i,colour] of [0x1f3326,GREEN,0x3a2019,0x3a2019].entries())kit.on([0,.072-i*.048,.004],0,()=>{
      kit.fit('lamp')
      ringed(kit,colour,.0125,i===1?1:.15,METAL)
    })
  })
  for(let i=-3;i<=3;i++)flat(i*.036,.875,()=>tile(kit,i?DARK:YELLOW,undefined,.03,.026,i?.1:.8))
  flat(-.53,.965,()=>handset(kit,[-.05,-.05,-.02]))
  flat(-.375,.95,()=>keyBlock(kit))
  pair(kit,desk,-.262,.915,['bell',AMBER,'I'],['doors',GREEN,'II'])
  flat(-.205,.865,()=>gooseneck(kit,[.03,-.1,.085]))
  rests(kit,desk,[-.37],1.062,.13,.09)
  flat(-.37,1.1,()=>kit.on([0,0,.016],0,()=>kit.rest('desk',-.1)))
  for(const [x,z,colour] of [[-.172,.945,YELLOW],[-.172,.995,RED],[-.172,1.045,YELLOW],[-.228,1.02,AMBER]] as const)flat(x,z,()=>ringed(kit,colour,.0135,.8,METAL))
  flat(-.09,1,()=>{
    ringed(kit,BLUE,.0125,.5,METAL)
    kit.use(0x2c4468,ENAMEL)
    word(kit,0,-.027,'VIRVE',.032)
  })
  flat(.045,1,()=>sheet(kit,.12,.14))
  flat(.172,1.045,()=>reverser(kit))
  flat(.29,1,()=>{
    quadrant(kit,.1,.2)
    controller(kit)
  })
  pair(kit,desk,.4,.93,[undefined,WHITE,'I'],[undefined,RED,'I'])
  flat(.485,.97,()=>emergency(kit))
  rests(kit,desk,[.47],1.066,.13,.08)
}
type Place=readonly [x:number,z:number]
/** Where there is room for a cup between the switches. */
const cups:Record<TrainStock,readonly [vessel:Vessel,wide:Place,tall?:Place]>={sm2:[mug,[.44,.915],[.235,1.055]],sm4:[paperCup,[-.15,.98]],sm5:[paperCup,[.125,.955]],sm7:[paperCup,[.172,.95]]}
const layouts:Record<TrainStock,(kit:CabKit,desk:Desk)=>void>={sm2,sm4,sm5,sm7}
/** The instruments of a train in their frames, and all the switches of its desk. */
export function trainControls(stock:TrainStock,kit:CabKit,desk:Desk){
  for(const {u,h,w,size:[across,up],dial,keys} of instrumentsOf[stock]){
    const scale=w/across,high=up*scale
    desk.on(u,h,()=>{
      if(keys)monitorFrame(kit,w,high,keys)
      else if(!dial)bezel(kit,w,high)
      else{
        kit.use(BLACK,SMOOTH,.2)
        kit.block(w+.008,high+.008,.0056,.0014,.004)
        for(const [x,y,r] of dial){
          kit.fit('dial')
          kit.on([(x-across/2)*scale,(up/2-y)*scale,.0076],0,()=>rim(kit,r*scale))
        }
      }
    })
  }
  layouts[stock](kit,desk)
  // Of the trains, a phone has a cup only in the Sm2.
  if(initialLevel.compact&&stock!=='sm2')return
  const [vessel,wide,tall]=cups[stock]
  coffee(kit,vessel,desk.spot(...wide),tall&&desk.spot(...tall),.8)
}
