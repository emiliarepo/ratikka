import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// Two ways in: stairs from both pavements of Pitäjänmäentie, which runs under the platform, and a footbridge with
// a hall, a lift and long stairs behind a steel grid. HSL's station map has no lift at Pitäjänmäentie.
const street=['Pitäjänmäentie','Sockenbackavägen'] as const

/** Metres east from the middle of the street along the platform, and south from the stairs. */
const road=placing([-4599.25,-5916.75],[30.1,8.3])
/** The pavements lie higher than the road. The stairs begin where they are level, under the bridges. */
const HIGH={west:16.1,east:15.95},NORTH=-22.2
const paving:Finish={ceiling:0xa5a29b,lamp:'line',
  floor:{size:[.5,.5],joint:'#76736d',rows:['#98958e'],grain:12},wall:{size:[2.4,1.2],joint:'#8b867d',rows:['#aaa59a'],grain:8}}
const west=HIGH.west,east=HIGH.east
const concrete=0x9c978d

/** Metres east from the middle of the footbridge along the platform, and south from the stairs. */
const bridge=placing([-4885.1,-5992.5],[25.4,6.4])
const TOP=29.6,HALL={west:-3.6,east:6.7,north:-4.5,south:5.8},GAP=1.75
// The pavement across the north landing is 27.34–27.37 m high.
const northLanding=(offset:number)=>bridge.spot(1+offset,-41.9,27.38)
const hall:Finish={ceiling:0xd8d2c2,floor:{size:[.6,.6],joint:'#77797a',rows:['#a3a4a1'],grain:10},wall:{size:[1.2,1.2],joint:'#b9bab5',rows:['#dfe0db'],grain:4}}
const steel=0x56636e,red=0x9c4238

export const pitajanmaki:CoastStation={name:'Pitäjänmäki',sv:'Sockenbacka',decks:['w125828479'],tracks:['3–4'],ownRoofs:true,
  roofs:[{id:'w125828526',width:5.875,from:[-4747.2,-5955.5],to:[-4856.75,-5985.8],wood:{post:'round',gable:true}}],
  ways:[{id:'w125828492',top:road.at(34,0),foot:road.spot(15.5,0,east),width:2.4,steps:29,to:street},
    {id:'w125828521',top:road.at(-33,0),foot:road.spot(-15.5,0,west),width:2.4,steps:27,to:street}],
  rooms:[
    {id:'w47037476',height:2.45,finish:paving,
      rim:[road.corner(-15.6,NORTH,15.75),road.corner(-11.6,NORTH,15.75),road.corner(-11.6,-14,west),road.corner(-11.6,4,west),road.corner(-11.6,11,15.55),
        road.corner(-15.6,11,15.55),road.corner(-15.6,4,west),road.corner(-15.6,1.3,west),road.corner(-15.6,-1.3,west),road.corner(-15.6,-14,west)],
      open:{0:true,1:'rail',2:'rail',3:'rail',4:true,7:20.3},lamps:[[road.at(-13.6,NORTH+.5),road.at(-13.6,10.5)]]},
    {id:'west-north',height:{walls:17.3},finish:paving,
      rim:[road.corner(-15.6,-25,15.65),road.corner(-11.6,-25,15.65),road.corner(-11.6,NORTH,15.75),road.corner(-15.6,NORTH,15.75)],open:{0:true,1:'rail',2:true}},
    {id:'west-south',height:{walls:16.6},finish:paving,
      rim:[road.corner(-15.6,11,15.55),road.corner(-11.6,11,15.55),road.corner(-11.6,14.5,15.42),road.corner(-15.6,14.5,15.42)],open:{0:true,1:'rail',2:true}},
    {id:'w125828489',height:2.6,finish:paving,
      rim:[road.corner(11.4,-19,15.55),road.corner(15.6,-19,15.55),road.corner(15.6,-8,east),road.corner(15.6,-1.3,east),road.corner(15.6,1.3,east),
        road.corner(15.6,4,east),road.corner(15.6,11,15.5),road.corner(11.4,11,15.5),road.corner(11.4,4,east),road.corner(11.4,-8,east)],
      open:{0:true,3:20.3,6:true,7:'rail',8:'rail',9:'rail'},lamps:[[road.at(13.5,-18.5),road.at(13.5,10.5)]]},
    {id:'east-north',height:{walls:16.4},finish:paving,
      rim:[road.corner(11.4,-23.5,15.42),road.corner(15.6,-23.5,15.42),road.corner(15.6,-19,15.55),road.corner(11.4,-19,15.55)],open:{0:true,2:true,3:'rail'}},
    {id:'east-south',height:{walls:16.6},finish:paving,
      rim:[road.corner(11.4,11,15.5),road.corner(15.6,11,15.5),road.corner(15.6,15.5,15.4),road.corner(11.4,15.5,15.4)],open:{0:true,2:true,3:'rail'}},
    {id:'w36812847',height:2.8,finish:hall,
      rim:[bridge.corner(HALL.west,HALL.north,TOP),bridge.corner(-GAP,HALL.north,TOP),bridge.corner(GAP,HALL.north,TOP),bridge.corner(HALL.east,HALL.north,TOP),
        bridge.corner(HALL.east,-1.4,TOP),bridge.corner(HALL.east,1.4,TOP),bridge.corner(HALL.east,HALL.south,TOP),
        bridge.corner(GAP,HALL.south,TOP),bridge.corner(-GAP,HALL.south,TOP),bridge.corner(HALL.west,HALL.south,TOP)],
      open:{0:'window',1:true,2:'window',3:'window',4:true,5:'window',6:'window',7:true,8:'window',9:'window'},
      lamps:[[bridge.at(1.8,HALL.north+.8),bridge.at(1.8,HALL.south-.8)]]}],
  walks:[{id:'w4236258',line:[bridge.spot(-2.9,118.6,23),bridge.spot(0,HALL.south,TOP)],width:3.5},
    {id:'w4236258',line:[bridge.spot(0,HALL.north,TOP),northLanding(0)],width:3.5},
    {id:'w36812915',line:[bridge.at(26.2,0),bridge.spot(HALL.east,0,TOP)],width:2.6,steps:54,glass:steel}],
  rails:[-1,1].flatMap(e=>[[bridge.spot(-2.9+e*1.7,118.6,23),bridge.spot(e*1.7,HALL.south,TOP)] as const,
    [bridge.spot(e*1.7,HALL.north,TOP),northLanding(e*1.7)] as const]),
  shafts:[{id:'n3264278029',at:bridge.at(-2.2,.2),upper:TOP,door:bridge.at(-2.2,-2),sameSide:true,to:['Silta','Raiteet 3–4']}],
  walls:[
    // The edges of the pavements towards the road.
    road.block([-11.5,-25],[-11.5,11],14,15.5,.25,concrete),road.block([11.3,-19],[11.3,11],14,15.35,.25,concrete),
    // The slab, the legs and the red roof of the hall on the footbridge.
    bridge.block([HALL.west,.65],[HALL.east,.65],TOP-.45,TOP-.03,10.3,concrete),
    bridge.block([HALL.west-.4,.65],[HALL.east+.4,.65],TOP+2.82,TOP+3.05,11.1,red),
    ...[-3.3,6.3].flatMap(a=>[-3.6,3].map(b=>bridge.block([a-.2,b],[a+.2,b],20.3,TOP-.45,.4,steel)))],
  // Where the platform ends above the ground, and along its side over the street.
  fences:road.beside(-21.96,22.95,1.92),
  screens:[{room:'w47037476',side:8,at:3.2},{room:'w125828489',side:2,at:4}],
  signs:[
    {at:road.spot(-15.45,-2.9,18.33),towards:road.at(0,-2.9),width:1.7,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left',flat:true},
    {at:road.spot(15.45,2.9,18.3),towards:road.at(0,2.9),width:1.7,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left',flat:true},
    {at:bridge.spot(0,HALL.north-.15,TOP+2.4),towards:bridge.at(0,-40),width:2.4,text:'Pitäjänmäki',sv:'Sockenbacka',flat:true},
    {at:bridge.spot(0,HALL.south+.15,TOP+2.4),towards:bridge.at(0,40),width:2.4,text:'Pitäjänmäki',sv:'Sockenbacka',flat:true},
    {at:bridge.spot(HALL.east-.6,0,TOP+2.45),towards:bridge.at(-3,0),width:1.7,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'down',back:{text:'Takkatie',sv:'Spiselvägen',arrow:'up'}}],
  houses:['w36812847','w125828536']}
