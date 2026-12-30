import {placing} from './coast-frame.js'
import {liftLandingWidth} from './walk-rails.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// Both underpasses follow the map lines, the height survey and the four bridges over each. HSL's station map gives
// stairs and a lift at the west end and a ramp at the east end. No photo shows the inside, so its look is plain.
const turuntie=['Turuntie','Åbovägen'] as const

/** Metres east from the middle of the west underpass along the stairs, and south from the stairs. */
const west=placing([-5820.4,-5627.3],[15.4,-12.5])
const LOW=9.45,WALL=1.8,STAIRS=.5,LIFT=-1.9
/** Metres west from the middle of the east underpass along the ramp, and north from the ramp. */
const east=placing([-5545.1,-5854.7],[-52.9,41.9])
const RAMP=13.1,SIDE=3.5

const plain:Finish={ceiling:0xb9b7b0,lamp:'line',
  floor:{size:[.6,.6],joint:'#737069',rows:['#8f8c86'],grain:12},wall:{size:[2.4,1.3],joint:'#98948b',rows:['#c2beb3'],grain:7}}
const concrete=0x9c978d

export const makkyla:CoastStation={name:'Mäkkylä',sv:'Mäkkylä',decks:['w461400195'],tracks:['3–4'],
  ways:[{id:'w38977933',top:west.at(19.8,STAIRS),foot:west.spot(WALL-.1,STAIRS,LOW),width:2.4,steps:35,to:turuntie},
    {id:'w58672226',top:east.at(67.2,0),foot:east.spot(SIDE-.1,0,RAMP),width:3,steps:0,to:turuntie}],
  walks:[{id:'w461391616',line:[west.at(4.5,LIFT),west.at(19.9,LIFT)],width:liftLandingWidth,rail:true},
    {id:'w125689480',line:[east.spot(-2.1,26.7,13.3),east.spot(8.6,45,18.6)],width:2,steps:33,dug:true}],
  shafts:[{id:'n3264278025',at:west.at(3.2,LIFT),lower:LOW,door:west.at(19.8,LIFT),to:['Raiteet 3–4','Turuntie']}],
  rooms:[
    {id:'w5369194',height:2.95,finish:plain,
      rim:[west.corner(-4.4,-21.3,9.5),west.corner(WALL,-21.3,9.5),west.corner(WALL,LIFT-.75,LOW),west.corner(WALL,LIFT+.75,LOW),
        west.corner(WALL,STAIRS-1.2,LOW),west.corner(WALL,STAIRS+1.2,LOW),west.corner(WALL,6.6,9.4),west.corner(-4.4,6.6,9.4),west.corner(-4.4,0,LOW)],
      open:{0:true,2:LOW+2.2,4:14.8,6:true},lamps:[[west.at(-1.3,-20.8),west.at(-1.3,6.1)]]},
    {id:'west-north',height:{walls:11.6},finish:plain,
      rim:[west.corner(-5.2,-24.5,9.7),west.corner(2.4,-24.5,9.7),west.corner(WALL,-21.3,9.5),west.corner(-4.4,-21.3,9.5)],open:{0:true,2:true}},
    {id:'west-south',height:{walls:11.6},finish:plain,
      rim:[west.corner(-4.4,6.6,9.4),west.corner(WALL,6.6,9.4),west.corner(2.4,9.8,9.55),west.corner(-5.2,9.8,9.55)],open:{0:true,2:true}},
    {id:'w30728486',height:3.05,finish:plain,
      rim:[east.corner(-SIDE,-8,RAMP),east.corner(SIDE,-8,RAMP),east.corner(SIDE,-1.5,RAMP),east.corner(SIDE,1.5,RAMP),east.corner(SIDE,17.6,RAMP),east.corner(-SIDE,17.6,RAMP)],
      open:{0:true,2:17.8,4:true},lamps:[[east.at(0,-7.5),east.at(0,17.1)]]},
    {id:'east-south',height:{walls:15.2},finish:plain,
      rim:[east.corner(-SIDE-.6,-11.4,13.35),east.corner(SIDE+.6,-11.4,13.35),east.corner(SIDE,-8,RAMP),east.corner(-SIDE,-8,RAMP)],open:{0:true,2:true}},
    {id:'east-north',height:{walls:15.2},finish:plain,
      rim:[east.corner(-SIDE,17.6,RAMP),east.corner(SIDE,17.6,RAMP),east.corner(SIDE+.6,20.8,13.2),east.corner(-SIDE-.6,20.8,13.2)],open:{0:true,2:true}}],
  walls:[west.block([-6,-21.5],[3.4,-21.5],12.45,14.35,.35,concrete),west.block([-6,6.8],[3.4,6.8],12.35,14.3,.35,concrete),
    east.block([-SIDE-1.5,-8.2],[SIDE+1.5,-8.2],16.15,17.95,.35,concrete),east.block([-SIDE-1.5,17.8],[SIDE+1.5,17.8],16.15,17.95,.35,concrete)],
  screens:[{room:'w5369194',side:1,at:17.7},{room:'w30728486',side:1,at:5}],
  signs:[
    {at:west.spot(-1.3,-21.75,13.4),towards:west.at(-1.3,-40),width:3,text:'Mäkkylä',flat:true},
    {at:west.spot(-1.3,7.05,13.3),towards:west.at(-1.3,40),width:3,text:'Mäkkylä',flat:true},
    {at:east.spot(0,-8.45,17),towards:east.at(0,-40),width:3,text:'Mäkkylä',flat:true},
    {at:east.spot(0,18.05,17),towards:east.at(0,40),width:3,text:'Mäkkylä',flat:true},
    {at:west.spot(.7,-5,12),towards:west.at(.7,-20),width:1.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left'},
    {at:west.spot(.7,3.6,12),towards:west.at(.7,20),width:1.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'right'},
    {at:east.spot(2.3,-3.5,15.7),towards:east.at(2.3,-20),width:1.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left'},
    {at:east.spot(2.3,3.5,15.7),towards:east.at(2.3,20),width:1.6,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'right'}]}
