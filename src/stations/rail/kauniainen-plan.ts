import {placing} from './coast-frame.js'
import {liftLandingWidth} from './walk-rails.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// Tunnelitie runs under the platforms. The paths, stairs, lifts and platforms follow OpenStreetMap, the
// roofs HSL's station map, and their looks photographs. Heights come from the height survey.
/** The street under the bridges, the platforms beside it, and the ceilings of the passages. */
const FLOOR=21.5,DECK=27.33,CEILING=24.4
/** Under the bridges. */
const SLAB=25.3
/** From the middle of the street, on the line between platforms 2 and 3: to the west, and to the north. */
const {at,spot,corner,block,letters,beside}=placing([-12026,-4703.35],[-.98232,.18721])

/** Concrete that was cast against boards. */
const boards=['#a7a196','#9c968b','#aea89d','#a19b90','#989287','#aba59a']
const finish:Finish={floor:{size:[.6,.3],joint:'#8b877f',rows:['#b3aea4'],grain:12},ceiling:0xb5b0a6,
  wall:{size:[2.4,.12],joint:'#8d877c',rows:boards,grain:14},lamp:'line'}

const tunnelitie=['Tunnelitie','Tunnelvägen'] as const
const three={text:'Raide 3',sv:'Spår 3',width:2.3} as const,four={text:'Raide 4',sv:'Spår 4',width:2.3} as const
/** The platforms along the tracks, and the parts of platform 2 beside the stairs and the lift. */
const EAST=-124,WEST=145.5
const middle=[[EAST,-46.6],[-30.8,-28.4],[-23.6,33.5],[49.3,WEST]] as const

export const kauniainen:CoastStation={name:'Kauniainen',sv:'Grankulla',decks:['w27443519','w1310745967'],tracks:['2–3','4'],
  ownRoofs:true,edges:['south','north'],
  ways:[{id:'w1310469495',top:at(-46.2,0),foot:spot(-29.8,0,FLOOR),width:2.6,steps:38,to:tunnelitie},
    {id:'w1545216873',top:at(48.9,0),foot:spot(32.6,0,FLOOR),width:2.6,steps:38,to:tunnelitie}],
  walks:[
    // The paving of platform 3 stops short of the lift.
    {id:'landing-3',line:[at(-27.3,0),at(-29.2,0)],width:3},
    // Stairs in the open air on the south side of platform 4, and their landings.
    {id:'w1545216862',line:[spot(-23.4,-19.9,FLOOR),at(-39.7,-19.9)],width:2.2,steps:38,dug:2.7},
    {id:'w1310469494',line:[at(-39.6,-19.9),at(-45.2,-19.9)],width:2.4,rail:true},
    {id:'w1547024945',line:[at(-45,-19.9),spot(-57.5,-21.4,26.4)],width:2.4,rail:true},
    {id:'w1545216872',line:[spot(23.9,-19.9,FLOOR),at(40.3,-19.9)],width:2.2,steps:38,dug:2.7},
    {id:'landing-4',line:[at(40.2,-19.9),at(51.1,-20)],width:2.4,rail:true},
    {id:'w1545216867',line:[spot(62.6,-20.1,23.85),at(51,-20)],width:2.4,steps:22},
    {id:'east-4',line:[at(-44.3,-19),at(-44.3,-17.3)],width:2.4,rail:true},
    {id:'west-4',line:[at(43.8,-19),at(43.8,-17.2)],width:2.4,rail:true},
    {id:'w1545216861',line:[at(-18.8,-18.7),at(-18.8,-17.3)],width:liftLandingWidth,rail:true},
    // The mapped platform leaves out the stairs. Its paving goes on over their lower half and up to the walls of the rest.
    ...([[-38.1,-31.02],[33.78,41]] as const).map(([from,to])=>({id:'over-stairs',line:[at(from,-.2),at(to,-.2)] as const,width:3.62})),
    ...([[-46,-38.35],[41.25,48.7]] as const).map(([from,to])=>({id:'beside-stairs',line:[at(from,-1.75),at(to,-1.75)] as const,width:.5})),
    // Platform 2 has no trains yet, but one can walk on it.
    ...beside(EAST,WEST,3.2).map(line=>({id:'platform-2',line,width:3.2})),
    ...middle.flatMap(([from,to])=>beside(from,to,from===EAST?.68:.8).map(line=>({id:'platform-2',line,width:1.64})))],
  shafts:[{id:'n301316615',at:at(-26,0),lower:FLOOR,door:at(-28.1,0),to:['Raide 3','Tunnelitie']},
    {id:'n301316612',at:at(-18.8,-20.1),lower:FLOOR,door:at(-18.8,-17.7),sameSide:true,to:['Raide 4','Tunnelitie']}],
  roofs:[{id:'roof-3',width:8.6,from:at(-50,0),to:at(56,0),wood:{post:'round',strip:true}},
    {id:'roof-4',width:4,from:at(-50,-16.1),to:at(48,-15.7),wood:{lean:'right',post:'round',strip:true}}],
  rooms:[
    {id:'w1545216864',height:CEILING-FLOOR,finish,
      rim:[corner(-11.5,-3.4,FLOOR),corner(-11.5,2.4,FLOOR),corner(-29.8,2.4,FLOOR),corner(-29.8,1.4,FLOOR),corner(-29.8,-1.4,FLOOR),corner(-29.8,-3.4,FLOOR)],
      open:{0:true,3:DECK-.1},lamps:[[at(-12.5,-2.2),at(-28.5,-2.2)]]},
    {id:'street-3',height:{walls:25.2},finish,
      rim:[corner(-3.9,-3.4,21.58),corner(-3.9,2.4,21.58),corner(-11.5,2.4,FLOOR),corner(-11.5,-3.4,FLOOR)],open:{0:true,2:true}},
    {id:'w1545216854',height:CEILING-FLOOR,finish,
      rim:[corner(14.5,-2.4,21.8),corner(14.5,3.8,21.8),corner(32.6,3.8,FLOOR),corner(32.6,1.4,FLOOR),corner(32.6,-1.4,FLOOR),corner(32.6,-2.4,FLOOR)],
      open:{0:true,3:DECK-.1},lamps:[[at(15.5,.7),at(31.5,.7)]]},
    {id:'street-3-west',height:{walls:25.2},finish,
      rim:[corner(8,-2.4,21.9),corner(8,3.8,21.9),corner(14.5,3.8,21.8),corner(14.5,-2.4,21.8)],open:{0:true,2:true}},
    {id:'w1545216860',height:CEILING-FLOOR,finish,
      rim:[corner(-11.5,-17.8,FLOOR),corner(-11.5,-14.4,FLOOR),corner(-23.4,-14.4,FLOOR),corner(-23.4,-17.8,FLOOR),corner(-17,-17.8,FLOOR)],
      open:{0:true,3:true},lamps:[[at(-12.5,-16.1),at(-22.5,-16.1)]]},
    {id:'street-4',height:{walls:25.2},finish,
      rim:[corner(-4.5,-17.8,21.6),corner(-4.5,-14.4,21.6),corner(-11.5,-14.4,FLOOR),corner(-11.5,-17.8,FLOOR)],open:{0:true,2:true}},
    {id:'yard-4',height:{walls:DECK-.2},finish,
      rim:[corner(-17,-17.8,FLOOR),corner(-23.4,-17.8,FLOOR),corner(-23.4,-18.7,FLOOR),corner(-23.4,-21.1,FLOOR),corner(-23.4,-21.6,FLOOR),corner(-17,-21.6,FLOOR)],
      open:{0:CEILING,2:true}},
    {id:'w1545216853',height:{walls:26.2},finish,
      rim:[corner(7,-21.2,21.95),corner(7,-18.6,21.95),corner(23.9,-18.6,FLOOR),corner(23.9,-21.2,FLOOR)],open:{0:true,2:true}}],
  walls:[
    // The bridges that carry the platforms, and the bed of platform 2.
    block([-12.5,-.4],[15.5,-.4],SLAB,26.9,10),block([-12.5,-16],[15.5,-16],SLAB,27.1,3.4),
    // The bed of the two tracks between them, just over the ceiling of the bridge.
    block([-12.5,-9.85],[15.5,-9.85],SLAB+.05,26.1,8.8),
    block([EAST,2.5],[-46.6,2.5],25.3,26.6,4.4),block([49.3,2.5],[WEST,2.5],25.2,26.3,4.4),
    block([-46.6,3.2],[-23.6,3.2],25.3,26.8,3),block([33.2,3.2],[49.3,3.2],25.3,26.8,3),
    block([-23.6,2.5],[-12.5,2.5],25.3,26.8,4.4),block([15.5,2.5],[33.2,2.5],25.3,26.8,4.4),
    // Over the mouths of the passages.
    block([-11.65,-3.5],[-11.65,2.5],CEILING,SLAB+.05,.3),block([14.65,-2.5],[14.65,3.9],CEILING,SLAB+.05,.3),
    block([-11.65,-17.9],[-11.65,-14.3],CEILING,SLAB+.05,.3),
    // Walls beside the southern stairs, up to a parapet, and under their landings.
    block([-17,-21.75],[-46.5,-21.25],21.2,28.2,.3),block([-23.4,-18.6],[-39.7,-18.6],21.2,27,.3),
    block([8.5,-21.35],[46.5,-21.25],21.2,28.2,.3),block([23.9,-18.6],[40.3,-18.6],21.2,27,.3),
    block([-39.8,-19.4],[-46.4,-19.4],25,26.95,3.4),block([40.4,-19.4],[46.4,-19.4],25,26.95,3.4)],
  fences:[...beside(EAST+1,105,-9.7,60).map(([[x,z],[u,v]])=>[[x,z,26.55],[u,v,26.45]] as const),
    ...([[EAST+1,-45.6],[-43,-19.9],[-17.7,42.5],[45.1,105]] as const).flatMap(([from,to])=>beside(from,to,-17.5)),
    // Where platform 1 ends above the slope.
    [[-12127.93,-4669.94],[-12125.72,-4667.21]]],
  // Kauniaistenraitti beside the passage to platform 4 is mapped a metre too wide.
  trims:[{way:'w1299858203',line:[at(20,-21.5),at(-20,-21.5)]}],
  screens:[{room:'w1545216864',side:1,at:3},{room:'w1545216854',side:1,at:3},{room:'w1545216860',side:1,at:4.4}],
  signs:[
    {at:spot(-11.4,-.5,24.85),towards:at(20,-.5),...three,arrow:'up',flat:true},
    {at:spot(14.4,.7,24.85),towards:at(-20,.7),...three,arrow:'up',flat:true},
    {at:spot(-11.4,-16.1,24.85),towards:at(20,-16.1),...four,arrow:'up',flat:true},
    {at:spot(8.2,-17,24.65),towards:at(-20,-17),...four,arrow:'up',back:{text:tunnelitie[0],sv:tunnelitie[1],arrow:'up'},ground:22},
    {at:spot(0,-17.75,26.2),towards:at(0,-60),width:4.4,text:'Kauniainen',sv:'Grankulla',flat:true},
    {at:spot(0,4.75,26.1),towards:at(0,60),width:4.4,text:'Kauniainen',sv:'Grankulla',flat:true},
    ...letters([['A',-88,-2.6,DECK+2.5,DECK-.2],['B',-36,-2.6,DECK+2.6],['C',8,-2.6,DECK+2.6],['D',40,-2.6,DECK+2.6],
      ['A',-88,-16.9,DECK+2.5,DECK-.2],['B',-36,-16.9,DECK+2.6],['C',8,-16.9,DECK+2.6],['D',36,-16.9,DECK+2.6]])]}
