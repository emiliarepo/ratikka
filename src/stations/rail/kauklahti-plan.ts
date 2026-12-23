import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish,Room} from './passages.js'

// Two underpasses. The paths, stairs and platforms follow OpenStreetMap, and the lifts, the width of the western
// underpass and its yard the design map of the railway. Looks come from photographs, and heights from the height
// survey and the counted steps.
const finish:Finish={floor:{size:[.6,.3],joint:'#8b877f',rows:['#b3aea4'],grain:12},ceiling:0xc6c4bd,
  wall:{size:[2.4,1.35],joint:'#7f7b74',rows:['#a9a59c'],grain:9},lamp:'line'}
const roof=0x3a4247,red=0xb3262b
const hansatie=['Hansatie','Hansavägen'] as const,vantinportti=['Vantinportti','Fantsporten'] as const
const one={text:'Raide 1',sv:'Spår 1',width:2.3} as const,two={text:'Raiteet 2–3',sv:'Spår 2–3',width:2.7} as const

type Pair=readonly [west:number,north:number]
type Pane=readonly [y:number,from:Pair,to:Pair]

/** From the foot of the western stairs: to the west along the platforms, and to the north. */
const w=placing([-19235,-2215.5],[-.8196,.5729])
/** The western underpass, its ceiling, and the ground over it. */
const LOW=2.7,CEILING=5.3,GROUND=6.65
/** Its walls, and its ends: the path under the last track, the glass house over the ramp's foot, and the yard. */
const EAST=3.1,WEST=11.2,SOUTH=-38,HOUSE=[-24.3,-16.9] as const,NORTH=-1.8
/** The ramp to platforms 2 and 3 climbs to the east, between these sides. */
const RAMP=[-23.1,-20.1] as const,TOP=7.89,END=-62.8
const climb=(a:number)=>LOW+(TOP-LOW)*a/END

/** From the top of the stairs at Vantinportti, 435 m farther east. */
const e=placing([-18877.9,-2463.2],[-.8196,.5729])
/** Hansatie, the path to platform 1 below it, platforms 2 and 3, and the cycle path under the tracks. */
const STREET=11.2,WALK=8.25,ISLAND=7.75,PATH=2.5
/** The cycle path, from its fence beside the road to the wall with the stairs. */
const FENCE=-22,WALL=-14.6,ROOF=5.3
/** The middle line of the lift and the corridor beside each flight, and of the flight. */
const lift={one:-2.8,two:-20.7},stairs={one:.1,two:-17.5}
const LIFT=-13.2,DOOR=-11.8

/** The cycle path under Hansatie, which climbs at an even slope to the street on the far side. */
const tunnel=[[-18.6,2.2],[-18.4,12.7],[-17.2,22.3],[-10.8,35.3],[-2.8,42.9],[14.2,47],[26.6,47.1]] as const
const FAR=7.7
function tube(line:readonly (readonly [number,number])[],half:number,from:number,to:number):Room[]{
  const run=[0]
  for(let i=1;i<line.length;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
  const sides=line.map(([a,n],i)=>{
    // Neighbours share a corner halfway between their directions. The first one meets a straight wall.
    const [p,q]=[line[Math.max(0,i-1)],line[Math.min(line.length-1,i+1)]],l=Math.hypot(q[0]-p[0],q[1]-p[1])
    const u=i?(q[1]-p[1])/l:1,v=i?-(q[0]-p[0])/l:0,y=from+(to-from)*run[i]/run[run.length-1]
    return [e.corner(a-half*u,n-half*v,y),e.corner(a+half*u,n+half*v,y)] as const
  })
  return sides.slice(1).map(([c,d],i)=>{
    const [a,b]=sides[i],inside=(p:readonly number[],q:readonly number[],s:number)=>[p[0]+(q[0]-p[0])*s,p[2]+(q[2]-p[2])*s] as const
    const middle=[(a[0]+b[0])/2,0,(a[2]+b[2])/2],end=[(c[0]+d[0])/2,0,(c[2]+d[2])/2]
    return {id:`w95087218-${i+1}`,height:2.8,finish,rim:[a,b,d,c],open:{0:true,2:true},lamps:[[inside(middle,end,.05),inside(middle,end,.95)]]}
  })
}

const panes=({spot}:typeof w,height:number,rows:readonly Pane[])=>
  rows.map(([y,a,b])=>({line:[spot(...a,y),spot(...b,y)] as const,height}))

export const kauklahti:CoastStation={name:'Kauklahti',sv:'Köklax',decks:['w82662880','w461441829'],tracks:['1','2–3'],
  ways:[{id:'w83530218',top:w.at(-19.4,0),foot:w.spot(0,0,LOW),width:2.6,steps:30,vault:true,to:hansatie}],
  walks:[
    {id:'w83530220',line:[w.at(-19.3,0),w.at(-22,-.6),w.at(-25.8,-3.2)],width:2.4},
    // Vantinportti, platform 1: Hansatie, the path to the platform and the cycle path lie above each other.
    {id:'w122563216',line:[e.spot(0,stairs.one,STREET),e.spot(-8.5,stairs.one,WALK)],width:2.4,steps:19},
    {id:'w679289402',line:[e.spot(0,stairs.one,WALK),e.spot(WALL+.1,stairs.one,PATH)],width:2.4,steps:36,dug:3.4},
    {id:'w679289407',line:[e.spot(-9.9,1.3,WALK),e.spot(-9.9,-1.8,WALK)],width:2.8,dug:true},
    {id:'w679289405',line:[e.spot(DOOR,lift.one-.05,WALK),e.spot(3.4,lift.one-.05,WALK)],width:2.5,dug:true},
    {id:'w679289408',line:[e.spot(0,-.15,WALK),e.spot(3.2,-.15,WALK)],width:3,dug:true},
    {id:'w461441838',line:[e.spot(DOOR,lift.one-.05,STREET),e.spot(1.9,lift.one-.05,STREET)],width:2.5},
    {id:'w122563214',line:[e.spot(.95,2.4,STREET),e.spot(.95,-1.8,STREET)],width:1.9},
    // Platforms 2 and 3.
    {id:'w122563215',line:[e.spot(-.3,stairs.two,ISLAND),e.spot(WALL,stairs.two,PATH)],width:2.4,steps:35,dug:3.3},
    {id:'w461441836',line:[e.spot(DOOR,lift.two-.05,ISLAND),e.spot(2.1,lift.two-.05,ISLAND)],width:2.5,dug:true},
    {id:'w679289411',line:[e.spot(.9,-21.6,ISLAND),e.spot(.9,-16.2,ISLAND)],width:2.4,dug:true}],
  shafts:[
    {id:'lift-1',at:e.at(LIFT,lift.one),upper:STREET,lower:PATH,middle:{y:WALK,name:'Raide 1'},door:e.at(-10.9,lift.one),to:['Hansatie','Vantinportti']},
    {id:'lift-2',at:e.at(LIFT,lift.two),upper:ISLAND,lower:PATH,door:e.at(-10.9,lift.two),to:['Raiteet 2–3','Vantinportti']}],
  rooms:[
    // West: two halves under the tracks, and a hall with daylight between them.
    {id:'w22883246',height:CEILING-LOW,finish,
      rim:[w.corner(EAST,SOUTH,LOW),w.corner(WEST,SOUTH,LOW),w.corner(WEST,HOUSE[0],LOW),w.corner(EAST,HOUSE[0],LOW)],
      open:{0:true,2:true},lamps:[[w.at(5,SOUTH+1),w.at(5,HOUSE[0]-.5)],[w.at(9.3,SOUTH+1),w.at(9.3,HOUSE[0]-.5)]]},
    {id:'west-hall',height:{walls:GROUND+.15},finish,
      rim:[w.corner(0,HOUSE[0],LOW),w.corner(EAST,HOUSE[0],LOW),w.corner(WEST,HOUSE[0],LOW),w.corner(WEST,HOUSE[1],LOW),
        w.corner(EAST,HOUSE[1],LOW),w.corner(0,HOUSE[1],LOW),w.corner(0,RAMP[1],LOW),w.corner(0,RAMP[0],LOW)],
      open:{1:CEILING,3:CEILING,6:CEILING}},
    {id:'west-north',height:CEILING-LOW,finish,
      rim:[w.corner(EAST,HOUSE[1],LOW),w.corner(WEST,HOUSE[1],LOW),w.corner(WEST,NORTH,LOW),w.corner(EAST,NORTH,LOW)],
      open:{0:true,2:true},lamps:[[w.at(5,HOUSE[1]+.5),w.at(5,NORTH-1)],[w.at(9.3,HOUSE[1]+.5),w.at(9.3,NORTH-1)]]},
    {id:'west-yard',height:{walls:GROUND+.2},finish,
      rim:[w.corner(0,NORTH,LOW),w.corner(EAST,NORTH,LOW),w.corner(WEST,NORTH,LOW),w.corner(WEST,3.3,LOW),w.corner(WEST,6.5,LOW),
        w.corner(0,6.5,LOW),w.corner(0,1.4,LOW),w.corner(0,-1.4,LOW)],
      open:{1:CEILING,3:true,6:true}},
    {id:'w95237023',height:{walls:7.35},finish,
      rim:[w.corner(WEST,3.3,LOW),w.corner(64,.7,7.15),w.corner(64,3.9,7.15),w.corner(WEST,6.5,LOW)],open:{1:true,3:true}},
    {id:'w814859418',height:{walls:GROUND},finish,
      rim:[w.corner(EAST,-55,3.1),w.corner(WEST,-55,3.1),w.corner(WEST,SOUTH,LOW),w.corner(EAST,SOUTH,LOW)],open:{0:true,2:CEILING}},
    {id:'west-river',height:{walls:5.4},finish,
      rim:[w.corner(EAST+1,-70,3.2),w.corner(WEST+1,-70,3.2),w.corner(WEST,-55,3.1),w.corner(EAST,-55,3.1)],open:{0:true,2:true}},
    // The ramp starts under the ground and ends between glass walls.
    {id:'w36843485',height:CEILING-LOW,finish,
      rim:[w.corner(-9.5,RAMP[0],climb(-9.5)),w.corner(0,RAMP[0],LOW),w.corner(0,RAMP[1],LOW),w.corner(-9.5,RAMP[1],climb(-9.5))],
      open:{1:true,3:true},lamps:[[w.at(-9,-21.6),w.at(-.5,-21.6)]]},
    ...([[-9.5,-36,7.15],[-36,END,8]] as const).map(([from,to,walls],i):Room=>({id:`ramp-${i+1}`,height:{walls},finish,
      rim:[w.corner(to,RAMP[0],climb(to)),w.corner(from,RAMP[0],climb(from)),w.corner(from,RAMP[1],climb(from)),w.corner(to,RAMP[1],climb(to))],
      open:{1:true,3:true}})),
    // East: the cycle path beside the road, under the bridges of the tracks.
    {id:'w815627726',height:{walls:4.5},finish,
      rim:[e.corner(FENCE,-37.5,2.35),e.corner(-16.4,-37.5,2.35),e.corner(-16.4,-29.5,PATH),e.corner(FENCE,-29.5,PATH)],open:{0:true,2:true,3:'rail'}},
    {id:'w95087218',height:{walls:6.3},finish,
      rim:[e.corner(FENCE,-29.5,PATH),e.corner(-16.4,-29.5,PATH),e.corner(WALL,-29.5,PATH),
        ...[lift.two-1.1,lift.two+1.1,stairs.two-1.25,stairs.two+1.25,-4.6].map(n=>e.corner(WALL,n,PATH)),e.corner(FENCE,-4.6,PATH)],
      open:{0:true,3:5,5:5.2,7:ROOF,8:'rail'}},
    {id:'under-hansatie',height:ROOF-PATH,finish,
      rim:[e.corner(FENCE,-4.6,PATH),...[-4.6,lift.one-1.1,lift.one+1.1,stairs.one-1.25,stairs.one+1.25,2.2].map(n=>e.corner(WALL,n,PATH)),
        e.corner(-16.6,2.2,PATH),e.corner(-20.6,2.2,PATH),e.corner(FENCE,2.2,PATH)],
      open:{0:true,2:5,4:true,7:true},lamps:[[e.at(-18.6,-4),e.at(-18.6,1.8)]]},
    ...tube(tunnel,2,PATH,FAR),
    {id:'far-end',height:{walls:FAR+1.6},finish,
      rim:[e.corner(26.6,49.1,FAR),e.corner(26.6,45.1,FAR),e.corner(29.5,45.1,FAR),e.corner(29.5,49.1,FAR)],open:{0:true,2:true}},
    // The path from Vantinportti to platform 1, below the wall that carries Hansatie.
    ...([[3.4,112,WALK,WALK,11.35],[112,124,WALK,7.85,10.4],[124,138,7.85,7.3,8.6]] as const).map(([from,to,low,high,walls],i):Room=>
      ({id:`w464696064-${i+1}`,height:{walls},finish,
        rim:[e.corner(from,-3.95,low),e.corner(to,-3.95,high),e.corner(to,-1.65,high),e.corner(from,-1.65,low)],open:{0:'rail',1:true,3:true}}))],
  windows:[
    ...panes(w,2.2,[[GROUND+.15,[0,HOUSE[0]-.1],[WEST,HOUSE[0]-.1]],[GROUND+.15,[WEST,HOUSE[1]+.1],[0,HOUSE[1]+.1]],
      [GROUND+.15,[0,HOUSE[1]],[0,HOUSE[0]]],[GROUND+.15,[WEST,HOUSE[0]],[WEST,HOUSE[1]]]]),
    ...RAMP.map((n,i)=>({line:[w.spot(-9.5,n+(i?.1:-.1),7),w.spot(END+2,n+(i?.1:-.1),TOP)] as const,height:2.2})),
    // Glass round both houses at Vantinportti, on each floor.
    ...panes(e,2.6,[[STREET,[WALL,1.75],[-.1,1.75]],[STREET,[WALL,-4.15],[2,-4.15]],[STREET,[2,-4.15],[2,1.75]],[STREET,[WALL,-4.15],[WALL,1.75]],
      [WALK,[WALL,-4.15],[3.4,-4.15]],[WALK,[3.4,-1.55],[3.4,1.75]],[WALK,[WALL,-4.15],[WALL,1.75]],
      [ISLAND,[WALL,-22.1],[2.2,-22.1]],[ISLAND,[WALL,-16],[2.2,-16]],[ISLAND,[2.2,-22.1],[2.2,-20]],[ISLAND,[2.2,-17.5],[2.2,-16]],
      [ISLAND,[WALL,-22.1],[WALL,-16]]])],
  rails:panes(e,0,[[STREET,[0,-1.62],[-11.4,-1.62]],[WALK,[0,-1.62],[-8.4,-1.62]],[WALK,[-11.25,-1.62],[-11.9,-1.62]],[WALK,[-11.25,1.3],[-11.25,-1.6]],[ISLAND,[-.4,-19.5],[-11.4,-19.5]]])
    .map(({line})=>line),
  covers:[{from:w.spot(0,-20.6,LOW),to:w.spot(WEST,-20.6,LOW),width:7.4,top:8.95},
    {from:w.spot(-9.5,-21.6,climb(-9.5)),to:w.spot(END+1.8,-21.6,TOP),width:3.4,top:[9.2,10.5]},
    {from:w.spot(0,0,LOW),to:w.spot(-19.4,0,GROUND+.2),width:3.2,top:[8.9,9.9]},
    {from:e.spot(WALL,-1.2,STREET),to:e.spot(2,-1.2,STREET),width:5.9,top:13.75},
    {from:e.spot(WALL,-19.05,ISLAND),to:e.spot(2.2,-19.05,ISLAND),width:6.1,top:10.3}],
  walls:[
    // The slabs under the tracks, and the edges over both ends of the western underpass.
    w.block([(EAST+WEST)/2,SOUTH],[(EAST+WEST)/2,HOUSE[0]],CEILING+.05,6.1,WEST-EAST+1.6),
    w.block([(EAST+WEST)/2,HOUSE[1]],[(EAST+WEST)/2,NORTH],CEILING+.05,6.1,WEST-EAST+1.6),
    w.block([EAST-.8,SOUTH+.15],[WEST+.8,SOUTH+.15],CEILING+.03,GROUND+.3,.3),w.block([EAST-.8,NORTH-.15],[WEST+.8,NORTH-.15],CEILING+.03,GROUND+.2,.3),
    // Walls beside the stairs to platform 1.
    ...[-1.5,1.5].map(n=>w.block([0,n],[-19.4,n],LOW-.3,GROUND+.5,.24)),
    // The floor, walls and roofs of the houses at Vantinportti.
    e.block([WALL-.1,1.6],[3.4,1.6],2.2,STREET-.01,.6),e.block([WALL-.1,-4.15],[3.4,-4.15],2.2,WALK,.3),
    e.block([WALL-.1,-22.1],[2.2,-22.1],2.2,ISLAND,.3),e.block([WALL-.1,-16.05],[2.2,-16.05],2.2,ISLAND,.4),
    // Between the stairs and the corridors to the lifts, up to the floor.
    e.block([WALL+.05,-1.37],[0,-1.37],2.2,WALK-.01,.45),e.block([WALL+.05,-19.1],[-.3,-19.1],2.2,ISLAND-.01,.7),
    e.block([WALL-.1,-1.2],[WALL+.2,-1.2],5.35,WALK,6),e.block([WALL-.1,-19.05],[WALL+.2,-19.05],5.3,ISLAND,6.1),
    // The openings in the wall are wider and higher than the frames of the lifts. These close them.
    ...[lift.one,lift.two].flatMap(n=>[...[-1.17,1.17].map(d=>e.block([WALL+.02,n+d],[WALL+.18,n+d],PATH-.05,5.05,.4)),
      e.block([WALL+.02,n],[WALL+.18,n],PATH+2.27,5.05,2)]),
    e.block([1.9,-1.2],[3.7,-1.2],STREET-.35,STREET-.02,6.1,roof),e.block([WALL-.4,-1.2],[2.4,-1.2],14.45,14.7,6.6,roof),
    e.block([WALL-.4,-19.05],[2.6,-19.05],11,11.25,6.8,roof),
    // The gravel of the station pit would show in the corner beside the stairs.
    e.block([WALL-.06,2.13],[WALL+.1,2.13],2.4,ROOF,.16),
    // Hansatie over the mouth of the tunnel, and the low wall between the cycle path and the road.
    e.block([FENCE-.6,-3],[WALL-.1,-3],ROOF+.05,10.6,3.2),e.block([-22.4,-37.5],[-22.4,2.2],1.4,3.5,.6),
    e.block([-22.4,-4.6],[-22.4,2.2],1.4,10.4,.6),e.block([24.8,47.1],[26.5,47.1],FAR+2.85,FAR+3.7,6),
    // The red shelter on platforms 2 and 3.
    ...[-89.4,-79.6].flatMap(a=>[...[-23.2,-20.9].map(n=>w.block([a-.1,n],[a+.1,n],TOP-.1,TOP+2.75,.2,red)),
      w.block([a-.1,-22.05],[a+.1,-22.05],TOP+2.55,TOP+2.75,2.5,red)]),
    w.block([-89.5,-22.05],[-79.5,-22.05],TOP+2.75,TOP+2.85,2.8,0xd4dadb)],
  fences:[...w.beside(-190,-26,-12).map(([[x,z],[u,v]])=>[[x,z,6.95],[u,v,6.95]] as const),
    // Where platform 1 ends above the ground.
    [[-19296.03,-2168.53],[-19294.29,-2164.7]],[[-19072.12,-2320.35],[-19075.7,-2324.03]]],
  signs:[
    {at:w.spot(7.2,SOUTH-.02,6.3),towards:w.at(7.2,-60),width:3.6,text:'Kauklahti',sv:'Köklax',flat:true},
    {at:w.spot(7.2,-26,LOW+2.3),towards:w.at(7.2,-60),...two,width:2.3,arrow:'right',back:{text:'Hyttimestarintie',arrow:'up'}},
    {at:w.spot(7.2,-15.5,LOW+2.3),towards:w.at(7.2,10),...two,width:2.3,arrow:'left',back:{...one,arrow:'up'}},
    {at:w.spot(7.2,NORTH+.02,6.2),towards:w.at(7.2,20),width:3.6,text:'Kauklahti',sv:'Köklax',flat:true},
    {at:w.spot(-.1,0,LOW+2.85),towards:w.at(10,0),...one,arrow:'up',flat:true},
    {at:w.spot(64.2,2.3,9.7),towards:w.at(90,-.5),...one,arrow:'up',ground:7.15},
    {at:e.spot(WALL-.15,stairs.two,5.6),towards:e.at(-30,stairs.two),...two,arrow:'up',flat:true},
    {at:e.spot(-18.6,-4.75,5.7),towards:e.at(-18.6,-40),...one,arrow:'right',flat:true},
    {at:e.spot(WALL-.15,-10,5.4),towards:e.at(-30,-10),width:3.6,text:'Kauklahti',sv:'Köklax',flat:true},
    {at:e.spot(.95,2,STREET+2.75),towards:e.at(.95,20),width:3.2,text:'Kauklahti',sv:'Köklax',flat:true},
    {at:e.spot(3.55,lift.one,WALK+2.45),towards:e.at(20,lift.one),width:2.2,text:vantinportti[0],sv:vantinportti[1],arrow:'up',flat:true},
    {at:e.spot(2.35,-18.75,ISLAND+2.4),towards:e.at(20,-18.75),width:2.2,text:vantinportti[0],sv:vantinportti[1],arrow:'up',flat:true},
    {at:e.spot(26.8,47.1,FAR+3.2),towards:e.at(50,47.1),width:3.2,text:'Kauklahti',sv:'Köklax',flat:true},
    ...w.letters([['A',-290,-20,8.5+2.6,8.4],['B',-232,-20,8.3+2.6,8.2],['C',-170,-20,8.1+2.6,8],['D',-110,-20,8+2.6,7.9]])],
  houses:['w322097436','w1100792104','w1100792105','w803093180']}
