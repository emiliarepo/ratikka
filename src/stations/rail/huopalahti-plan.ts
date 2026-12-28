import {tread,type Flight} from '../../town/streets/steps/surface.js'
import {placing} from './coast-frame.js'
import type {CoastStation,Spot} from './coast-plan.js'
import type {Finish,Tiles} from './passages.js'

// The ways follow OpenStreetMap and HSL's station map. The entrance hall, its columns, doors and tiles follow
// photographs: their perspective, with the ticket machine and the stairs of the map, gives the size of the hall.
/** Metres north-west along the platforms, and across them towards tracks 1 and 2. */
const k=placing([-2965.52,-5436.17],[-.812,-Math.sqrt(1-.812**2)])
/** The platforms, the underpasses, and the tram stop under the tracks. */
const TOP=22.71,EAST=22.69,LOW=17.4,TRAM=17.27
/** From the floor of a room to its ceiling, and up to the underside of the paving. */
const TALL=2.85,CEILING=LOW+TALL,SOFFIT=22.36

const green=0x3f5a45,brown=0x3b2b22,plain=0xb9b4a8,dark=0x50555a
const tiles=(colours:readonly string[],joint:string):Tiles=>({size:[.15,.15],joint,rows:colours,grain:9})
const chocolate=tiles(['#33241c','#38281f'],'#8d8379'),navy=tiles(['#1c2440','#202947'],'#8f949c'),white=tiles(['#d8d6cd','#dedcd4'],'#a9a69d')
const greens=tiles(['#396756','#3e705c','#356955'],'#859382')
const stone:Tiles={size:[.6,.6],joint:'#8a7d6b',rows:['#9a8c78'],grain:14}
const hall:Finish={floor:stone,wall:chocolate,frame:green,lamp:'line',ceiling:{size:[.12,.12],joint:'#77736b',rows:['#24231f'],grain:4}}
const reds=tiles(['#9e3022','#a63727','#952b1e'],'#74392e'),yellows=tiles(['#d3a63c','#dab04a'],'#9c8240')
/** Bricks of the platforms: grey beside the tracks, red in the middle. */
const brick=(rows:readonly string[],joint:string):Tiles=>({size:[.21,.105],joint,rows,grain:22})
const grey=brick(['#a39e96','#99948c','#a8a39b'],'#837e77'),rust=brick(['#7c5a51','#75544b','#836157'],'#64504a')
const underpass:Finish={floor:{size:[1.2,1.2],joint:'#66635d',rows:['#6d6a64'],grain:10},ceiling:0xc4c1b9,lamp:'line',
  wall:{size:[2.4,1.4],joint:'#827d74',rows:['#aaa499'],grain:8}}
const asphalt:Tiles={size:[2.4,2.4],joint:'#5f6061',rows:['#626364'],grain:6}
const setts:Tiles={size:[.3,.3],joint:'#5d564e',rows:['#7c7267','#766c62'],grain:12}

const tramHall:Finish={...underpass,wall:white,floor:setts}

/** The hall lies between the stairs to tracks 3 and 4 and those to tracks 1 and 2. Doors in the south lead to the cycle path. */
const NORTH=-131.3,BAY=-129,DOORS=-145,LIFT=-135.5,FRONT=LIFT+1.35,GLASS=-136.9
const STAIR34=[-1.2,1.6] as const,STAIR12=[15.5,17.9] as const,FACE=14.95,WEST=6.2
const SOUTH34=.2,SOUTH12=16.1
/** The near wall of the cycle tunnel south of the hall. */
const CYCLE=-147.48,FAR=-150.5
const corner=(s:number,r:number,y=LOW)=>k.corner(s,r,y)
/** On the cycle path, which climbs towards the north-east. */
const path=(s:number,r:number)=>corner(s,r,17.505+.0155*r)
/** The northern underpass, and where its stairs from the street end. */
const N0=132.84,N1=136.56,STREET=-12.04,INNER=-9.03,RAMP=29
const N34=[-.95,1.95] as const,N12=[16.2,19] as const

const steps=(id:string,top:number,foot:number,[a,b]:readonly [number,number],high:number,steps:number)=>({id,width:b-a,steps,vault:true as const,ownSign:true as const,
  top:[...k.at(top,(a+b)/2),high] as Spot,foot:k.spot(foot,(a+b)/2,LOW),to:['Alikulku','Undergång'] as const})
/** The wall between the ceiling at the foot of some stairs and the floor above. */
const lintel=(s:number,[a,b]:readonly [number,number],high:number)=>k.block([s,a-.2],[s,b+.2],CEILING-.02,high,.16,brown)
/** A walk along the platforms, between two lines. */
const floor=(id:string,s0:number,s1:number,r0:number,r1:number,y:number)=>({id,line:[k.spot(s0,(r0+r1)/2,y),k.spot(s1,(r0+r1)/2,y)],width:r1-r0})
/** Three lit posters in a blue case on the wall opposite tracks 3 and 4, by the middle of the case. */
const CASES=[-137.9,-142.1]
/** The name of the station on the eaves, towards the trains on both sides. */
const eaves=(s:number,r:number,half:number,y:number)=>[-1,1].map(side=>({at:k.spot(s,r+side*(half+.47),y+2.86),towards:k.at(s,r+side*20),
  width:2.2,text:'Huopalahti   Hoplax',flat:true as const}))
/** Tiled walls of the tram stop, from one end to the other: red ones with the line they stand on, and yellow ones. */
const RED=[[2.1,7.8,-14.1],[20.7,31.6,-11.95],[-9.4,-1.2,-13.95]] as const,YELLOW=[[4.4,13.4],[17,25.6]] as const
const PIER=1.42,STOP_CASES=[[-17.5,1.57],[8.4,PIER-.145],[21.3,PIER-.145]] as const
/** White edge stones, a grooved strip, grey bricks and red ones. */
const rows=[[0,.62,0xd2cec4],[.62,.95,0x6e6c69],[.95,2.9,grey],[2.9,7,rust]] as const

// The city draws these steps. Follow the same treads through the opening instead of
// snapping up to the platform as soon as the walker is within reach of its floor.
const foot=k.at(-16.56,19),head=k.at(-36.55,18.81)
const dx=head[0]-foot[0],dz=head[1]-foot[1],length=Math.hypot(dx,dz)
const stair:Flight={source:['s86663','w84722930'],x:foot[0],z:foot[1],y:17.02,tx:dx/length,tz:dz/length,
  width:2.9,rise:(22.48-17.02)/34,run:length/34,count:34,landing:.6}
const flight=[stair]
export function tramStair(x:number,z:number,y:number){
  const h=tread(flight,x,z)
  if(h===undefined||Math.abs(h-y)>.62)return null
  return {x,z,y:h,blocked:false,kind:'steps',id:stair.source[1],object:stair}
}

export const huopalahti:CoastStation={name:'Huopalahti',sv:'Hoplax',decks:['w852607669','w852607662'],tracks:['3–4','1–2'],
  ways:[
    steps('w84948353',-114.7,NORTH,STAIR34,TOP,46),
    steps('w84948357',-119.7,BAY,STAIR12,EAST,32),
    steps('w85547462',115.2,N0,N34,TOP,46),
    steps('w85547461',115.4,N0,N12,22.62,46)],
  walks:[
    // Beside both southern stairs a floor leads on to the lifts.
    floor('w345608042',-114.85,NORTH,1.8,3.3,TOP),floor('w852607669',-114.85,NORTH,-2.8,-1.4,TOP),floor('w345608056',NORTH,FRONT,-2.8,3.3,TOP),
    floor('w345608044',-114.85,-119.7,14.9,19.6,EAST),floor('w345608060',-119.7,BAY,18.1,19.6,EAST),floor('w345608041',BAY,FRONT,14.9,19.6,EAST),
    // The short stair rises from the bend at the back of the tram stop.
    {id:'w890933910',line:[k.spot(4.6,-33.1,17.22),k.spot(4.8,-39.9,18.94)],width:2.5,steps:11,dug:true},
    // The street ends of the northern underpass.
    {id:'w340001795',line:[k.spot(138.8,-10.53,LOW),k.spot(150.5,-10.53,22.1)],width:2.6,steps:29,dug:3},
    {id:'w25595808',line:[k.spot(134.7,RAMP,LOW),k.spot(134.7,41,19.04)],width:3.15,dug:true},
    // The cycle path turns at the mouth, is level where it bends, and climbs beside the tracks to Angervotie.
    {id:'w777949077',line:[k.spot(134.7,-10.85,LOW),k.spot(133.1,-10.85,LOW),k.spot(130.09,-12.31,17.8),k.spot(129.5,-12.6,17.8),k.spot(129,-12.64,17.8),k.spot(118,-13.5,19.48)],width:2.4,dug:3.2},
    // A floor below each bend closes the open corner, and the slope meets the level part without a lip.
    {id:'w777949077',line:[k.spot(132.5,-10.9,17.39),k.spot(133.4,-10.9,17.39)],width:2.3},
    {id:'w777949077',line:[k.spot(130.81,-11.96,17.695),k.spot(130.16,-12.275,17.798)],width:2.4},
    {id:'w777949077',line:[k.spot(129.94,-12.48,17.798),k.spot(129.06,-12.72,17.798)],width:2.36}],
  shafts:[
    {id:'n3522511513',at:k.at(LIFT,SOUTH34),lower:LOW,door:k.at(LIFT+1.3,SOUTH34),sameSide:true,to:['Raiteet 3–4','Alikulku']},
    {id:'n3522511533',at:k.at(LIFT,SOUTH12),upper:EAST,lower:LOW,door:k.at(LIFT+1.3,SOUTH12),sameSide:true,to:['Raiteet 1–2','Alikulku']},
    {id:'n4548292513',at:k.at(0,1.6),lower:TRAM,door:k.at(1.3,1.6),to:['Raiteet 3–4','Pikaraitiolinja 15']},
    {id:'n3522511350',at:k.at(4.5,19.2),lower:TRAM,door:k.at(4.5,20.5),sameSide:true,to:['Raiteet 1–2','Pikaraitiolinja 15']}],
  // The stairs between the platforms and the tram stop.
  holes:[{line:[k.at(-36.7,.35),k.at(-24.3,.35)],width:2.93},
    {line:[k.at(-36.7,18.82),k.at(-24.3,18.93)],width:2.93}],
  stairHouses:[
    {line:[k.at(-114.7,.25),k.at(-141.4,.25)],width:6.1,colour:green,closed:19.6,foot:1.45,front:[-1.4,1.5],left:[16,18.6]},
    {line:[k.spot(-114.7,17.25,EAST),k.spot(-141.8,17.25,EAST)],width:4.7,colour:green,closed:19.6,foot:1.45,front:[-.8,2]},
    {line:[k.at(115.2,.4),k.at(137.5,.4)],width:4.4,colour:green,closed:17.7,foot:1.45,front:[-1.4,1.6]},
    {line:[k.at(115.5,17.7),k.at(137.6,17.7)],width:3.7,colour:green,closed:17.4,foot:1.45,front:[-1.5,1.3]},
    {line:[k.at(1.4,1.6),k.at(-1.6,1.6)],width:2.5,colour:green,closed:3,front:[-.8,.8]},
    {line:[k.at(2.9,19.2),k.at(6.3,19.2)],width:2.7,colour:green,closed:0,right:[.7,2.5]}],
  rooms:[
    {id:'w345608065',height:TALL,finish:hall,along:2,clad:{2:navy,4:navy,14:navy,17:navy,18:navy},
      rim:[corner(NORTH,STAIR34[0]),corner(NORTH,STAIR34[1]),corner(NORTH,STAIR12[0]),corner(BAY,STAIR12[0]),corner(BAY,STAIR12[1]),
        corner(FRONT,STAIR12[1]),corner(FRONT,SOUTH12+1.1),corner(FRONT,FACE),
        // The glass front: a window, a door, a window, a door and a window.
        corner(DOORS,FACE),corner(DOORS,13.7),corner(DOORS,11.7),corner(DOORS,10.6),corner(DOORS,8.6),corner(DOORS,WEST),
        corner(GLASS,WEST),corner(GLASS,SOUTH34+1.1),corner(FRONT,SOUTH34+1.1),corner(FRONT,SOUTH34-1.1),corner(FRONT,STAIR34[0])],
      open:{0:true,3:true,6:true,8:'window',9:true,10:'window',11:true,12:'window',16:true},
      pillars:[7.9,10.6,13.3].map(r=>({at:k.at(GLASS,r),size:[.72],colour:0xdedcd4,tiles:white})),
      lamps:[-132.6,-135.2].map(s=>[k.at(s,-.6),k.at(s,17.4)] as const).concat([-138.4,-140.8,-143.4].map(s=>[k.at(s,7),k.at(s,14.4)] as const))},
    // The space between the doors and the cycle path, under the same tracks.
    {id:'w345608046',height:TALL,finish:{...hall,floor:setts,ceiling:0xc9c8c2,wall:navy},
      rim:[corner(DOORS,WEST),corner(DOORS,FACE),path(CYCLE,FACE),path(CYCLE,WEST)],open:{0:true,2:true},
      pillars:[7.4,11.15,14.3].map(r=>({at:k.at(DOORS-.75,r),size:[.72],colour:0xdedcd4,tiles:white})),
      lamps:[[k.at(-146.6,6.8),k.at(-146.6,14.4)]]},
    // The cycle tunnel under all the tracks. The city's own walls stand behind these.
    {id:'w21056011',height:2.75,finish:{...underpass,floor:asphalt},
      rim:[path(CYCLE,-9.4),path(CYCLE,WEST),path(CYCLE,FACE),path(CYCLE,27.85),path(FAR,27.85),path(FAR,-9.4)],
      open:{1:true,3:true,5:true},lamps:[[k.at(-149,-8),k.at(-149,26.5)]]},
    {id:'w25595808',height:TALL,finish:underpass,along:4,
      rim:[corner(N0,INNER),corner(N0,N34[0]),corner(N0,N34[1]),corner(N0,N12[0]),corner(N0,N12[1]),corner(N0,RAMP),corner(N1,RAMP),corner(N1,INNER)],
      open:{1:true,3:true,5:true,7:true},lamps:[[k.at(133.5,INNER),k.at(133.5,RAMP)],[k.at(135.9,INNER),k.at(135.9,RAMP)]]},
    {id:'w25423680',height:{walls:22.64},finish:underpass,
      rim:[corner(N0,STREET),corner(N0,-9.77),corner(N0,INNER),corner(N1,INNER),corner(138.8,INNER),corner(138.8,STREET)],open:{0:true,2:true,4:true}},
    // From the platform crossing to the path behind the lining and the foot of the stairs to tracks 3 and 4.
    {id:'w140593846',height:3,finish:tramHall,
      rim:[corner(-13.95,-13.7,16.96),corner(-13.95,-9.7,16.96),corner(-16.15,-9.7,16.96),corner(-18.55,-9.7,16.96),
        corner(-18.55,-13.7,16.96),corner(-16.15,-13.7,16.96)],
      open:{0:true,2:true,4:true},lamps:[[k.at(-14.3,-11.7),k.at(-18,-11.7)]]},
    {id:'w25423951',height:3,finish:tramHall,
      rim:[corner(-16.15,-9.7,16.96),corner(-16.15,-.9,16.96),corner(-18.55,-.9,16.96),corner(-18.55,-9.7,16.96)],
      open:{1:true,3:true},lamps:[[k.at(-17.35,-9.4),k.at(-17.35,-1.2)]]},
    {id:'w84005919',height:{walls:19.96},finish:tramHall,
      rim:[corner(-16.15,-13.7,16.96),corner(-18.55,-13.7,16.96),corner(-18.55,-16.2,16.61),corner(-16.15,-16.2,16.61)],
      open:{0:true,2:true}},
    // Landings under the railway meet the first tread of each packed flight.
    {id:'w25423951',height:3,finish:tramHall,
      rim:[corner(-18.1,-1.05,16.96),corner(-18.1,1.85,16.96),corner(-14,1.85,16.96),corner(-14,-1.05,16.96),corner(-16.15,-1.05,16.96)],
      open:{0:true,2:true,4:true},lamps:[[k.at(-17.8,.4),k.at(-14.3,.4)]]},
    {id:'w1069833801',height:3,finish:tramHall,
      rim:[corner(-16.58,17.55,17.02),corner(-16.58,20.45,17.02),corner(-11.8,20.45,17.02),corner(-11.8,17.55,17.02)],
      open:{0:true,2:true},lamps:[[k.at(-16.3,19),k.at(-12.2,19)]]},
    // The west opening reaches the uphill path beside the tram lining.
    {id:'w1006092771',height:2.9,finish:tramHall,
      rim:[corner(-13.95,-51.67,16.81),corner(-13.95,-48.55,16.81),corner(-17.5,-48.55,17.83),corner(-17.5,-51.67,18.02),corner(-16.3,-51.67,17.47)],
      open:{0:true,2:true,3:true},lamps:[[k.at(-14.35,-50.1),k.at(-17.15,-50.1)]]},
    // The turn from the opposite platform to the street stairs.
    {id:'w890933912',height:3,finish:tramHall,
      rim:[corner(1.5,-33.1,16.98),corner(1.5,-29,16.98),corner(5.85,-29,16.98),corner(5.85,-33.1,17.22),corner(3.35,-33.1,17.22)],
      open:{0:true,3:true},lamps:[[k.at(2,-31),k.at(5.3,-31)]]},
    // From the lift at tracks 1 and 2, behind the wall of the tram stop, to its opening beside platform 11.
    {id:'w1433101663',height:2.7,finish:tramHall,
      rim:[corner(3,20.5,TRAM),corner(3,30.65,TRAM),corner(5.8,30.65,TRAM),corner(5.8,20.5,TRAM),corner(5.6,20.5,TRAM),corner(3.4,20.5,TRAM)],
      open:{1:true,4:true},lamps:[[k.at(4.4,21.5),k.at(4.4,30.6)]]},
    {id:'w345608043',height:3.35,finish:tramHall,
      rim:[corner(2,30.65,17.12),corner(2,34.6,17.12),corner(5.8,34.6,17.35),corner(5.8,30.65,TRAM),corner(3,30.65,TRAM)],
      open:{0:true,1:true,3:TRAM+2.7},lamps:[[k.at(3.9,31.2),k.at(3.9,34.3)]]}],
  doors:[[13.7,11.7],[10.6,8.6]].map(([a,b])=>({line:[k.spot(DOORS,a,LOW),k.spot(DOORS,b,LOW)],height:TALL,colour:green,inwards:k.at(-140,10)})),
  walls:[
    lintel(NORTH,STAIR34,SOFFIT),lintel(BAY,STAIR12,SOFFIT),lintel(N0,N34,24.9),lintel(N0,N12,24.9),
    // Low walls keep people on the landings away from the stairs.
    k.block([NORTH-.1,STAIR34[0]-.2],[NORTH-.1,STAIR34[1]+.2],SOFFIT,TOP+.98,.16,brown),
    k.block([BAY-.1,STAIR12[0]-.2],[BAY-.1,STAIR12[1]+.2],SOFFIT,EAST+.98,.16,brown),
    // The walls on both sides of the lifts, on the platforms and in the hall.
    ...([[SOUTH34,-2.8,3.3,TOP],[SOUTH12,14.9,19.6,EAST]] as const).flatMap(([r,a,b,y])=>[
      k.block([FRONT-.05,a],[FRONT-.05,r-1.1],y-.4,y+2.5,.12,0xd8d6cd),k.block([FRONT-.05,r+1.1],[FRONT-.05,b],y-.4,y+2.5,.12,0xd8d6cd),
      k.block([FRONT-.05,r-1.1],[FRONT-.05,r+1.1],y+2.3,y+2.5,.12,0xd8d6cd),
      k.block([FRONT-.05,r-1.1],[FRONT-.05,r+1.1],LOW+2.3,CEILING,.12,0xd8d6cd)]),
    // Ticket machine and timetables.
    k.block([NORTH-.3,8.1],[NORTH-.3,8.9],LOW-.05,LOW+1.86,.5,0xb7bcbd),k.block([NORTH-.57,8.18],[NORTH-.57,8.82],LOW+.32,LOW+1.7,.06,0x1660a8),
    ...CASES.map(s=>k.block([s-1.8,FACE-.04],[s+1.8,FACE-.04],LOW+.7,LOW+2.18,.08,0x1b4fa0)),
    ...[3.17,5.83].map(s=>k.block([s,20.05],[s,20.53],TRAM-.3,TRAM+2.7,.46,0xd8d6cd)),
    // The edge of the roof over the way out to the street beside platform 11.
    k.block([1.95,34.75],[6,34.75],20.35,20.75,.3,plain),
    // The northern stairs to Angervotie, held down to the floor of the underpass.
    ...[INNER,STREET].flatMap(r=>[k.block([138.8,r],[150.5,r],17,22.64,.28,plain),k.block([N0,r],[150.5,r],22.56,22.72,.38,dark)]),
    // The mouth towards Angervotie, and the walls that hold the bank and the street back beside the cycle path.
    k.block([N0,-12.18],[N0,-9.7],CEILING-.02,22.72,.24,plain),
    ...([[132.7,-9.72,129.7,-11.35,21.7,-.8],[129.7,-11.35,118,-12.25,20.9,-.1],
      [132.86,-12.04,129.3,-13.85,19.2,-.15],[129.3,-13.85,118,-14.75,19.05,.6]] as const)
      .map(([s0,r0,s1,r1,high,rise])=>({...k.block([s0,r0],[s1,r1],16.9,high,.2,plain),rise})),
    // Walls that hold the banks at the ends of the tram stop, each with the height at its other end.
    ...([[3.15,-9.6,3.15,-13.2,21.1,-1.5],[3.15,-13.2,5.9,-16.4,19.6,-1.6],
      [5.95,34.9,4.5,34.95,20.3,0],[4.5,34.95,4.75,38,20.3,-1],[4.75,38,5.3,42.2,19.3,-1.3]] as const)
      .map(([s0,r0,s1,r1,high,rise])=>({...k.block([s0,r0],[s1,r1],16.6,high,.24,plain),rise})),
    ...[3.26,5.94].map(s=>k.block([s,-33.1],[s+.2,-39.9],16.8,20.25,.18,plain)),
    // The passage ceiling is lower than the opening in the tram lining.
    k.block([-14.02,-13.95],[-14.02,-9.45],19.94,21.65,.18,dark),
    // The back wall continues past the piers to the turn into the street stair.
    k.block([1.66,-29.05],[1.66,-9.6],16.8,20.6,.16,plain),
    // Piers and walls that carry the tiles of the tram stop.
    ...RED.map(([a,b,s])=>k.block([s,a],[s,b],16.8,20.6,.2,0xa83422)),...YELLOW.map(([a,b])=>k.block([PIER,a],[PIER,b],16.8,20.6,.26,0xcda23e)),
    ...STOP_CASES.map(([r,s])=>k.block([s-.04,r-1.8],[s-.04,r+1.8],17.85,19.35,.08,0x1f2a3d)),
    // The ramp in the north-east.
    ...[-1.5,1.5].flatMap(d=>[k.block([134.7+d,RAMP],[134.7+d,41],17.2,20.02,.18,plain),k.block([134.7+d,RAMP],[134.7+d,41],19.98,20.12,.27,dark)])],
  posters:[...CASES.flatMap(s=>[-1.12,0,1.12].map(d=>[k.spot(s+d+.5,FACE-.09,LOW+.74),k.spot(s+d-.5,FACE-.09,LOW+.74)] as const)),
    ...STOP_CASES.flatMap(([r,s])=>[-1.12,0,1.12].map(d=>[k.spot(s-.09,r+d-.5,17.9),k.spot(s-.09,r+d+.5,17.9)] as const))],
  // The tram stop: red tiles across the tracks, yellow ones behind the platform, under warm lamps.
  tiled:[{line:[k.at(1.565,-29.05),k.at(1.565,-9.6)],low:16.85,high:18.26,tiles:greens,top:22},
    {line:[k.at(1.55,-21.5),k.at(1.55,-13.6)],low:16.85,high:20.6,tiles:yellows,top:22},
    ...RED.map(([a,b,s])=>({line:[k.at(s+.115,b),k.at(s+.115,a)] as const,low:16.85,high:20.6,tiles:reds,top:22})),
    ...YELLOW.flatMap(([a,b])=>[{line:[k.at(PIER-.145,a),k.at(PIER-.145,b)] as const,low:16.85,high:20.6,tiles:yellows,top:22},
      ...[a-.012,b+.012].map(r=>({line:[k.at(PIER-.145,r),k.at(PIER+.13,r)] as const,low:16.85,high:20.6,tiles:yellows,top:22}))])],
  lights:[[k.spot(-1.1,-28.8,20.85),k.spot(-1.1,29,20.85)],[k.spot(-11.3,-28.8,20.85),k.spot(-11.3,29,20.85)]],
  cityLamps:[-1.1,-11.3].flatMap(s=>[34.5,41].map(r=>k.spot(s,r,20.75))),
  bricks:[{decks:['w852607670','w852607669'],axis:[k.at(-156,.35),k.at(156,.35)],out:3.4,rows},{decks:['w852607662'],axis:[k.at(-156,19),k.at(156,19)],out:4.6,rows}],
  fences:[[-112,9.33],[-80,9.06],[-40,8.93],[-15.5,8.75]].flatMap(([s,r],i,all)=>i?[[k.spot(all[i-1][0],all[i-1][1],22.05),k.spot(s,r,22.05)] as const]:[])
    .concat([[7.5,8.72],[40,8.91],[80,9.26],[112,9.51]].flatMap(([s,r],i,all)=>i?[[k.spot(all[i-1][0],all[i-1][1],22.05),k.spot(s,r,22.05)] as const]:[])),
  fenceColour:0x8d9496,
  oldHouse:{x:-2965.52,y:21.7,z:-5436.17,tx:-.812,tz:-Math.sqrt(1-.812**2)},
  screens:[{room:'w345608065',side:1,at:4.1}],
  signs:[
    ...[12.7,9.6].map(r=>({at:k.spot(DOORS-.16,r,LOW+2.52),towards:k.at(-160,r),width:1.95,text:'Huopalahti',sv:'Hoplax',flat:true as const})),
    {at:k.spot(-133.2,2.6,LOW+2.45),towards:k.at(-133.2,20),width:1.8,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'up',back:{text:'Raiteet 1–2',sv:'Spår 1–2',arrow:'up'}},
    {at:k.spot(-133.2,13.6,LOW+2.45),towards:k.at(-133.2,0),width:1.8,text:'Raiteet 1–2',sv:'Spår 1–2',arrow:'up',back:{text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'up'}},
    {at:k.spot(-139.6,9.6,LOW+2.45),towards:k.at(-150,9.6),width:1.8,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'left',back:{text:'Haaga',sv:'Haga',arrow:'up'}},
    {at:k.spot(-139.6,12.4,LOW+2.45),towards:k.at(-150,12.4),width:1.8,text:'Raiteet 1–2',sv:'Spår 1–2',arrow:'right',back:{text:'Haaga',sv:'Haga',arrow:'up'}},
    // Over the tram platform.
    ...([[-22.4,'Huopalahti','Hoplax'],[14.6,'Huopalahti','Hoplax'],[-4.5,'Huopalahti','Hoplax']] as const).map(([r,text,sv])=>({at:k.spot(-.35,r,20.05),towards:k.at(-.35,r-20),width:2.4,text,sv})),
    {at:k.spot(-.35,27,20.05),towards:k.at(-.35,10),width:2.2,text:'Raiteet 1–2',sv:'Spår 1–2',arrow:'up',back:{text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'up'}},
    {at:k.spot(-.35,3.9,20.05),towards:k.at(-.35,20),width:2.2,text:'Raiteet 3–4',sv:'Spår 3–4',arrow:'up',back:{text:'Raiteet 1–2',sv:'Spår 1–2',arrow:'up'}},
    {at:k.spot(NORTH-.62,8.5,LOW+1.48),towards:k.at(-140,8.5),width:.6,text:'Liput',sv:'Biljetter',flat:true},
    ...([[-114.6,.2,TOP],[-114.6,16.7,EAST],[115.1,.5,TOP],[115.4,17.6,22.62]] as const).map(([s,r,y])=>
      ({at:k.spot(s,r,y+2.29),towards:k.at(0,r),width:1.7,text:'Haaga',sv:'Haga',arrow:'down' as const,flat:true as const})),
    ...eaves(-124,.25,3.05,TOP),...eaves(-124,17.25,2.35,EAST),...eaves(124,.4,2.2,TOP),...eaves(124,17.7,1.85,22.62),
    ...[[N34,'3–4'],[N12,'1–2']].map(([[a,b],tracks])=>({at:k.spot(N0+.12,(+a+ +b)/2,LOW+2.55),towards:k.at(150,(+a+ +b)/2),width:1.8,
      text:`Raiteet ${tracks}`,sv:`Spår ${tracks}`,arrow:'up' as const,flat:true as const})),
    {at:k.spot(4.4,30.4,TRAM+2.45),towards:k.at(4.4,40),width:1.8,text:'Raiteet 1–2',sv:'Spår 1–2',arrow:'up',back:{text:'Pikaraitiolinja 15',sv:'Snabbspårväg 15',arrow:'up'}}],
  // The solid houses that the map has over the stairs and lifts.
  houses:['754608','838904','771527','781798','838934','838915','838903','838876','838921']}
