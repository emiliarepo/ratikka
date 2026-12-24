import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// Tuomarilanportti runs under the tracks. The platforms, the stairs, the lift and the paths follow
// OpenStreetMap, the roof HSL's station map and a photograph from the air. Heights come from the height survey.
/** The underpass by the stairs, the paving there, and the ceiling under the bridges. */
const FLOOR=12.4,DECK=17.9,CEILING=15.25
/** From the foot of the stairs: to the west along the platform, and to the north. */
const {at,spot,corner,block,letters}=placing([-14710,-4087.3],[-.96373,-.26688])

const finish:Finish={floor:{size:[.6,.3],joint:'#8b877f',rows:['#b3aea4'],grain:12},ceiling:0xc6c4bd,
  wall:{size:[2.4,1.35],joint:'#7f7b74',rows:['#a9a59c'],grain:9},lamp:'line'}

/** The underpass from its east wall to its west wall, and the ends of its roof. */
const EAST=-23.4,WEST=-14.4,SOUTH=-11,NORTH=24
/** The floor climbs to the north from here. */
const BEND=4,TOP=13.5
const tracks={text:'Raiteet 3–4',sv:'Spår 3–4',width:2.7} as const
/** The roof follows the curve of the platform. */
const ridge=[at(30,.4),at(0,.05),at(-38,1.55),at(-76,5.35)]

export const tuomarila:CoastStation={name:'Tuomarila',sv:'Domsby',decks:['w34248970'],tracks:['3–4'],ownRoofs:true,edges:['both'],
  ways:[{id:'w1545515736',top:at(13.5,0),foot:spot(0,0,FLOOR),width:2.6,steps:34,to:['Tuomarilanportti','Domsbyporten']}],
  shafts:[{id:'n14057158492',at:at(-6.5,.1),lower:FLOOR,door:at(-4.4,.1),to:['Raiteet 3–4','Tuomarilanportti']}],
  roofs:ridge.slice(1).map((to,i)=>({id:`roof-${i+1}`,width:6,from:ridge[i],to,wood:{post:'round',trim:0xa9bccb}})),
  rooms:[
    {id:'w1545515737',height:CEILING-FLOOR,finish,
      rim:[corner(EAST,SOUTH,FLOOR),corner(WEST,SOUTH,FLOOR),corner(WEST,-1.7,FLOOR),corner(0,-1.7,FLOOR),corner(0,-1.4,FLOOR),
        corner(0,1.4,FLOOR),corner(0,3.7,FLOOR),corner(WEST,3.7,FLOOR),corner(WEST,BEND,FLOOR),corner(EAST,BEND,FLOOR)],
      open:{0:true,4:DECK-.1,8:true},
      lamps:[[at(-21,SOUTH+1),at(-21,BEND)],[at(-16.6,SOUTH+1),at(-16.6,BEND)],[at(-13,2.4),at(-1,2.4)]]},
    {id:'w35830940',height:2.6,finish,
      rim:[corner(EAST,BEND,FLOOR),corner(WEST,BEND,FLOOR),corner(WEST,NORTH,TOP),corner(EAST,NORTH,TOP)],
      open:{0:true,2:true},lamps:[[at(-21,BEND+1),at(-21,NORTH-1)],[at(-16.6,BEND+1),at(-16.6,NORTH-1)]]},
    {id:'north',height:{walls:16.9},finish,
      rim:[corner(EAST,NORTH,TOP),corner(WEST,NORTH,TOP),corner(WEST,26,13.6),corner(EAST,26,13.6)],open:{0:true,2:true}},
    {id:'south',height:{walls:14.9},finish,
      rim:[corner(EAST,-20,12.75),corner(WEST,-20,12.75),corner(WEST,SOUTH,FLOOR),corner(EAST,SOUTH,FLOOR)],open:{0:true,2:true}}],
  walls:[
    // The bridge that carries the platform, and the roof and the walls of the underpass beside the tracks.
    block([EAST-.8,.6],[WEST+.8,.6],CEILING+.05,17.6,9.4),
    block([(EAST+WEST)/2,10.2],[(EAST+WEST)/2,NORTH],16.4,16.75,WEST-EAST+1.6),
    block([EAST-.8,NORTH-.1],[WEST+.8,NORTH-.1],TOP+2.6,16.95,.3),
    block([EAST-.8,SOUTH+.15],[WEST+.8,SOUTH+.15],CEILING+.05,17,.3),
    block([EAST-.45,SOUTH],[EAST-.45,NORTH],12,16.7,.8),
    block([WEST+.45,SOUTH],[WEST+.45,-1.9],12,16.7,.8),block([WEST+.45,3.9],[WEST+.45,NORTH],12,16.7,.8)],
  // Where the platform ends above the ground.
  // The floor sags a little below this line, and the posts reach it.
  fences:[[[-14573.13,-4061.04,18.73],[-14572.75,-4071.14,18.27]]],
  screens:[{room:'w1545515737',side:9,at:4}],
  signs:[
    {at:spot((EAST+WEST)/2,-4,FLOOR+2.4),towards:at(-19,-40),...tracks,arrow:'left',back:{text:'Tuomarilantie',sv:'Domsbyvägen',arrow:'up'}},
    {at:spot((EAST+WEST)/2,3.2,FLOOR+2.4),towards:at(-19,40),...tracks,arrow:'right',back:{text:'Kulovalkeantie',sv:'Bränntorpsvägen',arrow:'up'}},
    ...letters([['A',-108,14,DECK+2.8,DECK+.1],['B',-70,3.2,DECK+2.9],['C',-26,-.4,DECK+2.7],['D',20,-1.2,DECK+2.6]])]}
