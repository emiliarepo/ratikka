import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// The middle way in: an underpass from the west, two escalators, a lift, and a covered bridge to the shopping
// centre in the east. The paths follow OpenStreetMap and HSL's station map, and the looks come from photographs.
/** Metres north along the platform, and east of its middle. */
const k=placing([6340,-17140],[.43,-.903])
/** The path in the west, the floor of the bridge over the overhead wires, and the path at its eastern end. */
export const LOW=22.27,HIGH=33.55,HILL=31.85
/** The bridge runs along this line, covered from its western end to HOUSE. */
export const BRIDGE=18.2,WEST=-3.2,HOUSE=41.3
const END=71.4,LIFT={s:21.4,r:-1.5}
/** Both escalators start here on the platform, one up and one down. */
export const START=41.5,UP={r:2.1,top:24.5},DOWN={r:-1.7,foot:28.65,open:8.2}
const MOUTH=-21.8,OUT=-26.6,EAST=1,SOUTH=22.95,NORTH=28.7,CEILING=2.6
const brick:Finish={ceiling:0xdedcd5,lamp:'line',
  floor:{size:[.24,.12],joint:'#8d7a70',rows:['#a86a58','#a2614f','#ae7261','#a56553'],grain:12},
  wall:{size:[1.2,.3],joint:'#a9a59d',rows:['#d7d3ca'],grain:7}}
const centre=['Ostoskeskus','Köpcentrum'] as const

export const koivukyla:CoastStation={name:'Koivukylä',sv:'Björkby',decks:['w479892533'],tracks:['3–4'],
  walks:[
    {id:'w27063626',line:[k.spot(BRIDGE,WEST,HIGH),k.spot(BRIDGE,HOUSE,HIGH)],width:3.7},
    {id:'w27063624',line:[k.spot(BRIDGE,HOUSE,HIGH),k.spot(BRIDGE,END,HILL)],width:3.2,rail:true},
    {id:'w1458098791',line:[k.spot(19.6,LIFT.r,HIGH),k.spot(20.15,LIFT.r,HIGH)],width:2.2},
    // The floor of the underpass goes on to the door of the lift. A slab is drawn 12 cm past its line, up to the bricks.
    {id:'w27063623',line:[k.spot(22.75,LIFT.r,LOW),k.spot(SOUTH-.12,LIFT.r,LOW)],width:1.94},
    {id:'w462338568',line:[k.spot(19.6,UP.r,HIGH),k.spot(UP.top,UP.r,HIGH)],width:2.2}],
  escalators:[
    {id:'w27063627',foot:k.at(START,UP.r),head:k.spot(UP.top,UP.r,HIGH),up:true},
    {id:'w94999696',foot:k.spot(DOWN.foot,DOWN.r,LOW),head:k.at(START,DOWN.r),up:false,open:DOWN.open}],
  shafts:[{id:'n13372204580',at:k.at(LIFT.s,LIFT.r),upper:HIGH,lower:LOW,middle:{y:27.35,name:'Raiteet 3–4'},through:true,
    door:k.at(LIFT.s-1.6,LIFT.r),to:[centre[0],'Alikulku']}],
  rooms:[{id:'w27063623',height:CEILING,finish:brick,
    rim:[k.corner(SOUTH,MOUTH,LOW),k.corner(NORTH,MOUTH,LOW),k.corner(NORTH,DOWN.r-.85,LOW),k.corner(NORTH,DOWN.r+.85,LOW),
      k.corner(NORTH,EAST,LOW),k.corner(SOUTH,EAST,LOW),k.corner(SOUTH,LIFT.r+1.1,LOW),k.corner(SOUTH,LIFT.r-1.1,LOW)],
    open:{0:true,2:true,6:true},
    lamps:[[k.at(24.6,MOUTH+1.5),k.at(24.6,EAST-.5)],[k.at(27.2,MOUTH+1.5),k.at(27.2,EAST-.5)]]},
    {id:'w27063623 pihalla',height:{walls:24.55},finish:brick,along:0,
      rim:[k.corner(23.35,OUT,LOW),k.corner(SOUTH,MOUTH,LOW),k.corner(NORTH,MOUTH,LOW),k.corner(27.25,OUT,LOW)],open:{1:true,3:true}}],
  walls:[
    // The ground outside is held by walls that spread from the front.
    ...([[SOUTH,23.35],[NORTH,27.25]] as const).map(([a,b],i)=>k.block([a+(i?.14:-.14),MOUTH-.1],[b+(i?.14:-.14),OUT],LOW-.5,24.62,.24,0xd7d3ca)),
    // Beside and over the escalator from the underpass, and behind its upper end.
    ...[-.95,.95].map(d=>k.block([NORTH-.05,DOWN.r+d],[START+.1,DOWN.r+d],LOW-.3,27.3,.2,0xd7d3ca)),
    k.block([NORTH-.1,DOWN.r],[START-DOWN.open,DOWN.r],25.95,26.1,1.9,0xdedcd5),
    k.block([NORTH-.05,DOWN.r-.95],[NORTH-.05,DOWN.r+.95],LOW+CEILING-.02,26.1,.16,0xd7d3ca),
    k.block([START+.15,DOWN.r-.95],[START+.15,DOWN.r+.95],LOW,27.28,.2,0xd7d3ca),
    // The frame of the lift in the wall of the underpass.
    ...[-1.17,1.17].map(d=>k.block([SOUTH-.18,LIFT.r+d],[SOUTH-.02,LIFT.r+d],LOW-.05,LOW+CEILING,.4,0xd7d3ca)),
    k.block([SOUTH-.1,LIFT.r-1],[SOUTH-.1,LIFT.r+1],LOW+2.27,LOW+CEILING,.16,0xd7d3ca),
    // The front of the underpass, and the slab over it.
    k.block([(SOUTH+NORTH)/2,MOUTH-.12],[(SOUTH+NORTH)/2,MOUTH+.5],LOW+CEILING,LOW+CEILING+.75,NORTH-SOUTH+.8,0xe4e2dc),
    k.block([(SOUTH+NORTH)/2,MOUTH+.5],[(SOUTH+NORTH)/2,-19.7],LOW+CEILING+.02,LOW+CEILING+.4,NORTH-SOUTH+.6,0xb5b2aa),
    ...[SOUTH-.2,NORTH+.2].map(s=>k.block([s,MOUTH-.1],[s,-19.5],LOW-.4,LOW+CEILING+.4,.36,0xd7d3ca))],
  rails:[
    ...[-.95,.95].map(d=>[k.spot(START-DOWN.open,DOWN.r+d,27.35),k.spot(START-.2,DOWN.r+d,27.35)] as const),
    [k.spot(START-DOWN.open,DOWN.r-.95,27.35),k.spot(START-DOWN.open,DOWN.r+.95,27.35)]],
  signs:[
    {at:k.spot((SOUTH+NORTH)/2,MOUTH-.14,LOW+CEILING+.38),towards:k.at(26,-60),width:3.4,text:'Koivukylä',sv:'Björkby',flat:true},
    {at:k.spot(27.2,-4.4,LOW+2.3),towards:k.at(27.2,-40),width:2.3,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left'},
    {at:k.spot(BRIDGE,HOUSE+.12,HIGH+2.75),towards:k.at(BRIDGE,90),width:2.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'up',flat:true},
    {at:k.spot(START+.9,UP.r,30.05),towards:k.at(70,UP.r),width:1.9,text:centre[0],sv:centre[1],arrow:'up'},
    {at:k.spot(START+.9,DOWN.r,30.05),towards:k.at(70,DOWN.r),width:1.9,text:'Asolanväylä',sv:'Asolaleden',arrow:'down'}]}
