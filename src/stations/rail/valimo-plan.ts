import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// The underpass follows the line of Valimopolku and the four bridges over it. The map joins the stairs and the lift
// to the middle of the path. Here the stairs begin at the east wall and the lift stands before them, as in photographs.
const valimopolku=['Valimopolku','Gjuteristigen'] as const
/** Metres east along the stairs from the middle of the path, and south from the stairs. */
const {at,corner,spot,block}=placing([-3873.1,-5817.6],[23.4,-2])
const NORTH=-20.2,SOUTH=8.8,WEST=-5,EAST=3.2,FLOOR=16.85
/** The wall over the stairs ends inside the platform. */
const DECK=21.1

const inside:Finish={ceiling:0xb5b0a4,lamp:'line',
  floor:{size:[.3,.3],joint:'#6f706c',rows:['#94958f'],grain:14},wall:{size:[.3,.2],joint:'#b3aa96',rows:['#d8cfb9'],grain:9}}
const concrete=0x8f8981,brown=0x7a5f49

export const valimo:CoastStation={name:'Valimo',sv:'Gjuteriet',decks:['w125828512'],tracks:['3–4'],
  ways:[{id:'w84075895',top:at(15.2,0),foot:spot(EAST-.1,0,FLOOR),width:3,steps:30,to:valimopolku}],
  shafts:[{id:'n4600044862',at:at(-.5,0),lower:FLOOR,door:at(1.4,0),sameSide:true,to:['Raiteet 3–4','Valimopolku']}],
  rooms:[
    {id:'w5230769',height:2.6,finish:inside,
      rim:[corner(WEST,NORTH,16.55),corner(EAST,NORTH,16.55),corner(EAST,-1.6,FLOOR),corner(EAST,1.6,FLOOR),corner(EAST,SOUTH,17),corner(WEST,SOUTH,17),corner(WEST,0,FLOOR)],
      open:{0:true,2:DECK,4:true},
      lamps:[[at(2,NORTH+.5),at(2,SOUTH-.5)],[at(-3.4,NORTH+.5),at(-3.4,SOUTH-.5)]],
      pillars:[{at:at(2.85,2.15),size:[.7,.6],colour:brown}],
      lanes:[{line:[at(2.3,NORTH),at(2.3,SOUTH)],width:.35,colour:0x5c5e5a}]},
    {id:'north',height:{walls:18.4},finish:inside,
      rim:[corner(WEST-1,-23.6,16.85),corner(EAST+.6,-23.6,16.85),corner(EAST,NORTH,16.55),corner(WEST,NORTH,16.55)],open:{0:true,2:true}},
    {id:'south',height:{walls:18.8},finish:inside,
      rim:[corner(WEST,SOUTH,17),corner(EAST,SOUTH,17),corner(EAST+.4,12.2,17.05),corner(WEST-.4,12.2,17.05)],open:{0:true,2:true}}],
  // The concrete fronts of the bridges.
  walls:[block([WEST-1.5,NORTH-.2],[EAST+1.5,NORTH-.2],19.15,20.75,.35,concrete),block([WEST-1.5,SOUTH+.2],[EAST+1.5,SOUTH+.2],19.6,20.95,.35,concrete)],
  // Dark roofs from the map, and between them the glass over the stairs and both sides of the stair house.
  roofs:[{id:'w1556189193',width:4.5,from:at(-37,-.75),to:at(-3.5,-1)},{id:'stairs',width:6.6,from:at(-1.8,0),to:at(23.6,0),glass:true},
    {id:'w1556189194',width:5.3,from:at(26.2,-.1),to:at(69.3,0)}],
  // Where the platform ends above the ground.
  fences:[[[-3741.85,-5819.26],[-3742.23,-5829.46]],[[-4017.57,-5802.35],[-4018.6,-5808.25]]],
  signs:[
    {at:spot(-.9,NORTH-.45,19.75),towards:at(-.9,-40),width:3.4,text:'Valimo',sv:'Gjuteriet',flat:true},
    {at:spot(-.9,SOUTH+.45,20.15),towards:at(-.9,40),width:3.4,text:'Valimo',sv:'Gjuteriet',flat:true},
    {at:spot(1.95,-4.5,19.15),towards:at(1.95,-20),width:1.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left'},
    {at:spot(1.95,4.5,19.28),towards:at(1.95,20),width:1.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'right'}]}
