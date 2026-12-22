import type {CoastStation,Spot} from './coast-plan.js'
import type {Finish} from './passages.js'

// The stairs, the lift, the passage and the roofs follow OpenStreetMap and HSL's station map. Heights
// come from the height survey. The vault, the clock arch, the roofs and the paving follow photographs.
const FLOOR=15.6
/** The platform by the stairs, the edge of the open hall under the vault, and the ceiling of the passage. */
const DECK=20.67,RIM=20.5,CEILING=18.3

/** From the foot of the stairs: metres along them to the west, and to the north along the passage. */
const place=(west:number,north:number):[x:number,z:number]=>
  [-9210.3-.9757*west-.2191*north,-5349.1+.2191*west-.9757*north]
const corner=(west:number,north:number,y=FLOOR):[number,number,number]=>{
  const [x,z]=place(west,north)
  return [x,y,z]
}
const spot=(west:number,north:number,y:number):[x:number,z:number,y:number]=>[...place(west,north),y]
/** A block from the south to the north, or a wall. */
const block=(from:[number,number],to:[number,number],low:number,high:number,width:number,colour?:number)=>
  ({line:[place(...from),place(...to)] as const,low,high,width,...colour!==undefined&&{colour}})

const finish:Finish={floor:{size:[.6,.3],joint:'#8b877f',rows:['#b3aea4'],grain:12},ceiling:0xc6c4bd,
  wall:{size:[2.4,1.35],joint:'#7f7b74',rows:['#a9a59c'],grain:9},lamp:'line'}

/** The passage, from its east wall to its west wall. */
const EAST=1.25,WEST=8.35,MIDDLE=(EAST+WEST)/2
/** Its ends, and the hall between its two halves. */
const SOUTH=-17.9,HALL=-4.3,BACK=2,NORTH=15.6
const LIFT=-2.75

const hang=FLOOR+2.38
/** Middle lines of the platforms, east to west. */
const three=[[-8965.6,-5399.5],[-9191.2,-5351.4]] as const,four=[[-8966.7,-5385.2],[-9191.9,-5335.9]] as const
const on=([[x,z],[u,v]]:typeof three|typeof four,at:number,north=0):Spot=>[at,z+(v-z)*(at-x)/(u-x)-north]
/** Blue letters of the parts of the train, on posts at the back of the platforms. */
const letters=([[three,1.6],[four,-1.3]] as const).flatMap(([line,north])=>
  ([['A',-9010],['B',-9108],['C',-9140],['D',-9172]] as const).map(([text,x])=>{
    const [u,v]=on(line,x,north)
    return {at:[u,v,DECK+2.6] as const,towards:[u+10,v-2.2] as const,width:.6,square:true as const,text,...text==='A'&&{ground:DECK-.2}}
  }))

const gravel=0x8d847a
/** The path from the end of platform 3 to the stairs at Kilonkartanontie. */
const path=[[-8965.6,-5399.5],[-8945.1,-5404.1,20.3],[-8936,-5406.1,19.95],[-8926.7,-5408.2,19.6],[-8849.8,-5425.5,19.3]] as const
const street=[-8831.1,-5429.4,13.2] as const

export const kilo:CoastStation={name:'Kilo',sv:'Kilo',decks:['w479462514','w5380921'],tracks:['3','4'],ownRoofs:true,
  edges:['south','north'],
  ways:[{id:'w1417983366',top:[-9191.6,-5353.3],foot:[-9210.3,-5349.1,FLOOR],width:2.6,steps:33,vault:true,to:['Kilontori','Kilotorget']}],
  vaults:[{from:spot(-18.9,-1.05,DECK),to:spot(15,-1.05,DECK),width:6.2,arch:place(-.05,LIFT)}],
  walks:[{id:'w1545484286',line:[[...place(-1.35,LIFT)],[-9190.6,-5350.6]],width:2.4},
    {id:'w1417983365',line:path,width:2.5},
    {id:'w1421675957',line:[path[4],street],width:2.6,steps:40,dug:true,glass:true},
    {id:'w771056481',line:[[-8966.7,-5385.2],[-8958.5,-5384.8,20.2]],width:2.4}],
  shafts:[{id:'n13111739204',at:place(-.05,LIFT),lower:FLOOR,door:place(-1.8,LIFT),to:['Raide 3','Kilontori']}],
  roofs:[{id:'w1419903489',width:4.4,from:[-9093.8,-5371.7],to:[-9189.8,-5350.9],wood:{lean:'left',post:'slab'}},
    {id:'w1419903490',width:4,from:[-9093.1,-5357.5],to:[-9189.2,-5336.5],wood:{lean:'right',post:'slab'}}],
  rooms:[
    {id:'w1311219557',height:CEILING-FLOOR,finish,
      rim:[corner(EAST,HALL),corner(WEST,HALL),corner(WEST,SOUTH,15.5),corner(EAST,SOUTH,15.5)],
      open:{0:true,2:true},lamps:[[place(MIDDLE-1.7,HALL),place(MIDDLE-1.7,SOUTH)],[place(MIDDLE+1.7,HALL),place(MIDDLE+1.7,SOUTH)]]},
    {id:'hall',height:{walls:RIM},finish,
      rim:[corner(EAST,HALL),corner(WEST,HALL),corner(WEST,BACK),corner(EAST,BACK),corner(EAST,1.3),corner(0,1.3),
        corner(0,-1.3),corner(0,-1.6),corner(-1.5,-1.6),corner(-1.5,HALL)],
      open:{0:CEILING,2:CEILING,5:true}},
    {id:'north',height:CEILING-FLOOR,finish,
      rim:[corner(EAST,BACK),corner(WEST,BACK),corner(WEST,NORTH,15.5),corner(EAST,NORTH,15.5)],
      open:{0:true,2:true},lamps:[[place(MIDDLE-1.7,BACK),place(MIDDLE-1.7,NORTH)],[place(MIDDLE+1.7,BACK),place(MIDDLE+1.7,NORTH)]]},
    {id:'lansanpurontie',height:{walls:17.2},finish,
      rim:[corner(EAST,SOUTH,15.5),corner(WEST,SOUTH,15.5),corner(9,-24.5,15.6),corner(.6,-24.5,15.6)],open:{0:true,2:true}},
    {id:'kilontori',height:{walls:17.4},finish,
      rim:[corner(EAST,NORTH,15.5),corner(WEST,NORTH,15.5),corner(9.4,21.5,15.9),corner(.2,21.5,15.9)],open:{0:true,2:true}}],
  walls:[
    // The bank on both sides of the passage, under the tracks.
    block([WEST+3.6,SOUTH],[WEST+3.6,HALL-.1],15,18.7,7),block([EAST-3.6,SOUTH],[EAST-3.6,HALL-.1],15,18.7,7),
    block([WEST+3.6,HALL-.1],[WEST+3.6,BACK+.1],15,RIM,7),
    block([WEST+3.6,BACK+.1],[WEST+3.6,NORTH],15,18.7,7),block([EAST-3.6,BACK+.1],[EAST-3.6,NORTH],15,18.7,7),
    // The bridge for the new tracks, with its bed, and the edge of the bridge by Lansanpurontie.
    block([MIDDLE,BACK+.2],[MIDDLE,NORTH],18.68,19.6,24),block([MIDDLE,BACK+.2],[MIDDLE,NORTH-.4],19.6,19.95,23.4,gravel),
    block([-7,SOUTH+1.4],[17,SOUTH+1.4],18.68,20,2.8),
    // The walls that spread out from both ends.
    block([WEST+.2,SOUTH],[13,SOUTH-1.8],15,19.6,.4),block([13,SOUTH-1.8],[18,SOUTH-3.6],15,18.6,.4),
    block([EAST-.2,SOUTH],[-4.5,SOUTH-.7],15,19.4,.4),block([-4.5,SOUTH-.7],[-11,SOUTH-.9],15,18.6,.4),
    block([WEST+.2,NORTH],[13,NORTH+1.4],15,19.4,.4),block([13,NORTH+1.4],[18,NORTH+3],15,18.4,.4),
    block([EAST-.2,NORTH],[-4.5,NORTH+.6],15,19.4,.4),block([-4.5,NORTH+.6],[-11,NORTH+1],15,18.6,.4),
    // The bank under the eastern path, and the walls beside the stairs.
    {line:[[-8928,-5407.9],[-8850,-5425.45]],low:17.2,high:19.1,width:3,colour:gravel},
    ...[-1.55,1.55].flatMap(side=>{
      const by=(along:number):[number,number]=>[-8849.8+.979*along+.204*side,-5425.5-.204*along+.979*side]
      return [{line:[by(0),by(8)] as const,low:13,high:19.3,width:.3},{line:[by(8),by(13.5)] as const,low:12.8,high:17.7,width:.3},
        {line:[by(13.5),by(19)] as const,low:12.8,high:15.4,width:.3}]
    })],
  fences:[[[-8968,-5389.8,19.75],[-9190,-5341.4,19.95]]],
  signs:[
    {at:spot(MIDDLE,NORTH+.12,19.2),towards:place(MIDDLE,40),width:3.6,text:'Kilo',flat:true},
    {at:spot(MIDDLE,SOUTH-.12,19.2),towards:place(MIDDLE,-40),width:3.6,text:'Kilo',flat:true},
    {at:spot(MIDDLE,HALL-1,hang),towards:place(MIDDLE,-40),width:2.3,text:'Raide 3',sv:'Spår 3',arrow:'right',
      back:{text:'Lansanpurontie',sv:'Lansabäcksvägen',arrow:'up'}},
    {at:spot(MIDDLE,BACK+1,hang),towards:place(MIDDLE,40),width:2.3,text:'Raide 3',sv:'Spår 3',arrow:'left',
      back:{text:'Kilontori',sv:'Kilotorget',arrow:'up'}},
    {at:spot(MIDDLE,SOUTH+1.5,hang),towards:place(MIDDLE,40),width:2.3,text:'Raide 4',sv:'Spår 4',arrow:'left',
      back:{text:'Raide 3',sv:'Spår 3',arrow:'up'}},
    {at:[-8849.9,-5425.5,22.4],towards:[-8900,-5414],width:2.3,text:'Kilonkartanontie',sv:'Kilogårdsvägen',arrow:'down',flat:true},
    {at:[-8831,-5429.4,16.35],towards:[-8800,-5436],width:2.3,text:'Raide 3',sv:'Spår 3',arrow:'up',flat:true},
    ...letters],
  houses:['w1419903489','w1419903490']}
