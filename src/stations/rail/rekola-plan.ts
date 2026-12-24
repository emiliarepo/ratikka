import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish,Room} from './passages.js'

// One underpass with stairs to the north and a ramp to the south. The paths follow OpenStreetMap, and the tiles and the
// columns come from photographs of the station.
/** Metres north along the platform, and east of the point where the map begins. */
const k=placing([6790,-18145],[.34,-.94])
const WEST=-20,EAST=12.6,YARD=16.2,SOUTH=11.2,NORTH=15.7,HIGH=2.55
/** The floor falls a little to the east, where low walls hold the ground beside it. */
const floor=(r:number)=>23.75-.37*(r-WEST)/(YARD-WEST)
/** The middle of the ramp and of the stairs, and half the width of their openings. */
const RAMP={r:1,half:.98},STAIRS={r:1.1,half:.97}
const tiles:Finish={ceiling:0xe4e3dc,lamp:'line',
  floor:{size:[.3,.3],joint:'#8d7b70',rows:['#a4654f','#b9a596'],grain:12},
  // Black tiles climb across the white ones.
  wall:{size:[.2,.2],joint:'#c4c3bc',pattern:['w.......','.w......','..w.....','...w....','....w...','.....w..','......w.','.......w'],
    inks:{w:'#17191d','.':'#eceae3'},grain:4}}
const at=(s:number,r:number)=>k.corner(s,r,floor(r))
const sides=(p:{r:number,half:number})=>[p.r-p.half,p.r+p.half] as const
const [r0,r1]=sides(RAMP),[s0,s1]=sides(STAIRS)
const room:Room={id:'w26843675',height:HIGH,finish:tiles,
  rim:[at(SOUTH,WEST),at(NORTH,WEST),at(NORTH,s0),at(NORTH,s1),at(NORTH,EAST),at(SOUTH,EAST),at(SOUTH,r1),at(SOUTH,r0)],
  open:{0:true,2:true,4:true,6:true},
  lamps:[[k.at(12.3,WEST+1),k.at(12.3,EAST-1)],[k.at(14.7,WEST+1),k.at(14.7,EAST-1)]]}
const yard:Room={id:'w26843676',height:{walls:24.9},finish:tiles,along:1,
  rim:[at(SOUTH,EAST),at(NORTH,EAST),at(NORTH,YARD),at(SOUTH,YARD)],open:{0:true,2:true}}
const pale=0xe9e7e0,blue=0x8fb4c8
const front=(r:number,out:number)=>[
  k.block([(SOUTH+NORTH)/2,r],[(SOUTH+NORTH)/2,r+out],floor(r)+HIGH,floor(r)+HIGH+.75,NORTH-SOUTH+2.6,pale),
  k.block([(SOUTH+NORTH)/2,r+out*.4],[(SOUTH+NORTH)/2,r+out*.6],floor(r)+HIGH+1.75,floor(r)+HIGH+1.83,NORTH-SOUTH+2.4,blue),
  ...Array.from({length:23},(_,i)=>{const s=SOUTH-1.1+i*(NORTH-SOUTH+2.2)/22;return k.block([s,r+out*.4],[s,r+out*.6],floor(r)+HIGH+.75,floor(r)+HIGH+1.75,.05,blue)}),
  ...[SOUTH-.75,NORTH+.75].map(s=>k.block([s,r],[s,r+out],floor(r)-.5,floor(r)+HIGH+.05,1.1,pale))]

export const rekola:CoastStation={name:'Rekola',sv:'Räckhals',decks:['w479893341'],tracks:['3–4'],
  // The city has the stairs and the ramp. They end at the walls of the underpass.
  feet:{w294779063:[...k.at(SOUTH,RAMP.r),floor(RAMP.r)],w294779064:[...k.at(NORTH,STAIRS.r),floor(STAIRS.r)]},
  rooms:[room,yard],
  walls:[...front(WEST,-.5),...front(EAST,.5),
    // The bridge of the western tracks hangs lower than the ceiling beside it. White boards cover it.
    k.block([(SOUTH+NORTH)/2,-18.45],[(SOUTH+NORTH)/2,-12.2],25.83,25.88,NORTH-SOUTH-.02,0xf4f2ec),
    // Between the ceiling and the platform over both openings.
    ...([[SOUTH-.1,RAMP],[NORTH+.1,STAIRS]] as const).map(([s,{r,half}])=>k.block([s,r-half-.1],[s,r+half+.1],floor(r)+HIGH-.03,27.1,.2,pale))],
  signs:[
    {at:[...k.at(13.45,WEST-.53),floor(WEST)+HIGH+.4],towards:k.at(13.45,-60),width:3.6,text:'Rekola',sv:'Räckhals',flat:true},
    {at:[...k.at(13.45,EAST+.53),floor(EAST)+HIGH+.4],towards:k.at(13.45,60),width:3.6,text:'Rekola',sv:'Räckhals',flat:true},
    {at:[...k.at(14.6,-1.6),floor(0)+2.28],towards:k.at(14.6,-40),width:1.9,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left',back:{text:'Ulrikantori',arrow:'up'}},
    {at:[...k.at(12.2,3.6),floor(4)+2.28],towards:k.at(12.2,40),width:1.9,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left',back:{text:'Ilkantie',arrow:'up'}}]}
