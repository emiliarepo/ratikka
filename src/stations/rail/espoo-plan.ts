import type {CoastStation,Spot} from './coast-plan.js'
import type {Finish,Room} from './passages.js'
import type {Point} from '../../render/mesh.js'

// The hall stands over the tracks. Its outline, stairs, lifts and walkways follow OpenStreetMap, and HSL's
// station map shows what is open. Floor, wall and ceiling are plain, because no photo shows the inside.
const espoonportti=['Espoonportti','Esboporten'] as const
/** The floor of the hall and its ceiling, and the platforms' own height in the middle of the station. */
const FLOOR=16.4,CEILING=3.4

/** Metres west along the tracks from the hall's east wall, and south from the stairs of platform 1. */
const at=(a:number,b:number):readonly [number,number]=>
  [Math.round((-16069.9-.9398*a+.3417*b)*100)/100,Math.round((-3980+.3417*a+.9398*b)*100)/100]
const up=(a:number,b:number):Point=>{const [x,z]=at(a,b);return [x,FLOOR,z]}
const spot=(a:number,b:number,y?:number):Spot=>y===undefined?at(a,b):[...at(a,b),y]
const block=(a:readonly [number,number],b:readonly [number,number],low:number,high:number,width:number,colour:number)=>
  ({line:[at(...a),at(...b)] as const,low,high,width,colour})

const finish:Finish={ceiling:0xdcdcd6,lamp:'line',
  floor:{size:[.6,.6],joint:'#77797a',rows:['#a7a9a8'],grain:10},wall:{size:[1.2,1.7],joint:'#b9bab5',rows:['#dfe0db'],grain:4}}
/** Stairs come up through two openings in the floor, from EDGE to TOP. */
const EDGE=8,TOP=22,WEST=25.75,NORTH=-1.5,SOUTH=33
const first=[NORTH,2.1] as const,second=[18.6,21.8] as const
const room=(id:string,rim:readonly Point[],open:Room['open'],lamps:Room['lamps']):Room=>({id,rim,height:CEILING,finish,open,lamps})
const rooms:Room[]=[
  room('w1534518095',[up(0,NORTH),up(0,SOUTH),up(EDGE,SOUTH),up(EDGE,second[1]),up(EDGE,second[0]),up(EDGE,first[1]),up(EDGE,NORTH)],
    {0:'window',1:'window',2:true,3:'rail',4:true,5:'rail',6:'window'},[[at(4,0),at(4,32)]]),
  room('w34007200',[up(TOP,NORTH),up(TOP,first[1]),up(TOP,second[0]),up(TOP,second[1]),up(TOP,SOUTH),up(WEST,SOUTH),
    up(WEST,21.2),up(WEST,19.2),up(WEST,2.1),up(WEST,.1),up(WEST,NORTH)],
    {0:true,1:true,2:true,3:true,5:'window',6:true,7:'window',8:true,10:'window'},[[at(23.9,0),at(23.9,32)]]),
  room('w34007205',[up(EDGE,first[1]),up(EDGE,second[0]),up(TOP,second[0]),up(TOP,first[1])],
    {0:true,1:'rail',2:true,3:'rail'},[[at(9,7),at(21,7)],[at(9,14),at(21,14)]]),
  room('w1454417226',[up(EDGE,second[1]),up(EDGE,SOUTH),up(TOP,SOUTH),up(TOP,second[1])],
    {0:true,2:true,3:'rail'},[[at(9,27.5),at(21,27.5)]])]

const white=0xd9dad6,grey=0x8d9294,roof=0x474747
const STAIRS=.5,ISLAND=20.2
export const espoo:CoastStation={name:'Espoo',sv:'Esbo',decks:['w34007202','w34007203'],tracks:['1','2–3'],
  ways:[{id:'w140769105',top:[-15820.9,-4075.3],foot:[-15805.6,-4081.3,5.3],width:3,steps:30,house:'w1256842432',to:espoonportti},
    {id:'w34007197',top:[-15867.8,-4038.8],foot:[-15794.5,-4067,3.9],width:3,steps:0,house:'w1256842433',to:espoonportti}],
  rooms,
  walks:[{id:'w840190038',line:[spot(0,STAIRS),spot(TOP,STAIRS,FLOOR)],width:2.9,steps:39},
    {id:'w34007201',line:[spot(0,ISLAND),spot(TOP,ISLAND,FLOOR)],width:2.8,steps:39}],
  shafts:[{id:'n13503399939',at:at(27.1,1.1),upper:FLOOR,door:at(25,1.1),to:['Asemahalli','Raide 1']},
    {id:'n4574558564',at:at(27.1,ISLAND),upper:FLOOR,door:at(25,ISLAND),to:['Asemahalli','Raiteet 2–3']}],
  windows:[{line:[spot(EDGE,NORTH,FLOOR),spot(TOP,NORTH,FLOOR)],height:CEILING}],
  walls:[
    // The slab under each floor, and the roof.
    block([0,15.75],[EDGE,15.75],15.95,FLOOR-.03,SOUTH-NORTH,grey),block([TOP,15.75],[WEST,15.75],15.95,FLOOR-.03,SOUTH-NORTH,grey),
    block([EDGE,10.35],[TOP,10.35],15.95,FLOOR-.03,16.5,grey),block([EDGE,27.4],[TOP,27.4],15.95,FLOOR-.03,11.2,grey),
    block([-.4,18.6],[26.1,18.6],FLOOR+CEILING+.02,20.6,41,roof),
    // The south side, with stairs that are closed, and the walkway to Espoontori.
    block([0,35.9],[25.4,35.9],15.95,19.8,5.7,white),block([3,38.75],[3,66.7],16.1,19.5,6.8,0x9fb0ae),
    ...[1,24.8].flatMap(a=>[NORTH+.3,23.4,SOUTH,38.2].map(b=>block([a-.3,b],[a+.3,b],9,15.95,.5,white))),
    // The roof of platform 4, where no train stops yet.
    block([-56.9,34.7],[-.6,35.3],12.9,13.15,5.5,roof)],
  // Platform 1 gets narrower to the east, and its roof stays over it: the track runs along the south side.
  ownRoofs:true,
  roofs:[{id:'w1418293043',width:8.2,from:spot(-1,.3),to:spot(-61,-.8)},{id:'w1418293044',width:9.2,from:spot(-1,18.4),to:spot(-61,17.6)}],
  // Beside the grass bank at platform 1, and at its western end.
  // Between the ramps from the street, and at the western end.
  fences:[[[-15956.31,-4024.34],[-15974.81,-4017.01]],[[-15978.53,-4015.53],[-16009.39,-4003.30]],[[-16161.86,-3949.93],[-16160.16,-3945.99]]],
  screens:[{room:'w1454417226',side:1,at:7}],
  signs:[
    {at:[...at(TOP+1.9,8),18.95],towards:at(TOP+1.9,-10),width:2.3,text:'Raiteet 2–3',sv:'Spår 2–3',arrow:'up',back:{text:'Raide 1',sv:'Spår 1',arrow:'up'}},
    {at:[...at(TOP+.1,3.6),18.95],towards:at(TOP+9,3.6),width:1.5,text:'Raide 1',sv:'Spår 1',arrow:'right'},
    {at:[...at(TOP+.1,17),18.95],towards:at(TOP+9,17),width:1.5,text:'Raiteet 2–3',sv:'Spår 2–3',arrow:'left'},
    {at:[...at(-.15,10),18.3],towards:at(-20,10),width:5,text:'Espoo',sv:'Esbo',flat:true}],
  houses:['w322102618','w1418293043','w1418293044','w1418293045']}
